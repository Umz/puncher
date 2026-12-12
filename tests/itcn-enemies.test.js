import test from 'node:test';
import assert from 'node:assert/strict';

class Sprite {
    constructor(scene) {
        this.scene = scene;
        this.anims = { stop() {} };
    }
    setScale() { return this; }
    setDepth() { return this; }
    setTexture(texture) { this.texture = texture; return this; }
    setFlipX() { return this; }
    setOrigin() { return this; }
    setFrame() { return this; }
}

let choice = 0;
globalThis.Phaser = {
    Scene: class {},
    GameObjects: { Sprite },
    Utils: { Array: { GetRandom: (items) => items[choice] } }
};
globalThis.window = { localStorage: { getItem: () => null } };
globalThis.document = {
    createElement: () => ({
        getContext: () => ({
            clearRect() {},
            drawImage() {},
            getImageData: () => ({ data: new Uint8Array(32 * 32 * 4) })
        })
    })
};

const { ITCN_ENEMY_VARIANTS } = await import('../src/config/constants.js');
const ITCN = (await import('../src/config/itcn.v5.js')).default;
const { Settings } = await import('../src/data/settings.js');
const { PreloadScene } = await import('../src/scenes/PreloadScene.js');
const { ChoiceState } = await import('../src/states/ChoiceState.js');
const { MobState } = await import('../src/states/MobState.js');
const { Hud } = await import('../src/ui/hud.js');
const { MenuWindow } = await import('../src/ui/menuWindow.js');

test('interconnected opponents are loaded, animated, and spawned from the two girl sheets', () => {
    const loaded = [];
    const animations = [];
    const preload = new PreloadScene();
    preload.load = {
        atlas() {}, image() {}, audio() {},
        spritesheet: (key, url, frames) => loaded.push({ key, url, frames })
    };
    preload.anims = {
        generateFrameNumbers: (key, range) => ({ key, ...range }),
        create: (animation) => animations.push(animation)
    };
    preload.preload();
    preload.createAnimations();

    const frame = {
        cutX: 0, cutY: 0, cutWidth: 32, cutHeight: 32,
        source: { image: {} }
    };
    const scene = {
        input: { keyboard: {} },
        p1: { startX: 320, baseY: 100 },
        floater: { riders: [] },
        textures: { getFrame: () => frame },
        add: { image: () => ({ setDepth() { return this; } }), existing() {} },
        tweens: { add() {} }
    };
    const mob = new MobState(scene);
    for (const [index, filename] of ['enemy_girl1.png', 'enemy_girl2.png'].entries()) {
        const variant = ITCN_ENEMY_VARIANTS[index];
        assert.ok(loaded.some((sheet) => sheet.key === variant.texture
            && sheet.url === `assets/sprites/${filename}`
            && sheet.frames.frameWidth === 32 && sheet.frames.frameHeight === 32));
        assert.ok(animations.some((animation) => animation.key === `${variant.animationPrefix}-idle`
            && animation.frames.key === variant.texture));
        choice = index;
        scene.itcnVariant = index === 0 ? 'normal' : 'alt';
        mob.spawn(index === 0 ? -1 : 1);
        assert.equal(scene.floater.riders[index].texture, variant.texture);
    }
    assert.equal(ITCN_ENEMY_VARIANTS.length, 2);
});

test('wave counts, spawn limits, victory and completion text follow difficulty', (t) => {
    let hudText;
    let completionText;
    t.mock.method(Hud, 'setRound', (text) => { hudText = text; });
    t.mock.method(ITCN, 'getState', () => ({ isTestConnection: true }));
    t.mock.method(MenuWindow, 'openGameOver', (_scene, options) => { completionText = options.text; });

    for (const [difficulty, total] of [['easy', 30], ['normal', 50], ['hard', 100]]) {
        Settings.set('difficulty', difficulty);
        let wins = 0;
        const scene = {
            input: { keyboard: {} },
            p1: { startX: 320 },
            floater: { riders: [] },
            itcnVariant: 'normal',
            regen() {},
            endMob: () => { wins++; },
            playEnding: (done) => done()
        };
        const mob = scene.mobState = new MobState(scene);
        scene.state = mob;
        mob.updateCount();
        assert.equal(hudText, `${total} left`);
        assert.equal(mob.remaining, total);

        let spawns = 0;
        mob.trySpawn = () => { spawns++; };
        mob.updateMarker = () => {};
        mob.clock = 0;
        mob.nextSpawnAt = 0;
        mob.nextAttackAt = Infinity;
        mob.spawned = total - 1;
        mob.update(0, 1);
        assert.equal(spawns, 1);
        mob.spawned = total;
        mob.update(0, 1);
        assert.equal(spawns, 1);

        mob.cleared = total - 2;
        mob.reactMs = mob.minReactMs = 1;
        const opponent = () => ({ side: -1, blastOff() {} });
        mob.knockOff(opponent(), { quiet: true });
        assert.equal(wins, 0);
        assert.equal(mob.remaining, 1);
        mob.knockOff(opponent(), { quiet: true });
        assert.equal(wins, 1);
        assert.equal(hudText, '0 left');
        new ChoiceState(scene).mobEnding();
        assert.equal(completionText, `You cleared all ${total} opponents!`);

        mob.clearWave();
        assert.equal(mob.remaining, total);
        assert.equal(mob.spawned, 0);
    }
});
