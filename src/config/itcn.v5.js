/**
 * itcn.v5.js — Umz Games Interconnection Module
 * ─────────────────────────────────────────────────────────────
 * Single-file, zero-dependency drop-in for pairing two Umz Games
 * titles together via the Umz Games `/itcn` API. Handles the
 * connect UI (button + slide-up panel), status/message polling,
 * and local persistence (own IndexedDB, no shared save file).
 *
 * USAGE
 * -----
 *   import ITCN from './itcn.v5.js';
 *
 *   await ITCN.init({
 *       gameKey: 'your-game.itch.001',
 *       dbName: 'itcn-your-game',
 *       apiBaseUrl: 'https://api.umzgames.com',
 *       onConnected:    () => {},
 *       onDisconnected: () => {},
 *       onMessage:      (data, raw) => {},   // data is parsed if it was JSON
 *       onError:        (err) => {},
 *   });
 *
 *   ITCN.show();   // call when your main menu becomes visible
 *   ITCN.hide();   // call when leaving the main menu (e.g. Play pressed)
 *
 *   ITCN.send({ hello: 'world' });   // only sends while state === 'live'
 *   ITCN.getState();                 // { state, isTestConnection, itcnCode, playerId, partnerStatus, gameKey }
 *   ITCN.disconnect();               // manual disconnect (also in the UI)
 *
 * The button is fixed bottom-left and only visible after show() /
 * before hide(). The panel slides up from behind the button.
 * Nothing here reads or writes any of the host game's own save data.
 *
 * No build step, no external requests except the Umz `/itcn` API.
 * ─────────────────────────────────────────────────────────────
 */

// ═════════════════════════════════════════════════════════════
// Constants
// ═════════════════════════════════════════════════════════════

let API_BASE_URL   = null;  // must be set via init({ apiBaseUrl }) — no module-level default

const DEV_TEST = false; // Set true to enable the test controls.

const DB_VERSION = 1;
const STORE_NAME = 'connections';
const TEST_STORE_NAME = 'test-connections';

const POLL_STATUS_WAITING_MS = 3000;   // fast poll while waiting for partner
const POLL_STATUS_LIVE_MS    = 20000;  // slow poll once live (detect partner drop)
const POLL_PEEK_MS           = 12000;  // message check interval while the live main menu is open

// Icons — embedded as base64 so the module has no asset dependencies.
const ICON_UNCONNECTED_B64 = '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';
const ICON_CONNECTED_B64   = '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';
const ICON_UNCONNECTED = 'data:image/png;base64,' + ICON_UNCONNECTED_B64;
export const ICON_CONNECTED = 'data:image/png;base64,' + ICON_CONNECTED_B64;

const REFRESH_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>';

const STYLE_ID = 'itcn-v1-styles';
const ROOT_ID  = 'itcn-v1-root';

// ═════════════════════════════════════════════════════════════
// Mini IndexedDB — own database, no dependency on any host save file
// ═════════════════════════════════════════════════════════════

function openDB() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error('IndexedDB not supported by this browser.'));
            return;
        }
        const request = window.indexedDB.open(config.dbName, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
            if (!db.objectStoreNames.contains(TEST_STORE_NAME)) {
                db.createObjectStore(TEST_STORE_NAME);
            }
        };
        request.onsuccess = (event) => {
            const db = event.target.result;
            db.onversionchange = () => db.close();
            resolve(db);
        };
        request.onerror   = (event) => reject(event.target.error);
    });
}

async function testConnectionStore(mode, operation) {
    const db = await openDB();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(TEST_STORE_NAME, mode);
            const request = operation(tx.objectStore(TEST_STORE_NAME));
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error || request.error || new Error('Test connection transaction aborted.'));
        });
    } finally {
        db.close();
    }
}

async function dbGet(key) {
    if (DEV_TEST) return null;

    try {
        const db = await openDB();
        return await new Promise((resolve, reject) => {
            const tx  = db.transaction([STORE_NAME], 'readonly');
            const req = tx.objectStore(STORE_NAME).get(key);
            req.onsuccess = () => resolve(req.result ?? null);
            req.onerror   = () => reject(req.error);
        });
    } catch (err) {
        console.warn('[ITCN] dbGet failed:', err.message || err);
        return null;
    }
}

async function dbPut(key, value) {
    if (DEV_TEST) return false;

    try {
        const db = await openDB();
        return await new Promise((resolve, reject) => {
            const tx  = db.transaction([STORE_NAME], 'readwrite');
            const req = tx.objectStore(STORE_NAME).put(value, key);
            req.onsuccess = () => resolve(true);
            req.onerror   = () => reject(req.error);
        });
    } catch (err) {
        console.warn('[ITCN] dbPut failed:', err.message || err);
        return false;
    }
}

