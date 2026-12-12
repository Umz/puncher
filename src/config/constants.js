// Keys, IDs and tuning values. Values match v1 unless noted.

export const SAVE_NAME = 'PlatformPuncher_1.0';

export const DOM = {
    SPLASH: 'splash-container',
    SPLASH_STATUS: 'splash-status',
    SPLASH_READY_CLASS: 'splash-ready',
    SPLASH_HIDE_CLASS: 'splash-hide',
    LOGO: 'logo-container',
    MENU: 'menu-container',
    HOW: 'how-container',
    CREDITS: 'credits-container',
    VERSION: 'menu-version',
    MENU_SELECTED: 'menu-active',
    MENU_ITEMS: 'menu-item',
    MENU_POPUP: 'popup-menu',
    MENU_POPUP_BOX: 'menu-info-box',
    HOW_CLOSE: 'how-close',
    CREDITS_CLOSE: 'credits-close',
    MENU_PLAY: 'menu-play',
    MENU_HOW: 'menu-how',
    MENU_OPTIONS: 'menu-options',
    MENU_CREDITS: 'menu-credits',
    HUD: 'hud-container',
    HUD_READY: 'hud-ready',
    HUD_COUNTDOWN: 'hud-countdown',
    PAUSE: 'pause-container',
    PAUSE_BUTTON: 'hud-pause'
};

export const TEXT = {
    SPLASH_LOADING: 'Loading..',
    SPLASH_READY: 'Press SPACE to Play',
    MENU_START: 'Start Game',
    MENU_HOW: 'How to Play',
    MENU_OPTIONS: 'Options',
    MENU_CREDITS: 'Credits',
    TITLE_NEXT: 'Keep Going',
    TITLE_RETRY: 'Game Over',
    SUBTITLE_NEXT: 'Next opponent incoming..',
    SUBTITLE_RETRY: 'You almost had it. Try again?',
    ROUND_BOSS: 'Boss',
    TITLE_COMPLETE: 'Complete!',
    BUTTON_CONTINUE: 'Continue',
    MOB_LEFT: 'left',
    MOB_COMPLETE: (n) => `You cleared all ${n} opponents!`
};

export const SCENES = {
    PRELOAD: 'Preload',
    BACKGROUND: 'Background',
    GAME: 'Game',
    MENU: 'Menu'
};

export const EVENTS = {
    NEXT_STATE: 'game-flow-next-state'
};

export const ASSETS = {
    PLAYER_UGO: 'player-ugo',
    BOSS_CLASSIC: 'boss-classic',
    PLAYER_DIKE: 'player-dike',
    PLAYER_NWAANYI: 'player-nwaanyi',
    MOB_MARKER: 'mob-marker',
    PLAYER_GANIRU: 'player-ganiru',
    TX_SHADOW: 'fighter-shadow',
    FAIRY: 'bg-fairy',
    TX_SKY: 'sky-gradient',
    TX_STAR: 'star-dot',
    TX_SPARKLE: 'star-sparkle',
    TX_CLOUDS_GLOW: 'clouds-glow',
    TX_BLAST: 'blast-glow',
    TX_FRAGMENT: 'platform-fragment',
    BG_CLOUD_6: 'bg_cloud_6',
    BG_CLOUD_2: 'bg_cloud_2',
    BG_CLOUD_5: 'bg_cloud_5',
    ENEMY_TOPLESS: 'enemy-topless',
    ENEMY_TOPLESS_CAP: 'enemy-topless-cap',
    ENEMY_GREEN_TOP: 'enemy-green-top',
    ENEMY_GREEN_BALLY: 'enemy-green-bally',
    ENEMY_GIRL1: 'enemy-girl1',
    ENEMY_GIRL2: 'enemy-girl2',
    TX_ROCK: 'px-rock',            // drawn in code (graphics/pixelArt.js)
    TX_DUST: 'px-dust',
    FG_PLATFORM: 'fg_platform',
    TX_SPARK: 'px-spark',
    TX_WIND: 'wind-circle'
};

