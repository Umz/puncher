import { ASSETS, BOSS, CLOUD_LAYERS, ITCN_CHARACTERS, ITCN_ENEMY_VARIANTS, ENEMY_VARIANTS, FAIRY, PLAYER_CHARACTERS, SCENES, SOUNDS, SPACE_ANIMS, SPACE_SHEETS } from '../config/constants.js';
import { addPixelTexture, PIXEL_TEXTURES } from '../graphics/pixelArt.js';
import { Splash } from '../ui/splash.js';
import { Jukebox } from '../audio/jukebox.js';
import Save from '../config/gamesave.v2.js';

export class PreloadScene extends Phaser.Scene {
    constructor() {
        super(SCENES.PRELOAD);
    }

    preload() {
        this.load.image(ASSETS.FG_PLATFORM, 'assets/imgs/platform.png');
        this.load.image(ASSETS.MOB_MARKER, 'assets/imgs/hud_down.png'); // ITCN Normal: next attacker
        for (const layer of CLOUD_LAYERS) {
            this.load.image(layer.texture, layer.url);
        }
        for (const variant of [...PLAYER_CHARACTERS, ...Object.values(ITCN_CHARACTERS), ...ENEMY_VARIANTS, ...ITCN_ENEMY_VARIANTS, BOSS]) {
            this.load.spritesheet(variant.texture, variant.url, {
                frameWidth: 32,
                frameHeight: 32
            });
        }
        if (FAIRY.ENABLED) {
            this.load.spritesheet(ASSETS.FAIRY, FAIRY.URL, { frameWidth: FAIRY.FRAME, frameHeight: FAIRY.FRAME });
        }
        for (const [key, url, frameWidth, frameHeight] of Object.values(SPACE_SHEETS)) {
            this.load.spritesheet(key, url, { frameWidth, frameHeight });
        }
        for (const { key, url } of Object.values(SOUNDS)) {
            this.load.audio(key, url ?? `assets/sounds/${key}.ogg`);
        }
    }

    async create() {
        await Save.Load();
        this.createAnimations();
        this.createGraphics();
        this.scene.launch(SCENES.BACKGROUND);

        const juke = new Jukebox(this);
        const hudPreview = import.meta.env.DEV
            && new URLSearchParams(window.location.search).get('hudPreview') === '1';
        Splash.ready(
            () => {
                // Runs inside the player's gesture: resume Web Audio, then play the jingle.
                this.sound.context?.resume?.();
                juke.play(SOUNDS.SPLASH);
            },
            () => {
                if (hudPreview) {
                    this.scene.launch(SCENES.GAME, { hudPreview: true });
                } else {
                    this.scene.launch(SCENES.MENU);
                }
            }
        );
    }

    createAnimations() {
        for (const variant of [...PLAYER_CHARACTERS, ...Object.values(ITCN_CHARACTERS), ...ENEMY_VARIANTS, ...ITCN_ENEMY_VARIANTS, BOSS]) {
            this.createCharacterAnimations(variant.texture, variant.animationPrefix);
        }
        if (FAIRY.ENABLED) this.createFairyAnimations();
        for (const [key, [sheet, start, end, frameRate, repeat]] of Object.entries(SPACE_ANIMS)) {
            this.anims.create({
                key,
                frames: this.anims.generateFrameNumbers(SPACE_SHEETS[sheet][0], { start, end }),
                frameRate,
                repeat
            });
        }
    }

    // Both character sheets are 6x6 grids of 32px frames.
    createFairyAnimations() {
        for (const [name, [start, count, frameRate, repeat]] of Object.entries(FAIRY.ANIMS)) {
            this.anims.create({
                key: `fairy-${name}`,
                frames: this.anims.generateFrameNumbers(ASSETS.FAIRY, { start, end: start + count - 1 }),
                frameRate,
                repeat
            });
        }
    }

    createCharacterAnimations(texture, prefix) {
        const definitions = [
            { name: 'idle', start: 0, end: 3, frameRate: 8, repeat: -1 },
            { name: 'run', start: 6, end: 11, frameRate: 12, repeat: -1 },
            { name: 'jump', start: 12, end: 14, frameRate: 10, repeat: 0 },
            { name: 'swim', start: 18, end: 23, frameRate: 10, repeat: -1 },
            { name: 'punch', start: 24, end: 26, frameRate: 16, repeat: 0 },
            { name: 'kick', start: 27, end: 28, frameRate: 12, repeat: 0 },
            { name: 'hit', start: 30, end: 30, frameRate: 1, repeat: 0 },
            { name: 'win', start: 31, end: 31, frameRate: 1, repeat: 0 },
            { name: 'ko', start: 32, end: 32, frameRate: 1, repeat: 0 },
            { name: 'duck', start: 33, end: 33, frameRate: 1, repeat: 0 }
        ];

        for (const { name, start, end, frameRate, repeat } of definitions) {
            this.anims.create({
                key: `${prefix}-${name}`,
                frames: this.anims.generateFrameNumbers(texture, { start, end }),
                frameRate,
                repeat
            });
        }
    }

    // Soft white dot used by the wind sprite and its trail.
    createGraphics() {
        // Spark, dust and rock particles (pixel art drawn in code).
        addPixelTexture(this, ASSETS.TX_SPARK, PIXEL_TEXTURES.spark);
        addPixelTexture(this, ASSETS.TX_DUST, PIXEL_TEXTURES.dust);
        addPixelTexture(this, ASSETS.TX_ROCK, PIXEL_TEXTURES.rock);

        const g = this.add.graphics();
        for (let i = 0; i < 5; i++) {
            g.fillStyle(0xffffff, 0.2 * i);
            g.fillCircle(5, 5, 5 - 5 * i * 0.2);
        }
        g.generateTexture(ASSETS.TX_WIND, 15, 15);
        g.destroy();

        // Fighter drop shadow.
        const shadow = this.add.graphics();
        shadow.fillStyle(0x000000, 0.35);
        shadow.fillEllipse(13, 3, 26, 6);
        shadow.generateTexture(ASSETS.TX_SHADOW, 26, 6);
        shadow.destroy();

        // Soft glow for the knockout blast at the screen edge (tinted at use).
        const glow = this.add.graphics();
        for (let i = 0; i < 8; i++) {
            const k = 1 - i / 8;
            glow.fillStyle(0xffffff, 0.14);
            glow.fillEllipse(32, 64, 64 * k, 128 * k);
        }
        glow.generateTexture(ASSETS.TX_BLAST, 64, 128);
        glow.destroy();
    }
}
