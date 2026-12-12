import { GJ_GAME_ID, GJ_PRIVATE_KEY } from './env.js';

/**
 * GameJolt Game API (v1.2) trophies.
 *
 * GameJolt passes the logged-in player to HTML games as `gjapi_username`
 * and `gjapi_token` on the game page's URL. Without them (guest, or played
 * off-site) there is nobody to award a trophy to, so calls are skipped.
 *
 * Every request is signed: signature = md5(full URL + private key).
 *
 * Trophies GameJolt has confirmed are remembered per user in localStorage
 * so we don't call again. Failed calls are not remembered, so the next
 * time the event happens it is tried again. Nothing here ever throws into
 * gameplay.
 */
export const TROPHIES = {
    interconnected: 318659,
    easyRounds: 318660,
    normalRounds: 318661,
    warrior: 318662,
    goHard: 318663,
    dikeNwaanyi: 318664
};

const API = 'https://api.gamejolt.com/api/game/v1_2';
const STORE_PREFIX = 'puncher-gj-trophies:';

const pending = new Set();

/** The GameJolt user from the page URL, or null for guests / off-site. */
export function getGameJoltUser() {
    try {
        const params = new URLSearchParams(window.location.search);
        const username = params.get('gjapi_username');
        const token = params.get('gjapi_token');
        if (username && token) {
            return { username, token };
        }
    } catch (error) {
        // Fall through: no user.
    }
    return null;
}

function storeKey(username) {
    return STORE_PREFIX + username.toLowerCase();
}

function loadAchieved(username) {
    try {
        const raw = window.localStorage.getItem(storeKey(username));
        const list = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(list) ? list : []);
    } catch (error) {
        return new Set();
    }
}

function markAchieved(username, trophyId) {
    try {
        const set = loadAchieved(username);
        set.add(trophyId);
        window.localStorage.setItem(storeKey(username), JSON.stringify([...set]));
    } catch (error) {
        // Storage unavailable: we'll just ask GameJolt again next time,
        // which is harmless (it reports "already achieved").
    }
}

/** Build a signed Game API URL for `endpoint` with `params`. */
export function signedUrl(endpoint, params) {
    const query = new URLSearchParams({ game_id: String(GJ_GAME_ID), ...params });
    const url = API + endpoint + '?' + query.toString();
    return url + '&signature=' + md5(url + GJ_PRIVATE_KEY);
}

/**
 * Award a trophy to the current GameJolt user. Resolves true if GameJolt
 * confirms it (newly or already achieved), false otherwise. Never rejects.
 */
export async function awardTrophy(trophyId) {
    const user = getGameJoltUser();
    if (!user || !GJ_GAME_ID || !GJ_PRIVATE_KEY) {
        return false;
    }
    const key = user.username + ':' + trophyId;
    if (loadAchieved(user.username).has(trophyId) || pending.has(key)) {
        return true;
    }
    pending.add(key);
    try {
        const url = signedUrl('/trophies/add-achieved/', {
            username: user.username,
            user_token: user.token,
            trophy_id: String(trophyId)
        });
        const res = await fetch(url, { method: 'GET' });
        const body = await res.json();
        const r = body && body.response;
        const ok = r && (r.success === true || r.success === 'true');
        const already = r && typeof r.message === 'string' && /already/i.test(r.message);
        if (ok || already) {
            markAchieved(user.username, trophyId);
            return true;
        }
        console.warn('[GameJolt] Trophy ' + trophyId + ' not awarded:', r && r.message);
        return false;
    } catch (error) {
        console.warn('[GameJolt] Trophy ' + trophyId + ' request failed:', error);
        return false;
    } finally {
        pending.delete(key);
    }
}

// ---------------------------------------------------------------------------
// MD5 (RFC 1321) over UTF-8 text, hex output. Self-contained so the build
// has no extra dependency; only used for request signing.

function md5(text) {
    const bytes = new TextEncoder().encode(text);
    const len = bytes.length;
    const words = new Uint32Array((((len + 8) >>> 6) + 1) * 16);
    for (let i = 0; i < len; i++) {
        words[i >> 2] |= bytes[i] << ((i % 4) * 8);
    }
    words[len >> 2] |= 0x80 << ((len % 4) * 8);
    words[words.length - 2] = (len * 8) >>> 0;
    words[words.length - 1] = Math.floor(len / 0x20000000);

    const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    const K = new Uint32Array(64);
    for (let i = 0; i < 64; i++) {
        K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
    }

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;

    for (let off = 0; off < words.length; off += 16) {
        let a = a0;
        let b = b0;
        let c = c0;
        let d = d0;
        for (let i = 0; i < 64; i++) {
            let f;
            let g;
            if (i < 16) {
                f = (b & c) | (~b & d);
                g = i;
            } else if (i < 32) {
                f = (d & b) | (~d & c);
                g = (5 * i + 1) % 16;
            } else if (i < 48) {
                f = b ^ c ^ d;
                g = (3 * i + 5) % 16;
            } else {
                f = c ^ (b | ~d);
                g = (7 * i) % 16;
            }
            const s = S[(i >> 4) * 4 + (i % 4)];
            const sum = (a + f + K[i] + words[off + g]) >>> 0;
            a = d;
            d = c;
            c = b;
            b = (b + ((sum << s) | (sum >>> (32 - s)))) >>> 0;
        }
        a0 = (a0 + a) >>> 0;
        b0 = (b0 + b) >>> 0;
        c0 = (c0 + c) >>> 0;
        d0 = (d0 + d) >>> 0;
    }

    let hex = '';
    for (const v of [a0, b0, c0, d0]) {
        for (let i = 0; i < 4; i++) {
            hex += ((v >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
        }
    }
    return hex;
}

export { md5 as _md5 };
