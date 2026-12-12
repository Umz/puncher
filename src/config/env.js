// Selects the save database, screenshot keys, and ITCN API endpoint.

export const VERSION = 'v-2-b-1.0';

export const GAME_ENV = 'prod'; // 'dev' or 'prod'
export const PERSIST_LOCAL_DATA = true;
export const ITCN_GAME_KEY = 'puncher.gamejolt.001';
// Q freezes the game frame and E resumes it, for taking screenshots. Keep false for release.
export const SCREENSHOT_KEYS = false;

export const GJ_GAME_ID = '1125837';
export const GJ_PRIVATE_KEY = 'b77934bf6fd5f622a1dd0d4af4e2310e';

export const ITCN_API_BASE_URL = {
  dev: 'http://localhost:3001',
  prod: 'https://api.umzgames.com',
}[GAME_ENV];