// Selectable player characters (character select after Start Game).
export const PLAYER_CHARACTERS = [
    { id: 'ugo', name: 'Ugo', texture: ASSETS.PLAYER_UGO, animationPrefix: 'ugo', url: 'assets/sprites/player_ugo.png',
      description: 'Calm and collected, with a keen eye and sharp reflexes.' },
    { id: 'ganiru', name: 'Ganiru', texture: ASSETS.PLAYER_GANIRU, animationPrefix: 'ganiru', url: 'assets/sprites/player_ganiru.png',
      description: 'Strong and stoic, with powerful hands and legs.' }
];

// Frame indices shared by every 6x6 character sheet.
export const CHARACTER_FRAMES = {
    IDLE: 0,
    PUNCH_REACH: 26,   // last punch frame, fist fully out
    KICK_REACH: 28,    // last kick frame, foot fully out
    JUMP: 13,          // tucked mid-jump (stun stomp)
    DIVE: 18,          // first swim frame: horizontal, head first (special head dive)
    HIT: 30,
    WIN: 31,
    KO: 32,
    DUCK: 33
};
// Interconnected (ITCN) character: Dike Nwaanyi. The partner game sends
// { character: 'normal' | 'alt' }, which decides which one appears on the
// character select (only while the interconnection is live). Picking it plays
// ITCN mode (MobState) instead of the normal fight.
export const ITCN_CHARACTERS = {
    normal: { id: 'dike', name: 'Dike', variant: 'normal', itcn: true, texture: ASSETS.PLAYER_DIKE, animationPrefix: 'dike',
        url: 'assets/sprites/player_dike.png',
        description: 'Young Warrior. Hold the middle against all opponents.' },
    alt: { id: 'nwaanyi', name: 'Nwaanyi', variant: 'alt', itcn: true, texture: ASSETS.PLAYER_NWAANYI, animationPrefix: 'nwaanyi',
        url: 'assets/sprites/player_dike_alt.png',
        description: 'Seasoned Warrior. Hold your ground and defeat all opponents.' }
};

// ITCN mode (MobState): the player holds the centre while opponents jump in from both sides.
export const MOB = {
    TOTAL: { easy: 30, normal: 50, hard: 100 }, // opponents to clear
    MAX_ON_PLATFORM: 4,            // opponents on the platform at once (both sides together)
    SLOTS: [40, 62, 84],           // queue positions per side: distance from the centre, front first
    ALT_FRONT: [36, 58],           // alt: front opponents shuffle to a random distance; the closest strikes
    STRIKE_GAP: 26,                // an attacker closes to this distance before it strikes
    JUMP_MS: 520,                  // jump in from off-screen
    JUMP_PX: 60,                   // height of the jump-in arc
    SHIFT_MS: 220,                 // queue moves up a slot
    SPAWN_EVERY_MS: [350, 700],
    FIRST_ATTACK_MS: 700,          // pause after the first opponent lands
    BETWEEN_ATTACKS_MS: [180, 420],
    PERFECT_FRACTION: 0.35,        // pressing in the last 35% of an attacker's approach is PERFECT
    SPEEDUP: 0.985,                // reaction time × this per opponent cleared
    STUN_MS: 3000,
    normal: { reactMs: 1050, minReactMs: 620, markers: true, toughChance: 0 },
    alt: { reactMs: 700, minReactMs: 400, markers: false, toughChance: 0.3 }
};

// Boss: appears after BOSS.AFTER_ROUNDS wins, with a cutscene (src/data/dialogue.js).
// Beating it completes the game on the current difficulty.
export const BOSS = {
    name: 'Classic',
    texture: ASSETS.BOSS_CLASSIC,
    animationPrefix: ASSETS.BOSS_CLASSIC,
    url: 'assets/sprites/boss_jem.png',
    AFTER_ROUNDS: 10,
    HP: 300                    // % (regular fighters have 100)
};

