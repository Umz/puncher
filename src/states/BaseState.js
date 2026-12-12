import { EVENTS } from '../config/constants.js';
import { Counter } from '../utils/counter.js';
import { Controls } from '../input/controls.js';

export class BaseState {
    constructor(scene) {
        this.scene = scene;
        this.juke = scene.juke;
        this.counter = new Counter();
        this.controls = new Controls(scene);
    }

    init() {}
    update(time, delta) {}

    nextState(arg) {
        this.fireEvent(EVENTS.NEXT_STATE, arg);
    }

    reset() {
        this.counter.resetCount();
        this.controls.clear();
    }

    fireEvent(name, arg) {
        this.scene.events.emit(name, arg);
    }

    playSound(entry) {
        this.juke.play(entry);
    }
}
