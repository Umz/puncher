// The ship from the Space Shooter Pack: rises out of the far clouds and climbs
// off into space, shrinking as it goes, with its engine flame trailing below.
import { BACKDROP, DIM, SPACE_SHEETS } from '../config/constants.js';

const FLAME_OFFSET = 18; // frame px from the ship's centre down to its engines

export class SpaceShip {
    /** @param {Phaser.Scene} scene  @param {() => void} onGone */
    constructor(scene, onGone) {
        this.scene = scene;
        const x = Phaser.Math.Between(60, DIM.WIDTH - 60);
        const drift = Phaser.Math.Between(-50, 50);
        const [startScale, endScale] = BACKDROP.SHIP_SCALE;

        this.flame = scene.add.sprite(x, 0, SPACE_SHEETS.FLAME[0], 0)
            .setOrigin(0.5, 0)
            .setDepth(DIM.DEPTH_SHIP - 0.01)
            .play('bg-ship-flame');
        this.ship = scene.add.sprite(x, DIM.HEIGHT * 0.82, SPACE_SHEETS.SHIP[0], 0)
            .setDepth(DIM.DEPTH_SHIP)
            .setScale(startScale)
            .play('bg-ship');

        // Starts hidden inside the far cloud layer, accelerates up and away.
        scene.tweens.add({
            targets: this.ship,
            y: -40,
            x: x + drift,
            scale: endScale,
            duration: BACKDROP.SHIP_MS,
            ease: 'Quad.easeIn',
            onComplete: () => {
                this.ship.destroy();
                this.flame.destroy();
                onGone?.(this);
            }
        });
        this.sync();
    }

    sync() {
        if (!this.ship.active) return;
        const s = this.ship.scaleX;
        this.flame.setScale(s).setPosition(this.ship.x, this.ship.y + FLAME_OFFSET * s);
    }

    update() {
        this.sync();
    }
}