export const ENEMY_VARIANTS = [
    {
        texture: ASSETS.ENEMY_TOPLESS,
        animationPrefix: ASSETS.ENEMY_TOPLESS,
        url: 'assets/sprites/enemy_topless.png',
        names: ['Max', 'Maddox', 'Mack', 'Miles', 'Mitch']
    },
    {
        texture: ASSETS.ENEMY_TOPLESS_CAP,
        animationPrefix: ASSETS.ENEMY_TOPLESS_CAP,
        url: 'assets/sprites/enemy_topless_cap.png',
        names: ['Richy', 'Rup', 'Robbie', 'Rocky', 'Ryan']
    },
    {
        texture: ASSETS.ENEMY_GREEN_TOP,
        animationPrefix: ASSETS.ENEMY_GREEN_TOP,
        url: 'assets/sprites/enemy_green_top.png',
        names: ['Pete', 'Pablo', 'Pat', 'Parker', 'Porty']
    },
    {
        texture: ASSETS.ENEMY_GREEN_BALLY,
        animationPrefix: ASSETS.ENEMY_GREEN_BALLY,
        url: 'assets/sprites/enemy_green_bally.png',
        names: ['Barry', 'Bally', 'Bobby', 'Bret', 'Brando']
    }
];

export const ITCN_ENEMY_VARIANTS = [
    { name: 'Opponent', texture: ASSETS.ENEMY_GIRL1, animationPrefix: ASSETS.ENEMY_GIRL1,
      url: 'assets/sprites/enemy_girl1.png' },
    { name: 'Opponent', texture: ASSETS.ENEMY_GIRL2, animationPrefix: ASSETS.ENEMY_GIRL2,
      url: 'assets/sprites/enemy_girl2.png' }
];

// Game dimensions. WIDTH is widened for ultra-wide screens (set once in main.js).
export const DIM = {
    WIDTH: 640,
    HEIGHT: 320,
    PLATFORM_WIDTH: 32,
    DEPTH_SHIP: 0.5,           // Background scene: behind the far clouds, so it rises out of them
    DEPTH_CLOUD_TILE: 1,
    DEPTH_AMBIENT: 2.5,        // Background scene: bolts and rising sparks
    DEPTH_FX_ONDA: 6.5,
    DEPTH_FX_SHIELD: 5.5,
    DEPTH_WISPS: 3,
    DEPTH_PLATFORM_GLOW: 3.8,
    DEPTH_CLOUD_LAYER_5: 2,
    DEPTH_WIND_PARTICLE: 2,
    DEPTH_DUST_PARTICLE: 2,
    DEPTH_PLATFORM_PARTICLE: 2,
    DEPTH_PLATFORM: 4,
    DEPTH_SHADOW: 4.5,
    DEPTH_FIGHTER: 5,
    DEPTH_FX_HIT: 6,
    DEPTH_FAIRY_BACK: 3.5,     // behind the platform
    DEPTH_FAIRY_FRONT: 8,      // in front of the platform and fighters, under the front clouds
    DEPTH_BLAST: 7,
    DEPTH_CLOUD_LAYER_2: 9,
    CLOUD_GLOW_PAD: 12,        // transparent rows above the clouds texture so the glow isn't clipped
    PLATFORM_SURFACE_Y: 17,    // rows from the platform image top to the centre of its top surface
    FIGHTER_SPACING: 56        // distance between the fighters' body centres
};

// Sky: vertical gradient, darkest at the top (stops are fractions of the game height).
export const SKY = {
    STOPS: [
        [0, '#0f1846'],
        [0.3, '#203f8c'],
        [0.55, '#4a86d6'],
        [0.75, '#8ac6f4']
    ],
    STARS_PER_CORNER: 46,
    STAR_CLUSTER_RADIUS: 170,  // game px from each top corner
    SPARKLE_SHARE: 0.14        // share of stars drawn as 4-point sparkles
};