// ═════════════════════════════════════════════════════════════
// Identity
// ═════════════════════════════════════════════════════════════

function makePlayerId() {
    if (window.crypto?.randomUUID) {
        return window.crypto.randomUUID();
    }
    // Fallback RFC4122-ish v4 UUID for older browsers
    const bytes = new Uint8Array(16);
    if (window.crypto?.getRandomValues) {
        window.crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
    return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

// ═════════════════════════════════════════════════════════════
// API wrapper
// ═════════════════════════════════════════════════════════════

async function callItcn(action, payload) {
    const res = await fetch(`${API_BASE_URL}/itcn`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ action, payload }),
    });
    const body = await res.json().catch(() => ({}));
    if (body.status !== 'ok') {
        throw new Error(body.message || `${action} failed`);
    }
    return body.data;
}

// ═════════════════════════════════════════════════════════════
// Module state
// ═════════════════════════════════════════════════════════════

let config = {
    gameKey:        null,
    apiBaseUrl:     null,  // required at init(); must come from env.js (ITCN_API_BASE_URL)
    shouldPollMessages: () => true,
    onMessage:      () => {},
    onConnected:    () => {},
    onDisconnected: () => {},
    onError:        () => {},
};

let initialized  = false;
let state         = 'idle';   // idle | registering | waiting | live | error | conflict
let itcnCode      = null;
let playerId      = null;
let lastError     = null;
let inlineNotice  = null;
let pendingCodeInput = '';
let partnerStatus = { player_1_connected: false, player_2_connected: false };
let testConnectionId = '';
let testMessageInput = '';
let devTestNotice = null;
let isTestConnection = false;
let testConnectionPending = false;

function legacyTestConnectionStorageKey() {
    return `slimearena.itcn.test.${config.gameKey}`;
}

let statusTimer = null;
let peekTimer   = null;
let isBusy      = false;   // drives the spinner badge
let panelOpen   = false;
let menuVisible = false;   // controlled by ITCN.show() / ITCN.hide()

const els = {};

// ═════════════════════════════════════════════════════════════
// Escaping helper (itcnCode / errors originate from user input or
// the network, and get written via innerHTML — always escape)
// ═════════════════════════════════════════════════════════════

function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
}

// ═════════════════════════════════════════════════════════════
// Styles
// ═════════════════════════════════════════════════════════════

