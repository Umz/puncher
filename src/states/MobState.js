import { BaseState } from './BaseState.js';
import { ASSETS, DIM, ITCN_ENEMY_VARIANTS, MOB, SOUNDS, TEXT, TUNING } from '../config/constants.js';
import Save from '../config/gamesave.v2.js';
import { Settings } from '../data/settings.js';
import { Hud } from '../ui/hud.js';
import { Swipe } from '../input/swipe.js';
import { Fighter } from '../objects/Fighter.js';

const LEFT = 1;
const RIGHT = 2;
const UP = 3;
const DOWN = 4;
const SIDES = [-1, 1];

const between = ([min, max]) => min + Math.random() * (max - min);

/**
 * ITCN mode (GDD §23): the player (Dike or Nwaanyi) holds the centre of the
 * platform while opponents jump in from both sides and queue up.
 * One opponent at a time closes in to strike; press its direction before it
 * arrives. Any opponent is cleared in one hit, except Alt's tough ones (two).
 *
 *  - Normal: a marker shows the next attacker; more time to react.
 *  - Alt:    no marker. The front opponents stand at different distances and
 *            the closest strikes next. Some take 2 hits: the first is either
 *            blocked or knocks them to the back of their queue.
 *  - Up (full bar):   super attack, clears every opponent on the facing side.
 *  - Down (full bar): stuns every opponent for 3 s; free hits on either side.
 */
export class MobState extends BaseState {
    constructor(scene) {
        super(scene);
        this.queues = { [-1]: [], [1]: [] };
        this.attacker = null;
        this.busy = false;        // super / stun cinematic: nothing moves on
        this.stunned = false;
        this.marker = null;
        this.clearWave();
    }

    get variant() { return this.scene.itcnVariant ?? 'normal'; }
    get rules() { return MOB[this.variant]; }
    get centerX() { return this.scene.p1.startX; }
    get remaining() { return this.total - this.cleared; }

    // Interface shared with FightState (GameScene calls these).
    resetCountToDefault() {}
    increaseDifficulty() {}

    /** Remove every opponent and start the count again (new run or retry). */
    clearWave() {
        const riders = this.scene.floater?.riders;
        for (const side of SIDES) {
            for (const e of this.queues[side]) {
                e.gone = true;
                const r = riders?.indexOf(e) ?? -1;
                if (r >= 0) riders.splice(r, 1);
                e.remove();
            }
            this.queues[side] = [];
        }
        this.total = MOB.TOTAL[Settings.difficulty];
        this.spawned = 0;
        this.cleared = 0;
        this.attacker = null;
        this.stunned = false;
        this.streak = 0;
        this.marker?.setVisible(false);
    }

    init() {
        const scene = this.scene;
        this.controls
            .on('left', () => this.buttonPress(LEFT))
            .on('right', () => this.buttonPress(RIGHT))
            .on('up', () => this.buttonPress(UP))
            .on('down', () => this.buttonPress(DOWN));
        Swipe.enable((button) => this.buttonPress(button));
        Hud.onSpecial((dir) => this.buttonPress(dir === 'up' ? UP : DOWN));

        this.marker ??= scene.add.image(0, 0, ASSETS.MOB_MARKER).setDisplaySize(12, 12).setDepth(DIM.DEPTH_FX_ONDA).setVisible(false);
        this.clock = 0;
        this.busy = false;
        this.attacker = null;
        Save.incRoundsPlayed();
        this.reactMs = this.rules.reactMs * Settings.timeScale;
        this.minReactMs = this.rules.minReactMs * Settings.timeScale;
        this.nextSpawnAt = 0;
        this.nextAttackAt = Infinity; // set when the first opponent lands
        this.updateCount();
    }

    updateCount() {
        Hud.setRound(`${this.remaining} ${TEXT.MOB_LEFT}`);
    }

    // ------------------------------------------------------------ loop
    update(time, delta) {
        if (this.busy || this.ended) return;
        this.clock += delta;
        this.scene.regen(delta);

        if (this.stunned && this.clock >= this.stunUntil) this.endStun();
        if (this.spawned < this.total && this.clock >= this.nextSpawnAt) this.trySpawn();

        if (!this.stunned) {
            if (this.attacker) this.approach();
            else if (this.clock >= this.nextAttackAt) this.pickAttacker();
        }
        this.updateMarker();
    }

