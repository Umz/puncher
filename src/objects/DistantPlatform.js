// A small platform drifting by in the distance (Background scene). It may carry
// nobody, one fighter standing idle, or two fighters trading blows.
import { ASSETS, BACKDROP, CHARACTER_FRAMES, DIM, ENEMY_VARIANTS } from '../config/constants.js';
import { bodyMetrics } from '../utils/spriteMetrics.js';

const rand = (min, max) => min + Math.random() * (max - min);
const between = ([min, max]) => rand(min, max);
const lerp = ([a, b], t) => a + (b - a) * t;
/** Blend two 0xRRGGBB colours channel by channel. */
const lerpColor = ([a, b], t) => [16, 8, 0].reduce(
    (c, sh) => c | (Math.round(lerp([(a >> sh) & 255, (b >> sh) & 255], t)) << sh), 0);

function pickOccupancy() {
    const r = Math.random();
    const { none, single } = BACKDROP.OCCUPANTS;
    if (r < none) return 0;
    if (r < none + single) return 1;
    return 2;
}

export class DistantPlatform {
    /** @param {Phaser.Scene} scene  @param {() => void} onGone */
    constructor(scene, onGone) {
        this.scene = scene;
        this.onGone = onGone;
        this.timers = [];
        this.bobPhase = rand(0, Math.PI * 2);
        this.bobPeriod = rand(3, 5);
        // Nearness drives everything: bigger platforms are closer, in front, faster and clearer.
        const near = Math.random();
        this.near = near;
        this.scale = lerp(BACKDROP.PLATFORM_SCALE, near);
        this.baseY = between(BACKDROP.PLATFORM_Y);
        this.tint = lerpColor(BACKDROP.PLATFORM_TINT, near);

        const s = this.scale;
        const tex = scene.textures.get(ASSETS.FG_PLATFORM).getSourceImage();
        const halfW = (tex.width * s) / 2;
        // Clouds drift left across the screen, so distant platforms do too.
        const startX = DIM.WIDTH + halfW + 4;
        const endX = -halfW - 4;

        this.root = scene.add.container(startX, this.baseY)
            .setDepth(lerp(BACKDROP.PLATFORM_DEPTH, near));
        this.root.add(scene.add.image(0, 0, ASSETS.FG_PLATFORM).setScale(s).setTint(this.tint));

        // Fighters stand on the centre of the top surface.
        const surfaceY = (-tex.height / 2 + DIM.PLATFORM_SURFACE_Y) * s;
        const count = pickOccupancy();
        this.fighters = [];
        if (count === 1) {
            this.fighters.push(this.addFighter(0, surfaceY, Math.random() < 0.5 ? 1 : -1));
        } else if (count === 2) {
            // FIGHTER_SPACING is in screen px at the game's x2 scale.
            const half = (DIM.FIGHTER_SPACING / 4) * s;
            this.fighters.push(this.addFighter(-half, surfaceY, 1), this.addFighter(half, surfaceY, -1));
            this.scheduleExchange();
        }

        const distance = Math.abs(endX - startX);
        this.tween = scene.tweens.add({
            targets: this.root,
            x: endX,
            duration: (distance / lerp(BACKDROP.PLATFORM_SPEED, near)) * 1000,
            onComplete: () => this.destroy()
        });
    }

    addFighter(x, y, facing) {
        const variant = Phaser.Utils.Array.GetRandom(ENEMY_VARIANTS);
        const m = bodyMetrics(this.scene, variant.texture);
        const ox = m.centerX / m.frameW;
        const sprite = this.scene.add.sprite(x, y, variant.texture, CHARACTER_FRAMES.IDLE)
            .setScale(this.scale) // same fighter:platform ratio as the main stage
            .setTint(this.tint)
            .setFlipX(facing < 0)
            .setOrigin(facing < 0 ? 1 - ox : ox, m.footY / m.frameH);
        sprite.homeX = x;
        sprite.facing = facing;
        sprite.prefix = variant.animationPrefix;
        sprite.anims.play(`${sprite.prefix}-idle`);
        sprite.anims.setProgress(Math.random());
        this.root.add(sprite);
        return sprite;
    }

    /** Two occupants trade punches and kicks; the other ducks or reels. */
    scheduleExchange() {
        this.later(between(BACKDROP.BATTLE_EVERY_MS), () => {
            const [a, b] = Phaser.Utils.Array.Shuffle([...this.fighters]);
            const kick = Math.random() < 0.3;
            a.anims.play({ key: `${a.prefix}-${kick ? 'kick' : 'punch'}`, frameRate: kick ? 12 : 18 });
            a.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => a.anims.play(`${a.prefix}-idle`));
            this.scene.tweens.add({ targets: a, x: a.homeX + a.facing * 2 * this.scale, duration: 90, yoyo: true });
            this.later(110, () => {
                b.anims.stop();
                b.setFrame(Math.random() < 0.5 ? CHARACTER_FRAMES.HIT : CHARACTER_FRAMES.DUCK);
                this.later(260, () => b.anims.play(`${b.prefix}-idle`));
            });
            this.scheduleExchange();
        });
    }

    later(ms, fn) {
        this.timers.push(this.scene.time.delayedCall(ms, fn));
    }

    update(delta) {
        this.bobPhase += (delta / 1000) * ((Math.PI * 2) / this.bobPeriod);
        this.root.y = Math.round(this.baseY + Math.sin(this.bobPhase) * 2);
    }

    destroy() {
        for (const t of this.timers) t.remove(false);
        this.timers.length = 0;
        this.scene.tweens.killTweensOf(this.root);
        for (const f of this.fighters) this.scene.tweens.killTweensOf(f);
        this.root.destroy();
        this.onGone?.(this);
    }
}
