// In-game HUD (DOM), character-focused layout:
//   top centre   – pause button overlapping a pixel round box, win circles below,
//                  fighter names angled out on either side
//   above fighters – scrolling key lane with a hit box
//   below the platform – each fighter's head, health percentage and special bar,
//                  grouped around the centre
//   above the lane box – Up / Down icons when the player's special bar is full
// The HUD layer is sized to the game canvas, and --u is one game pixel in CSS px,
// so everything lines up with the art at any window size.
import { DIM, DOM, PLAYER_CHARACTERS, TUNING } from '../config/constants.js';

const IMG = 'assets/imgs/';
const HEAD_ROWS = 10;           // top rows of the idle frame used as the head
const HEAD_CANVAS_W = 22;       // widest idle frame is 21 px
const LANE_W = 180;             // game px
const LANE_BOX_X = 40;          // game px from the lane's left edge to the box centre
const LANE_Y = 0.4;             // lane centre, fraction of game height

// 100% white → orange → red → 0% dark red
const HEALTH_STOPS = [
    [1, [255, 255, 255]],
    [2 / 3, [245, 166, 35]],
    [1 / 3, [229, 50, 27]],
    [0, [110, 10, 10]]
];

function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    const { className, text, ...attrs } = props;
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    for (const c of children) node.appendChild(c);
    return node;
}

function opaqueBounds(image, x, y, width, height) {
    const sample = document.createElement('canvas');
    sample.width = width;
    sample.height = height;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, x, y, width, height, 0, 0, width, height);

    const pixels = ctx.getImageData(0, 0, width, height).data;
    let left = width;
    let top = height;
    let right = -1;
    let bottom = -1;
    for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
            if (pixels[(py * width + px) * 4 + 3] === 0) continue;
            left = Math.min(left, px);
            top = Math.min(top, py);
            right = Math.max(right, px);
            bottom = Math.max(bottom, py);
        }
    }

    if (right < left || bottom < top) return { x: 0, y: 0, width, height };
    return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

export function healthColor(fraction) {
    const f = Math.min(1, Math.max(0, fraction));
    for (let i = 0; i < HEALTH_STOPS.length - 1; i++) {
        const [hi, a] = HEALTH_STOPS[i];
        const [lo, b] = HEALTH_STOPS[i + 1];
        if (f <= hi && f >= lo) {
            const t = (f - lo) / (hi - lo);
            const c = b.map((v, k) => Math.round(v + (a[k] - v) * t));
            return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
        }
    }
    return 'rgb(255, 255, 255)';
}

const nodes = {};
let unit = 1;
let pauseHandler = null;
let specialHandler = null;     // ('up' | 'down') => void

/** Draw the head (top rows of the idle frame) into a 22×10 canvas. Also used by the dialogue box. */
export function drawHead(canvas, frame) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const bounds = opaqueBounds(frame.source.image, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight);
    const h = Math.min(HEAD_ROWS, bounds.height);
    ctx.drawImage(
        frame.source.image,
        frame.cutX + bounds.x, frame.cutY + bounds.y, bounds.width, h,
        Math.floor((HEAD_CANVAS_W - bounds.width) / 2), HEAD_ROWS - h, bounds.width, h
    );
}

// ---------------------------------------------------------------- lane
class Lane {
    constructor(track) {
        this.track = track;
        this.active = new Set();
    }

    add(note) {
        note.el = el('img', { className: 'lane-key', draggable: 'false' });
        this.restyle(note);
        this.track.appendChild(note.el);
        this.active.add(note);
    }

    /** Image for the note's key and kind: free (enemy stunned) or locked (player stunned). */
    restyle(note) {
        const img = note.el;
        const locked = note.kind === 'locked';
        img.src = IMG + (locked ? 'hud_cross.png' : note.key === 1 ? 'hud_left.png' : 'hud_right.png');
        img.alt = locked ? 'Stunned' : note.key === 1 ? 'Back' : 'Forward';
        img.classList.toggle('is-free', note.kind === 'free');
        img.classList.toggle('is-locked', locked);
    }

    // Position every queued key relative to the fight clock.
    update(clock, interval) {
        for (const note of this.active) {
            const x = LANE_BOX_X + ((note.hitTime - clock) / interval) * TUNING.LANE_SPACING;
            note.el.style.transform = `translate(${x * unit}px, -50%) translateX(-50%)`;
            note.el.classList.toggle('is-active', Math.abs(note.hitTime - clock) <= interval / 2);
        }
    }

