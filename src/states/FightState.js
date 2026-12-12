import { BaseState } from './BaseState.js';
import { TUNING } from '../config/constants.js';
import Save from '../config/gamesave.v2.js';
import { Settings } from '../data/settings.js';
import { Hud } from '../ui/hud.js';
import { Swipe } from '../input/swipe.js';

export const LEFT = 1;   // Back: always blocks
export const RIGHT = 2;  // Forward: attack
export const UP = 3;     // special (full bar)
export const DOWN = 4;   // stun (full bar)

/**
 * Scrolling key lane. Keys are scheduled on a fight clock one `interval`
 * apart and travel right→left into the hit box. Each key's hit window is
 * ±interval/2 around its arrival, so the windows tile: at any moment exactly
 * one key is "in the box", like v1's single arrow. interval = response time
 * (GDD §7) × difficulty time scale.
 *
 * Outcomes (GDD §21):
 *  - Forward on a Forward key: the player's attack lands (15%).
 *  - Back on a Back key: blocked, no damage.
 *  - Back on a Forward key: still a block. Perfect = no damage, otherwise 5% chip.
 *  - Forward on a Back key, or a key leaving the box: the player is hit (15%).
 *  - PERFECT (central third of the window) and BONUS fill the player's bar;
 *    mistakes (wrong key, miss, imperfect wrong-key block) fill the enemy's.
 *  - Up / Down with a full bar: special head dive (50%) / stun stomp.
 * Note kinds: 'normal', 'free' (enemy stunned: Forward keys, no penalty) and
 * 'locked' (player stunned: crossed keys, each one a guaranteed enemy hit).
 */
export class FightState extends BaseState {
    constructor(scene) {
        super(scene);
        // counter.counterMax holds the base response time; the lane applies difficulty.
        this.counter.setMaxCount(TUNING.FIGHT_TIMER_INITIAL);
        this.responseTime = TUNING.FIGHT_TIMER_INITIAL;
        this.lastButtons = [3, 3, 3];
        this.notes = [];
        this.clock = 0;
        this.interval = TUNING.FIGHT_TIMER_INITIAL;
        this.streak = 0;
        this.busy = false;        // a special / stun cinematic is playing: lane frozen
        this.enemyMoveAt = 0;
    }

    init() {
        Save.incRoundsPlayed();
        this.controls
            .on('right', () => this.buttonPress(RIGHT))
            .on('left', () => this.buttonPress(LEFT))
            .on('up', () => this.buttonPress(UP))
            .on('down', () => this.buttonPress(DOWN));
        Swipe.enable((button) => this.buttonPress(button));
        Hud.onSpecial((dir) => this.buttonPress(dir === 'up' ? UP : DOWN));
        this.lastButtons.length = 0;
        this.streak = 0;
        this.clock = 0;
        this.notes = [];
        this.busy = false;
        this.enemyMoveAt = 0;
        Hud.lane.clear();
        Hud.setLaneVisible(true);
        this.reschedule();
    }

    resetCountToDefault() {
        this.responseTime = TUNING.FIGHT_TIMER_INITIAL;
        this.counter.setMaxCount(this.responseTime);
    }

    increaseDifficulty() {
        this.responseTime = Math.max(this.responseTime - TUNING.RESPONSE_STEP, TUNING.RESPONSE_MIN);
        this.counter.setMaxCount(this.responseTime);
    }

    /** Re-time queued keys from now (fight start, after a cinematic, or resume after pause). */
    reschedule() {
        this.interval = this.counter.counterMax * Settings.timeScale;
        let t = this.clock + this.interval;
        for (const note of this.notes) {
            note.hitTime = t;
            t += this.interval;
        }
        this.fill();
        Hud.lane.update(this.clock, this.interval);
    }

    fill() {
        while (this.notes.length < TUNING.LANE_KEYS_AHEAD) {
            const last = this.notes[this.notes.length - 1];
            const note = {
                key: this.nextKey(),
                kind: 'normal',
                hitTime: last ? last.hitTime + this.interval : this.clock + this.interval
            };
            this.notes.push(note);
            Hud.lane.add(note);
        }
    }

    /** After a stun: the next N keys become free Forward keys or crossed keys. */
    convertNext(kind) {
        let n = 0;
        for (const note of this.notes) {
            if (n >= TUNING.STUN_KEYS) break;
            if (note.kind !== 'normal') continue;
            note.kind = kind;
            if (kind === 'free') note.key = RIGHT;
            Hud.lane.restyle(note);
            n++;
        }
    }

    get ended() { return this.scene.state !== this; }

