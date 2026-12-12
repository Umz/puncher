import { DOM, EVENTS, SCENES, SOUNDS } from '../config/constants.js';
import { UI } from '../ui/ui.js';
import { Jukebox } from '../audio/jukebox.js';
import { Controls } from '../input/controls.js';
import { CharacterSelect } from '../ui/characterSelect.js';
import { Run } from '../data/run.js';
import { MenuWindow } from '../ui/menuWindow.js';
import ITCN from '../config/itcn.v5.js';

const SCROLL_STEP = 40; // px per Up/Down press inside a submenu
const SUBMENUS = {
    [DOM.HOW]: { item: DOM.MENU_HOW, close: DOM.HOW_CLOSE },
    [DOM.CREDITS]: { item: DOM.MENU_CREDITS, close: DOM.CREDITS_CLOSE }
};

const selectItem = (id) => UI.select(DOM.MENU_SELECTED, id);
const submenuBox = (id) => UI.get(id).querySelector('.' + DOM.MENU_POPUP_BOX);
const submenuScroller = (id) => UI.get(id).querySelector('.submenu-content') ?? submenuBox(id);

export class MenuScene extends Phaser.Scene {
    constructor() {
        super(SCENES.MENU);
    }

    create() {
        const juke = new Jukebox(this);
        const controls = new Controls(this);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => controls.clear());

        // Which submenu is open (container id), or null on the main menu.
        let openSubmenu = null;

        const openSub = (id) => {
            ITCN.hide();
            selectItem(SUBMENUS[id].item);
            UI.hideClass(DOM.MENU_POPUP);
            submenuScroller(id).scrollTop = 0;
            UI.show(id);
            openSubmenu = id;
            juke.play(SOUNDS.MENU_CLICK);
        };
        const closeSub = () => {
            if (!openSubmenu) return;
            UI.hide(openSubmenu);
            openSubmenu = null; // the menu item that opened it stays selected
            ITCN.show();
            juke.play(SOUNDS.MENU_CLOSE);
        };

        UI.show(DOM.LOGO);
        UI.show(DOM.MENU);
        UI.hideClass(DOM.MENU_POPUP);
        ITCN.show();

        const startGame = () => {
            ITCN.hide();
            UI.resetMenu(DOM.MENU_ITEMS, DOM.MENU_SELECTED);
            if (this.scene.isActive(SCENES.GAME)) {
                this.scene.setVisible(true, SCENES.GAME);
                const game = this.scene.get(SCENES.GAME);
                game.restartFromMenu();
                game.events.emit(EVENTS.NEXT_STATE);
                this.scene.stop();
            } else {
                this.scene.start(SCENES.GAME); // also shuts this scene down
            }
            juke.play(SOUNDS.MENU_PLAY);
        };

        // Another window (character select / options) owns the keyboard.
        const busy = () => CharacterSelect.isOpen || MenuWindow.isOpen;

        // Start Game → character select → fight.
        UI.setAction(DOM.MENU_PLAY, () => {
            if (busy()) return;
            UI.hide(DOM.LOGO);
            UI.hide(DOM.MENU);
            ITCN.hide();
            juke.play(SOUNDS.MENU_CLICK);
            CharacterSelect.open(this, {
                juke,
                initial: Run.character,
                onConfirm: (character) => {
                    Run.choose(character); // Dike / Nwaanyi → ITCN mode
                    startGame();
                },
                onCancel: () => {
                    UI.show(DOM.LOGO);
                    UI.show(DOM.MENU);
                    ITCN.show();
                }
            });
        });
        // Options (Music, Sound FX, Difficulty). Difficulty can only be changed here.
        UI.setAction(DOM.MENU_OPTIONS, () => {
            if (busy()) return;
            selectItem(DOM.MENU_OPTIONS);
            UI.hide(DOM.LOGO);
            UI.hide(DOM.MENU);
            ITCN.hide();
            juke.play(SOUNDS.MENU_CLICK);
            MenuWindow.openOptions(this, {
                juke,
                onClose: () => {
                    MenuWindow.close();
                    UI.show(DOM.LOGO);
                    UI.show(DOM.MENU);
                    ITCN.show();
                }
            });
        });
        for (const [id, { item, close }] of Object.entries(SUBMENUS)) {
            UI.setAction(item, () => openSub(id));
            UI.setAction(close, (e) => {
                e?.stopPropagation();
                closeSub();
            });
            UI.setAction(id, closeSub); // click on the dimmed backdrop
            submenuBox(id).onclick = (e) => e.stopPropagation(); // clicks inside the box don't close it
        }

        const move = (dir) => {
            if (busy()) return;
            if (openSubmenu) {
                submenuScroller(openSubmenu).scrollBy({ top: dir * SCROLL_STEP, behavior: 'smooth' });
                return;
            }
            juke.play(SOUNDS.MENU_MOVE);
            UI.traverse(DOM.MENU_SELECTED, dir);
        };

        controls
            .on('down', () => move(1))
            .on('up', () => move(-1))
            // In a submenu the only control is X, so Select activates it.
            .on('action', () => {
                if (busy()) return;
                if (openSubmenu) closeSub();
                else UI.selectCurrent(DOM.MENU_SELECTED);
            })
            .on('escape', () => { if (!busy()) (openSubmenu ? closeSub() : UI.resetMenu(DOM.MENU_ITEMS, DOM.MENU_SELECTED)); })
            .on('back', () => { if (!busy()) (openSubmenu ? closeSub() : UI.resetMenu(DOM.MENU_ITEMS, DOM.MENU_SELECTED)); });
    }
}
