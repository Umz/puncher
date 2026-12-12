import { ASSETS, CHARACTER_FRAMES, DIM, ENEMY_VARIANTS, TUNING } from '../config/constants.js';
import { bodyMetrics } from '../utils/spriteMetrics.js';

const SCALE = 2;
const SHADOW_FADE_LIFT = 50;   // game px above the floor where the shadow disappears

const animationKeys = (prefix) => Object.fromEntries(
    ['idle', 'run', 'jump', 'swim', 'punch', 'kick'].map((name) => [name, `${prefix}-${name}`])
);

/**
 * A fighter on the platform. Anchored on its body centre at the feet (measured
 * from the sheet), with a drop shadow. `facing`: 1 = faces right, -1 = faces left.
 * `character`: { name, texture, animationPrefix }.
 */
export class Fighter extends Phaser.GameObjects.Sprite {
    constructor(scene, x, y, character, facing = 1) {
        super(scene, x, y, character.texture, CHARACTER_FRAMES.IDLE);
        this.facing = facing;
        this.startX = x;
        this.baseY = y;
        this.defeated = false;     // knocked out, waiting to warp back in
        this.airborne = false;     // flying off after a knockout
        this.posed = false;        // holding the victory pose
        this.pendingWin = false;   // victory pose queued until the current move ends
        this.pendingImpact = null; // impact callback of a strike still travelling
        this.bobY = 0;             // vertical offset from the floating platform
        this.hopY = 0;             // jump height during a stun stomp (negative = up)
        this.stunned = false;      // reeling until the stun keys have passed
        this.setScale(SCALE).setDepth(DIM.DEPTH_FIGHTER);
        this.shadow = scene.add.image(x, y, ASSETS.TX_SHADOW).setDepth(DIM.DEPTH_SHADOW);
        this.setCharacter(character);
        scene.add.existing(this);
    }

    // ------------------------------------------------------------ setup
    setCharacter(character) {
        this.character = character;
        this.prefix = character.name;
        this.animations = animationKeys(character.animationPrefix);
        this.anims.stop();
        this.setTexture(character.texture, CHARACTER_FRAMES.IDLE);
        this.metrics = bodyMetrics(this.scene, character.texture);
        this.applyAnchor();
        return this;
    }

    setRandomSprite() {
        const variant = Phaser.Utils.Array.GetRandom(ENEMY_VARIANTS);
        return this.setCharacter({
            name: Phaser.Utils.Array.GetRandom(variant.names),
            texture: variant.texture,
            animationPrefix: variant.animationPrefix
        });
    }

    /**
     * Origin on the body centre (x) and the feet (y, unless given).
     * Phaser 4 mirrors a flipped sprite inside its frame box, not around the
     * origin, so the left-facing fighter's origin is mirrored too.
     */
    applyAnchor(originY) {
        const m = this.metrics;
        const ox = m.centerX / m.frameW;
        this.setFlipX(this.facing < 0);
        this.setOrigin(this.facing < 0 ? 1 - ox : ox, originY ?? m.footY / m.frameH);
    }

    /** Turn to face left (-1) or right (1). */
    face(dir) {
        if (dir === this.facing) return this;
        this.facing = dir;
        this.applyAnchor();
        return this;
    }

    /** Remove the fighter and its shadow (ITCN mode opponents). */
    remove() {
        if (!this.scene) return; // already removed
        this.scene.tweens.killTweensOf(this);
        this.shadow.destroy();
        this.destroy();
    }

    get halfWidth() { return this.metrics.halfWidth * SCALE; }

    /**
     * Centre of the visible body, excluding the frame's transparent padding.
     * The origin sits on the feet (bottom of the opaque body), so the centre is
     * half the body height above `y`.
     */
    get bodyCenter() {
        return {
            x: this.x,
            y: this.y - (this.metrics.bodyHeight / 2) * Math.abs(this.scaleY)
        };
    }

    /** x of the body edge that faces the opponent, at rest. */
    get frontX() { return this.startX + this.facing * this.halfWidth; }

    get idleFrame() { return this.scene.textures.getFrame(this.character.texture, CHARACTER_FRAMES.IDLE); }

    // ------------------------------------------------------------ animation
    playIdle() {
        this.posed = false;
        this.anims.play(this.animations.idle, true);
    }

    playAnimation(name) {
        const key = this.animations[name];
        if (!key) return false;
        this.anims.play(key);
        return true;
    }

    playRun() { return this.playAnimation('run'); }
    playJump() { return this.playAnimation('jump'); }
    playSwim() { return this.playAnimation('swim'); }

    playPose(name) {
        this.anims.stop();
        this.setFrame(CHARACTER_FRAMES[name.toUpperCase()]);
        return this;
    }

