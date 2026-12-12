import { ASSETS, BACKDROP, BOSS, CLOUD_LAYERS, MOB, DIM, DOM, ENEMY_VARIANTS, EVENTS, FAIRY, SCENES, SOUNDS, SPACE_SHEETS, TEXT, TUNING } from '../config/constants.js';
import { Settings } from '../data/settings.js';
import { SCREENSHOT_KEYS } from '../config/env.js';
import { BOSS_INTRO_ITCN, bossIntro, ENDING } from '../data/dialogue.js';
import { Run } from '../data/run.js';
import { Dialogue } from '../ui/dialogue.js';
import { UI } from '../ui/ui.js';
import Save from '../config/gamesave.v2.js';
import { Jukebox } from '../audio/jukebox.js';
import { Controls } from '../input/controls.js';
import { Hud } from '../ui/hud.js';
import { Swipe } from '../input/swipe.js';
import { MenuWindow } from '../ui/menuWindow.js';
import { EMITTERS, makeEmitter } from '../graphics/particles.js';
import { Fighter } from '../objects/Fighter.js';
import { FloatingPlatform } from '../objects/FloatingPlatform.js';
import { FairyCrowd } from '../objects/FairyCrowd.js';
import { addHorizontalCloudStrip } from '../graphics/clouds.js';
import { ReadyState } from '../states/ReadyState.js';
import { FightState } from '../states/FightState.js';
import { ChoiceState } from '../states/ChoiceState.js';
import { MobState } from '../states/MobState.js';

const DEATH_SOUNDS = [SOUNDS.GAME_DIE1, SOUNDS.GAME_DIE2, SOUNDS.GAME_DIE3, SOUNDS.GAME_DIE4];

export class GameScene extends Phaser.Scene {
    constructor() {
        super(SCENES.GAME);
    }

