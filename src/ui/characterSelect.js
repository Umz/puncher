// Character select (DOM), shown after Start Game. Each card animates the
// character's idle frames straight from its sprite sheet with CSS; the selected
// card is in colour and animating, the other is grayscale. On confirm the card
// flashes the victory pose before the fight starts.
import { CHARACTER_FRAMES, PLAYER_CHARACTERS, SOUNDS } from '../config/constants.js';
import { ICON_CONNECTED } from '../config/itcn.v5.js';
import { ItcnLink } from '../data/itcnLink.js';
import { Controls } from '../input/controls.js';

const SHEET_COLS = 6;
const CONFIRM_MS = 350;

function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    const { className, text, style, ...attrs } = props;
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    if (style) Object.assign(node.style, style);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    for (const c of children) node.appendChild(c);
    return node;
}

const n = {};
let session = null; // { controls, juke, onConfirm, onCancel, index, locked }
let roster = PLAYER_CHARACTERS; // Ugo, Ganiru (+ Dike or Nwaanyi while interconnected)

function makeCards() {
    n.cards = roster.map((c, i) => {
        const sprite = el('div', {
            className: 'char-sprite',
            style: { backgroundImage: `url("${c.url}")` },
            'aria-hidden': 'true'
        });
        const card = el('button', {
            type: 'button', className: 'char-card' + (c.itcn ? ' is-itcn' : ''), role: 'radio',
            'aria-checked': 'false', 'aria-label': c.itcn ? `${c.name} (interconnected)` : c.name, 'data-index': String(i)
        }, [
            el('div', { className: 'char-stage' }, [el('div', { className: 'char-shadow' }), sprite]),
            el('div', { className: 'char-name', text: c.name }),
            ...(c.itcn ? [el('img', { className: 'char-badge', src: ICON_CONNECTED, alt: '' })] : [])
        ]);
        card.addEventListener('pointerover', () => session && !session.locked && select(i));
        card.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!session || session.locked) return;
            select(i);
            confirm();
        });
        return { card, sprite };
    });
    n.cardBox.replaceChildren(...n.cards.map((c) => c.card));
    n.root.classList.toggle('has-three-characters', roster.length === 3);
}

export const CharacterSelect = {
    build() {
        n.close = el('button', { className: 'submenu-close', type: 'button', 'aria-label': 'Back', text: 'X' });
        n.close.addEventListener('click', (e) => {
            e.stopPropagation();
            cancel();
        });

        n.root = el('div', { id: 'charselect-container', className: 'fullscreen overlay charselect-overlay' }, [
            el('div', { className: 'menu-info-box window-box pixel-box charselect-window' }, [
                el('div', { className: 'submenu-header' }, [
                    el('h2', { className: 'submenu-title', text: 'Choose Your Fighter' }),
                    el('div', { className: 'submenu-controls' }, [
                        el('span', { className: 'esc-hint', text: '[ESC]' }), n.close
                    ])
                ]),
                el('div', { className: 'charselect-body' }, [
                    (n.cardBox = el('div', { className: 'charselect-cards', role: 'radiogroup', 'aria-label': 'Fighter' })),
                    (n.description = el('p', { className: 'charselect-desc', 'aria-live': 'polite' })),
                    el('p', { className: 'charselect-hint', text: '◀ ▶ choose   ·   Enter / tap to fight' })
                ])
            ])
        ]);
        n.root.addEventListener('click', (e) => { if (e.target === n.root) cancel(); });
        makeCards();
        return n.root;
    },

    get isOpen() { return session !== null; },

    /**
     * @param {Phaser.Scene} scene  scene whose keyboard drives the screen
     * @param {{juke, initial: object, onConfirm: (character) => void, onCancel: () => void}} options
     */
    open(scene, { juke, initial, onConfirm, onCancel }) {
        if (session) return;
        session = { controls: new Controls(scene), juke, onConfirm, onCancel, index: 0, locked: false };
        session.controls
            .on('left', () => move(-1))
            .on('right', () => move(1))
            .on('up', () => move(-1))
            .on('down', () => move(1))
            .on('action', () => confirm())
            .on('escape', () => cancel())
            .on('back', () => cancel());
        // The ITCN card only appears while the interconnection is live.
        const itcn = ItcnLink.character;
        roster = itcn ? [...PLAYER_CHARACTERS, itcn] : PLAYER_CHARACTERS;
        makeCards();
        session.index = -1;
        select(Math.max(0, roster.findIndex((c) => c.id === initial?.id)), false);
        n.root.classList.add('is-open');
    },

    close() {
        if (!session) return;
        session.controls.clear();
        session = null;
        n.root.classList.remove('is-open');
    }
};

function select(i, withSound = true) {
    if (i === session.index && n.cards[i].card.classList.contains('is-selected')) return;
    session.index = i;
    n.cards.forEach(({ card }, k) => {
        card.classList.toggle('is-selected', k === i);
        card.setAttribute('aria-checked', String(k === i));
    });
    n.description.textContent = roster[i].description;
    if (withSound) session.juke.play(SOUNDS.MENU_MOVE);
}

function move(dir) {
    if (session.locked) return;
    const count = roster.length;
    select((session.index + dir + count) % count);
}

function confirm() {
    if (session.locked) return;
    session.locked = true;
    const { card, sprite } = n.cards[session.index];
    // Victory pose: column/row of the WIN frame in the 6x6 sheet.
    const col = CHARACTER_FRAMES.WIN % SHEET_COLS;
    const row = Math.floor(CHARACTER_FRAMES.WIN / SHEET_COLS);
    sprite.style.setProperty('--pose-x', String(-col));
    sprite.style.setProperty('--pose-y', String(-row));
    card.classList.add('is-confirmed');
    session.juke.play(SOUNDS.MENU_CLICK);
    const character = roster[session.index];
    const { onConfirm } = session;
    window.setTimeout(() => {
        CharacterSelect.close();
        onConfirm(character);
    }, CONFIRM_MS);
}

function cancel() {
    if (!session || session.locked) return;
    const { onCancel, juke } = session;
    juke.play(SOUNDS.MENU_CLOSE);
    CharacterSelect.close();
    onCancel();
}