const CSS_TEXT = `
.itcn-v1-root {
    --itcn-primary: #ffa500;
    --itcn-primary-light: #ffba39;
    --itcn-primary-dark: #c68000;
    --itcn-secondary: #ffcf00;
    --itcn-secondary-light: #ffda39;
    --itcn-secondary-dark: #c6a100;
    --itcn-danger: #ff6c00;
    --itcn-danger-light: #ff8d39;
    --itcn-danger-dark: #c65400;
    --itcn-gradient-start: #ffcc00;
    --itcn-gradient-end: #ff3333;

    position: fixed;
    left: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));
    z-index: 2147483000;
    font-family: Roboto, Verdana, Arial, sans-serif;
    display: none;
}
.itcn-v1-root.itcn-v1-visible { display: block; }

.itcn-v1-btn {
    position: relative;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: #000;
    cursor: pointer;
    box-shadow: 0 2px 2px rgba(0, 0, 0, 0.3);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.15s ease, box-shadow 0.15s ease;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
}
.itcn-v1-btn:hover  { transform: translateY(-2px); box-shadow: 0 3px 4px rgba(0, 0, 0, 0.4); }
.itcn-v1-btn:active { transform: translateY(0); }

.itcn-v1-btn-icon {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    display: block;
    pointer-events: none;
}

.itcn-v1-badge {
    position: absolute;
    top: -4px;
    right: -4px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    display: none;
    align-items: center;
    justify-content: center;
    background: #000;
    border: 2px solid var(--itcn-secondary);
    box-sizing: border-box;
    padding: 0;
    color: var(--itcn-secondary);
}
.itcn-v1-badge--spinner {
    border-top-color: var(--itcn-primary);
    border-right-color: var(--itcn-primary);
    animation: itcn-v1-spin 0.7s linear infinite;
}
.itcn-v1-badge--refresh { cursor: pointer; }
.itcn-v1-badge--refresh:hover { border-color: var(--itcn-secondary-light); color: var(--itcn-secondary-light); }

@keyframes itcn-v1-spin { to { transform: rotate(360deg); } }

.itcn-v1-panel {
    position: absolute;
    left: 0;
    bottom: 68px;
    width: min(320px, 86vw);
    background: #000;
    border-radius: 3px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
    transform: translateY(28px);
    opacity: 0;
    pointer-events: none;
    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
    overflow: hidden;
}
.itcn-v1-panel--open {
    transform: translateY(0);
    opacity: 1;
    pointer-events: auto;
}
.itcn-v1-panel::before {
    content: '';
    display: block;
    height: 3px;
    width: 100%;
    background: linear-gradient(90deg, var(--itcn-gradient-start), var(--itcn-gradient-end));
}

.itcn-v1-panel-inner { padding: 14px 16px 16px; }

.itcn-v1-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
}
.itcn-v1-title {
    color: var(--itcn-primary);
    font-weight: 700;
    font-size: 13px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
}
.itcn-v1-close {
    background: none;
    border: none;
    color: #888;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
    padding: 2px 4px;
}
.itcn-v1-close:hover { color: var(--itcn-secondary); }

.itcn-v1-desc {
    color: #ddd;
    font-size: 13px;
    line-height: 1.5;
    margin: 0 0 10px;
}
.itcn-v1-desc--connected { color: var(--itcn-secondary); }
.itcn-v1-desc--error     { color: var(--itcn-danger-light); }

.itcn-v1-code-display { color: #999; font-size: 12px; margin: 0 0 12px; }
.itcn-v1-code-display strong { color: var(--itcn-secondary); letter-spacing: 0.04em; }

.itcn-v1-field-row { display: flex; gap: 8px; }

.itcn-v1-dev-test {
    border-top: 1px solid #333;
    margin-top: 14px;
    padding-top: 12px;
}
.itcn-v1-dev-test-title {
    color: #999;
    font-size: 11px;
    font-weight: 700;
    margin: 0 0 8px;
    text-transform: uppercase;
}
.itcn-v1-dev-test-field { margin-top: 8px; }
.itcn-v1-dev-test-field .itcn-v1-input { width: 100%; box-sizing: border-box; }
.itcn-v1-dev-test-field .itcn-v1-btn-primary { width: 100%; margin-top: 6px; }
.itcn-v1-dev-test-field .itcn-v1-btn-primary:disabled { cursor: not-allowed; opacity: 0.45; }

.itcn-v1-input {
    flex: 1;
    min-width: 0;
    background: #161616;
    border: 1px solid #333;
    color: #fff;
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 13px;
    font-family: inherit;
}
.itcn-v1-input:focus { outline: none; border-color: var(--itcn-primary); }

.itcn-v1-notice { color: var(--itcn-danger-light); font-size: 12px; margin: 8px 0 0; }

.itcn-v1-btn-primary,
.itcn-v1-btn-danger {
    border: none;
    border-radius: 8px;
    padding: 8px 14px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    color: #111;
    transition: filter 0.15s ease, transform 0.1s ease;
    white-space: nowrap;
}
.itcn-v1-btn-primary { background: var(--itcn-primary); }
.itcn-v1-btn-primary:hover { background: var(--itcn-primary-light); }
.itcn-v1-btn-danger { background: var(--itcn-danger); width: 100%; margin-top: 4px; }
.itcn-v1-btn-danger:hover { background: var(--itcn-danger-light); }
.itcn-v1-btn-primary:active, .itcn-v1-btn-danger:active { transform: translateY(1px); }

.itcn-v1-btn:focus-visible,
.itcn-v1-close:focus-visible,
.itcn-v1-badge--refresh:focus-visible,
.itcn-v1-btn-primary:focus-visible,
.itcn-v1-btn-danger:focus-visible,
.itcn-v1-input:focus-visible {
    outline: 2px solid var(--itcn-secondary);
    outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
    .itcn-v1-panel, .itcn-v1-btn, .itcn-v1-badge--spinner {
        transition: none !important;
        animation-duration: 0.01ms !important;
    }
}
`;

function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS_TEXT;
    document.head.appendChild(style);
}

// ═════════════════════════════════════════════════════════════
// DOM
// ═════════════════════════════════════════════════════════════

