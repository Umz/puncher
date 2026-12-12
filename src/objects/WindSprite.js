import { ASSETS, DIM } from '../config/constants.js';
import { Counter } from '../utils/counter.js';

// Drifting wind puff. v1 used an Arcade body only for velocity; integrated manually here.
export class WindSprite extends Phaser.GameObjects.Sprite {
    constructor(scene, x, y) {
        super(scene, x, y, ASSETS.TX_WIND);
        this.setDepth(DIM.DEPTH_WIND_PARTICLE);
        this.setAlpha(0.5);
        this.counter = new Counter().setMaxCount(2500).setRepeating(true);
        this.vx = 0;
        this.vy = 0;
        scene.add.existing(this);
    }

    update(time, delta) {
        const speed = 0.07 * DIM.WIDTH;
        this.vx = -speed;
        if (this.counter.updateAndCheck(time, delta)) {
            const dir = Math.random() > 0.5 ? 1 : -1;
            this.vy = 0.15 * speed * dir;
            this.setRandomPosition(0, 0, DIM.WIDTH, 0.5 * DIM.HEIGHT);
        }
        const dt = delta / 1000;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
    }
}