    get ended() { return this.scene.state !== this; }

    // ------------------------------------------------------------ opponents
    slotX(side, index) {
        return this.centerX + side * MOB.SLOTS[Math.min(index, MOB.SLOTS.length - 1)];
    }

    trySpawn() {
        const onPlatform = this.queues[-1].length + this.queues[1].length;
        const open = onPlatform >= MOB.MAX_ON_PLATFORM ? []
            : SIDES.filter((s) => this.queues[s].length < MOB.SLOTS.length);
        if (!open.length) {
            this.nextSpawnAt = this.clock + 200;
            return;
        }
        const fewest = Math.min(...open.map((s) => this.queues[s].length));
        const side = Phaser.Utils.Array.GetRandom(open.filter((s) => this.queues[s].length === fewest));
        this.spawn(side);
        this.nextSpawnAt = this.clock + between(MOB.SPAWN_EVERY_MS);
    }

    /** An opponent jumps in from off-screen onto the back of its side's queue. */
    spawn(side) {
        const scene = this.scene;
        const variant = Phaser.Utils.Array.GetRandom(ITCN_ENEMY_VARIANTS);
        const startX = this.centerX + side * (DIM.WIDTH / 2 + 30);
        const e = new Fighter(scene, startX, scene.p1.baseY, variant, -side);
        e.side = side;
        e.hits = Math.random() < this.rules.toughChance ? 2 : 1;
        e.ready = false;
        e.frontDist = null;
        scene.floater.riders.push(e);
        this.queues[side].push(e);
        this.spawned++;

        const toX = this.slotX(side, this.queues[side].length - 1);
        e.startX = toX;
        e.playPose('jump');
        const arc = { t: 0 };
        scene.tweens.add({
            targets: arc,
            t: 1,
            duration: MOB.JUMP_MS,
            onUpdate: () => {
                if (e.gone) return;
                e.x = startX + (toX - startX) * arc.t;
                e.hopY = -Math.sin(Math.PI * arc.t) * MOB.JUMP_PX;
            },
            onComplete: () => {
                if (e.gone) return;
                e.hopY = 0;
                e.x = toX;
                e.ready = true;
                e.settle();
                if (this.stunned) e.setStunned(true);
                if (this.nextAttackAt === Infinity) this.nextAttackAt = this.clock + MOB.FIRST_ATTACK_MS;
                this.placeQueue(side);
            }
        });
    }

    /** Move a side's queue up to its slots (Alt: the front one stands at a random distance). */
    placeQueue(side) {
        this.queues[side].forEach((e, i) => {
            if (!e.ready || e === this.attacker || e.busy) return;
            let dist = MOB.SLOTS[Math.min(i, MOB.SLOTS.length - 1)];
            if (i === 0 && this.variant === 'alt') {
                e.frontDist ??= between(MOB.ALT_FRONT);
                dist = e.frontDist;
            } else if (i !== 0) {
                e.frontDist = null;
            }
            const x = this.centerX + side * dist;
            e.startX = x;
            if (Math.abs(e.x - x) < 1) return;
            this.scene.tweens.killTweensOf(e);
            e.playRun();
            this.scene.tweens.add({
                targets: e, x, duration: MOB.SHIFT_MS, ease: 'Sine.easeOut',
                onComplete: () => e.settle()
            });
        });
    }

    fronts() {
        return SIDES.map((s) => this.queues[s][0]).filter((e) => e && e.ready && !e.busy);
    }

    pickAttacker() {
        const fronts = this.fronts();
        if (!fronts.length) return;
        let e;
        if (this.variant === 'alt') {
            // No marker: the closest front opponent is the one that strikes.
            const dist = (f) => Math.abs(f.startX - this.centerX);
            e = fronts.reduce((a, b) => (dist(b) < dist(a) ? b : a));
        } else {
            e = Phaser.Utils.Array.GetRandom(fronts);
        }
        this.scene.tweens.killTweensOf(e);
        this.attacker = e;
        e.attackFrom = e.x;
        e.attackTo = this.centerX + e.side * MOB.STRIKE_GAP;
        this.attackStart = this.clock;
        e.playRun();
    }

