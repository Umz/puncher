// Cutscene dialogue box (DOM), inside the HUD layer so it scales with the game.
// One line at a time: portrait + name on the speaker's side, text typed out.
// Select / click / tap: finish the line, then next. Esc / Back: skip the rest.
import { Controls } from '../input/controls.js';
import { SOUNDS } from '../config/constants.js';
import { Hud, drawHead } from './hud.js';

const CHARS_PER_S = 45;

const n = {};
let session = null;

function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    const { className, text, ...attrs } = props;
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    for (const c of children) node.appendChild(c);
    return node;
}

function build() {
    n.portrait = el('canvas', { className: 'dlg-portrait', width: 22, height: 10 });
    n.name = el('div', { className: 'dlg-name' });
    n.text = el('p', { className: 'dlg-text' });
    n.next = el('div', { className: 'dlg-next', 'aria-hidden': 'true', text: '▼' });
    n.hint = el('div', { className: 'dlg-hint', text: '[SPACE] next   [ESC] skip' });
    n.box = el('div', { className: 'dlg-box pixel-box', role: 'dialog', 'aria-live': 'polite' }, [
        n.portrait,
        el('div', { className: 'dlg-body' }, [n.name, n.text]),
        n.next, n.hint
    ]);
    n.root = el('div', { className: 'dlg-layer' }, [n.box]);
    n.box.addEventListener('click', (e) => {
        e.stopPropagation();
        advance();
    });
    Hud.root.appendChild(n.root);
}

function showLine() {
    const line = session.lines[session.index];
    const who = session.speakers[line.speaker];
    n.box.classList.toggle('is-right', line.speaker === 'boss');
    n.name.textContent = who.name;
    drawHead(n.portrait, who.frame);
    session.shown = 0;
    session.full = line.text;
    n.text.textContent = '';
    n.next.hidden = true;
    session.juke?.play(SOUNDS.MENU_MOVE);
}

function tick(now) {
    if (!session) return;
    const dt = now - (session.last ?? now);
    session.last = now;
    if (session.shown < session.full.length) {
        session.shown = Math.min(session.full.length, session.shown + (dt / 1000) * CHARS_PER_S);
        n.text.textContent = session.full.slice(0, Math.floor(session.shown));
        n.next.hidden = session.shown < session.full.length;
    }
    session.raf = requestAnimationFrame(tick);
}

function advance() {
    if (!session) return;
    if (session.shown < session.full.length) {
        session.shown = session.full.length; // finish the line first
        n.text.textContent = session.full;
        n.next.hidden = false;
        return;
    }
    session.index++;
    if (session.index >= session.lines.length) finish();
    else showLine();
}

function finish(silent = false) {
    if (!session) return;
    const { onDone, controls, raf } = session;
    cancelAnimationFrame(raf);
    controls.clear();
    session = null;
    n.root.classList.remove('is-open');
    // Run onDone after this key event has reached every listener, so the Esc
    // that skips the dialogue doesn't also pause the game.
    if (!silent && onDone) window.setTimeout(onDone, 0);
}

export const Dialogue = {
    get isOpen() { return session !== null; },

    /**
     * @param {Phaser.Scene} scene
     * @param {{speaker: string, text: string}[]} lines
     * @param {Record<string, {name: string, frame: Phaser.Textures.Frame}>} speakers
     * @param {{juke?: object, onDone?: Function}} options
     */
    play(scene, lines, speakers, { juke, onDone } = {}) {
        if (!lines.length) {
            onDone?.();
            return;
        }
        if (!n.root) build();
        if (session) finish(true);
        const controls = new Controls(scene)
            .on('action', () => advance())
            .on('escape', () => finish())
            .on('back', () => finish());
        session = { lines, speakers, juke, onDone, controls, index: 0, shown: 0, full: '' };
        n.root.classList.add('is-open');
        showLine();
        session.raf = requestAnimationFrame(tick);
    },

    /** Close without running onDone (e.g. quitting to the menu). */
    close() { finish(true); }
};
