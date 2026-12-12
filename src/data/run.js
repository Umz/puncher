// The character picked for the current run. Ugo / Ganiru are also remembered in
// the save (Save.selectCharacter); Dike / Nwaanyi (ITCN) are not, because they
// only exist while interconnected. `itcn` is true for an ITCN-mode run.
import Save from '../config/gamesave.v2.js';

let picked = null;

export const Run = {
    get character() { return picked ?? Save.character; },
    get itcn() { return picked?.itcn === true; },
    get variant() { return picked?.variant ?? null; },

    choose(character) {
        picked = character.itcn ? character : null;
        if (!character.itcn) Save.selectCharacter(character.id);
    }
};