// Floating platform: bob, cloud shadow, underside detail, wind wisps.
export const FLOAT = {
    BOB_PX: 3,                 // ± game px
    BOB_PERIOD_S: 3.6,
    GLOW_COLOR: 0xffb050,
    GLOW_PERIOD_S: 2.2,
    WISP_MS: 260,
    // Hovering fragments: x offset from the platform centre, gap below the underside,
    // drift amplitude (px), sway (deg), period (s), shape index.
    FRAGMENTS: [
        { dx: -64, gap: 8, amp: 2, sway: 8, period: 2.6, shape: 0 },
        { dx: -28, gap: 13, amp: 3, sway: 6, period: 3.3, shape: 2 },
        { dx: 26, gap: 10, amp: 2.5, sway: 9, period: 2.9, shape: 1 },
        { dx: 60, gap: 7, amp: 2, sway: 7, period: 3.7, shape: 3 }
    ]
};

// Fairy spectators: 4 more join each round (up to 20) and hover around the platform.
export const FAIRY = {
    ENABLED: false,
    URL: 'assets/sprites/bg_fairy.png',
    FRAME: 24,                 // 5 columns x 6 rows of 24 px frames
    COLUMNS: 5,
    // Sheet rows: [first frame, frame count, fps, repeat]
    ANIMS: {
        idle: [0, 4, 6, -1],
        move: [5, 4, 10, -1],
        blink: [10, 2, 8, 0],
        cheer: [15, 4, 10, -1],
        heal: [20, 4, 8, -1],
        hurt: [25, 1, 1, 0]
    },
    PER_ROUND: 4,
    MAX: 20,
    ENTER_MS: [1800, 2600],    // fly-in time from off-screen
    ENTER_STAGGER_MS: 260,
    WANDER_RADIUS: 26,         // px around each fairy's spot
    WANDER_EVERY_MS: [2200, 5200],
    BLINK_EVERY_MS: [2500, 7000],
    BOB_PX: 2,
    // Where spots may be (game px, relative to the platform centre). Front fairies stay
    // below the fighters / to the sides so they never block the fight or the key lane.
    RING_X: [96, 250],
    BACK_Y: [-110, 40],
    FRONT_Y: [22, 52],
    MAX_Y: 236,                // keep out of the zoomed pause view
    BACK_SCALE: 1,
    FRONT_SCALE: 1.5,
    BACK_TINT: 0xc4cde6
};

// Space Shooter Pack art, packed as horizontal strips (public/assets/fx, /ship).
// [key, url, frameWidth, frameHeight]
export const SPACE_SHEETS = {
    ONDA: ['fx-onda', 'assets/fx/onda.png', 16, 16],
    SHIELD: ['fx-shield', 'assets/fx/shield.png', 60, 64],
    BEAN: ['fx-bean', 'assets/fx/bean.png', 48, 30],
    SHOTER_3: ['fx-shoter-3', 'assets/fx/shoter3.png', 26, 32],
    SHOTER_4: ['fx-shoter-4', 'assets/fx/shoter4.png', 14, 68],
    SHOTER_11: ['fx-shoter-11', 'assets/fx/shoter11.png', 20, 24],
    SHOTER_12: ['fx-shoter-12', 'assets/fx/shoter12.png', 12, 30],
    SHIP: ['bg-ship', 'assets/ship/ship.png', 72, 48],
    FLAME: ['bg-ship-flame', 'assets/ship/flame.png', 14, 64]
};

// Animations made from those strips: key → [sheet, first, last, fps, repeat]
export const SPACE_ANIMS = {
    'fx-onda': ['ONDA', 0, 4, 16, 0],
    'fx-shield': ['SHIELD', 0, 3, 10, -1],
    'fx-bean': ['BEAN', 2, 3, 12, -1],          // the arrowhead frames, in flight
    'fx-shoter-3': ['SHOTER_3', 0, 10, 12, -1],
    'fx-shoter-4': ['SHOTER_4', 0, 2, 8, -1],
    'fx-shoter-11': ['SHOTER_11', 0, 7, 12, -1],
    'fx-shoter-12': ['SHOTER_12', 0, 9, 12, -1],
    'bg-ship': ['SHIP', 0, 6, 10, -1],
    'bg-ship-flame': ['FLAME', 0, 14, 20, -1]
};