    // Phaser 4: setTintFill() removed; use setTint + TintModes.FILL. clearTint() resets mode.
    flash(color, ms) {
        this.clearTint();
        this.setTint(color).setTintMode(Phaser.TintModes.FILL);
        this.scene.time.addEvent({ delay: ms, callback: () => this.clearTint() });
    }

    /** Stop any move in progress; a strike that hasn't landed yet lands now. */
    stopMotion() {
        this.scene.tweens.killTweensOf(this);
        this.wobble = null;
        this.angle = 0;
        this.x = this.startX;
        this.hopY = 0;
        if (this.pendingImpact) {
            const impact = this.pendingImpact;
            this.pendingImpact = null;
            impact();
        }
    }

    settle() {
        if (this.defeated || this.posed) return;
        if (this.pendingWin) this.showWin();
        else if (this.stunned) this.reel();
        else this.playIdle();
    }

    // ------------------------------------------------------------ stun
    /** Dazed after a stun stomp: hit pose, swaying on the spot, until cleared. */
    setStunned(on) {
        if (!on && !this.stunned) return;
        this.stunned = on;
        if (on) {
            if (!this.scene.tweens.isTweening(this)) this.reel();
        } else {
            this.wobble?.remove();
            this.wobble = null;
            this.angle = 0;
            if (!this.scene.tweens.isTweening(this)) this.settle();
        }
    }

    reel() {
        this.playPose('hit');
        if (this.wobble?.isPlaying()) return;
        this.angle = -6 * this.facing;
        this.wobble = this.scene.tweens.add({
            targets: this, angle: 6 * this.facing, duration: 260, ease: 'Sine.easeInOut', yoyo: true, repeat: -1
        });
    }

    /**
     * Stun attack: jump up and down on the spot. `onLand(i)` runs as each hop
     * hits the platform; `onDone` after the last one.
     */
    stomp({ hops, height, ms, onLand, onDone }) {
        this.stopMotion();
        const hop = (i) => {
            this.playPose('jump');
            this.scene.tweens.chain({
                targets: this,
                tweens: [
                    { hopY: -height, duration: ms * 0.45, ease: 'Quad.easeOut' },
                    { hopY: 0, duration: ms * 0.4, ease: 'Quad.easeIn' },
                    {
                        hopY: 0, duration: ms * 0.15,
                        onStart: () => { this.playPose('duck'); onLand?.(i); },
                        onComplete: () => (i + 1 < hops ? hop(i + 1) : (this.settle(), onDone?.()))
                    }
                ]
            });
        };
        hop(0);
    }

    // ------------------------------------------------------------ special
    /** Wind up: crouch and lean back, ready to dive. */
    chargeUp(ms) {
        this.stopMotion();
        this.playPose('duck');
        this.scene.tweens.add({ targets: this, x: this.startX - this.facing * 8, duration: ms, ease: 'Sine.easeOut' });
    }

    /**
     * Head-first dive (first swim frame) across the platform into the target.
     * `onImpact` at contact, `onDone` once back on its spot.
     */
    headDive(target, ms, { onImpact, onDone }) {
        const m = this.metrics;
        this.playPose('dive');
        this.hopY = Math.min(0, m.diveLift * SCALE) - 4;
        const contactX = target.frontX - this.facing * m.diveReach * SCALE;
        this.scene.tweens.chain({
            targets: this,
            tweens: [
                { x: contactX, duration: ms, ease: 'Quad.easeIn', onComplete: () => onImpact?.() },
                // Bounce back off the target to the starting spot.
                {
                    x: this.startX, hopY: -24, duration: 220, ease: 'Quad.easeOut',
                    onStart: () => this.playPose('jump')
                },
                {
                    hopY: 0, duration: 140, ease: 'Quad.easeIn',
                    onComplete: () => { this.settle(); onDone?.(); }
                }
            ]
        });
    }

    // ------------------------------------------------------------ combat
    /**
     * Lunge so the punch/kick's leading edge meets the target's body, hold,
     * then step back. `onImpact` runs at the moment of contact.
     */
    strike(target, onImpact) {
        if (this.defeated) {
            onImpact?.();
            return;
        }
        this.stopMotion();
        const kick = Math.random() < TUNING.KICK_CHANCE;
        const key = kick ? this.animations.kick : this.animations.punch;
        const reach = (kick ? this.metrics.kickReach : this.metrics.punchReach) * SCALE;
        const contactX = target.frontX - this.facing * reach;

        // Time the animation so its reach frame shows on contact.
        const frames = this.scene.anims.get(key).frames.length;
        this.anims.play({ key, frameRate: ((frames - 1) * 1000) / TUNING.STRIKE_OUT_MS });

        this.pendingImpact = onImpact ?? null;
        this.scene.tweens.chain({
            targets: this,
            tweens: [
                {
                    x: contactX,
                    duration: TUNING.STRIKE_OUT_MS,
                    ease: 'Quad.easeIn',
                    onComplete: () => {
                        const impact = this.pendingImpact;
                        this.pendingImpact = null;
                        impact?.();
                    }
                },
                {
                    x: this.startX,
                    delay: TUNING.STRIKE_HOLD_MS,
                    duration: TUNING.STRIKE_BACK_MS,
                    ease: 'Quad.easeOut',
                    onComplete: () => this.settle()
                }
            ]
        });
    }

