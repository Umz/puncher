import phaserScriptUrl from './lib/phaser.min.js?url';
import { DIM } from './config/constants.js';
import { ITCN_API_BASE_URL, ITCN_GAME_KEY } from './config/env.js';
import ITCN from './config/itcn.v5.js';
import { awardTrophy, TROPHIES } from './config/gamejolt.js';
import SaveData from './config/gamesave.v2.js';
import { ItcnLink } from './data/itcnLink.js';
import { buildUI } from './ui/ui.js';
import { Hud } from './ui/hud.js';
import './css/style.css';

buildUI();

window.addEventListener('pagehide', () => { void SaveData.Save(); });

ITCN.init({
    gameKey: ITCN_GAME_KEY,
    dbName: 'itcn-platform-punch-off',
    apiBaseUrl: ITCN_API_BASE_URL,
    onConnected: () => {
        ItcnLink.setLive(true);
        if (!ITCN.getState().isTestConnection) {
            void awardTrophy(TROPHIES.interconnected);
        }
    },
    onDisconnected: () => ItcnLink.disconnected(),
    // The partner game (Dike Nwaanyi) sends { character: 'normal' | 'alt' }.
    onMessage: (data) => ItcnLink.receive(data),
    onError: (error) => console.warn('[ITCN] Interconnection error:', error.message || error)
}).catch((error) => console.warn('[ITCN] Could not initialize:', error.message || error));

async function startGame() {
    // Load the vendored UMD build as a classic script before evaluating scenes
    // that extend Phaser.Scene. Vite emits the script as a dist asset via ?url.
    await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = phaserScriptUrl;
        script.onload = resolve;
        script.onerror = () => reject(new Error('Failed to load Phaser.'));
        document.head.appendChild(script);
    });

    const [
        { PreloadScene },
        { BackgroundScene },
        { GameScene },
        { MenuScene }
    ] = await Promise.all([
        import('./scenes/PreloadScene.js'),
        import('./scenes/BackgroundScene.js'),
        import('./scenes/GameScene.js'),
        import('./scenes/MenuScene.js')
    ]);

    // Widen the playfield on ultra-wide screens (measured once, as in v1).
    const aspect = window.innerWidth / window.innerHeight;
    if (aspect > 2) DIM.WIDTH = Math.ceil(DIM.HEIGHT * aspect);

    window.game = new Phaser.Game({
        type: Phaser.AUTO,
        pixelArt: true,
        backgroundColor: '#0f1846',
        scale: {
            mode: Phaser.Scale.FIT,
            autoCenter: Phaser.Scale.CENTER_BOTH,
            width: DIM.WIDTH,
            height: DIM.HEIGHT,
            parent: 'phaser-game'
        },
        // Order matters: Menu renders above Game, Game above Background.
        scene: [PreloadScene, BackgroundScene, GameScene, MenuScene]
    });

    // Keep the DOM HUD layer sized and positioned over the canvas.
    window.game.events.once(Phaser.Core.Events.READY, () => Hud.attach(window.game.canvas));
}

startGame().catch((error) => console.error('Unable to start Platform Punch Off:', error));
