// @vitest-environment jsdom
/** Looking at a creature closely, on the screen: the words under the crosshair that are pressed, the key, and the card. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Target } from '../../src/game/aim/contract';
import { cockpit } from '../../src/game/controls/cockpit';
import { Controls } from '../../src/game/controls/Controls';
import type { CardRoom } from '../../src/game/controls/cardSpot';
import { CARD, CreatureCard, LOOK, TRACK } from '../../src/game/controls/CreatureCard';
import { LayoutBox } from '../../src/game/controls/layout';
import { Hotbar } from '../../src/game/hotbar/Hotbar';
import type { Card } from '../../src/game/inspect/contract';
import { Looking } from '../../src/game/inspect/Looking';
import { PlayerKeys } from '../../src/game/keys/keys';
import { MineBox } from '../../src/game/mine';
import { v3 } from '../../src/game/vec';

const on = (sort: Target['sort'], title: string): Target => ({ sort, name: `${sort} ${title}`, title, at: v3(0, 0.4, 20), round: 0.3, foe: '', food: '' });
const WORM = on('insect', 'Earthworm · level 12'), AMBER = on('ant', 'Amber'), SEED = on('thing', 'Seed');
const FAR: Card = { name: 'Earthworm', beside: 'Amynthas gracilis', latin: true, level: 'Level 12', what: '', health: null, rows: [{ icon: 'size', words: 'About 150 mm long' }], says: '' };
const NEAR: Card = { ...FAR, health: { left: 61.4, most: 166.5 }, rows: [{ icon: 'size', words: '153 mm long, bigger than most' }, { icon: 'keeps', words: 'Keeps to itself' }], says: 'Has no eyes.' };

function touch(target: EventTarget, type: string, id = 1, x = 466, y = 182): void {
  target.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }), { pointerId: id, pointerType: 'touch' }));
}
const one = (what: string): HTMLElement => document.querySelector<HTMLElement>(what)!;
const button = (id: string): HTMLElement | null => document.querySelector<HTMLElement>(`[data-button="${id}"]`);
let bar: Hotbar;
let controls: Controls, mine: MineBox, clock: number;
const looksAt = (at: Target | null): void => {
  Object.assign(cockpit.sees, { isOn: true, on: at, far: 5 });
  controls.read();
};
const tap = (id: string): void => {
  touch(button(id)!, 'pointerdown');
  touch(window, 'pointerup');
  controls.read();
};
const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  controls.read();
};
const card = (): HTMLElement => one('.creature');

beforeEach(() => {
  localStorage.clear();
  clock = 10_000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  document.body.innerHTML = '<div id="app"></div>';
  Object.defineProperty(window, 'innerWidth', { value: 932, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 430, configurable: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  mine = new MineBox();
  bar = new Hotbar({ who: () => ({ kind: 'worker', growth: 1 }), world: () => ({ fantasyAbilities: 0 }), fought: () => Infinity });
  controls = new Controls(one('#app'), mine, new LayoutBox(), new PlayerKeys(), bar);
  cockpit.signals.isOn = cockpit.looks.isOn = true;
  looksAt(WORM);
});
afterEach(() => {
  controls.dispose();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
});

describe('the words under the crosshair', () => {
  const words = (): HTMLElement => one('.crosshair > span');

  it('keeps clear of the label of a thing beside it: its words and their “i” can be read, out of her own eyes as well', () => {
    // The crosshair stands 36 % down behind her, and in the middle out of her own eyes, with its words under it and over it.
    const top = (y: number, firstPerson: boolean): number => {
      Object.assign(cockpit, { firstPerson });
      looksAt(WORM);
      controls.tag({ x: 0.55, y, hangs: false, words: 'Pebble · 5.1 mg', strong: false });
      return Number(/, (-?[\d.]+)px/.exec(one('.aim-tag').style.transform)![1]);
    };
    for (let y = 0.3; y < 0.62; y += 0.01) {
      const behind = top(y, false), eyes = top(y, true), middle = 0.36 * 430;
      expect(behind + 20 <= middle - 10 || behind >= middle + 10 + 22, `${y.toFixed(2)} ${behind}`).toBe(true);
      expect(eyes + 20 <= 215 - 10 - 22 || eyes >= 215 + 10, `${y.toFixed(2)} ${eyes}`).toBe(true);
    }
    // With nobody there it has no more room than before.
    looksAt(null);
    Object.assign(cockpit, { firstPerson: false });
    controls.read();
    controls.tag({ x: 0.5, y: 0.43, hangs: false, words: 'Pebble · 5.1 mg', strong: false });
    expect(Number(/, (-?[\d.]+)px/.exec(one('.aim-tag').style.transform)![1])).toBeLessThan(0.36 * 430 + 24);
  });

  it('are a button as long as somebody alive is there, and only they are', () => {
    expect([words().textContent, words().dataset.button, words().classList.contains('is-look')]).toEqual(['Earthworm · level 12', LOOK, true]);
    expect(one('.crosshair').dataset.button).toBeUndefined();
    for (const other of [SEED, on('food', 'Nectar'), on('spot', 'This spot'), null]) {
      looksAt(other);
      clock += 400;
      controls.read();
      expect([words().dataset.button, words().classList.contains('is-look')], other?.title).toEqual([undefined, false]);
    }
    looksAt(AMBER);
    expect(words().dataset.button).toBe(LOOK);
    // Not in the tutorial anthill, nor while she lies there.
    cockpit.looks.isOn = false;
    controls.read();
    expect(words().dataset.button).toBeUndefined();
    cockpit.looks.isOn = true;
    mine.change({ crosshair: 'off' });
    controls.read();
    expect(words().dataset.button).toBeUndefined();
  });

  it('open the card with a tap, of the one that was there as the finger landed, and close it with another', () => {
    touch(button(LOOK)!, 'pointerdown');
    looksAt(AMBER);
    touch(window, 'pointerup');
    controls.read();
    expect(cockpit.looks.whom?.name).toBe(WORM.name);
    expect(words().classList.contains('is-open')).toBe(false);
    looksAt(WORM);
    expect(words().classList.contains('is-open')).toBe(true);
    tap(LOOK);
    expect(cockpit.looks.whom).toBeNull();
  });

  it('have Track on the card, which marks that one and leaves the card open', () => {
    tap(LOOK);
    cockpit.looks.card = { name: 'Earthworm', beside: '', latin: false, level: '', what: '', health: null, rows: [], says: '' };
    controls.read();
    expect([button(TRACK)?.textContent, cockpit.looks.marks]).toEqual(['Track', false]);
    tap(TRACK);
    expect([cockpit.looks.marks, cockpit.looks.whom?.name]).toEqual([true, WORM.name]);
    Object.assign(cockpit.looks, { marks: false, marked: true });
    controls.read();
    expect([button(TRACK)?.textContent, button(TRACK)?.classList.contains('is-on')]).toEqual(['Tracked', true]);
  });

  it('are never in the way of a thumb that turns the view', () => {
    touch(button(LOOK)!, 'pointerdown', 1, 480, 182);
    controls.read();
    touch(window, 'pointermove', 1, 492, 184);
    touch(window, 'pointermove', 1, 540, 190);
    expect(controls.read().turn).toBeGreaterThan(0.2);
    touch(window, 'pointerup', 1, 540, 190);
    controls.read();
    expect(cockpit.looks.whom).toBeNull();
    // Nor of one that wants a floating stick, on its side of the screen.
    mine.change({ stick: 'floating' });
    controls.read();
    touch(button(LOOK)!, 'pointerdown', 2, 440, 182);
    touch(window, 'pointermove', 2, 440, 150);
    expect(controls.read().moveY).toBeGreaterThan(0.3);
    touch(window, 'pointerup', 2, 440, 150);
    controls.read();
    expect(cockpit.looks.whom).toBeNull();
    // A finger the phone takes away was no tap.
    touch(button(LOOK)!, 'pointerdown', 3);
    touch(window, 'pointercancel', 3);
    controls.read();
    expect(cockpit.looks.whom).toBeNull();
  });

  it('are the crosshair’s own beside the button for the wheel, where there is no slot for that', () => {
    bar.put(1, null);
    controls.read();
    expect(one('.crosshair').dataset.button).toBe('signal-open');
    tap(LOOK);
    expect([cockpit.looks.whom?.name, cockpit.signals.isOpen]).toEqual([WORM.name, false]);
  });
});

describe('the key', () => {
  it('opens the card of whoever is there, and closes it on the same one or on nobody', () => {
    press('KeyI');
    expect(cockpit.looks.whom?.name).toBe(WORM.name);
    looksAt(AMBER);
    press('KeyI');
    expect(cockpit.looks.whom?.name).toBe(AMBER.name);
    press('KeyI');
    expect(cockpit.looks.whom).toBeNull();
    press('KeyI');
    looksAt(SEED);
    press('KeyI');
    expect(cockpit.looks.whom).toBeNull();
    // Without a crosshair it is what she looks at all the same.
    mine.change({ crosshair: 'off' });
    looksAt(WORM);
    press('KeyI');
    expect(cockpit.looks.whom?.name).toBe(WORM.name);
  });
});

describe('the card', () => {
  const opened = (now: Card, more: Partial<typeof cockpit.looks> = {}): void => {
    if (cockpit.looks.whom === null) tap(LOOK);
    Object.assign(cockpit.looks, { card: now, ...more });
    controls.read();
  };
  const lines = (): string[] => [...document.querySelectorAll<HTMLElement>('.creature-rows span')].map((s) => s.textContent ?? '');

  it('is there with what the world has written, and grows when she knows more', () => {
    expect(card().hidden).toBe(true);
    opened(FAR);
    expect(card().hidden).toBe(false);
    expect([one('.creature-name').textContent, one('.creature-beside').textContent, one('.creature-level').textContent, lines()]).toEqual(['Earthworm', 'Amynthas gracilis', 'Level 12', ['About 150 mm long']]);
    expect([one('.creature-health').hidden, one('.creature-says').hidden, one('.creature-what').hidden]).toEqual([true, true, true]);
    expect(one('.creature-last').textContent).toBe('Get closer to learn more');
    opened(FAR, { felt: 0.4 });
    expect([one('.creature-last').textContent, one('.creature-last u').style.transform]).toEqual(['Your feelers are on it', 'scaleX(0.400)']);
    opened(NEAR, { felt: 1, known: true });
    expect([one('.creature-last').hidden, one('.creature-health span').textContent, one('.creature-health u').style.transform]).toEqual([true, '62 / 167', 'scaleX(0.369)']);
    // One that hasn't been hurt has all of its points and none too many.
    opened({ ...NEAR, health: { left: 616.4, most: 616.4 } }, { felt: 1, known: true });
    expect(one('.creature-health span').textContent).toBe('616 / 616');
    opened(NEAR, { felt: 1, known: true });
    expect([lines(), one('.creature-says').textContent]).toEqual([['153 mm long, bigger than most', 'Keeps to itself'], 'Has no eyes.']);
    opened(NEAR, { gone: 'It’s under the ground' });
    expect([one('.creature-last').textContent, one('.creature-last').classList.contains('is-gone')]).toEqual(['It’s under the ground', true]);
  });

  it('says nothing of feelers on one she knows at once, as on an animal that is hers', () => {
    opened({ ...NEAR, name: 'Hopper' }, { known: true });
    expect([one('.creature-name').textContent, one('.creature-last').hidden]).toEqual(['Hopper', true]);
  });

  it('goes with one tap, and lets a finger that slides on it turn the view', () => {
    opened(FAR);
    touch(card(), 'pointerdown', 1, 700, 120);
    controls.read();
    touch(window, 'pointermove', 1, 712, 122);
    touch(window, 'pointermove', 1, 760, 122);
    expect(controls.read().turn).toBeGreaterThan(0.2);
    touch(window, 'pointerup', 1, 760, 122);
    controls.read();
    expect(card().hidden).toBe(false);
    tap(CARD);
    expect([card().hidden, cockpit.looks.whom]).toEqual([true, null]);
  });

  it('makes way for a menu and for the wheel, and is there again after them', () => {
    opened(FAR);
    cockpit.panelOpen = true;
    controls.read();
    expect(card().hidden).toBe(true);
    cockpit.panelOpen = false;
    controls.read();
    expect(card().hidden).toBe(false);
    cockpit.signals.near = [{ name: 'c:n:0:1', called: 'Nestmate', kind: 'worker', group: 'colony', told: null, far: 5 }];
    tap('slot-2');
    expect([cockpit.signals.isOpen, card().hidden]).toEqual([true, true]);
    tap('signal-close');
    expect(card().hidden).toBe(false);
  });

  it('writes nothing to the page as long as nothing has changed', () => {
    opened(NEAR, { felt: 1, known: true });
    const watch = new MutationObserver(() => undefined);
    watch.observe(card(), { attributes: true, childList: true, characterData: true, subtree: true });
    for (let i = 0; i < 5; i += 1) {
      cockpit.looks.card = { ...NEAR, rows: NEAR.rows.map((r) => ({ ...r })) };
      controls.read();
    }
    expect(watch.takeRecords()).toEqual([]);
    cockpit.looks.card = { ...NEAR, health: { left: 40, most: 166.5 } };
    controls.read();
    expect(watch.takeRecords().length).toBeGreaterThan(0);
    watch.disconnect();
  });

  it('makes room for what comes up where it stands, by no more than it must, and stays there when that is gone', () => {
    const it_ = new CreatureCard(), { element } = it_, looks = new Looking(), PORTRAIT = { x: 91, y: 29, w: 162, h: 48 }, CHIPS = { x: 88, y: 69, w: 156, h: 20 };
    const room = (says: CardRoom['says']): (() => CardRoom) => () => ({ wide: 932, high: 430, presses: [{ x: 83, y: 343, w: 126, h: 126, shape: 'circle' }], lock: [{ x: 83, y: 245, w: 46, h: 46 }], says, hole: [] });
    // As high as it is on the phone, 36 points less without the line about its kind.
    const high = (): number => (element.classList.contains('is-short') ? 109 : 145), at = (): readonly number[] => [parseFloat(element.style.left), parseFloat(element.style.top)];
    Object.defineProperty(element, 'offsetHeight', { get: high });
    element.getBoundingClientRect = () => new DOMRect(...at(), parseFloat(element.style.width), high());
    looks.isOn = true;
    looks.press(WORM);
    looks.card = NEAR;
    looks.known = true;
    const frames = (n: number, says: CardRoom['says']): void => {
      for (let i = 0; i < n; i += 1) it_.show(looks, false, room(says));
    };
    frames(3, [PORTRAIT]);
    expect([at(), element.classList.contains('is-short')]).toEqual([[10, 57], false]);
    // Venom: it says so right under her portrait.
    frames(40, [PORTRAIT, CHIPS]);
    const [left, top] = at();
    expect(left).toBe(10);
    expect(top).toBeGreaterThanOrEqual(79);
    expect(top).toBeLessThan(90);
    // It went once, and goes nowhere else for having moved.
    const { style } = element, was = style.cssText;
    frames(60, [PORTRAIT, CHIPS]);
    frames(60, [PORTRAIT]);
    expect(style.cssText).toBe(was);
    // Where there is no free place it doesn't look for one all the time.
    const asked = vi.fn(room([{ x: 466, y: 215, w: 932, h: 430 }]));
    it_.look();
    for (let i = 0; i < 100; i += 1) it_.show(looks, false, asked);
    expect(asked).toHaveBeenCalledTimes(1);
  });
});
