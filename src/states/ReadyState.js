import { BaseState } from './BaseState.js';
import { DOM, SOUNDS, TUNING } from '../config/constants.js';
import { UI } from '../ui/ui.js';
import { Hud } from '../ui/hud.js';

/**
 * "Get Ready." before each round. On the boss round (and in ITCN mode) Classic
 * drops in and his cutscene plays first; the Get Ready timer only starts once
 * it's done.
 */
export class ReadyState extends BaseState {
    constructor(scene) {
        super(scene);
        this.counter.setMaxCount(TUNING.READY_TIME);
        this.holding = false;
        this.startIntro = () => {
            const release = () => this.release();
            if (this.scene.itcnVariant) this.scene.playMobIntro(release);
            else this.scene.playBossIntro(release);
        };
    }

    init() {
        const scene = this.scene;
        scene.resetRound();
        this.holding = scene.bossRound || !!scene.itcnVariant;
        if (!this.holding) {
            UI.show(DOM.HUD_READY);
            return;
        }
        Hud.setPausable(false);
        if (scene.p2Landing) scene.events.once('opponent-landed', this.startIntro);
        else this.startIntro();
    }

    release() {
        this.holding = false;
        this.counter.resetCount();
        Hud.setPausable(true);
        UI.show(DOM.HUD_READY);
    }

    update(time, delta) {
        if (this.holding) return;
        if (this.counter.updateAndCheck(time, delta)) {
            this.nextState();
            this.playSound(SOUNDS.GAME_START);
        }
    }

    reset() {
        super.reset();
        this.scene.events.off('opponent-landed', this.startIntro);
        this.holding = false;
        UI.hide(DOM.HUD_READY);
    }
}
