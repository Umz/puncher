import { GAME_ENV, PERSIST_LOCAL_DATA } from './env.js';
import { DIFFICULTY, PLAYER_CHARACTERS, SAVE_NAME } from './constants.js';

const DB_NAME = `${GAME_ENV}-Puncher`;
const DB_VERSION = 1;
const STORE_NAME = `${GAME_ENV}-gamedata-1`;
const SAVE_FILE_KEY = 'save-data';
const PLAY_TIME_SAVE_INTERVAL = 5000;

const countKeys = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const owns = (object, key) => Object.hasOwn(object, key);

function newState() {
    return {
        maxRound: 0,
        playTime: 0,
        retries: 0,
        deaths: 0,
        roundsPlayed: 0,
        completed: countKeys(Object.keys(DIFFICULTY)),
        characterSelections: countKeys(PLAYER_CHARACTERS.map((character) => character.id)),
        selectedCharacter: PLAYER_CHARACTERS[0].id,
        settings: { music: 1, sfx: 1, difficulty: 'easy' }
    };
}

function copyState(state) {
    return {
        ...state,
        completed: { ...state.completed },
        characterSelections: { ...state.characterSelections },
        settings: { ...state.settings }
    };
}

function validateSetting(key, value) {
    if (key === 'difficulty') return typeof value === 'string' && owns(DIFFICULTY, value);
    if (key === 'music' || key === 'sfx') {
        return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
    }
    return false;
}

function readState(loaded) {
    if (!loaded || typeof loaded !== 'object' || Array.isArray(loaded)) {
        throw new Error('Saved game data is invalid.');
    }
    const next = newState();
    for (const key of ['maxRound', 'playTime', 'retries', 'deaths', 'roundsPlayed']) {
        if (!owns(loaded, key)) continue;
        const value = loaded[key];
        if (key === 'playTime'
            ? typeof value !== 'number' || !Number.isFinite(value) || value < 0
            : !isCount(value)) {
            throw new Error(`Invalid saved value for ${key}.`);
        }
        next[key] = value;
    }
    for (const key of ['completed', 'characterSelections']) {
        if (!owns(loaded, key)) continue;
        let value = loaded[key];
        if (key === 'completed' && Array.isArray(value)) {
            if (!value.every((difficulty) => typeof difficulty === 'string' && owns(next.completed, difficulty))) {
                throw new Error('Invalid saved value for completed.');
            }
            value = Object.fromEntries(value.map((difficulty) => [difficulty, 1]));
        }
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error(`Invalid saved value for ${key}.`);
        }
        for (const name of Object.keys(next[key])) {
            if (!owns(value, name)) continue;
            if (!isCount(value[name])) throw new Error(`Invalid saved value for ${key}.${name}.`);
            next[key][name] = value[name];
        }
    }
    if (owns(loaded, 'selectedCharacter')) {
        if (typeof loaded.selectedCharacter !== 'string' || !owns(next.characterSelections, loaded.selectedCharacter)) {
            throw new Error('Invalid saved value for selectedCharacter.');
        }
        next.selectedCharacter = loaded.selectedCharacter;
    }
    if (owns(loaded, 'settings')) {
        if (!loaded.settings || typeof loaded.settings !== 'object' || Array.isArray(loaded.settings)) {
            throw new Error('Invalid saved value for settings.');
        }
        for (const key of Object.keys(next.settings)) {
            if (!owns(loaded.settings, key)) continue;
            if (!validateSetting(key, loaded.settings[key])) throw new Error(`Invalid saved value for settings.${key}.`);
            next.settings[key] = loaded.settings[key];
        }
    }
    return next;
}

let stateFile = newState();
let savefile = {};
let writeQueue = Promise.resolve();
let unsavedPlayTime = 0;
let persistenceReady = !PERSIST_LOCAL_DATA;

function openDB() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error('IndexedDB is not supported by this browser.'));
            return;
        }
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);
        let blocked = false;
        request.onupgradeneeded = () => {
            if (!request.result.objectStoreNames.contains(STORE_NAME)) {
                request.result.createObjectStore(STORE_NAME);
            }
        };
        request.onsuccess = () => {
            const db = request.result;
            if (blocked) {
                db.close();
                return;
            }
            db.onversionchange = () => db.close();
            resolve(db);
        };
        request.onerror = () => reject(request.error);
        request.onblocked = () => {
            blocked = true;
            reject(new Error('Database upgrade is blocked by another tab.'));
        };
    });
}

