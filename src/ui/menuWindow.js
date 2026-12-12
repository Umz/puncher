// One pixel-style window (DOM) for every in-game dialog, so they all share a look:
//  - pause:    Paused → Resume / Options / Quit (Quit? → Yes / No). Options shows
//              Music and Sound FX; difficulty is shown but locked during a run.
//  - options:  Options from the main menu (Music, Sound FX, Difficulty, Back).
//  - gameover: centred title, no X / [ESC], Yes / No.
//  - banner:   centred title + line, no buttons, no input (e.g. "Keep Going").
// Keyboard, remote, mouse and touch all work. Callers own game state; this module
// only drives the window and reports choices through callbacks.
import Save from '../config/gamesave.v2.js';
import { DIFFICULTY, DOM, SOUNDS } from '../config/constants.js';
import { Settings } from '../data/settings.js';
import { Controls } from '../input/controls.js';

const VOLUME_STEP = 0.1;
const DIFFICULTY_KEYS = Object.keys(DIFFICULTY);

function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    const { className, text, ...attrs } = props;
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    for (const c of children) node.appendChild(c);
    return node;
}

const n = {};             // DOM nodes
let session = null;       // { mode, controls, juke, callbacks, view, index }

function item(id, text) {
    return el('div', { className: 'pause-item menu-style', 'data-id': id, role: 'menuitem', text });
}

function slider(id, label) {
    const input = el('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': label });
    const value = el('span', { className: 'option-value' });
    const row = el('div', { className: 'pause-item option-row', 'data-id': id }, [
        el('span', { className: 'option-label', text: label }), input, value
    ]);
    input.addEventListener('input', () => setVolume(id, input.valueAsNumber / 100));
    return { row, input, value };
}

const TITLES = { main: 'Paused', options: 'Options', confirm: 'Quit?' };

