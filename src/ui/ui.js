// DOM UI: builds the v1 overlay markup in JS and exposes small helpers.
// IDs/classes are identical to v1 so src/css/style.css applies unchanged.
import { DOM, TEXT } from '../config/constants.js';
import { VERSION } from '../config/env.js';
import { Hud } from './hud.js';
import { MenuWindow } from './menuWindow.js';
import { CharacterSelect } from './characterSelect.js';

const IMG = 'assets/imgs/';

function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    const { className, text, html, ...attrs } = props;
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    if (html !== undefined) node.innerHTML = html;
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    for (const c of children) node.appendChild(c);
    return node;
}

// Window title bar with the submenu title, "[ESC]" hint, and close button.
function submenuHeader(closeId, title) {
    return el('div', { className: 'submenu-header' }, [
        el('h2', { className: 'submenu-title', text: title }),
        el('div', { className: 'submenu-controls' }, [
            el('span', { className: 'esc-hint', text: '[ESC]' }),
            el('button', { id: closeId, className: 'submenu-close', type: 'button', 'aria-label': 'Close', text: 'X' })
        ])
    ]);
}

export function buildUI(root = document.body) {
    // Splash: shown until assets load AND the player interacts (unlocks audio).
    const splash = el('div', { id: DOM.SPLASH }, [
        el('div', { id: 'splash-holder' }, [
            el('img', { id: 'splash-icon', src: 'assets/puncher-icon.png', alt: 'Platform Punch Off' }),
            el('img', { id: 'splash-umz', src: 'assets/UmzGames.png', alt: 'Umz Games' }),
            el('div', { id: DOM.SPLASH_STATUS, text: TEXT.SPLASH_LOADING, 'aria-live': 'polite' })
        ])
    ]);

    const logo = el('div', { id: DOM.LOGO, className: 'fullscreen overlay' }, [
        el('div', { id: 'logo-holder', className: 'fullscreen flex' }, [
            el('img', { id: 'logo-img', src: 'assets/puncher-logo.png', alt: 'Platform Puncher' })
        ])
    ]);

    const menu = el('div', { id: DOM.MENU, className: 'fullscreen overlay' }, [
        el('div', { id: 'menu-holder', className: 'flex pixel-box', role: 'menu' }, [
            el('div', { id: DOM.MENU_PLAY, className: 'menu-item menu-active', text: TEXT.MENU_START }),
            el('div', { id: DOM.MENU_HOW, className: 'menu-item', text: TEXT.MENU_HOW }),
            el('div', { id: DOM.MENU_OPTIONS, className: 'menu-item', text: TEXT.MENU_OPTIONS }),
            el('div', { id: DOM.MENU_CREDITS, className: 'menu-item', text: TEXT.MENU_CREDITS })
        ]),
        el('div', { id: DOM.VERSION, text: VERSION }),
        el('div', { id: 'menu-brand' }, [
            el('img', { src: 'assets/ug_name_b.png', alt: 'Umz Games', height: '24' }),
            el('span', { text: '© 2026' })
        ])
    ]);

    const how = el('div', { id: DOM.HOW, className: 'fullscreen overlay popup-menu' }, [
        el('div', { id: 'how-holder', className: 'menu-info-box window-box pixel-box' }, [
            submenuHeader(DOM.HOW_CLOSE, TEXT.MENU_HOW),
            el('div', { className: 'submenu-content' }, [
                el('p', { text: 'Arrows scroll toward the box above the fighters. Press the matching key, or swipe in the arrow’s direction when it is inside the box to perform the action.' }),
                el('p', { className: 'how-tip' }, [
                    el('strong', { text: 'Tip: ' }),
                    document.createTextNode('Perfect hits build your special meter. Perform a super attack or stun your opponent.')
                ]),
                el('div', { className: 'how-feedback-copy' }, [
                    el('p', { className: 'how-feedback-line' }, [
                        document.createTextNode('A miss or mistake '),
                        el('img', { className: 'how-cross', src: 'assets/imgs/hud_cross.png', alt: 'cross' }),
                        document.createTextNode(' costs HP.')
                    ]),
                    el('p', { className: 'how-feedback-line' }, [
                        document.createTextNode('A '),
                        el('strong', { className: 'how-perfect', text: 'PERFECT' }),
                        document.createTextNode(' press increases your special bar.')
                    ]),
                    el('p', { className: 'how-feedback-line' }, [
                        document.createTextNode('Five '),
                        el('strong', { className: 'how-perfect', text: 'PERFECT' }),
                        document.createTextNode('s in a row add a '),
                        el('strong', { className: 'how-bonus', text: 'BONUS' }),
                        document.createTextNode(' to your special bar.')
                    ])
                ]),
                el('p', { text: 'The first fighter whose HP reaches 0% loses.' }),
                el('hr', { className: 'how-divider' }),
                el('section', { className: 'how-controls', 'aria-labelledby': 'how-controls-title' }, [
                    el('h3', { id: 'how-controls-title', text: 'Controls' }),
                    el('table', { className: 'how-controls-table' }, [
                        el('thead', {}, [
                            el('tr', {}, [
                                el('th', { scope: 'col', text: 'Action' }),
                                el('th', { scope: 'col', text: 'Does' }),
                                el('th', { scope: 'col', text: 'Key' })
                            ])
                        ]),
                        el('tbody', {}, [
                            el('tr', {}, [
                                el('th', { scope: 'row' }, [
                                    el('img', { className: 'how-action-icon', src: 'assets/imgs/hud_up.png', alt: 'Up' })
                                ]),
                                el('td', { className: 'how-does', text: 'Special Attack' }),
                                el('td', {}, [
                                    el('kbd', { text: 'UP' }), document.createTextNode(', '),
                                    el('kbd', { text: 'W' }), document.createTextNode(', '),
                                    el('kbd', { text: '2' }), document.createTextNode(', '),
                                    el('kbd', { text: 'NUMPAD 8' })
                                ])
                            ]),
                            el('tr', {}, [
                                el('th', { scope: 'row' }, [
                                    el('img', { className: 'how-action-icon', src: 'assets/imgs/hud_down.png', alt: 'Down' })
                                ]),
                                el('td', { className: 'how-does', text: 'Stun Attack' }),
                                el('td', {}, [
                                    el('kbd', { text: 'DOWN' }), document.createTextNode(', '),
                                    el('kbd', { text: 'S' }), document.createTextNode(', '),
                                    el('kbd', { text: '8' }), document.createTextNode(', '),
                                    el('kbd', { text: 'NUMPAD 2' })
                                ])
                            ]),
                            el('tr', {}, [
                                el('th', { scope: 'row' }, [
                                    el('img', { className: 'how-action-icon', src: 'assets/imgs/hud_left.png', alt: 'Left / Block' })
                                ]),
                                el('td', { className: 'how-does', text: 'Defend' }),
                                el('td', {}, [
                                    el('kbd', { text: 'LEFT' }), document.createTextNode(', '),
                                    el('kbd', { text: 'A' }), document.createTextNode(', '),
                                    el('kbd', { text: '4' }), document.createTextNode(', '),
                                    el('kbd', { text: 'NUMPAD 4' })
                                ])
                            ]),
                            el('tr', {}, [
                                el('th', { scope: 'row' }, [
                                    el('img', { className: 'how-action-icon', src: 'assets/imgs/hud_right.png', alt: 'Right / Attack' })
                                ]),
                                el('td', { className: 'how-does', text: 'Attack' }),
                                el('td', {}, [
                                    el('kbd', { text: 'RIGHT' }), document.createTextNode(', '),
                                    el('kbd', { text: 'D' }), document.createTextNode(', '),
                                    el('kbd', { text: '6' }), document.createTextNode(', '),
                                    el('kbd', { text: 'NUMPAD 6' })
                                ])
                            ]),
                            el('tr', {}, [
                                el('th', { scope: 'row' }, [
                                    el('span', { className: 'how-pause-button', role: 'img', 'aria-label': 'Pause button', text: '||' })
                                ]),
                                el('td', { className: 'how-does', text: 'Pause' }),
                                el('td', {}, [
                                    el('kbd', { text: 'ESC' }), document.createTextNode(', '),
                                    el('kbd', { text: 'P' })
                                ])
                            ])
                        ])
                    ]),
                    el('p', { className: 'how-swipe-note', text: 'Use mouse or touch to swipe.' })
                ])
            ])
        ])
    ]);

    const credits = el('div', { id: DOM.CREDITS, className: 'fullscreen overlay popup-menu' }, [
        el('div', { id: 'credits-holder', className: 'menu-info-box window-box pixel-box' }, [
            submenuHeader(DOM.CREDITS_CLOSE, TEXT.MENU_CREDITS),
            el('div', { className: 'submenu-content' }, [
                el('p', { className: 'credits-studio' }, [
                    document.createTextNode('Crafted at '),
                    el('img', { className: 'credits-logo', src: 'assets/ug_name_b.png', alt: 'Umz Games' }),
                    document.createTextNode(' as part of the Interconnected Network. PC and mobile compatible.')
                ]),
                el('div', { className: 'credits-engine' }, [
                    el('strong', { text: 'Game Engine:' }),
                    el('span', { text: 'Phaser JS' }),
                    el('strong', { text: 'Version:' }),
                    el('span', { text: '4.2.1' })
                ]),
                el('hr', { className: 'credits-divider' }),
                el('p', { id: 'credits-specific' }, [
                    el('strong', { text: 'Asset Usage:' }),
                    el('br'),
                    document.createTextNode('Fighting Music sourced from '),
                    el('a', {
                        href: 'https://freesound.org/people/ShortRecord/sounds/548619/',
                        target: '_blank',
                        rel: 'noopener noreferrer'
                    }, [document.createTextNode('Freesound.ORG')]),
                    document.createTextNode(' by ShortRecord, CC-BY 3.0.'),
                    el('br'),
                    document.createTextNode("All characters are adapted from 'Classic Hero' [OGA] by "),
                    el('a', {
                        href: 'https://grafxkid.tumblr.com/',
                        target: '_blank',
                        rel: 'noopener noreferrer'
                    }, [document.createTextNode('GrafxKid')]),
                    document.createTextNode('.')
                ]),
                el('hr', { className: 'credits-divider' }),
                el('p', { text: 'This project was migrated from Phaser 3 to Phaser 4 as part of our game restoration project.' })
            ])
        ])
    ]);

    const hud = Hud.build();
    const pause = MenuWindow.build();
    const charSelect = CharacterSelect.build();

    const game = el('div', { id: 'phaser-game' });

    for (const n of [splash, logo, menu, how, credits, hud, pause, charSelect, game]) root.appendChild(n);
}

