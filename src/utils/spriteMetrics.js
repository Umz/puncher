// Measures character sprite sheets from their pixels so positioning and
// contact use the art itself, not hand-tuned offsets. Cached per texture.
import { CHARACTER_FRAMES } from '../config/constants.js';

const cache = new Map();
let scratch = null;

function opaqueBounds(frame) {
    const { cutX, cutY, cutWidth: w, cutHeight: h } = frame;
    scratch ??= document.createElement('canvas');
    scratch.width = w;
    scratch.height = h;
    const ctx = scratch.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(frame.source.image, cutX, cutY, w, h, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    let left = w, right = -1, top = h, bottom = -1;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (px[(y * w + x) * 4 + 3] === 0) continue;
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
        }
    }
    if (right < 0) return { left: 0, right: w - 1, top: 0, bottom: h - 1 };
    return { left, right, top, bottom };
}

/**
 * Body metrics for a character sheet, in frame pixels (unscaled, facing right).
 *  centerX  – horizontal centre of the idle body
 *  footY    – row just below the feet
 *  halfWidth – half the idle body width
 *  punchReach / kickReach – how far the striking frame extends past centerX
 */
/** Lowest opaque row of each column of a texture frame (null where the column is empty). */
export function columnBottoms(scene, textureKey, frameName) {
    const frame = scene.textures.getFrame(textureKey, frameName);
    const { cutX, cutY, cutWidth: w, cutHeight: h } = frame;
    scratch ??= document.createElement('canvas');
    scratch.width = w;
    scratch.height = h;
    const ctx = scratch.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(frame.source.image, cutX, cutY, w, h, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const bottoms = [];
    for (let x = 0; x < w; x++) {
        let bottom = null;
        for (let y = h - 1; y >= 0; y--) {
            if (px[(y * w + x) * 4 + 3] > 0) { bottom = y; break; }
        }
        bottoms.push(bottom);
    }
    return bottoms;
}

export function bodyMetrics(scene, textureKey) {
    if (cache.has(textureKey)) return cache.get(textureKey);
    const frame = (i) => scene.textures.getFrame(textureKey, i);
    const idle = opaqueBounds(frame(CHARACTER_FRAMES.IDLE));
    const punch = opaqueBounds(frame(CHARACTER_FRAMES.PUNCH_REACH));
    const kick = opaqueBounds(frame(CHARACTER_FRAMES.KICK_REACH));
    const dive = opaqueBounds(frame(CHARACTER_FRAMES.DIVE));
    const f = frame(CHARACTER_FRAMES.IDLE);
    const centerX = (idle.left + idle.right + 1) / 2;
    const m = {
        frameW: f.cutWidth,
        frameH: f.cutHeight,
        centerX,
        footY: idle.bottom + 1,
        bodyHeight: idle.bottom + 1 - idle.top,
        halfWidth: (idle.right + 1 - idle.left) / 2,
        punchReach: punch.right + 1 - centerX,
        kickReach: kick.right + 1 - centerX,
        diveReach: dive.right + 1 - centerX,     // head of the dive frame past centerX
        diveLift: idle.bottom - dive.bottom       // rows to raise the dive frame off the floor (negative = up)
    };
    cache.set(textureKey, m);
    return m;
}
