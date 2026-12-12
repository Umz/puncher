import test from 'node:test';
import assert from 'node:assert/strict';

let stored;
const indexedDB = {
    open() {
        const request = {};
        queueMicrotask(() => {
            request.result = {
                objectStoreNames: { contains: () => true },
                close() {},
                transaction() {
                    const transaction = {
                        objectStore() {
                            return {
                                get() {
                                    const result = {};
                                    queueMicrotask(() => {
                                        result.result = structuredClone(stored);
                                        result.onsuccess();
                                    });
                                    return result;
                                },
                                put(value) {
                                    const snapshot = structuredClone(value);
                                    queueMicrotask(() => {
                                        stored = snapshot;
                                        transaction.oncomplete();
                                    });
                                }
                            };
                        }
                    };
                    return transaction;
                }
            };
            request.onsuccess();
        });
        return request;
    }
};

globalThis.window = { indexedDB };
globalThis.document = { hidden: false };
globalThis.Phaser = { Scene: class {}, GameObjects: { Sprite: class {} } };

const { default: SaveData } = await import('../src/config/gamesave.v2.js');
const { Settings } = await import('../src/data/settings.js');
const { GameScene } = await import('../src/scenes/GameScene.js');
const { ChoiceState } = await import('../src/states/ChoiceState.js');
const { FightState } = await import('../src/states/FightState.js');
const { MenuWindow } = await import('../src/ui/menuWindow.js');
const { Hud } = await import('../src/ui/hud.js');
const { Swipe } = await import('../src/input/swipe.js');

test('existing session progress is imported only when no IndexedDB save exists', async () => {
    stored = undefined;
    window.sessionStorage = {
        getItem: () => JSON.stringify({ maxRound: 5, retries: 2, completed: ['normal'] })
    };
    assert.equal(await SaveData.Load(), true);
    assert.equal(stored.maxRound, 5);
    assert.equal(stored.retries, 2);
    assert.deepEqual(stored.completed, { easy: 0, normal: 1, hard: 0 });
    stored.maxRound = 7;
    assert.equal(await SaveData.Load(), true);
    assert.equal(SaveData.getMaxRound(), 7);
    delete window.sessionStorage;
});

test('save data migrates old completions and persists stats and settings', async () => {
    stored = { completed: ['easy', 'easy'], playTime: 123.5 };
    assert.equal(await SaveData.Load(), true);
    assert.deepEqual(SaveData.data.completed, { easy: 1, normal: 0, hard: 0 });
    assert.equal(SaveData.character.id, 'ugo');

    SaveData.completeDifficulty('easy');
    SaveData.completeDifficulty('normal');
    SaveData.completeDifficulty('hard');
    SaveData.selectCharacter('ugo');
    SaveData.selectCharacter('ugo');
    SaveData.selectCharacter('ganiru');
    SaveData.incRetries();
    SaveData.incDeaths();
    SaveData.incRoundsPlayed();
    SaveData.addPlayTime(500);
    Settings.set('music', 0.4);
    Settings.set('sfx', 0.25);
    Settings.set('difficulty', 'hard');
    assert.equal(await SaveData.Save(), true);
    assert.equal(await SaveData.Load(), true);

    assert.deepEqual(SaveData.data.completed, { easy: 2, normal: 1, hard: 1 });
    assert.deepEqual(SaveData.data.characterSelections, { ugo: 2, ganiru: 1 });
    assert.equal(SaveData.character.id, 'ganiru');
    assert.deepEqual(SaveData.data.settings, { music: 0.4, sfx: 0.25, difficulty: 'hard' });
    assert.equal(Settings.timeScale, 0.7);
    assert.equal(SaveData.data.playTime, 623.5);
    assert.equal(SaveData.data.retries, 1);
    assert.equal(SaveData.data.deaths, 1);
    assert.equal(SaveData.data.roundsPlayed, 1);
    assert.equal(SaveData.isComplete('easy'), true);
    assert.throws(() => SaveData.selectCharacter('unknown'), RangeError);
});

