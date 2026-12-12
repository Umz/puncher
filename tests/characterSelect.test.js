import test from 'node:test';
import assert from 'node:assert/strict';

class Element {
    constructor(tag) {
        this.tagName = tag;
        this.children = [];
        this.style = {};
        this.attributes = {};
        const classes = new Set();
        this.classList = {
            add: (name) => classes.add(name),
            remove: (name) => classes.delete(name),
            contains: (name) => classes.has(name),
            toggle: (name, force) => {
                if (force ?? !classes.has(name)) classes.add(name);
                else classes.delete(name);
            }
        };
    }

    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener() {}
    appendChild(child) { this.children.push(child); }
    replaceChildren(...children) { this.children = children; }
}

globalThis.document = { createElement: (tag) => new Element(tag) };
globalThis.window = {
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }
};

const { CharacterSelect } = await import('../src/ui/characterSelect.js');
const { ItcnLink } = await import('../src/data/itcnLink.js');
const { ICON_CONNECTED } = await import('../src/config/itcn.v5.js');

test('character select changes its layout when an interconnected fighter is available', () => {
    const root = CharacterSelect.build();
    const scene = { input: { keyboard: { on() {}, off() {} } } };
    const options = { juke: { play() {} }, onConfirm() {}, onCancel() {} };
    const cards = root.children[0].children[1].children[0];

    CharacterSelect.open(scene, options);
    assert.equal(cards.children.length, 2);
    assert.equal(root.classList.contains('has-three-characters'), false);
    CharacterSelect.close();

    ItcnLink.setLive(true);
    ItcnLink.receive({ character: 'normal' });
    CharacterSelect.open(scene, options);
    assert.equal(cards.children.length, 3);
    assert.equal(root.classList.contains('has-three-characters'), true);
    const connectedCard = cards.children[2];
    assert.match(connectedCard.attributes['aria-label'], /interconnected/);
    assert.equal(connectedCard.children[2].tagName, 'img');
    assert.equal(connectedCard.children[2].attributes.src, ICON_CONNECTED);
    assert.equal(connectedCard.children[2].attributes.alt, '');
    CharacterSelect.close();

    ItcnLink.disconnected();
    CharacterSelect.open(scene, options);
    assert.equal(cards.children.length, 2);
    assert.equal(root.classList.contains('has-three-characters'), false);
    CharacterSelect.close();
});
