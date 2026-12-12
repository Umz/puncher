// Tiny pixel-art textures drawn in code (replaces the old allsheet.png atlas).
// Each texture is a list of rows; each character is a palette key, '.' is clear.

const PALETTE = {
    o: '#ffa500', // spark orange
    y: '#fff83e', // spark core
    h: '#aa482b', // platform highlight
    t: '#da9637', // theme orange
    p: '#763020', // platform
    s: '#4e1f17', // platform shade
    c: '#cb7233', // warm mid
    k: '#14080b'  // outline
};

export const PIXEL_TEXTURES = {
    // Hit spark: small orange plus with a yellow core (hits, KO trail and burst).
    spark: [
        '.o.',
        'oyo',
        '.o.'
    ],
    // Dust drifting across the sky.
    dust: [
        'hhh.',
        'httk'
    ],
    // Rock crumbling off the platform's underside.
    rock: [
        '..ssssk',
        '.shtttk',
        'khptchk',
        'kppsssk'
    ]
};

/** Draw `rows` into a new canvas texture called `key` (1 texel per pixel). */
export function addPixelTexture(scene, key, rows) {
    if (scene.textures.exists(key)) return;
    const w = Math.max(...rows.map((r) => r.length));
    const tex = scene.textures.createCanvas(key, w, rows.length);
    const ctx = tex.getContext();
    rows.forEach((row, y) => {
        [...row].forEach((ch, x) => {
            if (!PALETTE[ch]) return;
            ctx.fillStyle = PALETTE[ch];
            ctx.fillRect(x, y, 1, 1);
        });
    });
    tex.refresh();
}