    create(data = {}) {
        this.hudPreview = data.hudPreview === true;
        this.juke = new Jukebox(this);
        this.roundsWon = 0;
        this.playerMax = this.opponentMax = TUNING.HP_MAX;
        this.playerHP = this.opponentHP = TUNING.HP_MAX;
        this.playerMeter = this.enemyMeter = 0;
        this.healPending = false;
        this.roundResult = null;
        this.pendingAutoPause = false;
        this.bossRound = false;      // the current / last round is the boss (Classic)
        this.inDialogue = false;     // cutscene open: no pause
        this.p2Landing = false;      // opponent is dropping in (emits 'opponent-landed')
        this.itcnVariant = Run.itcn ? Run.variant : null; // ITCN mode: 'normal' | 'alt'
        this.stateIndex = 0;
        this.isPaused = false;
        this.isFrameFrozen = false;
        this.resumeCountdown = 0;
        this.inMenu = false;

        const platform = this.add.image(DIM.WIDTH / 2, 0.6 * DIM.HEIGHT, ASSETS.FG_PLATFORM)
            .setDepth(DIM.DEPTH_PLATFORM);

        // Fighters stand centred on the platform's top surface, facing each other.
        const surfaceY = platform.getTopCenter().y + DIM.PLATFORM_SURFACE_Y;
        const cx = platform.x;
        const half = DIM.FIGHTER_SPACING / 2;
        this.stageX = cx;
        const p1 = new Fighter(this, cx - half, surfaceY, Run.character, 1);
        const enemy = ENEMY_VARIANTS[0];
        const p2 = new Fighter(this, cx + half, surfaceY,
            { name: enemy.names[0], texture: enemy.texture, animationPrefix: enemy.animationPrefix }, -1);
        p2.setRandomSprite();
        this.p1 = p1;
        this.p2 = p2;
        this.placeForMode();
        this.refreshFighterHud();
        this.floater = new FloatingPlatform(this, platform, [p1, p2]);
        // Spectators: none yet; they arrive as rounds start (see resetRound).
        this.fairies = FAIRY.ENABLED ? new FairyCrowd(this, platform.x, platform.y) : null;
        this.foregroundClouds = CLOUD_LAYERS
            .filter((layer) => layer.scene === 'game')
            .map((layer) => ({
                speed: layer.speed,
                sprite: addHorizontalCloudStrip(this, layer.texture, layer.depth)
            }));

        if (this.hudPreview) {
            this.startHudPreview();
            return;
        }

        p1.playIdle();
        p2.playIdle();
        this.tweenInSprite(p1);
        if (this.itcnVariant) p2.setCharacter(this.classic()); // drops in for the ITCN intro
        this.tweenInSprite(p2);

        // Rocks drop from anywhere along the platform's underside, edge to edge (bobbing with it).
        const platformFx = makeEmitter(this, EMITTERS.PLATFORM(this.floater.undersideZone));
        const tl = platform.getTopLeft();
        platformFx.setPosition(tl.x, tl.y);
        platformFx.start();
        const hitRight = makeEmitter(this, EMITTERS.HIT_RIGHT());
        const hitLeft = makeEmitter(this, EMITTERS.HIT_LEFT());
        this.koTrail = makeEmitter(this, EMITTERS.KO_TRAIL());
        this.koBurst = makeEmitter(this, EMITTERS.KO_BURST());

        // Pause: Esc, P, Backspace (TV remote Back) or the HUD button.
        const tryPause = () => this.pauseGame();
        new Controls(this).on('escape', tryPause).on('back', tryPause).on('pause', tryPause);
        Hud.onPause(tryPause);

        // Auto-pause when the window loses focus or the tab is hidden.
        const autoPause = () => this.autoPause();
        this.game.events.on(Phaser.Core.Events.BLUR, autoPause);
        this.game.events.on(Phaser.Core.Events.HIDDEN, autoPause);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.game.events.off(Phaser.Core.Events.BLUR, autoPause);
            this.game.events.off(Phaser.Core.Events.HIDDEN, autoPause);
        });

        this.fightState = new FightState(this);
        this.mobState = new MobState(this);
        this.states = [new ReadyState(this), this.itcnVariant ? this.mobState : this.fightState, new ChoiceState(this)];
        Hud.setMode(this.itcnVariant ? 'itcn' : 'classic');
        this.state = this.states[this.stateIndex];
        this.state.init();
        this.juke.play(SOUNDS.MUS_FIGHT);

        const toggleFrameFreeze = (event) => {
            if (event.repeat || event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
            if (event.code === 'KeyQ' && this.canPause()) {
                event.preventDefault();
                this.freezeFrame();
            } else if (event.code === 'KeyE' && this.isFrameFrozen) {
                event.preventDefault();
                this.resumeFrame();
            }
        };
        // Only when SCREENSHOT_KEYS is on in env.js.
        if (SCREENSHOT_KEYS) {
            window.addEventListener('keydown', toggleFrameFreeze);
            this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
                window.removeEventListener('keydown', toggleFrameFreeze);
            });
        }

        this.events.on(EVENTS.NEXT_STATE, (arg) => {
            this.stateIndex = (this.stateIndex + 1) % this.states.length;
            this.state.reset();
            this.state = this.states[this.stateIndex];
            this.state.init(arg);
        });

        this.shake = (ms = TUNING.SHAKE_MS, intensity = TUNING.SHAKE_INTENSITY) =>
            this.scene.get(SCENES.BACKGROUND).cameras.main.shake(ms, intensity, true);
        // Sparks fly from the struck fighter's front edge, away from the attacker.
        this.spark = (defender) => {
            const p = defender.getCenter();
            const emitter = defender === p2 ? hitRight : hitLeft;
            emitter.explode(TUNING.HIT_PARTICLES, defender.frontX, p.y);
        };

        this.updateMeterHud();
    }

    // ------------------------------------------------------------ mode
    /**
     * Normal fights: the two fighters either side of centre. ITCN mode: the
     * player holds the centre; Classic stands off to the right for the intro.
     */
    placeForMode() {
        const half = DIM.FIGHTER_SPACING / 2;
        const itcn = !!this.itcnVariant;
        this.p1.startX = this.p1.x = itcn ? this.stageX : this.stageX - half;
        this.p1.face(1);
        this.p2.startX = this.p2.x = this.stageX + (itcn ? MOB.SLOTS[1] : half);
    }

    classic() {
        return { name: BOSS.name, texture: BOSS.texture, animationPrefix: BOSS.animationPrefix };
    }

    // ------------------------------------------------------------ combat (FightState calls these)
    /** The player's attack lands (Forward on a Forward key). */
    playerAttack() {
        this.exchange(this.p1, this.p2, { damage: Settings.hitDamage }); // 15 / 12 / 9 by difficulty
    }

    /** The enemy attacks: blocked (maybe with chip damage) or a clean hit. */
    enemyAttack({ blocked = false, damage = 0 } = {}) {
        this.exchange(this.p2, this.p1, { blocked, damage });
    }

    hurt(fighter, amount) {
        if (fighter === this.p1) this.playerHP = Math.max(0, this.playerHP - amount);
        else this.opponentHP = Math.max(0, this.opponentHP - amount);
    }

    /** Both fighters recover a constant 2% per second during the fight (except Classic on Hard). */
    regen(delta) {
        const gain = (TUNING.REGEN_PER_S * delta) / 1000;
        if (this.playerHP > 0) this.playerHP = Math.min(this.playerMax, this.playerHP + gain);
        const opponentRegens = !this.bossRound || Settings.bossRegen; // Classic doesn't recover on Hard
        if (opponentRegens && this.opponentHP > 0) this.opponentHP = Math.min(this.opponentMax, this.opponentHP + gain);
        this.updateHealthHud();
    }

    /** @param {'player' | 'enemy'} who  @param {number} amount  (negative empties it) */
    addMeter(who, amount) {
        const clamp = (v) => Phaser.Math.Clamp(v + amount, 0, TUNING.METER_MAX);
        if (who === 'player') this.playerMeter = clamp(this.playerMeter);
        else this.enemyMeter = clamp(this.enemyMeter);
        this.updateMeterHud();
    }

    get playerMeterFull() { return this.playerMeter >= TUNING.METER_MAX; }
    get enemyMeterFull() { return this.enemyMeter >= TUNING.METER_MAX; }

    updateMeterHud() {
        Hud.setMeter('left', this.playerMeter / TUNING.METER_MAX);
        Hud.setMeter('right', this.enemyMeter / TUNING.METER_MAX);
    }

    /**
     * One exchange. Health and round logic apply now; the visuals (impact,
     * sparks, knockout) happen when the strike makes contact.
     */
    exchange(attacker, defender, { blocked = false, damage = 0 }) {
        if (damage) this.hurt(defender, damage);
        const knockout = this.checkRoundOver();

        attacker.strike(defender, () => {
            if (blocked && !knockout) {
                defender.react(true);
                this.juke.play(SOUNDS.GAME_BLOCK);
                if (damage) defender.flash(TUNING.FLASH_COLOR, 80); // chip damage through the guard
                return;
            }
            this.juke.play(SOUNDS.GAME_PUNCH);
            this.spark(defender);
            if (knockout) {
                this.knockOut(defender, attacker);
            } else {
                defender.react(false);
                this.shake();
            }
        });
    }

    /** Smash-style finish: loser blasts off, winner holds the victory pose. */
    knockOut(loser, winner, { onda = true } = {}) {
        if (onda) this.ondaFx(loser);
        winner.celebrate();
        this.shake(TUNING.SHAKE_MS * 2, TUNING.SHAKE_INTENSITY * 1.5);
        loser.blastOff({
            onLaunch: (f) => {
                this.koTrail.startFollow(f);
                this.koTrail.start();
            },
            onExit: (x, y, dir) => {
                this.koTrail.stop();
                this.koTrail.stopFollow();
                this.blastFx(x, y, dir);
                this.juke.play(loser === this.p1 ? SOUNDS.GAME_DIE5 : Phaser.Utils.Array.GetRandom(DEATH_SOUNDS));
            }
        });
    }

    /** Onda ring on the final hit, where the blow lands. */
    ondaFx(defender, scale = 2.5) {
        const ring = this.add.sprite(defender.frontX, defender.getCenter().y, 'fx-onda', 0)
            .setScale(scale)
            .setDepth(DIM.DEPTH_FX_ONDA)
            .play('fx-onda');
        ring.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => ring.destroy());
    }

    /** Shield bubble and flash: the player is back to full health. */
    healFx(fighter) {
        const { x, y } = fighter.bodyCenter;
        // The bubble fills rows 0–56 and columns 0–58 of its 60×64 frame: centre on that, not the frame.
        const shield = this.add.sprite(x, y, 'fx-shield', 0)
            .setOrigin(29.5 / 60, 28.5 / 64)
            .setScale(0.8)
            .setAlpha(0)
            .setDepth(DIM.DEPTH_FX_SHIELD)
            .play('fx-shield');
        this.tweens.chain({
            targets: shield,
            tweens: [
                { alpha: 0.9, scale: 0.95, duration: 160, ease: 'Back.easeOut' },
                { alpha: 0.9, duration: 420 },
                { alpha: 0, scale: 1.15, duration: 320, ease: 'Quad.easeIn' }
            ],
            onComplete: () => shield.destroy()
        });
        fighter.flash(0xffffff, 140);
        this.time.delayedCall(260, () => fighter.flash(0xffffff, 90));
        this.healPending = false;
        this.updateHealthHud();
    }

    // ------------------------------------------------------------ special & stun
    /** Slow motion for both rendered scenes (tweens, timers, animations). */
    setSlowMo(scale) {
        for (const scene of [this, this.scene.get(SCENES.BACKGROUND)]) {
            scene.tweens.timeScale = scale;
            scene.time.timeScale = scale;
        }
        this.anims.globalTimeScale = scale;
    }

    /** Zoom both cameras on the fighters (or back out), like the pause zoom. */
    cinematicCamera(on, onDone) {
        const zoom = on ? TUNING.SPECIAL_ZOOM : 1;
        const cy = on ? this.p1.baseY - 22 : DIM.HEIGHT / 2;
        const ms = TUNING.SPECIAL_CAMERA_MS;
        this.cameras2().forEach((cam, i) => {
            cam.zoomTo(zoom, ms, 'Sine.easeInOut', true);
            cam.pan(DIM.WIDTH / 2, cy, ms, 'Sine.easeInOut', true, i === 0 && onDone
                ? (c, progress) => { if (progress === 1) onDone(); }
                : undefined);
        });
    }

    /**
     * Special: charge with rising sparks, then an E. Honda-style head dive in
     * slow motion with a beam trail, zoomed in. 50% damage.
     */
    specialAttack(attacker, done) {
        const defender = attacker === this.p1 ? this.p2 : this.p1;
        const dir = attacker.facing;
        Hud.setLaneVisible(false);
        this.juke.play(SOUNDS.GAME_WARP);
        this.cinematicCamera(true);
        attacker.chargeUp(TUNING.SPECIAL_CHARGE_MS);
        attacker.flash(0xffe14d, 90);
        this.time.delayedCall(TUNING.SPECIAL_CHARGE_MS / 2, () => attacker.flash(0xffe14d, 90));

        // Rising sparks around the attacker while it charges.
        const charge = this.time.addEvent({
            delay: 45,
            repeat: Math.floor(TUNING.SPECIAL_CHARGE_MS / 45) - 1,
            callback: () => this.risingSpark(attacker)
        });

        this.time.delayedCall(TUNING.SPECIAL_CHARGE_MS, () => {
            charge.remove(false);
            this.setSlowMo(TUNING.SPECIAL_SLOWMO);
            // Beam trail behind the dive.
            const beam = this.time.addEvent({ delay: 18, loop: true, callback: () => this.beamTrail(attacker, dir) });
            attacker.headDive(defender, TUNING.SPECIAL_DIVE_MS, {
                onImpact: () => {
                    beam.remove(false);
                    this.setSlowMo(1);
                    this.hurt(defender, TUNING.SPECIAL_DAMAGE);
                    const knockout = this.checkRoundOver();
                    this.juke.play(SOUNDS.GAME_PUNCH);
                    this.spark(defender);
                    this.ondaFx(defender, 4);
                    this.shake(TUNING.SHAKE_MS * 3, TUNING.SHAKE_INTENSITY * 2.5);
                    this.cameras.main.flash(120, 255, 255, 255);
                    if (knockout) {
                        this.knockOut(defender, attacker, { onda: false });
                        this.cinematicCamera(false);
                    } else {
                        defender.react(false);
                    }
                },
                onDone: () => {
                    if (this.state !== this.states[1]) return;
                    this.cinematicCamera(false, done);
                }
            });
        });
    }

    /** Stun: the attacker stomps the platform; the defender is left reeling. */
    stunAttack(attacker, done) {
        const defender = attacker === this.p1 ? this.p2 : this.p1;
        Hud.setLaneVisible(false);
        attacker.flash(0xffe14d, 90);
        attacker.stomp({
            hops: TUNING.STUN_HOPS,
            height: TUNING.STUN_HOP_PX,
            ms: TUNING.STUN_HOP_MS,
            onLand: (i) => {
                const k = 1 + i * 0.25; // each stomp harder than the last
                this.shake(220, TUNING.STUN_SHAKE_INTENSITY * k);
                this.cameras.main.shake(220, 0.02 * k);
                this.floater.jolt(TUNING.STUN_QUAKE_PX * k);
                this.koBurst.explode(14, attacker.x, attacker.baseY + attacker.bobY);
                this.juke.play(SOUNDS.GAME_BLOCK);
                if (i === 0) defender.setStunned(true);
                else defender.flash(TUNING.FLASH_COLOR, 80);
            },
            onDone: () => this.time.delayedCall(150, done)
        });
    }

    /** A FightState cinematic has finished: run any auto-pause that came in during it. */
    afterCinematic() {
        if (!this.pendingAutoPause) return;
        this.pendingAutoPause = false;
        this.pauseGame(true);
    }

    risingSpark(fighter) {
        const key = Phaser.Utils.Array.GetRandom(BACKDROP.SHOTER_KEYS);
        const x = fighter.x + Phaser.Math.Between(-16, 16);
        const y = fighter.baseY + fighter.bobY - Phaser.Math.Between(0, 8);
        const s = this.add.sprite(x, y, key, 0)
            .setScale(Phaser.Math.FloatBetween(0.5, 0.8))
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(DIM.DEPTH_FX_ONDA)
            .play(key);
        this.tweens.add({
            targets: s, y: y - Phaser.Math.Between(40, 70), alpha: 0, duration: 420, ease: 'Quad.easeOut',
            onComplete: () => s.destroy()
        });
    }

    beamTrail(fighter, dir) {
        // The dive frame's body sits low in the frame: trail along the torso, behind the head.
        const b = this.add.sprite(fighter.x - dir * 14, fighter.y - 12 + Phaser.Math.Between(-4, 4), SPACE_SHEETS.BEAN[0], 2)
            .setFlipX(dir < 0)
            .setScale(0.7)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(DIM.DEPTH_FIGHTER - 0.1)
            .play('fx-bean');
        this.tweens.add({
            targets: b, alpha: 0, scaleX: 0.2, x: b.x - dir * 14, duration: 160,
            onComplete: () => b.destroy()
        });
    }

    /** Glow and burst at the screen edge where a knocked-out fighter leaves. */
    blastFx(x, y, dir) {
        this.koBurst.explode(80, x, y);
        const glow = this.add.image(x, y, ASSETS.TX_BLAST)
            .setDepth(DIM.DEPTH_BLAST)
            .setTint(0xffb347)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setScale(0.6, 0.4)
            .setAlpha(1);
        this.tweens.add({
            targets: glow,
            scaleX: 2.2,
            scaleY: 2.4,
            alpha: 0,
            duration: 520,
            ease: 'Cubic.easeOut',
            onComplete: () => glow.destroy()
        });
        this.shake(260, 0.035);
    }

    update(time, delta) {
        this.floater?.update(this.isPaused ? 0 : delta);
        this.fairies?.update(this.isPaused ? 0 : delta);
        if (this.isPaused) {
            this.updateResumeCountdown(delta);
            return;
        }
        if (!this.hudPreview && !this.inMenu && !document.hidden &&
            (this.state !== this.states[2] || (this.roundResult === true && !this.bossRound) ||
                (this.roundResult === true && !MenuWindow.isOpen))) {
            Save.addPlayTime(delta);
        }
        for (const layer of this.foregroundClouds ?? []) {
            layer.sprite.tilePositionX += 0.001 * delta * layer.speed;
        }
        // On the main menu the hidden round stays frozen (no fighting, spawning or
        // recording deaths in the background).
        if (!this.inMenu) this.state?.update(time, delta);
    }

    // ------------------------------------------------------------ HUD helpers
    refreshFighterHud() {
        Hud.setName('left', this.p1.prefix);
        Hud.setName('right', this.p2.prefix);
        Hud.setHead('left', this.p1.idleFrame);
        Hud.setHead('right', this.p2.idleFrame);
    }

    updateHealthHud() {
        // Until the heal plays, the player's bar still shows what they won with.
        const shown = this.healPending ? this.healFromHP : this.playerHP;
        Hud.setHealth('left', shown, this.playerMax);
        Hud.setHealth('right', this.opponentHP, this.opponentMax);
    }

    /** Input feedback that jumps outward from the player. */
    feedback(text, variant, delay = 0, dy = 0) {
        const p = this.p1.getCenter();
        const show = () => Hud.pop(text, p.x - 6, p.y - 4 + dy, -1, variant);
        if (delay) this.time.delayedCall(delay, show);
        else show();
    }

    // ------------------------------------------------------------ pause
    canPause() {
        if (this.states?.[1]?.busy && this.state === this.states[1]) return false; // special / stun cinematic
        return !this.isPaused && !this.isFrameFrozen && !this.inDialogue && !this.inMenu && !this.hudPreview
            && (this.state === this.states[0] || this.state === this.states[1]);
    }

    /** Freeze both rendered scenes without hiding the HUD or moving the cameras. */
    freezeFrame() {
        if (!this.canPause()) return;
        this.isFrameFrozen = true;
        this.sound.pauseAll();
        this.scene.pause(SCENES.BACKGROUND);
        this.scene.pause(SCENES.GAME);
    }

    resumeFrame() {
        if (!this.isFrameFrozen) return;
        this.isFrameFrozen = false;
        this.sound.resumeAll();
        this.scene.resume(SCENES.BACKGROUND);
        this.scene.resume(SCENES.GAME);
    }

    /** @param {boolean} instant  snap the camera instead of animating (auto-pause) */
    pauseGame(instant = false) {
        if (!this.canPause()) return;
        this.isPaused = true;
        void Save.Save();
        this.resumeCountdown = 0;
        this.tweens.pauseAll();
        this.anims.pauseAll();
        this.time.paused = true;
        Hud.hide();
        Hud.showReady(false);

        if (instant) {
            this.snapCameras(true);
            this.openPauseMenu();
            return;
        }
        this.juke.play(SOUNDS.MENU_CLICK);
        // Zoom in and drop the view below the platform, then show the menu.
        this.moveCameras(true, () => {
            if (!this.isPaused || this.resumeCountdown > 0) return;
            this.openPauseMenu();
        });
    }

    openPauseMenu() {
        if (MenuWindow.isOpen) return;
        MenuWindow.openPause(this, {
            juke: this.juke,
            onResume: () => this.resumeGame(),
            onQuit: () => this.quitFromPause(),
            onVolume: (id) => { if (id === 'music') this.juke.refresh(SOUNDS.MUS_FIGHT); }
        });
    }

    /**
     * Window lost focus or the tab was hidden: pause straight away. If the
     * resume countdown was running, go back to the pause menu instead.
     */
    autoPause() {
        if (this.state === this.states[1] && this.state.busy) {
            this.pendingAutoPause = true; // pause once the cinematic ends
            return;
        }
        if (this.canPause()) {
            this.pauseGame(true);
        } else if (this.isPaused && this.resumeCountdown > 0) {
            this.resumeCountdown = 0;
            Hud.setCountdown(null);
            Hud.showReady(false);
            Hud.hide();
            this.snapCameras(true);
            this.openPauseMenu();
        }
    }

    resumeGame() {
        MenuWindow.close();
        // Re-time the keys now (difficulty may have changed); the clock stays frozen
        // through the countdown, so the lane shows exactly what's coming.
        if (this.state === this.states[1]) this.state.reschedule?.(); // ITCN mode (MobState) has no key lane
        // HUD returns once the camera is back, so it never overlaps a zoomed world.
        this.moveCameras(false, () => { if (this.isPaused) Hud.show(); });
        Hud.showReady(true);
        this.resumeCountdown = TUNING.RESUME_COUNTDOWN * 1000;
        Hud.setCountdown(String(TUNING.RESUME_COUNTDOWN));
    }

    updateResumeCountdown(delta) {
        if (this.resumeCountdown <= 0) return;
        const before = Math.ceil(this.resumeCountdown / 1000);
        this.resumeCountdown -= delta;
        const after = Math.ceil(this.resumeCountdown / 1000);
        if (this.resumeCountdown <= 0) {
            this.endPause();
        } else if (after !== before) {
            Hud.setCountdown(String(after));
            this.juke.play(SOUNDS.MENU_MOVE);
        }
    }

    endPause() {
        this.resumeCountdown = 0;
        Hud.setCountdown(null);
        Hud.showReady(this.state === this.states[0]); // Ready state keeps its own prompt
        this.tweens.resumeAll();
        this.anims.resumeAll();
        this.time.paused = false;
        this.isPaused = false;
        Hud.show();
        this.juke.play(SOUNDS.GAME_START);
    }

    quitFromPause() {
        MenuWindow.close();
        this.snapCameras(false);
        this.endPause();
        this.exitToMenu();
    }

    cameras2() {
        return [this.cameras.main, this.scene.get(SCENES.BACKGROUND).cameras.main];
    }

    /** Paused view: zoomed in, bottom edge on the bottom of the world (open cloud). */
    pauseView(toPause) {
        const zoom = toPause ? TUNING.PAUSE_ZOOM : 1;
        const cy = toPause ? DIM.HEIGHT - DIM.HEIGHT / (2 * zoom) : DIM.HEIGHT / 2;
        return { zoom, cx: DIM.WIDTH / 2, cy };
    }

    snapCameras(toPause) {
        const { zoom, cx, cy } = this.pauseView(toPause);
        for (const cam of this.cameras2()) {
            cam.resetFX();
            cam.setZoom(zoom);
            cam.centerOn(cx, cy);
        }
    }

    moveCameras(toPause, onDone) {
        const zoom = toPause ? TUNING.PAUSE_ZOOM : 1;
        const cx = DIM.WIDTH / 2;
        // Paused view: bottom edge of the zoomed view on the bottom of the world (open cloud).
        const cy = toPause ? DIM.HEIGHT - DIM.HEIGHT / (2 * zoom) : DIM.HEIGHT / 2;
        const ms = TUNING.PAUSE_CAMERA_MS;
        this.cameras2().forEach((cam, i) => {
            cam.zoomTo(zoom, ms, 'Sine.easeInOut', true);
            cam.pan(cx, cy, ms, 'Sine.easeInOut', true, i === 0 && onDone
                ? (c, progress) => { if (progress === 1) onDone(); }
                : undefined);
        });
    }

    // ------------------------------------------------------------ preview (dev)
    startHudPreview() {
        // Static arena with representative HUD values; Space pops feedback,
        // dragging shows the swipe trail. Esc returns to the menu.
        this.scene.pause(SCENES.BACKGROUND);
        UI.hide(DOM.LOGO);
        UI.hide(DOM.MENU);
        UI.hideClass(DOM.MENU_POPUP);
        this.roundsWon = 2;
        this.opponentHP = 67;
        this.playerMeter = TUNING.METER_MAX;
        this.enemyMeter = 40;
        this.updateMeterHud();
        Hud.setRound(3);
        Hud.setWins(2);
        this.updateHealthHud();
        Hud.setPausable(true);
        Hud.show();
        Hud.showReady(false);
        Hud.lane.clear();
        [1, 2, 2, 1, 2, 1, 1, 2].forEach((key, i) => {
            const note = { key, hitTime: i * 1000 };
            Hud.lane.add(note);
        });
        Hud.lane.update(0, 1000);
        Swipe.enable(() => {});

        const pop = () => {
            this.feedback('PERFECT', 'pop-perfect');
            this.feedback('BONUS', 'pop-bonus', 140, 12);
        };
        const returnToMenu = () => {
            this.scene.resume(SCENES.BACKGROUND);
            Hud.hide();
            Hud.lane.clear();
            Swipe.disable();
            this.scene.stop();
            this.scene.launch(SCENES.MENU);
        };
        this.input.keyboard.on('keydown-SPACE', pop);
        this.input.keyboard.once('keydown-ESC', returnToMenu);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.input.keyboard.off('keydown-SPACE', pop);
            this.input.keyboard.off('keydown-ESC', returnToMenu);
        });
    }

    // ------------------------------------------------------------ rounds
    /** Returns true if this exchange ended the round. Fighter visuals are handled by exchange(). */
    checkRoundOver() {
        this.updateHealthHud();

        if (this.playerHP > 0 && this.opponentHP > 0) return false;

        const won = this.playerHP > 0;
        this.roundResult = won;
        if (won) {
            this.roundsWon++;
            Save.setMaxRound(this.roundsWon);
            this.state.increaseDifficulty();
            if (this.bossRound) Save.completeDifficulty(Settings.difficulty);
        } else {
            Save.incDeaths();
        }

        this.setSlowMo(1);
        Hud.setPausable(false);
        this.events.emit(EVENTS.NEXT_STATE, won);
        Hud.hide();
        return true;
    }

    resetRound() {
        if (this.itcnVariant) {
            this.resetMobRound();
            return;
        }
        // 4 more fairies come to watch each round (up to 20); a new run starts back at 4.
        this.fairies?.setCount(FairyCrowd.forRound(this.roundsWon + 1));
        if (this.p1.defeated) this.tweenInSprite(this.p1);
        // After BOSS.AFTER_ROUNDS wins, Classic drops in instead of a regular opponent.
        this.bossRound = this.isBossRound;
        if (this.p2.defeated) {
            if (this.bossRound) this.p2.setCharacter({ name: BOSS.name, texture: BOSS.texture, animationPrefix: BOSS.animationPrefix });
            else this.p2.setRandomSprite();
            this.tweenInSprite(this.p2);
        }
        this.opponentMax = this.bossRound ? BOSS.HP : TUNING.HP_MAX;
        this.refreshFighterHud();
        // A winning player is healed (shield + flash) once they leave the victory pose.
        const wonLastRound = this.roundResult === true;
        this.roundResult = null;
        this.healPending = wonLastRound && !this.p1.defeated && this.playerHP < this.playerMax;
        this.healFromHP = this.playerHP;
        this.playerHP = this.playerMax;
        this.opponentHP = this.opponentMax;
        // The player's special bar carries through the run; each opponent starts empty.
        this.enemyMeter = 0;
        this.updateMeterHud();
        this.p1.setStunned(false);
        this.p2.setStunned(false);
        Hud.setRound(this.bossRound ? TEXT.ROUND_BOSS : this.roundsWon + 1);
        Hud.setWins(this.roundsWon);
        this.updateHealthHud();
        Hud.setPausable(true);
        Hud.show();
        void Save.Save();
    }

    /** ITCN mode: fresh wave for the current difficulty; Classic drops in for the intro. */
    resetMobRound() {
        this.bossRound = false;
        this.mobState.clearWave();
        if (this.p1.defeated) this.tweenInSprite(this.p1);
        if (!this.isBoss(this.p2)) this.p2.setCharacter(this.classic());
        if (this.p2.defeated) this.tweenInSprite(this.p2);
        this.roundResult = null;
        this.healPending = false;
        this.playerHP = this.playerMax;
        this.opponentHP = 0;
        this.enemyMeter = 0;
        this.updateMeterHud();
        this.p1.setStunned(false);
        Hud.setMode('itcn');
        this.refreshFighterHud();
        Hud.setRound(`${this.mobState.total} ${TEXT.MOB_LEFT}`);
        Hud.setWins(0);
        this.updateHealthHud();
        Hud.setPausable(true);
        Hud.show();
        void Save.Save();
    }

    /** ITCN round over: all cleared (won) or the player was knocked out. */
    endMob(won) {
        this.roundResult = won;
        if (won) this.p1.celebrate();
        else Save.incDeaths();
        this.setSlowMo(1);
        Hud.setPausable(false);
        this.events.emit(EVENTS.NEXT_STATE, won);
        Hud.hide();
    }

    /** Classic's ITCN lines, then he jumps off and leaves the player to the crowd. */
    playMobIntro(onDone) {
        this.inDialogue = true;
        const lines = BOSS_INTRO_ITCN.boss.map((text) => ({ speaker: 'boss', text }));
        Dialogue.play(this, lines, this.speakers(), {
            juke: this.juke,
            onDone: () => {
                this.inDialogue = false;
                const p2 = this.p2;
                p2.stopMotion();
                p2.playPose('jump');
                this.juke.play(SOUNDS.GAME_WARP);
                this.tweens.add({
                    targets: p2,
                    hopY: -DIM.HEIGHT,
                    duration: 600,
                    ease: 'Quad.easeIn',
                    onComplete: () => {
                        p2.defeated = true;
                        p2.setAlpha(0);
                        p2.hopY = 0;
                        onDone?.();
                    }
                });
            }
        });
    }

    /** ITCN super (Up): charge, then a slow-motion dive through every opponent on one side. */
    mobSuper(side, victims, knockOff, done) {
        const p1 = this.p1;
        this.juke.play(SOUNDS.GAME_WARP);
        this.cinematicCamera(true);
        p1.chargeUp(TUNING.SPECIAL_CHARGE_MS);
        p1.flash(0xffe14d, 90);
        const charge = this.time.addEvent({
            delay: 45,
            repeat: Math.floor(TUNING.SPECIAL_CHARGE_MS / 45) - 1,
            callback: () => this.risingSpark(p1)
        });
        this.time.delayedCall(TUNING.SPECIAL_CHARGE_MS, () => {
            charge.remove(false);
            this.setSlowMo(TUNING.SPECIAL_SLOWMO);
            const beam = this.time.addEvent({ delay: 18, loop: true, callback: () => this.beamTrail(p1, side) });
            const hit = new Set();
            p1.playPose('dive');
            p1.hopY = -8;
            const endX = p1.startX + side * (MOB.SLOTS[MOB.SLOTS.length - 1] + 24);
            this.tweens.add({
                targets: p1,
                x: endX,
                duration: TUNING.SPECIAL_DIVE_MS * 1.6,
                ease: 'Quad.easeIn',
                onUpdate: () => {
                    for (const e of victims) {
                        if (hit.has(e) || (e.x - p1.x) * side > p1.metrics.diveReach * 2) continue;
                        hit.add(e);
                        this.juke.play(SOUNDS.GAME_PUNCH);
                        this.ondaFx(e, 2.5);
                        knockOff(e);
                    }
                },
                onComplete: () => {
                    beam.remove(false);
                    this.setSlowMo(1);
                    for (const e of victims) if (!hit.has(e)) knockOff(e); // anyone still mid-jump
                    this.shake(TUNING.SHAKE_MS * 3, TUNING.SHAKE_INTENSITY * 2.5);
                    this.cameras.main.flash(120, 255, 255, 255);
                    this.tweens.chain({
                        targets: p1,
                        tweens: [
                            { x: p1.startX, hopY: -24, duration: 260, ease: 'Quad.easeOut', onStart: () => p1.playPose('jump') },
                            { hopY: 0, duration: 140, ease: 'Quad.easeIn' }
                        ],
                        onComplete: () => {
                            p1.settle();
                            this.cinematicCamera(false, done);
                        }
                    });
                }
            });
        });
    }

    /** ITCN stun (Down): stomp the platform; everyone is dazed from the first landing. */
    mobStomp(onFirstLand, done) {
        const p1 = this.p1;
        p1.flash(0xffe14d, 90);
        p1.stomp({
            hops: TUNING.STUN_HOPS,
            height: TUNING.STUN_HOP_PX,
            ms: TUNING.STUN_HOP_MS,
            onLand: (i) => {
                const k = 1 + i * 0.25;
                this.shake(220, TUNING.STUN_SHAKE_INTENSITY * k);
                this.cameras.main.shake(220, 0.02 * k);
                this.floater.jolt(TUNING.STUN_QUAKE_PX * k);
                this.koBurst.explode(14, p1.x, p1.baseY + p1.bobY);
                this.juke.play(SOUNDS.GAME_BLOCK);
                if (i === 0) onFirstLand();
            },
            onDone: () => this.time.delayedCall(150, done)
        });
    }

    /**
     * Bring a fighter onto the platform. Opponents warp in high up behind the
     * round box and drop onto the platform, Smash Bros. style; the player warps
     * in on the spot. The other fighter leaves its victory pose once it lands.
     */
    tweenInSprite(sprite) {
        const other = sprite === this.p1 ? this.p2 : this.p1;
        const landed = () => {
            if (other.endCelebration() && other === this.p1) this.healFx(this.p1);
        };
        sprite.resetBody();
        if (sprite === this.p2) {
            this.dropIn(sprite, landed);
            return;
        }
        sprite.playIdle();
        this.tweens.add({
            targets: sprite,
            duration: TUNING.WARP_MS,
            alpha: { from: 0, to: 1 },
            scaleX: { from: 0, to: 2 },
            ease: Phaser.Math.Easing.Circular.Out,
            onComplete: landed
        });
        this.juke.play(SOUNDS.GAME_WARP);
    }

    /** Warp in at the top (behind the HUD round box), hover, then drop onto the platform. */
    dropIn(sprite, onLanded) {
        const startHop = TUNING.DROP_START_Y - sprite.baseY; // hopY is relative to the platform floor
        sprite.hopY = startHop;
        this.p2Landing = true;
        sprite.x = DIM.WIDTH / 2; // centred behind the round box, drifts to its spot as it falls
        sprite.playPose('jump');
        sprite.flash(0xffffff, TUNING.WARP_MS * 0.5);
        this.juke.play(SOUNDS.GAME_WARP);
        this.tweens.chain({
            targets: sprite,
            tweens: [
                {
                    alpha: { from: 0, to: 1 },
                    scaleX: { from: 0, to: 2 },
                    duration: TUNING.WARP_MS * 0.6,
                    ease: 'Circ.easeOut'
                },
                { hopY: startHop - 6, duration: TUNING.DROP_HOVER_MS, ease: 'Sine.easeOut' },
                {
                    hopY: 0,
                    x: sprite.startX,
                    duration: TUNING.DROP_FALL_MS,
                    ease: 'Quad.easeIn',
                    onStart: () => sprite.setFrame(14), // legs down for the fall
                    onComplete: () => {
                        sprite.playPose('duck');
                        this.koBurst.explode(16, sprite.x, sprite.baseY + sprite.bobY);
                        this.shake(TUNING.SHAKE_MS * 1.5, TUNING.SHAKE_INTENSITY * 1.5);
                        this.floater.jolt(3);
                        this.juke.play(SOUNDS.GAME_BLOCK);
                    }
                },
                {
                    hopY: 0,
                    duration: TUNING.DROP_LAND_MS,
                    onComplete: () => {
                        sprite.settle();
                        onLanded();
                        this.p2Landing = false;
                        this.events.emit('opponent-landed');
                    }
                }
            ]
        });
    }

    // ------------------------------------------------------------ boss
    get isBossRound() { return this.roundsWon === BOSS.AFTER_ROUNDS; }

    isBoss(fighter) { return fighter.character.texture === BOSS.texture; }

    speakers() {
        return {
            boss: { name: BOSS.name, frame: this.p2.idleFrame },
            player: { name: Run.character.name, frame: this.p1.idleFrame }
        };
    }

    /** Classic's cutscene for the current difficulty and character. */
    playBossIntro(onDone) {
        this.inDialogue = true;
        Dialogue.play(this, bossIntro(Settings.difficulty, Run.character), this.speakers(), {
            juke: this.juke,
            onDone: () => {
                this.inDialogue = false;
                onDone?.();
            }
        });
    }

    /** The player's closing line after beating the boss. */
    playEnding(onDone) {
        // Dike and Nwaanyi share Dike's ending line.
        const character = Run.character;
        const text = ENDING[character.itcn ? 'dike' : character.id];
        this.inDialogue = true;
        Dialogue.play(this, text ? [{ speaker: 'player', text }] : [], this.speakers(), {
            juke: this.juke,
            onDone: () => {
                this.inDialogue = false;
                onDone?.();
            }
        });
    }

    exitToMenu() {
        void Save.Save();
        Dialogue.close();
        this.inDialogue = false;
        this.state.reset();
        // Next NEXT_STATE (Start Game from the menu) must land on Ready.
        this.stateIndex = this.states.length - 1;
        this.inMenu = true;
        Hud.hide();
        Hud.setPausable(false);
        Hud.showReady(false);
        this.scene.launch(SCENES.MENU);
        this.scene.setVisible(false);
        this.juke.stop(SOUNDS.MUS_FIGHT);
        this.juke.play(SOUNDS.MENU_CLOSE);
    }

    restartFromMenu() {
        this.inMenu = false;
        // The player may have picked a different character: warp them in fresh.
        this.p1.setCharacter(Run.character);
        // Mode for this run: ITCN (Dike / Nwaanyi) or the normal fight.
        this.itcnVariant = Run.itcn ? Run.variant : null;
        this.states[1] = this.itcnVariant ? this.mobState : this.fightState;
        this.mobState.clearWave();
        Hud.setMode(this.itcnVariant ? 'itcn' : 'classic');
        this.placeForMode();
        this.p1.defeated = true;
        this.p1.setAlpha(0);
        this.p2.stopMotion();
        if (!this.p2.defeated) this.p2.endCelebration();
        this.refreshFighterHud();
        // A run that ended on the boss starts over against a regular opponent.
        if (this.isBoss(this.p2)) {
            this.p2.setRandomSprite();
            this.refreshFighterHud();
        }
        // ITCN: Classic drops in fresh for the intro (resetMobRound).
        if (this.itcnVariant) {
            this.p2.defeated = true;
            this.p2.setAlpha(0);
        }
        this.opponentMax = TUNING.HP_MAX;
        this.bossRound = false;
        this.roundsWon = 0;
        this.roundResult = null;
        this.states[1].resetCountToDefault();
        this.playerHP = this.opponentHP = TUNING.HP_MAX;
        this.playerMeter = this.enemyMeter = 0;
        this.updateMeterHud();
        this.healPending = false;
        this.juke.play(SOUNDS.MUS_FIGHT);
    }
}
