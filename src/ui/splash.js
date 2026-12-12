// Splash screen flow (DOM): "Loading.." → "Press SPACE to Play" → wait for
// any key or pointer/touch → callback. That first interaction is the user
// gesture browsers require before audio can play.
import { DOM, TEXT } from '../config/constants.js';
import { UI } from './ui.js';

const FADE_MS = 500;
const IGNORED_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab']);

export const Splash = {
    /**
     * Assets are loaded: prompt the player and wait for one interaction.
     * @param {(source: 'key'|'pointer') => void} onStart called once, inside the gesture.
     * @param {() => void} onHidden called after the fade-out finishes.
     */
    ready(onStart, onHidden) {
        const container = UI.get(DOM.SPLASH);
        UI.setText(DOM.SPLASH_STATUS, TEXT.SPLASH_READY);
        UI.addClass(container, DOM.SPLASH_READY_CLASS);

        let done = false;
        const start = (source) => {
            if (done) return;
            done = true;
            window.removeEventListener('keydown', onKey);
            container.removeEventListener('pointerdown', onPointer);
            onStart(source);
            UI.addClass(container, DOM.SPLASH_HIDE_CLASS);
            window.setTimeout(() => {
                container.style.display = 'none';
                onHidden();
            }, FADE_MS);
        };
        // Events are left to propagate: Phaser's own body listeners must see
        // this gesture to clear its `sound.locked` flag. The Menu scene starts
        // only after the fade, so this key can't also select a menu item.
        const onKey = (e) => {
            if (e.repeat || IGNORED_KEYS.has(e.key)) return;
            if (e.key === ' ') e.preventDefault(); // no page scroll
            start('key');
        };
        const onPointer = (e) => start('pointer');

        window.addEventListener('keydown', onKey);
        container.addEventListener('pointerdown', onPointer);
    }
};