// Background life: distant platforms drifting by, the occasional ship launch,
// and atmospheric bolts (bean) and rising sparks (shoter).
export const BACKDROP = {
    PLATFORM_EVERY_MS: [9000, 20000],
    PLATFORM_MAX: 2,
    // Nearness: 0 = furthest (smallest), 1 = closest (biggest). Scale, depth, speed,
    // tint and alpha all follow it, so smaller platforms sit behind, move slower
    // and sink further into the haze.
    PLATFORM_SCALE: [0.3, 0.7],
    PLATFORM_Y: [70, 175],
    PLATFORM_SPEED: [5, 16],               // px/s, furthest → closest (cloud layers drift at 6 and 8)
    PLATFORM_DEPTH: [1.1, 1.9],            // between cloud layer 6 (1) and layer 5 (2)
    PLATFORM_TINT: [0x46527d, 0x8fa3d6],   // distance haze: darker far away (opaque, so overlaps stay solid)
    OCCUPANTS: { none: 0.35, single: 0.35, battle: 0.3 },
    BATTLE_EVERY_MS: [650, 1300],
    SHIP_FIRST_MS: [8000, 15000],
    SHIP_EVERY_MS: [25000, 45000],
    SHIP_MS: 6500,                         // from inside the clouds to off the top
    SHIP_SCALE: [0.55, 0.14],              // shrinks as it leaves for space
    BEAN_EVERY_MS: [4000, 5000],
    BEAN_SPEED: [170, 260],                // px/s, same direction as the wind
    SHOTER_EVERY_MS: [700, 1900],
    SHOTER_SPEED: [28, 60],                // px/s upwards
    SHOTER_KEYS: ['fx-shoter-3', 'fx-shoter-4', 'fx-shoter-11', 'fx-shoter-12']
};

export const TUNING = {
    CLOUD_SPEED: 6,            // px/s (was 12)
    PLATFORM_ROCK_MS: 2600,    // one falling rock every N ms (was 1200)
    READY_TIME: 1500,
    NEXT_OPPONENT_TIME: 3000,
    // Key-lane timing: faster intervals move keys faster and tighten the hit window.
    FIGHT_TIMER_INITIAL: 500,
    RESPONSE_STEP: 40,
    RESPONSE_MIN: 260,
    // Health is a percentage (0–100) for both fighters.
    HP_MAX: 100,
    HIT_DAMAGE: 15,            // an opponent's landed hit on the player (player's hits: DIFFICULTY.hitDamage)
    CHIP_DAMAGE: 5,            // blocking with Back when the key was Forward (not perfect)
    SPECIAL_DAMAGE: 50,        // head-dive special
    REGEN_PER_S: 2,            // both fighters, during the fight
    // Special meters (0–100). Full = Up (special) or Down (stun) is ready.
    METER_MAX: 100,
    METER_PERFECT: 15,         // player: PERFECT attack or block
    METER_BONUS: 25,           // player: BONUS (every 5th correct press in a row)
    METER_ENEMY_MISTAKE: 20,   // enemy: player missed or pressed the wrong key
    ENEMY_MOVE_DELAY_MS: 600,  // enemy waits this long after its meter fills
    STUN_KEYS: 3,              // keys turned free (enemy stunned) or crossed (player stunned)
    // Special head dive: slow motion and zoom.
    SPECIAL_ZOOM: 1.7,
    SPECIAL_SLOWMO: 0.3,
    SPECIAL_CHARGE_MS: 520,
    SPECIAL_DIVE_MS: 240,      // game time; slowed by SPECIAL_SLOWMO
    SPECIAL_CAMERA_MS: 320,
    // Stun: the attacker stomps the platform.
    STUN_HOPS: 3,
    STUN_HOP_PX: 22,
    STUN_HOP_MS: 300,
    STUN_SHAKE_INTENSITY: 0.05,
    STUN_QUAKE_PX: 6,
    // Key lane (game px; the HUD is scaled to the canvas).
    LANE_SPACING: 40,          // distance between keys = width of the hit box
    LANE_KEYS_AHEAD: 8,        // keys kept queued to the right of the box
    PERFECT_FRACTION: 1 / 3,   // central third of the hit window
    BONUS_STREAK: 5,           // BONUS every N correct presses in a row
    SWIPE_MIN_PX: 24,          // CSS px of horizontal drag needed for a swipe
    PAUSE_ZOOM: 4.5,           // high enough that the platform, its fragments and glow are out of the paused view
    PAUSE_CAMERA_MS: 600,
    RESUME_COUNTDOWN: 3,       // seconds
    // Strikes: lunge until the fist/foot meets the defender's body.
    STRIKE_OUT_MS: 80,
    STRIKE_HOLD_MS: 50,
    STRIKE_BACK_MS: 100,
    KICK_CHANCE: 0.3,          // share of strikes that are kicks (rest are punches)
    RECOIL_HIT_PX: 6,
    RECOIL_BLOCK_PX: 3,
    // Defeat: Smash-style blast-off.
    BLAST_HITSTOP_MS: 110,
    BLAST_MS: 650,
    FLASH_COLOR: 0xcccccc,
    FLASH_MS: 150,
    WARP_MS: 500,
    // Opponents drop in from behind the round box (Smash Bros. style).
    DROP_START_Y: 26,          // game y of the feet when the warp appears (behind the round box)
    DROP_HOVER_MS: 160,
    DROP_FALL_MS: 380,
    DROP_LAND_MS: 140,
    SHAKE_MS: 100,
    SHAKE_INTENSITY: 0.02,
    HIT_PARTICLES: 70
};

