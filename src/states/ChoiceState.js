import { BaseState } from './BaseState.js';
import { DIFFICULTY, TEXT, TUNING } from '../config/constants.js';
import Save from '../config/gamesave.v2.js';
import { Settings } from '../data/settings.js';
import { awardTrophy, TROPHIES } from '../config/gamejolt.js';
import { MenuWindow } from '../ui/menuWindow.js';
import { Dialogue } from '../ui/dialogue.js';
import ITCN from '../config/itcn.v5.js';

const ENDING_DELAY_MS = 1600; // let the boss's blast-off play out first
const NEXT_DIFFICULTY = { easy: 'normal', normal: 'hard' };
const COMPLETION_TROPHIES = {
    easy: TROPHIES.easyRounds,
    normal: TROPHIES.normalRounds,
    hard: TROPHIES.goHard
};

/**
 * Between rounds.
 *  - Won:  "Keep Going" banner for NEXT_OPPONENT_TIME, then the next round.
 *  - Beat the boss: the player's ending line, then the Complete window → main menu.
 *  - ITCN mode cleared: Dike's ending line, Warrior trophy (+ Dike Nwaanyi on Alt),
 *    Complete window → main menu.
 *  - Lost: Game Over window (Yes = retry this round, No = main menu).
 */
export class ChoiceState extends BaseState {
    init(won) {
        if (won && this.scene.itcnVariant) {
            this.counter.setActive(false);
            this.endingTimer = this.scene.time.delayedCall(ENDING_DELAY_MS, () => this.mobEnding());
            return;
        }
        if (won && this.scene.bossRound) {
            this.counter.setActive(false);
            this.endingTimer = this.scene.time.delayedCall(ENDING_DELAY_MS, () => this.ending());
            return;
        }
        if (won) {
            this.counter.setActive(true).setMaxCount(TUNING.NEXT_OPPONENT_TIME);
            this.counter.resetCount();
            MenuWindow.showBanner(TEXT.TITLE_NEXT, TEXT.SUBTITLE_NEXT);
            return;
        }

        this.counter.setActive(false);
        MenuWindow.openGameOver(this.scene, {
            juke: this.juke,
            title: TEXT.TITLE_RETRY,
            text: TEXT.SUBTITLE_RETRY,
            onYes: () => {
                Save.incRetries();
                this.nextState();
            },
            onNo: () => this.scene.exitToMenu()
        });
    }

    /** Game complete on this difficulty: ending line, record it, then back to the menu. */
    ending() {
        const difficulty = Settings.difficulty;
        void awardTrophy(COMPLETION_TROPHIES[difficulty]);
        this.scene.playEnding(() => {
            const label = DIFFICULTY[difficulty].label;
            const next = NEXT_DIFFICULTY[difficulty];
            const text = next
                ? `You beat Classic on ${label}! Next challenge: ${DIFFICULTY[next].label}.`
                : `You beat Classic on ${label}. Game complete!`;
            MenuWindow.openGameOver(this.scene, {
                juke: this.juke,
                title: TEXT.TITLE_COMPLETE,
                text,
                yesLabel: TEXT.BUTTON_CONTINUE,
                noLabel: null,
                onYes: () => this.scene.exitToMenu()
            });
        });
    }

    /** ITCN wave cleared. Trophies skip simulated (test) connections, like the Interconnected trophy. */
    mobEnding() {
        const alt = this.scene.itcnVariant === 'alt';
        if (!ITCN.getState().isTestConnection) {
            void awardTrophy(TROPHIES.warrior);
            if (alt) void awardTrophy(TROPHIES.dikeNwaanyi);
        }
        this.scene.playEnding(() => {
            MenuWindow.openGameOver(this.scene, {
                juke: this.juke,
                title: TEXT.TITLE_COMPLETE,
                text: TEXT.MOB_COMPLETE(this.scene.mobState.total),
                yesLabel: TEXT.BUTTON_CONTINUE,
                noLabel: null,
                onYes: () => this.scene.exitToMenu()
            });
        });
    }

    update(time, delta) {
        if (this.counter.updateAndCheck(time, delta)) this.nextState();
    }

    reset() {
        super.reset();
        this.endingTimer?.remove(false);
        this.endingTimer = null;
        Dialogue.close();
        MenuWindow.close();
    }
}