    update(time, delta) {
        if (this.busy) return;
        this.clock += delta;
        this.scene.regen(delta);

        // Enemy uses its full bar a moment after it fills (not while a stun is in play).
        if (this.scene.enemyMeterFull && !this.stunInPlay()) {
            if (!this.enemyMoveAt) this.enemyMoveAt = this.clock + TUNING.ENEMY_MOVE_DELAY_MS;
            else if (this.clock >= this.enemyMoveAt) {
                this.enemyMoveAt = 0;
                this.startMove(this.scene.p2, Math.random() < 0.5 ? 'special' : 'stun');
                return;
            }
        }

        const first = this.notes[0];
        if (first?.kind === 'locked' && this.clock >= first.hitTime) {
            // Player stunned: the crossed key arrives and the enemy lands a free hit.
            this.take(first, 'locked');
            this.scene.enemyAttack({ damage: TUNING.HIT_DAMAGE });
            this.afterStunKey();
            if (this.ended) return;
        } else if (first && this.clock > first.hitTime + this.interval / 2) {
            this.take(first, 'miss');
            if (first.kind === 'free') {
                this.afterStunKey(); // stunned enemy: a missed free hit costs nothing
            } else {
                this.streak = 0;
                this.scene.addMeter('enemy', TUNING.METER_ENEMY_MISTAKE);
                this.scene.enemyAttack({ damage: TUNING.HIT_DAMAGE });
                if (this.ended) return;
            }
        }
        Hud.lane.update(this.clock, this.interval);
    }

    take(note, result) {
        this.notes.shift();
        Hud.lane.resolve(note, result);
        this.fill();
    }

    stunInPlay() {
        return this.notes.some((n) => n.kind !== 'normal');
    }

    /** A free / crossed key has passed: clear the stun once none are left. */
    afterStunKey() {
        if (this.stunInPlay()) return;
        this.scene.p1.setStunned(false);
        this.scene.p2.setStunned(false);
    }

    // Literal port of v1's anti-streak logic (including its sparse-array
    // behaviour) so the key sequence distribution is unchanged.
    nextKey() {
        let next = Phaser.Math.Between(LEFT, RIGHT);
        this.lastButtons.push(next);
        if (this.lastButtons.length >= 3) this.lastButtons.shift();
        const lb = this.lastButtons;
        if (lb.every((b) => b === lb[0])) {
            next = next === LEFT ? RIGHT : LEFT;
            this.lastButtons[2] = next;
        }
        return next;
    }

    /** PERFECT / BONUS feedback and meter for a correct press. */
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

    buttonPress(button) {
        if (this.scene.isPaused || this.ended || this.busy) return;

        if (button === UP || button === DOWN) {
            if (this.scene.playerMeterFull && !this.scene.p1.stunned) {
                this.startMove(this.scene.p1, button === UP ? 'special' : 'stun');
            }
            return;
        }

        const note = this.notes[0];
        if (!note) return;
        const offset = Math.abs(this.clock - note.hitTime);
        if (offset > this.interval / 2) return; // nothing in the box yet
        if (note.kind === 'locked') return;      // stunned: can't act
        const perfect = offset <= (this.interval * TUNING.PERFECT_FRACTION) / 2;
        const scene = this.scene;

        if (note.kind === 'free') {
            if (button === RIGHT) {
                this.take(note, 'hit');
                this.reward(perfect);
                scene.playerAttack();
            } else {
                this.take(note, 'wrong');
                this.streak = 0;
            }
            if (!this.ended) this.afterStunKey();
            return;
        }

        if (button === LEFT) {
            if (note.key === LEFT) {
                this.take(note, 'hit');
                this.reward(perfect);
                scene.enemyAttack({ blocked: true });
            } else {
                // Back always blocks. A perfect wrong-key block takes nothing; otherwise 5% chip.
                this.take(note, 'wrong');
                this.streak = 0;
                if (perfect) {
                    scene.enemyAttack({ blocked: true });
                } else {
                    scene.addMeter('enemy', TUNING.METER_ENEMY_MISTAKE);
                    scene.enemyAttack({ blocked: true, damage: TUNING.CHIP_DAMAGE });
                }
            }
            return;
        }

        if (note.key === RIGHT) {
            this.take(note, 'hit');
            this.reward(perfect);
            scene.playerAttack();
        } else {
            this.take(note, 'wrong');
            this.streak = 0;
            scene.addMeter('enemy', TUNING.METER_ENEMY_MISTAKE);
            scene.enemyAttack({ damage: TUNING.HIT_DAMAGE });
        }
    }

    /** Special or stun by either fighter: the lane freezes until the cinematic ends. */
    startMove(attacker, kind) {
        const scene = this.scene;
        this.busy = true;
        // Land any strikes still travelling first, so their impacts can't cut into the move.
        scene.p1.stopMotion();
        scene.p2.stopMotion();
        scene.addMeter(attacker === scene.p1 ? 'player' : 'enemy', -TUNING.METER_MAX);
        const done = () => {
            if (this.ended) return;
            this.busy = false;
            if (kind === 'stun') this.convertNext(attacker === scene.p1 ? 'free' : 'locked');
            this.reschedule();
            Hud.setLaneVisible(true);
            scene.afterCinematic();
        };
        if (kind === 'special') scene.specialAttack(attacker, done);
        else scene.stunAttack(attacker, done);
    }

    reset() {
        super.reset();
        Swipe.disable();
        Hud.onSpecial(null);
        Hud.lane.clear();
        Hud.setLaneVisible(true);
        this.notes = [];
        this.busy = false;
        this.enemyMoveAt = 0;
    }
}