export const MenuWindow = {
    build() {
        n.title = el('h2', { className: 'submenu-title', text: 'Paused' });
        n.close = el('button', { className: 'submenu-close', type: 'button', 'aria-label': 'Back', text: 'X' });
        n.close.addEventListener('click', () => back());
        n.headerControls = el('div', { className: 'submenu-controls' }, [
            el('span', { className: 'esc-hint', text: '[ESC]' }), n.close
        ]);
        n.header = el('div', { className: 'submenu-header' }, [n.title, n.headerControls]);

        n.gameOverText = el('p', { className: 'pause-question' });
        n.bannerText = el('p', { className: 'pause-question banner-text' });

        n.views = {
            main: el('div', { className: 'pause-view pause-list', role: 'menu' }, [
                item('resume', 'Resume'), item('options', 'Options'), item('quit', 'Quit')
            ]),
            options: el('div', { className: 'pause-view pause-options' }),
            confirm: el('div', { className: 'pause-view pause-confirm' }, [
                el('p', { className: 'pause-question', text: 'Quit to the main menu? This run will end.' }),
                el('div', { className: 'pause-list pause-list-row', role: 'menu' }, [item('yes', 'Yes'), item('no', 'No')])
            ]),
            gameover: el('div', { className: 'pause-view pause-confirm' }, [
                n.gameOverText,
                el('div', { className: 'pause-list pause-list-row', role: 'menu' }, [
                    n.gameOverYes = item('yes', 'Yes'), n.gameOverNo = item('no', 'No')
                ])
            ]),
            banner: el('div', { className: 'pause-view pause-banner' }, [n.bannerText])
        };

        n.music = slider('music', 'Music');
        n.sfx = slider('sfx', 'Sound FX');
        n.diffButtons = DIFFICULTY_KEYS.map((key) => {
            const b = el('button', { type: 'button', className: 'diff-btn', 'data-diff': key, role: 'radio', text: DIFFICULTY[key].label });
            b.addEventListener('click', (e) => {
                e.stopPropagation();
                setDifficulty(key);
            });
            return b;
        });
        n.diffNote = el('span', { className: 'diff-note', text: 'Change it from the main menu' });
        n.diff = el('div', { className: 'pause-item option-row', 'data-id': 'difficulty' }, [
            el('span', { className: 'option-label', text: 'Difficulty' }),
            el('div', { className: 'diff-group', role: 'radiogroup', 'aria-label': 'Difficulty' }, [...n.diffButtons, n.diffNote])
        ]);
        n.views.options.append(n.music.row, n.sfx.row, n.diff, item('back', 'Back'));

        n.window = el('div', { className: 'menu-info-box window-box pixel-box pause-window' }, [
            n.header,
            el('div', { className: 'pause-body' }, Object.values(n.views))
        ]);
        n.root = el('div', { id: DOM.PAUSE, className: 'fullscreen overlay pause-overlay' }, [n.window]);

        // Pointer: hover selects, click activates.
        n.window.addEventListener('pointerover', (e) => {
            const row = e.target.closest('.pause-item');
            if (row && session?.controls) selectRow(row);
        });
        n.window.addEventListener('click', (e) => {
            const row = e.target.closest('.pause-item');
            if (!row || !session?.controls || e.target.closest('input, .diff-btn')) return;
            selectRow(row);
            activate();
        });
        return n.root;
    },

    get isOpen() { return session !== null; },

    /** @param {{juke, onResume: Function, onQuit: Function, onVolume?: Function}} callbacks */
    openPause(scene, callbacks) {
        open(scene, 'pause', callbacks, 'main');
    },

    /** Options from the main menu (difficulty editable). @param {{juke, onClose: Function, onVolume?: Function}} callbacks */
    openOptions(scene, callbacks) {
        open(scene, 'options', callbacks, 'options');
    },

    /**
     * Centred-title dialog with two choices (Game Over, Complete).
     * `yesLabel` / `noLabel` rename the buttons; `noLabel: null` hides No.
     * @param {{juke, title: string, text: string, onYes: Function, onNo?: Function, yesLabel?: string, noLabel?: string | null}} callbacks
     */
    openGameOver(scene, callbacks) {
        n.gameOverText.textContent = callbacks.text;
        n.gameOverYes.textContent = callbacks.yesLabel ?? 'Yes';
        n.gameOverNo.textContent = callbacks.noLabel ?? 'No';
        n.gameOverNo.hidden = callbacks.noLabel === null;
        open(scene, 'gameover', callbacks, 'gameover', callbacks.title);
    },

    /** Message only: no buttons and no input. Close with close(). */
    showBanner(title, text) {
        n.bannerText.textContent = text;
        open(null, 'banner', {}, 'banner', title);
    },

    close() {
        if (!session) return;
        session.controls?.clear();
        session = null;
        n.root.className = 'fullscreen overlay pause-overlay';
    }
};

// ---------------------------------------------------------------- internals
function open(scene, mode, callbacks, view, title) {
    if (session) MenuWindow.close();
    session = { mode, controls: null, juke: callbacks.juke, callbacks, view, index: 0 };
    if (scene) {
        session.controls = new Controls(scene)
            .on('up', () => move(-1))
            .on('down', () => move(1))
            .on('left', () => adjust(-1))
            .on('right', () => adjust(1))
            .on('action', () => activate())
            .on('escape', () => back())
            .on('back', () => back());
    }
    const dialog = mode === 'gameover' || mode === 'banner';
    n.headerControls.hidden = dialog;              // no X / [ESC]
    n.header.classList.toggle('is-centered', dialog);
    n.root.classList.add('is-open', 'mode-' + mode);
    n.diff.classList.toggle('is-locked', mode === 'pause');
    syncOptions();
    showView(view, title);
}

// Locked rows (difficulty during a run) are shown but never selected.
const rows = () => [...n.views[session.view].querySelectorAll('.pause-item:not(.is-locked):not([hidden])')];

function showView(view, title) {
    for (const [name, node] of Object.entries(n.views)) node.hidden = name !== view;
    session.view = view;
    n.title.textContent = title ?? TITLES[view] ?? '';
    // Quit? defaults to No; everything else to the first item.
    session.index = view === 'confirm' ? 1 : 0;
    highlight();
}