test('gameplay timer excludes paused, menu, preview and hidden time', async () => {
    const ready = { update() {} };
    const fight = { update() {} };
    const choice = { update() {} };
    const scene = {
        states: [ready, fight, choice],
        state: fight,
        hudPreview: false,
        inMenu: false,
        isPaused: false,
        foregroundClouds: [],
        updateResumeCountdown() {}
    };
    const before = SaveData.data.playTime;
    GameScene.prototype.update.call(scene, 0, 100);
    scene.state = ready;
    GameScene.prototype.update.call(scene, 0, 100);
    scene.state = fight;
    scene.isPaused = true;
    GameScene.prototype.update.call(scene, 0, 100);
    scene.isPaused = false;
    scene.inMenu = true;
    GameScene.prototype.update.call(scene, 0, 100);
    scene.inMenu = false;
    scene.hudPreview = true;
    GameScene.prototype.update.call(scene, 0, 100);
    scene.hudPreview = false;
    document.hidden = true;
    GameScene.prototype.update.call(scene, 0, 100);
    document.hidden = false;
    scene.state = choice;
    scene.roundResult = false;
    GameScene.prototype.update.call(scene, 0, 100);
    scene.roundResult = true;
    scene.bossRound = false;
    GameScene.prototype.update.call(scene, 0, 100);
    scene.bossRound = true;
    GameScene.prototype.update.call(scene, 0, 100);
    const isOpen = Object.getOwnPropertyDescriptor(MenuWindow, 'isOpen');
    Object.defineProperty(MenuWindow, 'isOpen', { configurable: true, get: () => true });
    try {
        GameScene.prototype.update.call(scene, 0, 100);
    } finally {
        Object.defineProperty(MenuWindow, 'isOpen', isOpen);
    }
    assert.equal(SaveData.data.playTime, before + 400);
});

test('each fight start counts a round, including retries and the boss', async () => {
    const original = {
        enable: Swipe.enable, onSpecial: Hud.onSpecial,
        setLaneVisible: Hud.setLaneVisible, lane: Hud.lane
    };
    Swipe.enable = () => {};
    Hud.onSpecial = () => {};
    Hud.setLaneVisible = () => {};
    Hud.lane = { clear() {} };
    try {
        const controls = { on() { return this; } };
        const fight = { controls, lastButtons: [], reschedule() {} };
        const before = SaveData.data.roundsPlayed;
        FightState.prototype.init.call(fight);
        FightState.prototype.init.call(fight);
        FightState.prototype.init.call(fight);
        assert.equal(SaveData.data.roundsPlayed, before + 3);
    } finally {
        Object.assign(Swipe, { enable: original.enable });
        Object.assign(Hud, { onSpecial: original.onSpecial, setLaneVisible: original.setLaneVisible, lane: original.lane });
    }
    await SaveData.Save();
});

test('round results record deaths and repeated boss completions', async () => {
    const original = { setPausable: Hud.setPausable, hide: Hud.hide };
    Hud.setPausable = () => {};
    Hud.hide = () => {};
    try {
        const scene = {
            playerHP: 0, opponentHP: 1, roundsWon: 0, bossRound: false,
            state: { increaseDifficulty() {} },
            updateHealthHud() {}, setSlowMo() {}, events: { emit() {} }
        };
        const deaths = SaveData.data.deaths;
        const completions = SaveData.data.completed.hard;
        GameScene.prototype.checkRoundOver.call(scene);
        assert.equal(SaveData.data.deaths, deaths + 1);
        scene.playerHP = 1;
        scene.opponentHP = 0;
        scene.bossRound = true;
        GameScene.prototype.checkRoundOver.call(scene);
        GameScene.prototype.checkRoundOver.call(scene);
        assert.equal(SaveData.data.completed.hard, completions + 2);
    } finally {
        Object.assign(Hud, original);
    }
    await SaveData.Save();
});

test('retry is counted only when the player selects yes', async () => {
    const open = MenuWindow.openGameOver;
    let callbacks;
    MenuWindow.openGameOver = (_scene, options) => { callbacks = options; };
    try {
        let next = 0;
        const choice = {
            scene: { bossRound: false, exitToMenu() {} },
            counter: { setActive() {} },
            nextState() { next++; }
        };
        const before = SaveData.data.retries;
        ChoiceState.prototype.init.call(choice, false);
        callbacks.onNo();
        assert.equal(SaveData.data.retries, before);
        callbacks.onYes();
        assert.equal(SaveData.data.retries, before + 1);
        assert.equal(next, 1);
    } finally {
        MenuWindow.openGameOver = open;
    }
    await SaveData.Save();
});

test('invalid saved data does not get overwritten', async () => {
    const error = console.error;
    console.error = () => {};
    try {
        for (const invalid of [{ completed: { easy: -1 } }, { selectedCharacter: 'unknown' }]) {
            stored = invalid;
            assert.equal(await SaveData.Load(), false);
            SaveData.incRetries();
            assert.equal(await SaveData.Save(), false);
            assert.deepEqual(stored, invalid);
        }
    } finally {
        console.error = error;
    }
});