function buildDOM() {
    if (document.getElementById(ROOT_ID)) return;

    const root = document.createElement('div');
    root.id = ROOT_ID;
    root.className = 'itcn-v1-root';
    root.innerHTML = `
        <div class="itcn-v1-btn" role="button" tabindex="0" aria-label="Interconnect">
            <img class="itcn-v1-btn-icon" alt="" />
            <span class="itcn-v1-badge itcn-v1-badge--spinner" aria-hidden="true"></span>
            <button type="button" class="itcn-v1-badge itcn-v1-badge--refresh" aria-label="Refresh connection"></button>
        </div>
        <div class="itcn-v1-panel">
            <div class="itcn-v1-panel-inner">
                <div class="itcn-v1-header">
                    <span class="itcn-v1-title">Interconnect</span>
                    <button type="button" class="itcn-v1-close" aria-label="Close">&times;</button>
                </div>
                <div class="itcn-v1-body"></div>
            </div>
        </div>
    `;
    document.body.appendChild(root);

    els.root         = root;
    els.btn          = root.querySelector('.itcn-v1-btn');
    els.btnIcon      = root.querySelector('.itcn-v1-btn-icon');
    els.badgeSpinner = root.querySelector('.itcn-v1-badge--spinner');
    els.badgeRefresh = root.querySelector('.itcn-v1-badge--refresh');
    els.panel        = root.querySelector('.itcn-v1-panel');
    els.closeBtn     = root.querySelector('.itcn-v1-close');
    els.body         = root.querySelector('.itcn-v1-body');

    els.badgeRefresh.innerHTML = REFRESH_SVG;
}

function bindStaticEvents() {
    for (const type of ['keydown', 'keypress', 'keyup']) {
        els.root.addEventListener(type, (e) => e.stopPropagation());
    }

    els.btn.addEventListener('click', () => {
        panelOpen ? closePanel() : openPanel();
    });
    els.btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            panelOpen ? closePanel() : openPanel();
        }
    });
    els.closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closePanel();
    });
    els.badgeRefresh.addEventListener('click', (e) => {
        e.stopPropagation();
        manualRefresh();
    });
}

function bindBodyEvents() {
    const input = els.body.querySelector('#itcn-v1-code-input');
    if (input) {
        input.addEventListener('input', () => {
            pendingCodeInput = input.value;
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                connect(input.value);
            }
        });
        if (panelOpen) {
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length);
        }
    }

    const connectBtn = els.body.querySelector('#itcn-v1-connect-btn');
    if (connectBtn) {
        connectBtn.addEventListener('click', () => connect(input ? input.value : pendingCodeInput));
    }

    const cancelBtn = els.body.querySelector('#itcn-v1-cancel-btn');
    if (cancelBtn) cancelBtn.addEventListener('click', () => disconnect());

    const disconnectBtn = els.body.querySelector('#itcn-v1-disconnect-btn');
    if (disconnectBtn) disconnectBtn.addEventListener('click', () => disconnect());

    if (DEV_TEST) {
        const testConnectionInput = els.body.querySelector('#itcn-v1-test-connection-input');
        if (testConnectionInput) {
            testConnectionInput.addEventListener('input', () => {
                testConnectionId = testConnectionInput.value;
            });
            testConnectionInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    simulateTestConnection(testConnectionInput.value);
                }
            });
        }

        const testConnectionBtn = els.body.querySelector('#itcn-v1-test-connection-btn');
        if (testConnectionBtn) {
            testConnectionBtn.addEventListener('click', () => simulateTestConnection(
                testConnectionInput ? testConnectionInput.value : testConnectionId
            ));
        }

        const messageInput = els.body.querySelector('#itcn-v1-test-message-input');
        if (messageInput) {
            messageInput.addEventListener('input', () => {
                testMessageInput = messageInput.value;
            });
            messageInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    simulateTestMessage(messageInput.value);
                }
            });
        }

        const testMessageBtn = els.body.querySelector('#itcn-v1-test-message-btn');
        if (testMessageBtn) {
            testMessageBtn.addEventListener('click', () => simulateTestMessage(
                messageInput ? messageInput.value : testMessageInput
            ));
        }
    }
}

// ═════════════════════════════════════════════════════════════
// Rendering
// ═════════════════════════════════════════════════════════════