    /** Take a blow at the moment of impact: duck (blocked) or reel (hit), pushed back. */
    react(blocked) {
        if (this.defeated) return;
        this.stopMotion();
        this.playPose(blocked ? 'duck' : 'hit');
        if (!blocked) this.flash(TUNING.FLASH_COLOR, TUNING.FLASH_MS);
        const push = -this.facing * (blocked ? TUNING.RECOIL_BLOCK_PX : TUNING.RECOIL_HIT_PX);
        this.scene.tweens.chain({
            targets: this,
            tweens: [
                { x: this.startX + push, duration: 60, ease: 'Quad.easeOut' },
                { x: this.startX, duration: 120, ease: 'Quad.easeInOut', onComplete: () => this.settle() }
            ]
        });
    }

    /** Hold the victory pose (after the current move) until endCelebration(). */
    celebrate() {
        this.pendingWin = true;
        if (!this.scene.tweens.isTweening(this)) this.showWin();
    }

    showWin() {
        this.pendingWin = false;
        this.posed = true;
        this.x = this.startX;
        this.playPose('win');
    }

    /** @returns {boolean} true if the fighter was celebrating */
    endCelebration() {
        if (!this.posed && !this.pendingWin) return false;
        this.pendingWin = false;
        this.playIdle();
        return true;
    }

    /**
     * Smash-style knockout: brief hitstop, then launch up and away from the
     * opponent, spinning, until off-screen.
     * @param {{onLaunch?: Function, onExit?: (x: number, y: number, dir: number) => void}} hooks
     */
    blastOff({ onLaunch, onExit } = {}) {
        this.stopMotion();
        this.defeated = true;
        this.posed = false;
        this.pendingWin = false;
        this.playPose('hit');
        this.flash(0xffffff, TUNING.BLAST_HITSTOP_MS);
        const dir = -this.facing; // launched backwards

        this.scene.time.delayedCall(TUNING.BLAST_HITSTOP_MS, () => {
            if (!this.defeated) return; // warped back in already

            // Spin around the middle of the body rather than the feet.
            const m = this.metrics;
            const midY = (m.footY - m.bodyHeight / 2) / m.frameH;
            this.y -= (m.footY / m.frameH - midY) * m.frameH * SCALE;
            this.applyAnchor(midY);
            this.setFrame(CHARACTER_FRAMES.KO);

            const exitX = dir > 0 ? DIM.WIDTH + 40 : -40;
            const exitY = this.y - DIM.HEIGHT * 0.3; // shallow arc: leaves through the side
            this.airborne = true;
            onLaunch?.(this);
            this.scene.tweens.add({ targets: this, x: exitX, duration: TUNING.BLAST_MS, ease: 'Quad.easeIn' });
            this.scene.tweens.add({
                targets: this,
                y: exitY,
                angle: dir * 900,
                duration: TUNING.BLAST_MS,
                ease: 'Sine.easeOut',
                onComplete: () => {
                    this.setAlpha(0);
                    onExit?.(dir > 0 ? DIM.WIDTH : 0, Phaser.Math.Clamp(exitY, 24, DIM.HEIGHT - 24), dir);
                }
            });
        });
    }

    /** Back on the platform at rest (used before warping in). */
    resetBody() {
        this.scene.tweens.killTweensOf(this);
        this.pendingImpact = null;
        this.defeated = false;
        this.airborne = false;
        this.hopY = 0;
        this.stunned = false;
        this.posed = false;
        this.pendingWin = false;
        this.angle = 0;
        this.clearTint();
        this.applyAnchor();
        this.setPosition(this.startX, this.baseY);
        this.setScale(SCALE);
        this.setAlpha(1);
        return this;
    }

    // ------------------------------------------------------------ shadow
    preUpdate(time, delta) {
        super.preUpdate(time, delta);
        const floorY = this.baseY + this.bobY;
        if (!this.airborne) this.y = floorY + this.hopY; // ride the platform's bob
        const lift = this.airborne ? SHADOW_FADE_LIFT : -this.hopY;
        const k = Phaser.Math.Clamp(1 - lift / SHADOW_FADE_LIFT, 0, 1);
        this.shadow.setPosition(this.x, floorY);
        this.shadow.setScale((0.6 + 0.4 * k) * Math.abs(this.scaleX) / SCALE, 1);
        this.shadow.setAlpha(this.alpha * k * (this.visible ? 1 : 0));
    }

    destroy(fromScene) {
        this.shadow?.destroy();
        super.destroy(fromScene);
    }
}