function highlight() {
    for (const row of n.window.querySelectorAll('.pause-item.is-selected')) row.classList.remove('is-selected');
    if (session.view === 'banner') return;
    rows()[session.index]?.classList.add('is-selected');
}

function selectRow(row) {
    const i = rows().indexOf(row);
    if (i >= 0 && i !== session.index) {
        session.index = i;
        highlight();
    }
}

function sound(entry) {
    session?.juke?.play(entry);
}

function move(dir) {
    const list = rows();
    if (!list.length) return;
    session.index = (session.index + dir + list.length) % list.length;
    highlight();
    sound(SOUNDS.MENU_MOVE);
}

function currentId() {
    return rows()[session.index]?.dataset.id;
}

function adjust(dir) {
    const id = currentId();
    if (id === 'music' || id === 'sfx') {
        setVolume(id, Settings[id] + dir * VOLUME_STEP);
    } else if (id === 'difficulty') {
        const i = DIFFICULTY_KEYS.indexOf(Settings.difficulty);
        setDifficulty(DIFFICULTY_KEYS[Math.min(DIFFICULTY_KEYS.length - 1, Math.max(0, i + dir))]);
    } else if (session.view === 'confirm' || session.view === 'gameover') {
        move(dir); // Yes / No sit side by side
    }
}

function activate() {
    const id = currentId();
    const { mode, callbacks: cb } = session;
    switch (id) {
        case 'resume': sound(SOUNDS.MENU_CLICK); cb.onResume(); break;
        case 'options': sound(SOUNDS.MENU_CLICK); showView('options'); break;
        case 'quit': sound(SOUNDS.MENU_CLICK); showView('confirm'); break;
        case 'back':
            sound(SOUNDS.MENU_CLOSE);
            if (mode === 'options') cb.onClose();
            else showView('main');
            break;
        case 'yes':
            sound(SOUNDS.MENU_CLICK);
            if (mode === 'gameover') cb.onYes();
            else cb.onQuit();
            break;
        case 'no':
            if (mode === 'gameover') {
                cb.onNo();
            } else {
                sound(SOUNDS.MENU_CLOSE);
                showView('main');
            }
            break;
        default: break; // option rows change with Left/Right
    }
}

function back() {
    if (!session) return;
    const { mode, view } = session;
    if (mode === 'gameover' || mode === 'banner') return; // must choose Yes or No
    if (mode === 'options') {
        sound(SOUNDS.MENU_CLOSE);
        session.callbacks.onClose();
    } else if (view === 'main') {
        sound(SOUNDS.MENU_CLICK);
        session.callbacks.onResume();
    } else {
        sound(SOUNDS.MENU_CLOSE);
        showView('main');
    }
}

function setVolume(id, value) {
    Settings.set(id, value);
    syncOptions();
    session?.callbacks.onVolume?.(id);
    if (id === 'sfx') sound(SOUNDS.MENU_MOVE); // preview at the new level
}

function setDifficulty(key) {
    if (!session || session.mode !== 'options' || key === Settings.difficulty) return;
    Settings.set('difficulty', key);
    syncOptions();
    sound(SOUNDS.MENU_MOVE);
}

function syncOptions() {
    for (const id of ['music', 'sfx']) {
        const pct = Math.round(Settings[id] * 100);
        n[id].input.value = String(pct);
        n[id].value.textContent = pct + '%';
        n[id].input.style.setProperty('--fill', pct + '%');
    }
    const locked = session?.mode !== 'options';
    for (const b of n.diffButtons) {
        const on = b.dataset.diff === Settings.difficulty;
        b.classList.toggle('is-on', on);
        b.classList.toggle('is-complete', Save.isComplete(b.dataset.diff)); // ★ once Classic is beaten on it
        b.title = Save.isComplete(b.dataset.diff) ? 'Completed' : '';
        b.setAttribute('aria-checked', String(on));
        b.disabled = locked;
    }
}
