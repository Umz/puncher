// Touch / mouse-drag fight input. A horizontal drag is Left (block) or Right
// (attack); a vertical drag is Up (special) or Down (stun). While dragging, a fading trail follows the pointer. On release the
// trail is replaced by an arrow in the detected direction, which fades quickly.
import { TUNING } from '../config/constants.js';
import { Hud } from '../ui/hud.js';

const TRAIL_MS = 160;    // how long trail points stay visible
const ARROW_MS = 260;    // arrow fade-out
const IGNORE = 'button, input, a, .menu-item, .choice-item, .popup-menu, #pause-container';

let handler = null;      // (button: 1 | 2 | 3 | 4) => void, set while enabled
let pointerId = null;
let points = [];         // {x, y, t} in CSS px relative to the HUD layer
let arrow = null;        // {x1, y1, x2, y2, t}
let raf = 0;

function local(e) {
    const r = Hud.root.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() };
}

function onDown(e) {
    if (!handler || pointerId !== null || e.button > 0) return;
    if (e.target.closest(IGNORE)) return;
    pointerId = e.pointerId;
    points = [local(e)];
    arrow = null;
    loop();
}

function onMove(e) {
    if (e.pointerId !== pointerId) return;
    points.push(local(e));
}

function onUp(e) {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    const start = points[0];
    const end = local(e);
    points = [];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    let button;
    if (Math.abs(dx) >= TUNING.SWIPE_MIN_PX && Math.abs(dx) >= Math.abs(dy) * 0.8) {
        button = dx < 0 ? 1 : 2;
        const y = (start.y + end.y) / 2;
        arrow = { x1: start.x, y1: y, x2: end.x, y2: y, t: performance.now() };
    } else if (Math.abs(dy) >= TUNING.SWIPE_MIN_PX && Math.abs(dy) > Math.abs(dx) * 1.25) {
        button = dy < 0 ? 3 : 4;
        const x = (start.x + end.x) / 2;
        arrow = { x1: x, y1: start.y, x2: x, y2: end.y, t: performance.now() };
    } else {
        return;
    }
    loop();
    handler?.(button);
}

function onCancel(e) {
    if (e.pointerId === pointerId) {
        pointerId = null;
        points = [];
    }
}

function draw() {
    const canvas = Hud.trailCanvas;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const now = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const u = Hud.unit;

    // Trail: segments fade with age.
    points = points.filter((p) => now - p.t < TRAIL_MS || pointerId !== null && p === points[points.length - 1]);
    ctx.lineCap = 'round';
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const life = Math.max(0, 1 - (now - b.t) / TRAIL_MS);
        const width = Math.max(1, 4 * u * Math.max(0.25, life));
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(20, 8, 11, ${life * 0.6})`; // dark edge: readable on light clouds
        ctx.lineWidth = width + 3;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${life * 0.95})`;
        ctx.lineWidth = width;
        ctx.stroke();
    }

    // Arrow: shaft along the swipe, head at the end, fading out.
    if (arrow) {
        const life = 1 - (now - arrow.t) / ARROW_MS;
        if (life <= 0) {
            arrow = null;
        } else {
            const { x1, y1, x2, y2 } = arrow;
            const len = Math.hypot(x2 - x1, y2 - y1) || 1;
            const ux = (x2 - x1) / len;   // unit vector along the swipe
            const uy = (y2 - y1) / len;
            const head = 8 * u;
            ctx.globalAlpha = life;
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2 - ux * head * 0.6, y2 - uy * head * 0.6);
            ctx.lineWidth = 3 * u + 4;
            ctx.strokeStyle = '#14080b';
            ctx.stroke();
            ctx.lineWidth = 3 * u;
            ctx.strokeStyle = '#da9637';
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x2, y2);
            ctx.lineTo(x2 - ux * head - uy * head * 0.75, y2 - uy * head + ux * head * 0.75);
            ctx.lineTo(x2 - ux * head + uy * head * 0.75, y2 - uy * head - ux * head * 0.75);
            ctx.closePath();
            ctx.fillStyle = '#da9637';
            ctx.strokeStyle = '#14080b';
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }

    return points.length > 0 || arrow !== null || pointerId !== null;
}

function loop() {
    if (raf) return;
    const step = () => {
        raf = draw() ? requestAnimationFrame(step) : 0;
    };
    raf = requestAnimationFrame(step);
}

let attached = false;

export const Swipe = {
    /** Start reporting swipes. `fn(button)` gets 1 = Left, 2 = Right, 3 = Up, 4 = Down. */
    enable(fn) {
        handler = fn;
        if (attached) return;
        attached = true;
        window.addEventListener('pointerdown', onDown);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
    },

    disable() {
        handler = null;
        pointerId = null;
        points = [];
    }
};