// ---- helpers (v1 "DomHelper") ----
export const UI = {
    get: (id) => document.getElementById(id),
    first: (cls) => document.getElementsByClassName(cls)[0],
    addClass: (node, cls) => node.classList.add(cls),
    removeClass: (node, cls) => node.classList.remove(cls),

    // One action per element. Fixes v1's stacked addEventListener calls.
    setAction(id, fn) {
        const node = UI.get(id);
        node.action = fn;
        node.onclick = fn;
    },
    clearAction(id) {
        const node = UI.get(id);
        node.action = null;
        node.onclick = null;
    },

    show: (id) => { UI.get(id).style.visibility = 'visible'; },
    hide: (id) => { UI.get(id).style.visibility = 'hidden'; },
    hideClass(cls) {
        for (const n of document.getElementsByClassName(cls)) n.style.visibility = 'hidden';
    },
    displayBlock: (id) => { UI.get(id).style.display = 'block'; },
    displayNone: (id) => { UI.get(id).style.display = 'none'; },
    setText: (id, text) => { UI.get(id).textContent = text; },

    // Move `selectedClass` back to the first element of `itemClass`.
    resetMenu(itemClass, selectedClass) {
        UI.removeClass(UI.first(selectedClass), selectedClass);
        UI.addClass(UI.first(itemClass), selectedClass);
    },

    // Move selection to the next/previous sibling, wrapping.
    traverse(selectedClass, dir = 1) {
        const cur = UI.first(selectedClass);
        UI.removeClass(cur, selectedClass);
        const prev = cur.previousElementSibling || cur.parentElement.lastElementChild;
        const next = cur.nextElementSibling || cur.parentElement.firstElementChild;
        UI.addClass(dir > 0 ? next : prev, selectedClass);
    },

    selectCurrent(selectedClass) {
        const cur = UI.first(selectedClass);
        if (cur && typeof cur.action === 'function') cur.action();
    },

    select(selectedClass, id) {
        UI.removeClass(UI.first(selectedClass), selectedClass);
        UI.addClass(UI.get(id), selectedClass);
    }
};