// Bottom-aligned parallax strips, ordered from the back layer to the front.
export const CLOUD_LAYERS = [
    { texture: ASSETS.BG_CLOUD_6, url: 'assets/clouds/6.png', speed: TUNING.CLOUD_SPEED, scene: 'background', depth: DIM.DEPTH_CLOUD_TILE, glow: true },
    { texture: ASSETS.BG_CLOUD_5, url: 'assets/clouds/5.png', speed: 8, scene: 'background', depth: DIM.DEPTH_CLOUD_LAYER_5 },
    { texture: ASSETS.BG_CLOUD_2, url: 'assets/clouds/2.png', speed: 14, scene: 'game', depth: DIM.DEPTH_CLOUD_LAYER_2 }
];

// Multiplies the time between keys (and so the hit window). Normal = v1 timing.
export const DIFFICULTY = {
    // hitDamage: % the player's landed punch / kick takes off the opponent.
    // Lower on harder levels, so each round needs more hits (7 / 9 / 12 at 100%).
    // bossRegen: whether Classic recovers health over time (off on Hard, to offset 9% hits).
    easy: { label: 'Easy', timeScale: 1.5, hitDamage: 15, bossRegen: true },
    normal: { label: 'Normal', timeScale: 1, hitDamage: 12, bossRegen: true },
    hard: { label: 'Hard', timeScale: 0.7, hitDamage: 9, bossRegen: false }
};

const snd = (key, volume = 1, extra = {}) => ({ key, config: { volume, ...extra } });

export const SOUNDS = {
    MENU_MOVE: snd('menu_move'),
    MENU_CLICK: snd('menu_click'),
    MENU_PLAY: snd('menu_play'),
    MENU_CLOSE: snd('menu_close'),
    GAME_START: snd('game_battle_start', 0.3),
    GAME_PUNCH: snd('game_punch'),
    GAME_BLOCK: snd('game_block'),
    GAME_DIE1: snd('game_die1', 0.3),
    GAME_DIE2: snd('game_die2', 0.3),
    GAME_DIE3: snd('game_die3', 0.3),
    GAME_DIE4: snd('game_die4', 0.3),
    GAME_DIE5: snd('game_die5', 0.3),
    GAME_WARP: snd('game_warp'),
    // Interconnect jingle on the splash screen (the only .mp3 asset).
    SPLASH: { key: 'interconnect-splash', url: 'assets/sounds/interconnect-splash.mp3', config: { volume: 1 } },
    MUS_FIGHT: { key: 'mus_fight', config: { volume: 1, loop: true }, music: true }
};
