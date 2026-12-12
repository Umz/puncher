// Thin sound wrapper: caps concurrent instances per key at 5, restarts music
// rather than layering it, and applies the Music / Sound FX volume settings.
import { Settings } from '../data/settings.js';

const category = (entry) => (entry.music ? Settings.music : Settings.sfx);

export class Jukebox {
    constructor(scene) {
        this.sound = scene.sound;
    }

    play(entry) {
        const { key, config, music } = entry;
        if (music) this.stop(entry);
        if (this.sound.getAll(key).length >= 5) return;
        const volume = (config?.volume ?? 1) * category(entry);
        this.sound.play(key, { ...config, volume });
    }

    stop(entry) {
        this.sound.stopByKey(entry.key);
    }

    // Re-apply the category volume to sounds already playing (slider moved).
    refresh(entry) {
        const volume = (entry.config?.volume ?? 1) * category(entry);
        for (const s of this.sound.getAll(entry.key)) s.setVolume(volume);
    }
}