export default class SaveData {
    static async Load() {
        if (!PERSIST_LOCAL_DATA) return true;
        await writeQueue;
        persistenceReady = false;
        let db;
        try {
            db = await openDB();
            const loaded = await new Promise((resolve, reject) => {
                const transaction = db.transaction(STORE_NAME, 'readonly');
                const request = transaction.objectStore(STORE_NAME).get(SAVE_FILE_KEY);
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
                transaction.onabort = () => reject(transaction.error || new Error('Load transaction aborted.'));
            });
            if (loaded !== undefined) {
                stateFile = readState(loaded);
                savefile = copyState(stateFile);
            } else {
                stateFile = newState();
                try {
                    const legacy = window.sessionStorage?.getItem(SAVE_NAME);
                    if (legacy) stateFile = readState(JSON.parse(legacy));
                } catch (error) {
                    console.warn('SaveData: Could not import session data.', error);
                }
            }
            persistenceReady = true;
            if (loaded === undefined) await this.Save();
            return true;
        } catch (error) {
            console.error('SaveData: Could not load game data; persistence is disabled for this session.', error);
            return false;
        } finally {
            if (db) db.close();
        }
    }

    static Save() {
        if (!PERSIST_LOCAL_DATA) return Promise.resolve(true);
        if (!persistenceReady) return Promise.resolve(false);
        const snapshot = copyState(stateFile);
        unsavedPlayTime = 0;
        writeQueue = writeQueue.then(async () => {
            let db;
            try {
                db = await openDB();
                await new Promise((resolve, reject) => {
                    const transaction = db.transaction(STORE_NAME, 'readwrite');
                    transaction.objectStore(STORE_NAME).put(snapshot, SAVE_FILE_KEY);
                    transaction.oncomplete = resolve;
                    transaction.onabort = () => reject(transaction.error || new Error('Save transaction aborted.'));
                    transaction.onerror = () => reject(transaction.error);
                });
                savefile = copyState(snapshot);
                return true;
            } catch (error) {
                unsavedPlayTime = Math.max(unsavedPlayTime, stateFile.playTime - (savefile.playTime ?? 0));
                console.error('SaveData: Could not save game data.', error);
                return false;
            } finally {
                if (db) db.close();
            }
        });
        return writeQueue;
    }

    static setMaxRound(round) {
        if (!isCount(round)) throw new RangeError('Max round must be a non-negative integer.');
        stateFile.maxRound = Math.max(stateFile.maxRound, round);
        void this.Save();
    }

    static getMaxRound() { return stateFile.maxRound; }

    static addPlayTime(ms) {
        if (!Number.isFinite(ms) || ms < 0) throw new RangeError('Play time must be a non-negative finite number.');
        stateFile.playTime += ms;
        unsavedPlayTime += ms;
        if (unsavedPlayTime >= PLAY_TIME_SAVE_INTERVAL) void this.Save();
    }

    static incRetries() {
        stateFile.retries++;
        void this.Save();
    }

    static incDeaths() {
        stateFile.deaths++;
        void this.Save();
    }

    static incRoundsPlayed() {
        stateFile.roundsPlayed++;
        void this.Save();
    }

    static completeDifficulty(key) {
        if (!owns(stateFile.completed, key)) throw new RangeError(`Unknown difficulty: ${key}`);
        stateFile.completed[key]++;
        void this.Save();
    }

    static isComplete(key) { return owns(stateFile.completed, key) && stateFile.completed[key] > 0; }

    static selectCharacter(key) {
        if (!owns(stateFile.characterSelections, key)) throw new RangeError(`Unknown character: ${key}`);
        stateFile.selectedCharacter = key;
        stateFile.characterSelections[key]++;
        void this.Save();
    }

    static get character() {
        return PLAYER_CHARACTERS.find((character) => character.id === stateFile.selectedCharacter);
    }

    static setSetting(key, value) {
        if (!validateSetting(key, value)) throw new RangeError(`Invalid setting: ${key}`);
        stateFile.settings[key] = value;
        void this.Save();
    }

    static get data() { return stateFile; }
    static get file() { return savefile; }
}
