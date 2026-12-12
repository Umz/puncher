import { ASSETS, CLOUD_LAYERS, DIM, SCENES, SKY } from '../config/constants.js';
import { EMITTERS, makeEmitter } from '../graphics/particles.js';
import { WindSprite } from '../objects/WindSprite.js';
import { addHorizontalCloudStrip } from '../graphics/clouds.js';
import { Backdrop } from '../graphics/Backdrop.js';

const DEPTH_SKY = -10;
const DEPTH_STARS = -9;

export class BackgroundScene extends Phaser.Scene {
    constructor() {
        super(SCENES.BACKGROUND);
    }

    create() {
        const cx = DIM.WIDTH / 2;
        const cy = DIM.HEIGHT / 2;

        this.createSky();
        this.createStars();

        const wind = makeEmitter(this, EMITTERS.WIND());
        const dust = makeEmitter(this, EMITTERS.DUST());
        dust.start();

        // Layer 6 keeps the atlas cloud's original glow and silver rim.
        const cloud6 = CLOUD_LAYERS.find((layer) => layer.glow);
        this.cloudSpeed = cloud6.speed;
        this.clouds = addHorizontalCloudStrip(this, this.cloudGlowTexture(), cloud6.depth);
        this.parallaxClouds = CLOUD_LAYERS
            .filter((layer) => layer.scene === 'background' && !layer.glow)
            .map((layer) => ({
                speed: layer.speed,
                sprite: addHorizontalCloudStrip(this, layer.texture, layer.depth)
            }));

        this.windSprite = new WindSprite(this, cx, cy);
        wind.startFollow(this.windSprite);
        wind.start();

        // Distant platforms, the ship launch, bolts and rising sparks.
        this.backdrop = new Backdrop(this);
    }

    update(time, delta) {
        this.clouds.tilePositionX += 0.001 * delta * this.cloudSpeed;
        for (const layer of this.parallaxClouds) {
            layer.sprite.tilePositionX += 0.001 * delta * layer.speed;
        }
        this.windSprite.update(time, delta);
        this.backdrop.update(delta);
    }

