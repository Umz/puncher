// Background life for the Background scene: distant platforms drifting by,
// the occasional ship launch, bolts ("bean") firing across with the wind,
// and sparks ("shoter" 3, 4, 11, 12) rising up out of the clouds.
import { BACKDROP, DIM, SPACE_SHEETS } from '../config/constants.js';
import { DistantPlatform } from '../objects/DistantPlatform.js';
import { SpaceShip } from '../objects/SpaceShip.js';

const rand = (min, max) => min + Math.random() * (max - min);
const between = ([min, max]) => rand(min, max);

export class Backdrop {
    /** @param {Phaser.Scene} scene */
    constructor(scene) {
        this.scene = scene;
        this.platforms = new Set();
        this.ships = new Set();

        this.every(BACKDROP.PLATFORM_EVERY_MS, () => {
            if (this.platforms.size < BACKDROP.PLATFORM_MAX) {
                this.platforms.add(new DistantPlatform(scene, (p) => this.platforms.delete(p)));
            }
        }, rand(2000, 5000));
        this.every(BACKDROP.SHIP_EVERY_MS, () => this.launchShip(), between(BACKDROP.SHIP_FIRST_MS));
        this.every(BACKDROP.BEAN_EVERY_MS, () => this.fireBean());
        this.every(BACKDROP.SHOTER_EVERY_MS, () => this.riseShoter());
    }

    /** Repeat `fn` at random intervals in `[min, max]` ms (first after `first` ms). */
    every(range, fn, first = between(range)) {
        this.scene.time.delayedCall(first, () => {
            fn();
            this.every(range, fn);
        });
    }

    launchShip() {
        this.ships.add(new SpaceShip(this.scene, (s) => this.ships.delete(s)));
    }

    /** A bolt streaking across the sky in the wind's direction (right to left). */
    fireBean() {
        const y = rand(14, 190);
        const scale = rand(0.45, 0.75);
        const bolt = this.scene.add.sprite(DIM.WIDTH + 30, y, SPACE_SHEETS.BEAN[0], 2)
            .setFlipX(true) // the art points right
            .setScale(scale)
            .setAlpha(rand(0.55, 0.85))
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(DIM.DEPTH_AMBIENT)
            .play('fx-bean');
        const distance = DIM.WIDTH + 60;
        this.scene.tweens.add({
            targets: bolt,
            x: -30,
            y: y + rand(-12, 12),
            duration: (distance / between(BACKDROP.BEAN_SPEED)) * 1000,
            onComplete: () => bolt.destroy()
        });
    }

    /** A spark rising up out of the clouds and fading. */
    riseShoter() {
        const key = Phaser.Utils.Array.GetRandom(BACKDROP.SHOTER_KEYS);
        const x = rand(0, DIM.WIDTH);
        const startY = rand(210, DIM.HEIGHT + 20);
        const endY = rand(30, 150);
        const spark = this.scene.add.sprite(x, startY, key, 0)
            .setScale(rand(0.4, 0.7))
            .setAlpha(0)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(DIM.DEPTH_AMBIENT)
            .play(key);
        spark.anims.setProgress(Math.random());
        const duration = ((startY - endY) / between(BACKDROP.SHOTER_SPEED)) * 1000;
        this.scene.tweens.add({ targets: spark, y: endY, x: x + rand(-14, 14), duration, onComplete: () => spark.destroy() });
        this.scene.tweens.chain({
            targets: spark,
            tweens: [
                { alpha: rand(0.55, 0.8), duration: duration * 0.25 },
                { alpha: 0, duration: duration * 0.75, ease: 'Sine.easeIn' }
            ]
        });
    }

    update(delta) {
        for (const p of this.platforms) p.update(delta);
        for (const s of this.ships) s.update(delta);
    }
}