    /** The attacker closes in; it strikes when it arrives. */
    approach() {
        const e = this.attacker;
        const t = Math.min(1, (this.clock - this.attackStart) / this.reactMs);
        e.x = e.attackFrom + (e.attackTo - e.attackFrom) * t;
        e.startX = e.x;
        if (t >= 1) this.enemyStrike(e);
    }

    updateMarker() {
        const e = this.attacker;
        const show = !!e && this.rules.markers && !this.stunned;
        this.marker.setVisible(show);
        if (!show) return;
        const bob = Math.sin(this.clock / 120) * 2;
        this.marker.setPosition(e.x, e.y - e.metrics.bodyHeight * 2 - 12 + bob);
    }

    /** Stop an attack and send the opponent back to its place in the queue. */
    dropAttacker() {
        const e = this.attacker;
        if (!e) return;
        this.attacker = null;
        e.frontDist = null;
        this.placeQueue(e.side);
    }

    // ------------------------------------------------------------ input
    buttonPress(button) {
        const scene = this.scene;
        if (scene.isPaused || this.ended || this.busy) return;

        if (button === UP || button === DOWN) {
            if (!scene.playerMeterFull) return;
            if (button === UP) this.superAttack();
            else this.stunAll();
            return;
        }

        const side = button === LEFT ? -1 : 1;
        if (this.stunned) {
            // Everyone's dazed: free hits on whichever side you choose.
            const front = this.queues[side][0];
            if (front?.ready && !front.busy) {
                this.reward(false);
                this.playerHit(front);
            }
            return;
        }

        const e = this.attacker;
        if (!e) return;
        if (e.side === side) {
            const t = (this.clock - this.attackStart) / this.reactMs;
            this.reward(t >= 1 - MOB.PERFECT_FRACTION);
            this.playerHit(e);
        } else {
            // Wrong way: the attacker gets you.
            this.streak = 0;
            this.enemyStrike(e);
        }
    }

    reward(perfect) {
        this.streak++;
        if (perfect) {
            this.scene.feedback('PERFECT', 'pop-perfect');
            this.scene.addMeter('player', TUNING.METER_PERFECT);
        }
        if (this.streak % TUNING.BONUS_STREAK === 0) {
            this.scene.feedback('BONUS', 'pop-bonus', 140, 12);
            this.scene.addMeter('player', TUNING.METER_BONUS);
        }
    }

    // ------------------------------------------------------------ exchanges
    playerHit(e) {
        const scene = this.scene;
        if (this.attacker === e) this.attacker = null;
        e.busy = true;
        this.nextAttackAt = this.clock + between(MOB.BETWEEN_ATTACKS_MS);
        scene.p1.face(e.side);
        scene.p1.strike(e, () => {
            if (e.gone) return; // already cleared (e.g. by a super)
            scene.juke.play(SOUNDS.GAME_PUNCH);
            if (e.hits > 1) {
                e.hits--;
                this.toughHit(e);
                return;
            }
            this.knockOff(e);
        });
    }

    /** Alt: a tough opponent's first hit is blocked, or knocks it to the back of its queue. */
    toughHit(e) {
        const queue = this.queues[e.side];
        e.busy = false;
        e.frontDist = null;
        if (Math.random() < 0.5 || queue.length < 2) {
            e.react(true);
            this.scene.juke.play(SOUNDS.GAME_BLOCK);
            this.placeQueue(e.side);
            return;
        }
        e.react(false);
        this.scene.shake();
        queue.splice(queue.indexOf(e), 1);
        queue.push(e);
        const toX = this.slotX(e.side, queue.length - 1);
        e.ready = false;
        e.startX = toX;
        const fromX = e.x;
        const arc = { t: 0 };
        this.scene.time.delayedCall(TUNING.FLASH_MS, () => {
            if (e.gone) return;
            e.playPose('jump');
            this.scene.tweens.add({
                targets: arc, t: 1, duration: MOB.JUMP_MS * 0.8,
                onUpdate: () => {
                    if (e.gone) return;
                    e.x = fromX + (toX - fromX) * arc.t;
                    e.hopY = -Math.sin(Math.PI * arc.t) * MOB.JUMP_PX * 0.8;
                },
                onComplete: () => {
                    if (e.gone) return;
                    e.hopY = 0;
                    e.ready = true;
                    e.settle();
                    this.placeQueue(e.side);
                }
            });
        });
        this.placeQueue(e.side);
    }