function renderBodyHTML() {
    let body;
    switch (state) {
        case 'registering':
            body = `<p class="itcn-v1-desc">Connecting…</p>`;
            break;

        case 'waiting':
            body = `
                <p class="itcn-v1-desc">Waiting for the other game to connect.</p>
                <p class="itcn-v1-code-display">Code: <strong>${esc(itcnCode)}</strong></p>
                <button type="button" class="itcn-v1-btn-danger" id="itcn-v1-cancel-btn">Cancel</button>
            `;
            break;

        case 'live':
            body = `
                <p class="itcn-v1-desc itcn-v1-desc--connected">This interconnection is ${isTestConnection ? 'Simulated' : 'Live'}.</p>
                <p class="itcn-v1-code-display">Code: <strong>${esc(itcnCode)}</strong></p>
                <button type="button" class="itcn-v1-btn-danger" id="itcn-v1-disconnect-btn">Disconnect</button>
            `;
            break;

        case 'error':
            body = `
                <p class="itcn-v1-desc itcn-v1-desc--error">${esc(lastError || 'Could not connect.')}</p>
                <div class="itcn-v1-field-row">
                    <input type="text" class="itcn-v1-input" id="itcn-v1-code-input" placeholder="Enter code" maxlength="32" autocomplete="off" value="${esc(pendingCodeInput)}" />
                    <button type="button" class="itcn-v1-btn-primary" id="itcn-v1-connect-btn">Retry</button>
                </div>
            `;
            break;

        case 'conflict':
            body = `
                <p class="itcn-v1-desc itcn-v1-desc--error">You already have an active interconnection from a previous session.</p>
                <button type="button" class="itcn-v1-btn-danger" id="itcn-v1-disconnect-btn">Clear connection</button>
            `;
            break;

        case 'idle':
        default:
            body = `
                <p class="itcn-v1-desc">Enter your ITCN code:</p>
                <div class="itcn-v1-field-row">
                    <input type="text" class="itcn-v1-input" id="itcn-v1-code-input" placeholder="Enter code" maxlength="32" autocomplete="off" value="${esc(pendingCodeInput)}" />
                    <button type="button" class="itcn-v1-btn-primary" id="itcn-v1-connect-btn">Connect</button>
                </div>
                ${inlineNotice ? `<p class="itcn-v1-notice">${esc(inlineNotice)}</p>` : ''}
            `;
    }

    if (!DEV_TEST) return body;

    const canSimulateConnection = state === 'idle' || state === 'error';
    return `${body}
        <section class="itcn-v1-dev-test">
            <p class="itcn-v1-dev-test-title">Development test tools</p>
            <div class="itcn-v1-dev-test-field">
                <input type="text" class="itcn-v1-input" id="itcn-v1-test-connection-input"
                    placeholder="Test connection ID" maxlength="64" autocomplete="off"
                    value="${esc(testConnectionId)}" />
                <button type="button" class="itcn-v1-btn-primary" id="itcn-v1-test-connection-btn"
                    ${canSimulateConnection ? '' : 'disabled'}>Simulate connection</button>
            </div>
            <div class="itcn-v1-dev-test-field">
                <input type="text" class="itcn-v1-input" id="itcn-v1-test-message-input"
                    placeholder="Message (text or JSON)" maxlength="1000" autocomplete="off"
                    value="${esc(testMessageInput)}" />
                <button type="button" class="itcn-v1-btn-primary" id="itcn-v1-test-message-btn">Simulate message</button>
            </div>
            ${devTestNotice ? `<p class="itcn-v1-notice">${esc(devTestNotice)}</p>` : ''}
        </section>`;
}

function render() {
    if (!els.root) return;

    els.root.classList.toggle('itcn-v1-visible', menuVisible);

    const connected = state === 'live';
    els.btnIcon.src = connected ? ICON_CONNECTED : ICON_UNCONNECTED;
    els.btn.setAttribute('aria-label', connected ? 'Interconnect — connected' : 'Interconnect');

    const showSpinner = isBusy || state === 'registering';
    const showRefresh = !showSpinner && !isTestConnection && (state === 'waiting' || state === 'live');
    els.badgeSpinner.style.display = showSpinner ? 'flex' : 'none';
    els.badgeRefresh.style.display = showRefresh ? 'flex' : 'none';

    els.panel.classList.toggle('itcn-v1-panel--open', panelOpen);
    els.panel.inert = !panelOpen;

    els.body.innerHTML = renderBodyHTML();
    bindBodyEvents();
}

function openPanel()  {
    panelOpen = true;
    render();
    // The player is actively looking now — don't make them wait for the
    // next poll tick to see the truth. Re-verify status/messages right
    // away (no-op while idle/registering, per manualRefresh's own guard).
    manualRefresh();
}
function closePanel() { panelOpen = false; render(); }

// ═════════════════════════════════════════════════════════════
// Connection flow
// ═════════════════════════════════════════════════════════════

function clearTimers() {
    if (statusTimer) { clearInterval(statusTimer); statusTimer = null; }
    if (peekTimer)   { clearInterval(peekTimer);   peekTimer   = null; }
}

