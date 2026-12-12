// The game's view of the interconnection (src/config/itcn.v5.js):
//  - whether it is live right now
//  - which Dike Nwaanyi the partner game sent: { character: 'normal' | 'alt' }
// ITCN mode (the Dike / Nwaanyi card) is only offered while both are known.
// The character is kept in localStorage so a reload while still connected keeps
// the card (the partner's message is only delivered once).
import { ITCN_CHARACTERS } from '../config/constants.js';

const STORE_KEY = 'puncher-itcn-character';
const listeners = new Set();

let live = false;
let variant = readStored();

function readStored() {
    try {
        const v = window.localStorage.getItem(STORE_KEY);
        return Object.hasOwn(ITCN_CHARACTERS, v) ? v : null;
    } catch {
        return null;
    }
}

function store(v) {
    try {
        if (v) window.localStorage.setItem(STORE_KEY, v);
        else window.localStorage.removeItem(STORE_KEY);
    } catch {
        // Storage unavailable: the card lasts until reload.
    }
}

function changed() {
    for (const fn of listeners) fn();
}

export const ItcnLink = {
    /** Live interconnection and a known character. */
    get available() { return live && variant !== null; },
    get live() { return live; },

    /** The ITCN character to offer (Dike or Nwaanyi), or null. */
    get character() { return this.available ? ITCN_CHARACTERS[variant] : null; },

    setLive(on) {
        if (live === on) return;
        live = on;
        changed();
    },

    /** ITCN onMessage handler. Ignores anything that isn't { character: 'normal' | 'alt' }. */
    receive(data) {
        const v = data && typeof data === 'object' ? data.character : null;
        if (!Object.hasOwn(ITCN_CHARACTERS, v)) return;
        variant = v;
        store(v);
        changed();
    },

    /** Partner gone: forget the character until it is sent again. */
    disconnected() {
        live = false;
        variant = null;
        store(null);
        changed();
    },

    onChange(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
    }
};