    // ------------------------------------------------------------ sky
    /** 1 px wide vertical gradient, stretched across the screen. */
    createSky() {
        if (!this.textures.exists(ASSETS.TX_SKY)) {
            const tex = this.textures.createCanvas(ASSETS.TX_SKY, 1, DIM.HEIGHT);
            const ctx = tex.getContext();
            const g = ctx.createLinearGradient(0, 0, 0, DIM.HEIGHT);
            for (const [stop, color] of SKY.STOPS) g.addColorStop(stop, color);
            g.addColorStop(1, SKY.STOPS[SKY.STOPS.length - 1][1]);
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 1, DIM.HEIGHT);
            tex.refresh();
        }
        this.add.image(0, 0, ASSETS.TX_SKY)
            .setOrigin(0, 0)
            .setDisplaySize(DIM.WIDTH, DIM.HEIGHT)
            .setDepth(DEPTH_SKY);
    }

    /** Star clusters in both top corners, densest at the corner. Some twinkle. */
    createStars() {
        if (!this.textures.exists(ASSETS.TX_STAR)) {
            const g = this.add.graphics();
            g.fillStyle(0xffffff, 1).fillRect(0, 0, 1, 1);
            g.generateTexture(ASSETS.TX_STAR, 1, 1);
            g.clear();
            // 4-point sparkle, 5x5: bright centre, dimmer arms.
            g.fillStyle(0xffffff, 1).fillRect(2, 2, 1, 1);
            g.fillStyle(0xffffff, 0.75).fillRect(2, 1, 1, 1).fillRect(2, 3, 1, 1).fillRect(1, 2, 1, 1).fillRect(3, 2, 1, 1);
            g.fillStyle(0xffffff, 0.35).fillRect(2, 0, 1, 1).fillRect(2, 4, 1, 1).fillRect(0, 2, 1, 1).fillRect(4, 2, 1, 1);
            g.generateTexture(ASSETS.TX_SPARKLE, 5, 5);
            g.destroy();
        }

        // Seeded so the sky looks the same every visit.
        const rnd = new Phaser.Math.RandomDataGenerator(['platform-punch-off-stars']);
        const tints = [0xffffff, 0xffffff, 0xfff4d6, 0xd6e8ff];
        for (const side of [-1, 1]) {
            const cornerX = side < 0 ? 0 : DIM.WIDTH;
            for (let i = 0; i < SKY.STARS_PER_CORNER; i++) {
                // Distance biased towards the corner; angle spread over the quarter circle.
                const r = Math.pow(rnd.frac(), 1.7) * SKY.STAR_CLUSTER_RADIUS;
                const a = rnd.realInRange(0, Math.PI / 2);
                const x = Math.round(cornerX - side * Math.cos(a) * r);
                const y = Math.round(Math.sin(a) * r * 0.75);
                const sparkle = rnd.frac() < SKY.SPARKLE_SHARE * (1 - r / SKY.STAR_CLUSTER_RADIUS) * 2;
                const star = this.add.image(x, y, sparkle ? ASSETS.TX_SPARKLE : ASSETS.TX_STAR)
                    .setDepth(DEPTH_STARS)
                    .setTint(rnd.pick(tints))
                    .setAlpha(rnd.realInRange(0.45, 1) * (1 - 0.5 * r / SKY.STAR_CLUSTER_RADIUS));
                if (sparkle || rnd.frac() < 0.25) {
                    this.tweens.add({
                        targets: star,
                        alpha: star.alpha * 0.25,
                        duration: rnd.between(700, 2200),
                        delay: rnd.between(0, 2000),
                        yoyo: true,
                        repeat: -1,
                        ease: 'Sine.easeInOut'
                    });
                }
            }
        }
    }

    // ------------------------------------------------------------ clouds
    /**
     * Copy of the cloud strip with a soft white glow around it and a crisp
     * bright rim on every upward-facing edge, so the clouds stand out from the
     * sky. The glow is drawn with neighbouring copies so the strip still tiles.
     */
    cloudGlowTexture() {
        const key = ASSETS.TX_CLOUDS_GLOW;
        if (this.textures.exists(key)) return key;

        const src = this.textures.get(ASSETS.BG_CLOUD_6).getSourceImage();
        const { width: w, height: h } = src;
        const pad = DIM.CLOUD_GLOW_PAD;

        const tex = this.textures.createCanvas(key, w, h + pad);
        const ctx = tex.getContext();
        ctx.imageSmoothingEnabled = false;

        // 1. Soft glow (canvas shadow), then the clouds on top.
        ctx.save();
        ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
        ctx.shadowBlur = 10;
        for (const dx of [-w, 0, w]) ctx.drawImage(src, 0, 0, w, h, dx, pad, w, h);
        ctx.restore();
        ctx.drawImage(src, 0, 0, w, h, 0, pad, w, h);

        // 2. Rim: brighten each cloud pixel that has sky directly above it.
        //    Tested against the original strip (the glow pass filled the gaps).
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = w;
        srcCanvas.height = h;
        const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
        sctx.drawImage(src, 0, 0, w, h, 0, 0, w, h);
        const srcA = sctx.getImageData(0, 0, w, h).data;
        const solid = (x, y) => y >= 0 && y < h && srcA[(y * w + x) * 4 + 3] > 0;

        for (let x = 0; x < w; x++) {
            for (let y = 0; y < h; y++) {
                if (!solid(x, y) || solid(x, y - 1)) continue;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(x, y + pad, 1, 1);
                if (solid(x, y + 1)) {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
                    ctx.fillRect(x, y + pad + 1, 1, 1);
                }
            }
        }
        tex.refresh();
        return key;
    }
}
