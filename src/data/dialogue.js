// Boss (Classic) cutscene and ending lines.
// [PLAYER] is replaced with the player's character name.
// Difficulty keys match Settings.difficulty: easy / normal ("Medium" in the script) / hard.

export const BOSS_INTRO = {
    easy: {
        boss: [
            'Hahaha, really [PLAYER], had to get here on easy mode..',
            "Well, come on kiddo, let's play!"
        ],
        ugo: ['Well, it was inevitable.', "You'll regret making fun of me"],
        ganiru: ["I'm just warming up.", "Let's see what you've got."]
    },
    normal: {
        boss: [
            "Looks like you've made it here again [PLAYER].",
            "It's not going to go your way!"
        ],
        ugo: ['What did you expect?', 'I beg to differ!'],
        ganiru: ['Indeed.', "Let's find out."]
    },
    hard: {
        boss: [
            "Wow [PLAYER], you're a lot tougher than I thought.",
            "I'm serious this time.. Prepare to die!"
        ],
        ugo: ['You should have never underestimated me.', "What makes you think I'm the one dying!"],
        ganiru: ['Think harder next time.', "I'm always prepared."]
    }
};

// Interconnected (ITCN) mode: stored only. Everything else about this mode is
// defined later, so nothing plays these yet.
export const BOSS_INTRO_ITCN = {
    boss: [
        'Oh.. A girl.',
        "I didn't expect a girl.. This is a bit awkward..",
        "..well I don't hit girls..",
        'BUT I KNOW SOME GIRLS THAT DO!'
    ]
};

// Shown after beating the boss, by player character. `dike` is stored for later.
export const ENDING = {
    ugo: "That was fun, I think I'll do that again.",
    ganiru: "Hm, I'm stronger than these. I have proven it now.",
    dike: '…'
};

/**
 * The intro as a list of lines: Classic, player, Classic, player.
 * @param {string} difficulty  @param {{id: string, name: string}} character
 * @returns {{speaker: 'boss' | 'player', text: string}[]}
 */
export function bossIntro(difficulty, character) {
    const script = BOSS_INTRO[difficulty] ?? BOSS_INTRO.normal;
    const replies = script[character.id] ?? [];
    const fill = (text) => text.replaceAll('[PLAYER]', character.name);
    return script.boss.flatMap((line, i) => [
        { speaker: 'boss', text: fill(line) },
        ...(replies[i] ? [{ speaker: 'player', text: fill(replies[i]) }] : [])
    ]);
}
