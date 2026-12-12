import { DIFFICULTY } from '../config/constants.js';
import SaveData from '../config/gamesave.v2.js';

const listeners = new Set();

export const Settings = {
    get music() { return SaveData.data.settings.music; },
    get sfx() { return SaveData.data.settings.sfx; },
    get difficulty() { return SaveData.data.settings.difficulty; },
    get timeScale() { return DIFFICULTY[this.difficulty].timeScale; },
    get hitDamage() { return DIFFICULTY[this.difficulty].hitDamage; },
    get bossRegen() { return DIFFICULTY[this.difficulty].bossRegen; },

    set(key, value) {
        if (key === 'difficulty' && !Object.hasOwn(DIFFICULTY, value)) return;
        if (key === 'music' || key === 'sfx') value = Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
        if (SaveData.data.settings[key] === value) return;
        SaveData.setSetting(key, value);
        for (const fn of listeners) fn(key, value);
    },

    onChange(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
    }
};