    /** Cleared: blasts off the platform. */
    knockOff(e, { quiet = false } = {}) {
        if (e.gone) return;
        e.gone = true;
        const scene = this.scene;
        if (this.attacker === e) this.attacker = null;
        const queue = this.queues[e.side];
        const i = queue.indexOf(e);
        if (i >= 0) queue.splice(i, 1);
        const r = scene.floater.riders.indexOf(e);
        if (r >= 0) scene.floater.riders.splice(r, 1);
        this.cleared++;
        this.reactMs = Math.max(this.minReactMs, this.reactMs * MOB.SPEEDUP);
        this.updateCount();
        if (!quiet) scene.shake();
        e.blastOff({
            onExit: (x, y, dir) => {
                if (!quiet) scene.blastFx(x, y, dir);
                e.remove();
            }
        });
        this.placeQueue(e.side);
        if (this.cleared >= this.total) scene.endMob(true);
    }

    enemyStrike(e) {
        const scene = this.scene;
        this.attacker = null;
        this.streak = 0;
        e.busy = true;
        e.frontDist = null;
        // Strikes from where it is; placeQueue() walks it back to its slot afterwards.
        this.nextAttackAt = this.clock + between(MOB.BETWEEN_ATTACKS_MS);
        scene.hurt(scene.p1, TUNING.HIT_DAMAGE);
        scene.updateHealthHud();
        const dead = scene.playerHP <= 0;
        scene.p1.face(e.side);
        e.strike(scene.p1, () => {
            scene.juke.play(SOUNDS.GAME_PUNCH);
            scene.spark(scene.p1);
            if (dead) {
                scene.knockOut(scene.p1, e);
                return;
            }
            scene.p1.react(false);
            scene.shake();
        });
        scene.time.delayedCall(TUNING.STRIKE_OUT_MS + TUNING.STRIKE_HOLD_MS + TUNING.STRIKE_BACK_MS + 20, () => {
            if (e.gone) return;
            e.busy = false;
            if (!this.ended) this.placeQueue(e.side);
        });
        if (dead) scene.endMob(false);
    }

    // ------------------------------------------------------------ specials
    /** Up: dive through every opponent on the side the player is facing. */
    superAttack() {
        const scene = this.scene;
        const side = scene.p1.facing;
        this.busy = true;
        this.dropAttacker();
        scene.addMeter('player', -TUNING.METER_MAX);
        const victims = [...this.queues[side]];
        scene.mobSuper(side, victims, (e) => this.knockOff(e, { quiet: true }), () => {
            if (this.ended) return;
            this.busy = false;
            this.nextAttackAt = this.clock + MOB.FIRST_ATTACK_MS;
            scene.afterCinematic();
        });
    }

    /** Down: stomp; every opponent is stunned for MOB.STUN_MS. */
    stunAll() {
        const scene = this.scene;
        this.busy = true;
        this.dropAttacker();
        scene.addMeter('player', -TUNING.METER_MAX);
        scene.mobStomp(() => {
            for (const side of SIDES) for (const e of this.queues[side]) if (e.ready) e.setStunned(true);
        }, () => {
            if (this.ended) return;
            this.busy = false;
            this.stunned = true;
            this.stunUntil = this.clock + MOB.STUN_MS;
            scene.afterCinematic();
        });
    }

    endStun() {
        this.stunned = false;
        for (const side of SIDES) for (const e of this.queues[side]) e.setStunned(false);
        this.nextAttackAt = this.clock + MOB.FIRST_ATTACK_MS;
    }

    reset() {
        super.reset();
        Swipe.disable();
        Hud.onSpecial(null);
        this.marker?.setVisible(false);
        this.busy = false;
        this.attacker = null;
    }
}

