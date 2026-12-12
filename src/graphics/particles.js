// Particle emitter configs. Phaser 4: add.particles(x, y, key, config)
// returns the emitter directly (no ParticleEmitterManager).
import { ASSETS, DIM, TUNING } from '../config/constants.js';

export function makeEmitter(scene, def, x = 0, y = 0) {
    const config = { ...def.config, emitting: false };
    if (def.frame) config.frame = def.frame;
    const emitter = scene.add.particles(x, y, def.key, config);
    emitter.setDepth(def.depth);
    return emitter;
}

// Configs are functions so they read DIM.WIDTH after main.js has set it.
export const EMITTERS = {
    WIND: () => ({
        key: ASSETS.TX_WIND,
        depth: DIM.DEPTH_WIND_PARTICLE,
        config: {
            scaleX: { start: 1, end: 0 },
            scaleY: { start: 1, end: 0 },
            alpha: { start: 0.5, end: 0 },
            lifespan: 1500,
            frequency: 50
        }
    }),
    DUST: () => ({
        key: ASSETS.TX_DUST,
        depth: DIM.DEPTH_DUST_PARTICLE,
        config: {
            speedX: { min: -40, max: -2 },
            speedY: { min: -24, max: -8 },
            alpha: { start: 0.5, end: 0 },
            rotate: { start: 0, end: 360 },
            lifespan: 2500,
            emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(0, 0, DIM.WIDTH, DIM.HEIGHT) },
            frequency: 500
        }
    }),
    // Rocks crumbling off the platform's underside. `source` is any object with
    // getRandomPoint(point) in emitter-local coordinates (see GameScene).
    PLATFORM: (source) => ({
        key: ASSETS.TX_ROCK,
        depth: DIM.DEPTH_PLATFORM_PARTICLE,
        config: {
            speedY: { min: 1, max: 12 },
            speedX: { min: -4, max: 4 },
            rotate: { start: 0, end: 180 },
            gravityY: 120,
            lifespan: 3000,
            emitZone: { type: 'random', source },
            frequency: TUNING.PLATFORM_ROCK_MS
        }
    }),
    // Streak left behind a fighter blasted off the platform.
    KO_TRAIL: () => ({
        key: ASSETS.TX_SPARK,
        depth: DIM.DEPTH_FX_HIT,
        config: {
            speed: { min: 4, max: 20 },
            scale: { start: 1.2, end: 0 },
            alpha: { start: 0.9, end: 0 },
            lifespan: 380,
            frequency: 18
        }
    }),
    // Burst at the screen edge where a knocked-out fighter leaves.
    KO_BURST: () => ({
        key: ASSETS.TX_SPARK,
        depth: DIM.DEPTH_BLAST,
        config: {
            speed: { min: 60, max: 260 },
            scale: { start: 1.6, end: 0 },
            alpha: { start: 1, end: 0 },
            lifespan: 600,
            frequency: -1
        }
    }),
    HIT_RIGHT: () => hit(1),
    HIT_LEFT: () => hit(-1)
};

function hit(dir) {
    const a = 0.4 * DIM.WIDTH * dir;
    const b = 0.6 * DIM.WIDTH * dir;
    return {
        key: ASSETS.TX_SPARK,
        depth: DIM.DEPTH_FX_HIT,
        config: {
            speedX: { min: Math.min(a, b), max: Math.max(a, b) },
            speedY: { min: -96, max: 96 },
            alpha: { start: 1, end: 0.5 },
            lifespan: 750,
            frequency: -1
        }
    };
}