async function simulateTestConnection(rawId) {
    if (!DEV_TEST) return;
    const connectionId = (rawId || '').trim();
    if (!connectionId) {
        devTestNotice = 'Enter a test connection ID.';
        render();
        return;
    }
    if (testConnectionPending || (state !== 'idle' && state !== 'error')) {
        devTestNotice = 'Disconnect the current connection before simulating another.';
        render();
        return;
    }

    testConnectionPending = true;
    try {
        await testConnectionStore('readwrite', (store) =>
            store.put({ itcnCode: connectionId, playerId }, config.gameKey));
    } catch (err) {
        devTestNotice = 'Could not save the test connection.';
        config.onError(err);
        render();
        return;
    } finally {
        testConnectionPending = false;
    }

    activateTestConnection(connectionId);
}

function activateTestConnection(connectionId) {
    clearTimers();
    stopPeekPolling();
    testConnectionId = connectionId;
    isTestConnection = true;
    itcnCode = connectionId;
    partnerStatus = { player_1_connected: true, player_2_connected: true };
    state = 'live';
    lastError = null;
    devTestNotice = null;
    render();
    config.onConnected();
}

function simulateTestMessage(rawMessage = '') {
    if (!DEV_TEST) return;
    let parsed;
    try {
        parsed = JSON.parse(rawMessage);
    } catch {
        parsed = rawMessage;
    }
    config.onMessage(parsed, {
        id: `dev-${Date.now()}`,
        itcn_code: itcnCode,
        sender_game_key: 'dev-test-game',
        sender_player_id: 'dev-test-player',
        message_data: rawMessage,
        date_sent: new Date().toISOString(),
    });
}

async function connect(rawCode) {
    if (testConnectionPending) return;
    const code = (rawCode || '').trim();

    if (!code) {
        inlineNotice = 'Enter a code to connect.';
        render();
        return;
    }
    if (state === 'waiting' || state === 'live' || state === 'registering') {
        return; // already connected/connecting — disconnect first
    }

    inlineNotice = null;
    lastError    = null;
    isTestConnection = false;
    state        = 'registering';
    render();

    try {
        const data = await callItcn('register', {
            game_key:  config.gameKey,
            itcn_code: code,
            player_id: playerId,
        });

        itcnCode = code;
        pendingCodeInput = '';
        await dbPut(config.gameKey, { playerId, itcnCode, savedAt: Date.now() });

        if (data.live) {
            transitionToLive();
        } else {
            transitionToWaiting();
        }
    } catch (err) {
        const message = err.message || 'Could not connect.';

        // Server says this player already holds a live slot elsewhere —
        // our local state has drifted from the truth (e.g. a previous
        // unset() didn't reach the server). Don't show the input box;
        // try to recover the real connection instead.
        if (isAlreadyConnectedError(message)) {
            await recoverExistingConnection(message);
            return;
        }

        state = 'error';
        lastError = message;
        config.onError(err);
        render();
    }
}

function isAlreadyConnectedError(message) {
    return /already holds an active interconnection/i.test(message || '');
}

// Called when register() reveals the server still holds a live slot for
// this player that our local state doesn't know about. Re-check both the
// in-memory itcnCode and whatever's actually saved in IndexedDB (the two
// can disagree, e.g. init()'s restore didn't run/succeed this session) —
// whichever one the server confirms, drop into the live/waiting view. If
// no cached code checks out, there is no lookup-by-player_id in this API
// to recover the code from, so surface "conflict" honestly.
async function recoverExistingConnection(message) {
    const saved = await dbGet(config.gameKey);
    const candidates = [itcnCode, saved?.itcnCode].filter(Boolean);

    for (const code of candidates) {
        try {
            const data = await callItcn('status', { itcn_code: code });
            itcnCode = code;
            partnerStatus = data;
            await dbPut(config.gameKey, { playerId, itcnCode, savedAt: Date.now() });
            if (data.live) {
                transitionToLive();
            } else {
                transitionToWaiting();
            }
            return;
        } catch (err) {
            console.warn('[ITCN] Could not re-verify cached connection:', err.message || err);
        }
    }

    clearTimers();
    state = 'conflict';
    lastError = message;
    render();
}

function transitionToWaiting() {
    clearTimers();
    state = 'waiting';
    render();
    statusTimer = setInterval(pollStatus, POLL_STATUS_WAITING_MS);
}

function transitionToLive() {
    clearTimers();
    state = 'live';
    render();
    config.onConnected();
    statusTimer = setInterval(pollStatus, POLL_STATUS_LIVE_MS);
    startPeekPolling();
}

