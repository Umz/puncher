// Millisecond accumulator (port of v1 Counter).
export class Counter {
    constructor() {
        this.counter = 0;
        this.counterMax = 1000;
        this.isRepeating = false;
        this.isActive = true;
    }

    update(time, delta) {
        if (this.isActive) this.counter += delta;
    }

    updateAndCheck(time, delta) {
        this.update(time, delta);
        return this.isComplete();
    }

    setRepeating(v) { this.isRepeating = v; return this; }
    setActive(v) { this.isActive = v; return this; }
    setMaxCount(v) { this.counterMax = v; return this; }
    resetCount() { this.counter = 0; }

    isComplete() {
        if (!this.isRepeating) return this.counter >= this.counterMax;
        if (this.counter >= this.counterMax) {
            this.counter = 0;
            return true;
        }
        return false;
    }
}
