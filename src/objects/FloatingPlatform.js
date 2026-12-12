// Everything that makes the platform feel airborne:
//  - gentle bob – platform, fighters, their shadows and rock spawn points move together
//  - underside detail – loose rock fragments and a pulsing glow as the lift source
//  - rising wind wisps – faint streaks drifting up past the platform's edges
import { ASSETS, DIM, FLOAT } from '../config/constants.js';
import { columnBottoms } from '../utils/spriteMetrics.js';

const TAU = Math.PI * 2;

export class FloatingPlatform {
    /**
     * @param {Phaser.Scene} scene
     * @param {Phaser.GameObjects.Image} platform  centred image at its rest position
     * @param {Phaser.GameObjects.Sprite[]} riders   fighters standing on it (they read `bobY`)
     */
    constructor(scene, platform, riders) {
        this.scene = scene;
        this.platform = platform;
        this.riders = riders;
        this.baseY = platform.y;
        this.clock = 0;
        this.bob = 0;          // whole pixels, applied to the platform and riders
        this.smoothBob = 0;    // unrounded, for soft effects
        this.quake = 0;        // px of violent shake left (stun stomps), decays quickly

        const tl = platform.getTopLeft();
        this.left = tl.x;
        this.top = tl.y;
        this.bottoms = columnBottoms(scene, platform.texture.key);
        this.underside = this.bottoms.map((y, x) => (y === null ? null : { x, y })).filter(Boolean);
        this.bottomY = Math.max(...this.underside.map((p) => p.y));

        this.createPalette();
        this.createGlow();
        this.createFragments();
        this.createWisps();
    }

    /** Emit-zone for rocks: a random point on the underside, moving with the bob (emitter-local). */
    get undersideZone() {
        return {
            getRandomPoint: (point) => {
                const p = Phaser.Utils.Array.GetRandom(this.underside);
                point.x = p.x;
                point.y = p.y - 1 + this.bob;
                return point;
            }
        };
    }

    // ------------------------------------------------------------ setup
    /** Darkest colours of the platform image (its rocky underside): highlight, mid, shade. */
    createPalette() {
        const src = this.platform.texture.getSourceImage();
        const canvas = document.createElement('canvas');
        canvas.width = src.width;
        canvas.height = src.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(src, 0, 0);
        const px = ctx.getImageData(0, 0, src.width, src.height).data;
        const counts = new Map();
        for (let i = 0; i < px.length; i += 4) {
            if (px[i + 3] === 0) continue;
            const c = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
            counts.set(c, (counts.get(c) ?? 0) + 1);
        }
        const lum = (c) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
        const dark = [...counts.keys()].filter((c) => counts.get(c) > 50).sort((a, b) => lum(a) - lum(b));
        // e.g. #943e33 (rim), #622f30 (body), and a darker shade of the body
        const shade = Phaser.Display.Color.IntegerToColor(dark[0] ?? 0x622f30).darken(25).color;
        this.colors = [dark[1] ?? 0x943e33, dark[0] ?? 0x622f30, shade];
    }

    createGlow() {
        this.glow = this.scene.add.image(this.platform.x, this.top + this.bottomY + 2, ASSETS.TX_BLAST)
            .setTint(FLOAT.GLOW_COLOR)
            .setScale(2.2, 0.32)
            .setDepth(DIM.DEPTH_PLATFORM_GLOW);
    }

    /** Small rock chunks drawn from the platform palette (placeholders until there's art). */
    createFragments() {
        const shapes = [
            [3, 5, 5, 4, 2],
            [2, 4, 4, 3],
            [4, 6, 6, 6, 5, 3, 1],
            [3, 4, 3]
        ];
        shapes.forEach((rows, i) => {
            const key = `${ASSETS.TX_FRAGMENT}-${i}`;
            if (!this.scene.textures.exists(key)) {
                const w = Math.max(...rows);
                const g = this.scene.add.graphics();
                rows.forEach((width, y) => {
                    const color = y === 0 ? this.colors[0] : y < rows.length - 1 ? this.colors[1] : this.colors[2];
                    g.fillStyle(color, 1).fillRect(Math.floor((w - width) / 2), y, width, 1);
                });
                g.generateTexture(key, w, rows.length);
                g.destroy();
            }
        });

        this.fragments = FLOAT.FRAGMENTS.map((f, i) => {
            const col = Phaser.Math.Clamp(Math.round(this.platform.width / 2 + f.dx), 0, this.bottoms.length - 1);
            const under = this.bottoms[col] ?? this.bottomY;
            const sprite = this.scene.add.image(this.platform.x + f.dx, 0, `${ASSETS.TX_FRAGMENT}-${f.shape}`)
                .setScale(2)
                .setDepth(DIM.DEPTH_PLATFORM_GLOW + 0.1);
            return { sprite, baseY: this.top + under + f.gap, ...f, phase: i * 1.7 };
        });
    }

    createWisps() {
        const zone = {
            getRandomPoint: (point) => {
                const side = Math.random() < 0.5 ? -1 : 1;
                const edgeX = side < 0 ? this.left : this.left + this.platform.width;
                point.x = edgeX + side * Phaser.Math.Between(-12, 16);
                point.y = this.top + this.bottomY + Phaser.Math.Between(0, 40);
                return point;
            }
        };
        this.wisps = this.scene.add.particles(0, 0, ASSETS.TX_WIND, {
            emitZone: { type: 'random', source: zone },
            speedY: { min: -75, max: -45 },
            speedX: { min: -4, max: 4 },
            scaleX: { start: 0.35, end: 0.15 },
            scaleY: { start: 1.3, end: 2.4 },
            alpha: { start: 0.55, end: 0 },
            tint: 0xcfe8ff,
            lifespan: 2000,
            frequency: FLOAT.WISP_MS
        }).setDepth(DIM.DEPTH_WISPS);
    }

    // ------------------------------------------------------------ per frame
    /** Violent shake from a stomp. */
    jolt(px) {
        this.quake = Math.max(this.quake, px);
    }

    update(delta) {
        this.clock += delta;
        const t = this.clock / 1000;
        this.smoothBob = Math.sin((t * TAU) / FLOAT.BOB_PERIOD_S) * FLOAT.BOB_PX;
        // Stun stomps rattle the platform on top of the bob.
        this.quake = Math.max(0, this.quake - delta * 0.02);
        const rattle = this.quake > 0 ? Math.sin(this.clock * 0.09) * this.quake : 0;
        this.bob = Math.round(this.smoothBob + rattle);

        this.platform.y = this.baseY + this.bob;
        for (const rider of this.riders) rider.bobY = this.bob;

        // Lift glow pulses on its own rhythm and rides with the platform.
        const pulse = 0.5 + 0.5 * Math.sin((t * TAU) / FLOAT.GLOW_PERIOD_S);
        this.glow.y = this.top + this.bottomY + 2 + this.bob;
        this.glow.setAlpha(0.55 + 0.45 * pulse);

        // Fragments follow the platform loosely, each with its own drift and sway.
        for (const f of this.fragments) {
            const own = Math.sin((t * TAU) / f.period + f.phase);
            f.sprite.y = Math.round(f.baseY + this.smoothBob * 0.6 + own * f.amp);
            f.sprite.angle = Math.sin((t * TAU) / (f.period * 1.3) + f.phase) * f.sway;
        }
    }
}