    // Animate a key out: 'hit' | 'wrong' | 'miss' | 'locked'.
    resolve(note, result) {
        if (!this.active.has(note)) return;
        this.active.delete(note);
        const node = note.el;
        if (result === 'wrong') {
            node.src = IMG + 'hud_cross.png';
            node.alt = 'Incorrect';
        }
        node.classList.add('is-' + result);
        const base = node.style.transform;
        if (result === 'locked') node.classList.add('is-miss');
        const frames = result === 'hit'
            ? [{ transform: base, opacity: 1 }, { transform: base + ' scale(1.8)', opacity: 0 }]
            : [{ transform: base, opacity: 1 }, { transform: base + ' translateY(60%)', opacity: 0 }];
        const anim = node.animate(frames, { duration: 220, easing: 'ease-out', fill: 'forwards' });
        anim.onfinish = () => node.remove();
    }

    clear() {
        for (const note of this.active) note.el.remove();
        this.active.clear();
        this.track.replaceChildren();
    }
}

export const Hud = {
    lane: null,

    build() {
        nodes.names = [
            el('div', { className: 'hud-name hud-name-left', text: PLAYER_CHARACTERS[0].name }),
            el('div', { className: 'hud-name hud-name-right', text: 'Opponent' })
        ];
        nodes.round = el('div', { className: 'hud-round-label', text: 'Round 1' });
        nodes.wins = el('div', { className: 'hud-wins', 'aria-label': '0 wins' });
        nodes.pause = el('button', {
            id: DOM.PAUSE_BUTTON, className: 'hud-pause', type: 'button', 'aria-label': 'Pause', text: '||'
        });
        nodes.pause.addEventListener('click', (e) => {
            e.stopPropagation();
            pauseHandler?.();
        });

        nodes.top = el('div', { className: 'hud-top hud-part' }, [
            nodes.names[0],
            el('div', { className: 'hud-round-wrap' }, [
                nodes.pause,
                el('div', { className: 'hud-round-box pixel-box' }, [nodes.round]),
                nodes.wins
            ]),
            nodes.names[1]
        ]);

        const fighterBlock = (side) => {
            const head = el('canvas', { className: 'hud-head', width: HEAD_CANVAS_W, height: HEAD_ROWS });
            const pct = el('div', { className: 'hud-pct', text: '100%' });
            const fill = el('div', { className: 'hud-meter-fill' });
            const meter = el('div', { className: 'hud-meter', role: 'meter', 'aria-label': 'Special', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, [fill]);
            const row = el('div', { className: 'hud-fighter-row' }, side === 'left' ? [head, pct] : [pct, head]);
            const block = el('div', { className: `hud-fighter hud-fighter-${side} hud-part` }, [row, meter]);
            return { head, pct, meter, fill, block };
        };
        nodes.fighters = [fighterBlock('left'), fighterBlock('right')];

        const track = el('div', { className: 'lane-track' });
        nodes.lane = el('div', { className: 'hud-lane hud-part' }, [
            el('div', { className: 'lane-bar' }),
            el('div', { className: 'lane-box' }),
            track
        ]);
        Hud.lane = new Lane(track);

        // Up = special, Down = stun: shown above the lane box when the player's bar is full.
        const specialButton = (dir, label) => {
            const b = el('button', { type: 'button', className: `hud-special-btn hud-special-${dir}`, 'aria-label': label }, [
                el('img', { src: IMG + `hud_${dir}.png`, alt: '', draggable: 'false' })
            ]);
            b.addEventListener('click', (e) => {
                e.stopPropagation();
                specialHandler?.(dir);
            });
            return b;
        };
        nodes.special = el('div', { className: 'hud-special hud-part' }, [
            specialButton('up', 'Special attack'),
            specialButton('down', 'Stun attack')
        ]);

        nodes.feedback = el('div', { className: 'hud-feedback-layer' });
        nodes.trail = el('canvas', { className: 'hud-trail' });

        nodes.ready = el('div', { id: DOM.HUD_READY, text: 'Get Ready.' });
        nodes.countdown = el('div', { id: DOM.HUD_COUNTDOWN });

        nodes.root = el('div', { id: DOM.HUD, className: 'overlay' }, [
            nodes.lane, nodes.special, nodes.top, nodes.fighters[0].block, nodes.fighters[1].block,
            nodes.feedback, nodes.ready, nodes.countdown, nodes.trail
        ]);
        nodes.root.style.setProperty('--lane-w', LANE_W);
        nodes.root.style.setProperty('--lane-box-x', LANE_BOX_X);
        nodes.root.style.setProperty('--lane-y', LANE_Y * 100 + '%');
        nodes.root.style.setProperty('--lane-spacing', TUNING.LANE_SPACING);
        return nodes.root;
    },

    // Keep the HUD layer exactly over the canvas.
    attach(canvas) {
        const fit = () => {
            const r = canvas.getBoundingClientRect();
            if (!r.width) return;
            const s = nodes.root.style;
            s.left = r.left + 'px';
            s.top = r.top + 'px';
            s.width = r.width + 'px';
            s.height = r.height + 'px';
            unit = r.height / DIM.HEIGHT;
            s.setProperty('--u', unit + 'px');
            const dpr = window.devicePixelRatio || 1;
            nodes.trail.width = Math.round(r.width * dpr);
            nodes.trail.height = Math.round(r.height * dpr);
        };
        new ResizeObserver(fit).observe(canvas);
        window.addEventListener('resize', fit);
        fit();
    },

    get unit() { return unit; },
    get root() { return nodes.root; },
    get trailCanvas() { return nodes.trail; },

    show() { nodes.root.classList.add('is-visible'); },
    hide() { nodes.root.classList.remove('is-visible'); },
    setPausable(on) { nodes.root.classList.toggle('is-pausable', on); },
    onPause(fn) { pauseHandler = fn; },
    onSpecial(fn) { specialHandler = fn; },

    /** 'classic' or 'itcn' (player panel only, no lane, Up/Down icons above the player). */
    setMode(mode) {
        nodes.root?.classList.toggle('is-itcn', mode === 'itcn');
    },

    /** Special bar, 0–1. Full bars glow; the player's also shows the Up/Down icons. */
    setMeter(side, fraction) {
        const f = Math.min(1, Math.max(0, fraction));
        const node = nodes.fighters[side === 'left' ? 0 : 1];
        node.fill.style.width = f * 100 + '%';
        node.meter.setAttribute('aria-valuenow', String(Math.round(f * 100)));
        node.meter.classList.toggle('is-full', f >= 1);
        if (side === 'left') nodes.special.classList.toggle('is-ready', f >= 1);
    },

    /** Hide the lane (and special icons) during special / stun cinematics. */
    setLaneVisible(on) {
        nodes.lane.classList.toggle('is-hidden', !on);
        nodes.special.classList.toggle('is-hidden', !on);
    },

    /** @param {number | string} n  round number, or a label such as 'Boss' */
    setRound(n) { nodes.round.textContent = typeof n === 'number' ? 'Round ' + n : n; },

    setWins(n) {
        nodes.wins.replaceChildren(...Array.from({ length: n }, () => el('span', { className: 'hud-win' })));
        nodes.wins.setAttribute('aria-label', `${n} win${n === 1 ? '' : 's'}`);
    },

    setName(side, text) { nodes.names[side === 'left' ? 0 : 1].textContent = text; },

    // Draw the top rows of a fighter's idle frame. `frame` is a Phaser texture frame.
    setHead(side, frame) {
        drawHead(nodes.fighters[side === 'left' ? 0 : 1].head, frame);
    },

    // Health is already a percentage; the boss shows up to 300%. Colour follows hp / max.
    setHealth(side, hp, max) {
        const fraction = max > 0 ? hp / max : 0;
        const node = nodes.fighters[side === 'left' ? 0 : 1].pct;
        const text = Math.max(0, Math.round(hp)) + '%';
        if (node.textContent !== text) {
            // Bump on damage only, so the steady regeneration doesn't pulse.
            const dropped = parseInt(text, 10) < parseInt(node.textContent, 10);
            node.textContent = text;
            if (dropped) node.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' });
        }
        node.style.color = healthColor(fraction);
    },

    // Text that jumps outward from a point in game coordinates. dir: -1 left, 1 right.
    pop(text, x, y, dir = -1, variant = '') {
        const node = el('div', { className: `hud-pop ${variant}`, text });
        node.style.left = x * unit + 'px';
        node.style.top = y * unit + 'px';
        nodes.feedback.appendChild(node);
        // Mostly sideways so it clears the key lane above the fighters.
        const dx = dir * 46 * unit;
        const up = -12 * unit;
        const anim = node.animate([
            { transform: 'translate(-50%, -50%) scale(.4)', opacity: 0 },
            { transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% + ${up}px)) scale(1.15)`, opacity: 1, offset: 0.3 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${up * 0.7}px)) scale(1)`, opacity: 1, offset: 0.7 },
            { transform: `translate(calc(-50% + ${dx * 1.2}px), calc(-50% + ${up * 0.3}px)) scale(.9)`, opacity: 0 }
        ], { duration: 900, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'forwards' });
        anim.onfinish = () => node.remove();
    },

    showReady(on) { nodes.ready.style.visibility = on ? 'visible' : 'hidden'; },

    setCountdown(text) {
        nodes.countdown.textContent = text ?? '';
        nodes.countdown.style.visibility = text ? 'visible' : 'hidden';
        if (text) nodes.countdown.animate([{ transform: 'translate(-50%, -50%) scale(1.6)', opacity: 0.2 },
            { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], { duration: 250, easing: 'ease-out' });
    }
};
