// Fairy spectators. They fly in from off-screen (left and right), each settles
// on its own spot around the platform (behind or in front of it) and hovers
// there watching the fight: drifting to nearby points, bobbing, and blinking.
// The crowd grows by FAIRY.PER_ROUND each round, up to FAIRY.MAX.
// Movement uses tweens and scene timers, so it stops when the game pauses.
import { ASSETS, DIM, FAIRY } from '../config/constants.js';

const rand = (min, max) => min + Math.random() * (max - min);
const between = ([min, max]) => rand(min, max);

class Fairy extends Phaser.GameObjects.Sprite {
    /**
     * @param {Phaser.Scene} scene
     * @param {{x: number, y: number, front: boolean}} spot  where it hovers
     * @param {number} watchX  x it faces while idle (the fight)
     */
    constructor(scene, spot, watchX) {
        const side = spot.x < watchX ? -1 : 1;
        const startX = side < 0 ? -FAIRY.FRAME : DIM.WIDTH + FAIRY.FRAME;
        super(scene, startX, spot.y, ASSETS.FAIRY, 0);
        this.spot = spot;
        this.watchX = watchX;
        this.pos = { x: startX, y: spot.y + rand(-30, 30) };
        this.bobPhase = rand(0, Math.PI * 2);
        this.bobSpeed = rand(1.6, 2.6);
        this.moving = false;
        this.leaving = false;
        this.timers = [];

        this.setDepth(spot.front ? DIM.DEPTH_FAIRY_FRONT : DIM.DEPTH_FAIRY_BACK);
        this.setScale(spot.front ? FAIRY.FRONT_SCALE : FAIRY.BACK_SCALE);
        if (!spot.front) this.setTint(FAIRY.BACK_TINT); // a little hazier behind the platform
        this.on(Phaser.Animations.Events.ANIMATION_COMPLETE, (anim) => {
            if (anim.key === 'fairy-blink' && !this.moving) this.play('fairy-idle');
        });
        scene.add.existing(this);
    }

    /** Fly in from off-screen to its spot, after `delay` ms. */
    enter(delay) {
        this.flyTo(this.spot.x, this.spot.y, between(FAIRY.ENTER_MS), delay, () => {
            this.scheduleWander();
            this.scheduleBlink();
        });
    }

    /** Fly off the nearest screen edge, then remove. */
    leave() {
        this.leaving = true;
        this.clearTimers();
        const exitX = this.pos.x < DIM.WIDTH / 2 ? -FAIRY.FRAME * 2 : DIM.WIDTH + FAIRY.FRAME * 2;
        this.flyTo(exitX, this.pos.y + rand(-40, 10), between(FAIRY.ENTER_MS) * 0.7, rand(0, 400), () => this.destroy());
    }

    flyTo(x, y, duration, delay, onDone) {
        this.scene.tweens.killTweensOf(this.pos);
        this.scene.tweens.add({
            targets: this.pos,
            x,
            y,
            duration,
            delay,
            ease: 'Sine.easeInOut',
            onStart: () => {
                this.moving = true;
                this.setFlipX(x < this.pos.x);
                this.play('fairy-move', true);
            },
            onComplete: () => {
                this.moving = false;
                if (!this.leaving) this.watch();
                onDone?.();
            }
        });
    }

    /** Idle, facing the fight. The sheet faces right. */
    watch() {
        this.setFlipX(this.pos.x > this.watchX);
        this.play('fairy-idle', true);
    }

    scheduleWander() {
        this.later(between(FAIRY.WANDER_EVERY_MS), () => {
            const a = rand(0, Math.PI * 2);
            const r = rand(FAIRY.WANDER_RADIUS * 0.3, FAIRY.WANDER_RADIUS);
            const x = this.spot.x + Math.cos(a) * r;
            const y = Math.min(this.spot.y + Math.sin(a) * r * 0.6, FAIRY.MAX_Y);
            const dist = Math.hypot(x - this.pos.x, y - this.pos.y);
            this.flyTo(x, y, Math.max(700, dist * 45), 0, () => this.scheduleWander());
        });
    }

    scheduleBlink() {
        this.later(between(FAIRY.BLINK_EVERY_MS), () => {
            if (!this.moving) this.play('fairy-blink');
            this.scheduleBlink();
        });
    }

    later(ms, fn) {
        if (this.leaving) return;
        this.timers.push(this.scene.time.delayedCall(ms, fn));
    }

    clearTimers() {
        for (const t of this.timers) t.remove(false);
        this.timers.length = 0;
    }

    tick(delta) {
        this.bobPhase += (delta / 1000) * this.bobSpeed;
        this.x = Math.round(this.pos.x);
        this.y = Math.round(this.pos.y + Math.sin(this.bobPhase) * FAIRY.BOB_PX);
    }

    destroy(fromScene) {
        this.clearTimers?.();
        this.scene?.tweens.killTweensOf(this.pos);
        super.destroy(fromScene);
    }
}

export class FairyCrowd {
    /**
     * @param {Phaser.Scene} scene
     * @param {number} centerX  platform centre (what they watch)
     * @param {number} centerY
     */
    constructor(scene, centerX, centerY) {
        this.scene = scene;
        this.cx = centerX;
        this.cy = centerY;
        this.fairies = [];
    }

    get count() { return this.fairies.length; }

    /** Fairies for a round number: PER_ROUND per round, capped at MAX. */
    static forRound(round) {
        return Math.min(FAIRY.PER_ROUND * Math.max(0, round), FAIRY.MAX);
    }

    /** Grow or shrink the crowd to `n`. New fairies arrive alternately from left and right. */
    setCount(n) {
        const target = Phaser.Math.Clamp(n, 0, FAIRY.MAX);
        while (this.fairies.length > target) this.fairies.pop().leave();
        let added = 0;
        while (this.fairies.length < target) {
            const index = this.fairies.length;
            const spot = this.pickSpot(index);
            const fairy = new Fairy(this.scene, spot, this.cx);
            fairy.enter(added * FAIRY.ENTER_STAGGER_MS);
            this.fairies.push(fairy);
            added++;
        }
    }

    /**
     * A free spot around the platform. Alternates sides (left/right) and layers
     * (behind/in front), and keeps clear of other fairies.
     */
    pickSpot(index) {
        const side = index % 2 === 0 ? -1 : 1;
        const front = Math.floor(index / 2) % 2 === 1;
        let best = null;
        let bestGap = -1;
        for (let i = 0; i < 24; i++) {
            const x = this.cx + side * between(FAIRY.RING_X);
            const y = Math.min(this.cy + between(front ? FAIRY.FRONT_Y : FAIRY.BACK_Y), FAIRY.MAX_Y);
            const gap = Math.min(Infinity, ...this.fairies.map((f) => Math.hypot(f.spot.x - x, f.spot.y - y)));
            if (gap > bestGap) {
                best = { x, y, front };
                bestGap = gap;
            }
            if (gap > 40) break;
        }
        return best;
    }

    update(delta) {
        for (const f of this.fairies) f.tick(delta);
    }
}