function startPeekPolling() {
    if (isTestConnection || !menuVisible || state !== 'live' || peekTimer || !config.shouldPollMessages()) return;
    peekTimer = setInterval(pollPeek, POLL_PEEK_MS);
    pollPeek();
}

function stopPeekPolling() {
    if (peekTimer) {
        clearInterval(peekTimer);
        peekTimer = null;
    }
}

async function pollStatus() {
    if (isTestConnection || !itcnCode) return;
    try {
        const data = await callItcn('status', { itcn_code: itcnCode });
        partnerStatus = data;

        if (data.live && state !== 'live') {
            transitionToLive();
        } else if (!data.live && state === 'live') {
            clearTimers();
            state = 'waiting';
            config.onDisconnected();
            render();
            statusTimer = setInterval(pollStatus, POLL_STATUS_WAITING_MS);
        } else {
            render();
        }
    } catch (err) {
        console.warn('[ITCN] status poll failed:', err.message || err);
    }
}

async function pollPeek() {
    if (isTestConnection || !menuVisible || state !== 'live') return;
    try {
        const data = await callItcn('peek', { game_key: config.gameKey, player_id: playerId });
        if (data.has_new) {
            await receiveMessages();
        }
    } catch (err) {
        console.warn('[ITCN] peek failed:', err.message || err);
    }
}

async function receiveMessages() {
    isBusy = true;
    render();
    try {
        const data = await callItcn('receive', { game_key: config.gameKey, player_id: playerId });
        for (const msg of data.messages || []) {
            let parsed;
            try {
                parsed = JSON.parse(msg.message_data);
            } catch {
                parsed = msg.message_data;
            }
            config.onMessage(parsed, msg);
        }
    } catch (err) {
        console.warn('[ITCN] receive failed:', err.message || err);
    } finally {
        isBusy = false;
        if (!config.shouldPollMessages()) stopPeekPolling();
        render();
    }
}

async function manualRefresh() {
    if (isTestConnection || isBusy || state === 'registering') return;

    // If we're sitting idle, memory may not reflect what's actually
    // saved (e.g. init()'s restore didn't complete this session). Check
    // IndexedDB before giving up — this is what makes clicking the icon
    // actually recover a real connection instead of silently no-op'ing.
    if (state === 'idle') {
        const saved = await dbGet(config.gameKey);
        if (!saved?.itcnCode) return;
        isBusy = true;
        render();
        try {
            const data = await callItcn('status', { itcn_code: saved.itcnCode });
            itcnCode = saved.itcnCode;
            partnerStatus = data;
            await dbPut(config.gameKey, { playerId, itcnCode, savedAt: Date.now() });
            if (data.live) {
                transitionToLive();
                if (config.shouldPollMessages()) await receiveMessages();
            } else {
                transitionToWaiting();
            }
        } catch (err) {
            console.warn('[ITCN] Manual refresh could not verify saved connection:', err.message || err);
        } finally {
            isBusy = false;
            render();
        }
        return;
    }

    isBusy = true;
    render();
    try {
        await pollStatus();
        if (state === 'live' && config.shouldPollMessages()) {
            await receiveMessages();
        }
    } finally {
        isBusy = false;
        render();
    }
}

async function disconnect() {
    if (testConnectionPending) return;
    clearTimers();

    const wasTestConnection = isTestConnection;
    if (wasTestConnection) {
        testConnectionPending = true;
        try {
            localStorage.removeItem(legacyTestConnectionStorageKey());
            await testConnectionStore('readwrite', (store) => store.delete(config.gameKey));
        } catch (err) {
            devTestNotice = 'Could not clear the test connection. Please retry.';
            config.onError(err);
            render();
            return;
        } finally {
            testConnectionPending = false;
        }
    }
    if (itcnCode && !wasTestConnection) {
        try {
            await callItcn('unset', { game_key: config.gameKey, itcn_code: itcnCode, player_id: playerId });
        } catch (err) {
            // Server-side slot is still held — clearing local state here would
            // desync us from it (later register() calls would fail with
            // "already holds an active interconnection" and we'd have lost
            // the code needed to recover). Keep showing the real connection
            // and let the player retry disconnecting instead.
            console.warn('[ITCN] unset failed — keeping local state, retry disconnect:', err.message || err);
            lastError = err.message || 'Could not disconnect. Please try again.';
            config.onError(err);
            if (state === 'waiting' || state === 'live') {
                // resume the normal poll loop for whichever state we were in
                if (state === 'live') transitionToLive(); else transitionToWaiting();
            } else {
                render();
            }
            return;
        }
    }

    const wasLive = state === 'live';
    itcnCode = null;
    isTestConnection = false;
    partnerStatus = { player_1_connected: false, player_2_connected: false };
    state = 'idle';

    if (!wasTestConnection) {
        await dbPut(config.gameKey, { playerId, savedAt: Date.now() });
    }

    if (wasLive) config.onDisconnected();
    render();
}

