// Keyboard bindings for TV remotes + keyboard. Tracks what it binds so
// clear() removes exactly those handlers (v1 leaked Space handlers).
// Arrows, WASD, PC numpad (8 = up) and TV-remote digits (top-row codes, 2 = up).
// Numpad and top-row digits are different key codes, so their opposite
// up/down layouts don't conflict. With NumLock off the numpad sends arrow keys.
// Numbers are raw key codes that Phaser doesn't name; they're matched on 'keydown'.
const KEYS = {
    left: ['LEFT', 'A', 'FOUR', 'NUMPAD_FOUR'],
    right: ['RIGHT', 'D', 'SIX', 'NUMPAD_SIX'],
    up: ['UP', 'W', 'TWO', 'NUMPAD_EIGHT'],
    down: ['DOWN', 'S', 'EIGHT', 'NUMPAD_TWO'],
    // 12 = numpad 5 with NumLock off ("Clear"); Phaser has no name for it.
    action: ['ENTER', 'FIVE', 'SPACE', 'NUMPAD_FIVE', 12],
    back: ['BACKSPACE'],
    escape: ['ESC'],
    pause: ['P']
};

export class Controls {
    constructor(scene) {
        this.keyboard = scene.input.keyboard;
        this.bound = [];
    }

    on(name, fn) {
        for (const key of KEYS[name]) {
            if (typeof key === 'number') {
                const handler = (event) => { if (event.keyCode === key) fn(event); };
                this.keyboard.on('keydown', handler);
                this.bound.push(['keydown', handler]);
            } else {
                const evt = 'keydown-' + key;
                this.keyboard.on(evt, fn);
                this.bound.push([evt, fn]);
            }
        }
        return this;
    }

    clear() {
        for (const [evt, fn] of this.bound) this.keyboard.off(evt, fn);
        this.bound.length = 0;
    }
}