async function send(data) {
    if (state !== 'live') {
        console.warn('[ITCN] send() called while not connected — ignored.');
        return false;
    }
    if (isTestConnection) {
        console.warn('[ITCN] send() called during a simulated connection — ignored.');
        return false;
    }
    const message_data = typeof data === 'string' ? data : JSON.stringify(data);
    try {
        const result = await callItcn('send', {
            itcn_code: itcnCode,
            game_key:  config.gameKey,
            player_id: playerId,
            message_data,
        });
        return !!result.sent;
    } catch (err) {
        console.warn('[ITCN] send failed:', err.message || err);
        config.onError(err);
        return false;
    }
}

// ═════════════════════════════════════════════════════════════
// Public API
// ═════════════════════════════════════════════════════════════

async function init(userConfig) {
    if (initialized) {
        console.warn('[ITCN] init() called more than once — ignoring.');
        return ITCN;
    }
    if (!userConfig || !userConfig.gameKey) {
        throw new Error('[ITCN] init() requires a gameKey.');
    }
    if (typeof userConfig.dbName !== 'string' || !userConfig.dbName.trim()) {
        throw new Error('[ITCN] init() requires a non-empty dbName.');
    }
    if (!userConfig.apiBaseUrl) {
        throw new Error('[ITCN] init() requires an apiBaseUrl (from env.js).');
    }

    API_BASE_URL = userConfig.apiBaseUrl;

    config = {
        shouldPollMessages: () => true,
        onMessage:      () => {},
        onConnected:    () => {},
        onDisconnected: () => {},
        onError:        () => {},
        ...userConfig,
    };
    initialized = true;

    injectStyles();
    buildDOM();
    bindStaticEvents();

    const saved = await dbGet(config.gameKey);
    playerId = saved?.playerId || makePlayerId();

    if (DEV_TEST) {
        try {
            let test = await testConnectionStore('readonly', (store) => store.get(config.gameKey));
            const legacyId = localStorage.getItem(legacyTestConnectionStorageKey());
            if (legacyId) {
                if (!test) {
                    test = { itcnCode: legacyId, playerId };
                    await testConnectionStore('readwrite', (store) => store.put(test, config.gameKey));
                }
                localStorage.removeItem(legacyTestConnectionStorageKey());
            }
            if (test?.itcnCode) {
                playerId = test.playerId || playerId;
                activateTestConnection(test.itcnCode);
                return ITCN;
            }
        } catch (err) {
            devTestNotice = 'Could not load the saved test connection.';
            config.onError(err);
        }
    }

    if (saved?.itcnCode) {
        itcnCode = saved.itcnCode;
        state = 'waiting'; // optimistic — corrected by the status check below
        render();

        try {
            const data = await callItcn('status', { itcn_code: itcnCode });
            partnerStatus = data;
            if (data.live) {
                transitionToLive();
            } else {
                transitionToWaiting();
            }
        } catch (err) {
            // A failed verification (network blip, API briefly down, etc.)
            // is not proof the connection is gone — only a successful
            // status/register response that says otherwise is. Discarding
            // itcnCode here would silently drop a real, still-live
            // connection just because we couldn't reach the server once.
            // Keep the cached code and let the normal waiting-state poll
            // loop (which already retries on failure) resolve the truth.
            console.warn('[ITCN] Could not verify saved connection on load — will keep retrying:', err.message || err);
            config.onError(err);
            transitionToWaiting();
        }
    } else {
        await dbPut(config.gameKey, { playerId, savedAt: Date.now() });
        state = 'idle';
        render();
    }

    return ITCN;
}

function show() {
    menuVisible = true;
    render();
    startPeekPolling();
}

function hide() {
    menuVisible = false;
    panelOpen = false;
    stopPeekPolling();
    render();
}

function getState() {
    return {
        state,
        isTestConnection,
        itcnCode,
        playerId,
        partnerStatus: { ...partnerStatus },
        gameKey: config?.gameKey ?? null,
    };
}

const ITCN = {
    init,
    show,
    hide,
    open: openPanel,
    close: closePanel,
    connect,
    simulateTestConnection,
    disconnect,
    send,
    getState,
};

export default ITCN;
