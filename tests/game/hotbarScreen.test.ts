// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { cockpit } from '../../src/game/controls/cockpit';
import { Controls, type ControlFrame } from '../../src/game/controls/Controls';
import { Hud, type HudFrame } from '../../src/game/controls/Hud';
import { Leading, leadOf, type Before } from '../../src/game/controls/interact';
import { LayoutBox } from '../../src/game/controls/layout';
import { Hotbar } from '../../src/game/hotbar/Hotbar';
import { PlayerKeys } from '../../src/game/keys/keys';
import { grownLife } from '../../src/game/life/life';
import { MineBox } from '../../src/game/mine';
import { SettingsBox } from '../../src/game/settings';

const NOTHING: Before = { repose: 'up', caught: false, tends: null, foe: false, holds: false, flying: false, eat: null, eatDim: false, eatStore: false, grab: 'none', cuts: false, stores: false };
const says = (more: Partial<Before>): string[] => {
  const { main, other } = leadOf({ ...NOTHING, ...more });
  return [main, ...(other === null ? [] : [other])].map((c) => c.verb + (c.dim ? '?' : ''));
};

describe('what the big button does, and the pill beside it', () => {
  it('is her attack where there is nothing, and else the one thing there is', () => {
    expect(says({})).toEqual(['strike']);
    expect([says({ eat: 'eat' }), says({ eat: 'drink' }), says({ grab: 'ready' }), says({ grab: 'ready', cuts: true }), says({ grab: 'full' }), says({ grab: 'full', stores: true })]).toEqual([['eat'], ['drink'], ['grab'], ['harvest'], ['drop'], ['deposit']]);
  });
  it('is two where two are really possible: food before a load, but what she carries first', () => {
    expect([says({ eat: 'eat', grab: 'ready' }), says({ eat: 'drink', grab: 'full' })]).toEqual([['eat', 'grab'], ['drop', 'drink']]);
  });
  it('is her attack with an animal before her, whatever else lies about', () => {
    expect([says({ foe: true, grab: 'ready' }), says({ foe: true, grab: 'heavy' }), says({ foe: true, eat: 'drink', grab: 'ready' }), says({ foe: true, eat: 'eat', eatDim: true })]).toEqual([['strike'], ['strike'], ['strike', 'drink'], ['strike']]);
  });
  it('is what she could do for an animal she is winning over, and the pill is her bite if she could fight it as well', () => {
    const feed = { verb: 'feed', dim: false } as const, waits = { verb: 'feed', dim: true } as const, stroke = { verb: 'stroke', dim: false } as const;
    expect([says({ tends: stroke }), says({ tends: feed, foe: true }), says({ tends: feed, eat: 'eat' }), says({ tends: feed, grab: 'full' })]).toEqual([['stroke'], ['feed', 'bite'], ['feed', 'eat'], ['feed', 'drop']]);
    // While it wants to be left in peace her bite never comes to be in its place, but food and what lies about do.
    expect([says({ tends: waits }), says({ tends: waits, foe: true, eat: 'eat' }), says({ tends: waits, eat: 'eat' }), says({ tends: waits, grab: 'ready' }), says({ tends: waits, grab: 'heavy' })]).toEqual([['feed?'], ['feed?', 'bite'], ['eat'], ['grab'], ['feed?']]);
    expect(says({ tends: feed, foe: true, holds: true })).toEqual(['strike', 'release']);
    // Caught in a web she has that to see to.
    expect(says({ tends: feed, caught: true })).toEqual(['struggle', 'bite']);
  });
  it('lets go of an animal she hangs on to, with the pill beside her bite', () => {
    expect([says({ foe: true, holds: true }), says({ foe: true, holds: true, eat: 'eat' }), says({ holds: true, grab: 'ready' })]).toEqual([['strike', 'release'], ['strike', 'release'], ['strike', 'release']]);
  });
  it('lands her up in the air, and lets her drop what she carries there', () => {
    expect([says({ flying: true }), says({ flying: true, grab: 'full' })]).toEqual([['land'], ['land', 'drop']]);
  });
  it('leaves out what would come to nothing, unless there is nothing else', () => {
    expect([says({ eat: 'eat', eatDim: true, grab: 'ready' }), says({ eat: 'eat', grab: 'heavy' }), says({ eat: 'eat', eatDim: true }), says({ grab: 'heavy' })]).toEqual([['grab'], ['eat'], ['eat?'], ['grab?']]);
  });
  it('struggles with a web that holds her fast, whoever is before her, and the pill bites through it once her jaws are empty', () => {
    expect([says({ caught: true }), says({ caught: true, foe: true, eat: 'eat' }), says({ caught: true, grab: 'ready' }), says({ caught: true, grab: 'full' })]).toEqual([['struggle', 'bite'], ['struggle', 'bite'], ['struggle', 'bite'], ['struggle', 'drop']]);
  });
  it('gets her up first of all, and lying there lets her go on to sleep', () => {
    expect([says({ repose: 'rest', eat: 'eat' }), says({ repose: 'sleep', grab: 'ready' })]).toEqual([['wake', 'sleep'], ['wake']]);
  });
  it('stays what it is while it is pressed, and doesn’t flicker with every seed she walks past', () => {
    const l = new Leading(), seed: Before = { ...NOTHING, grab: 'ready' }, walks = { held: false, speed: 5 };
    expect(l.step(seed, { ...walks, at: 1000 }).main.verb).toBe('strike');
    expect(l.step(NOTHING, { ...walks, at: 1080 }).main.verb).toBe('strike');
    // The next one, and that she has come up to.
    expect(l.step(seed, { ...walks, at: 1100 }).main.verb).toBe('strike');
    expect(l.step(seed, { ...walks, at: 1300 }).main.verb).toBe('grab');
    // Standing before it there is nothing to wait for.
    expect(new Leading().step(seed, { held: false, speed: 0, at: 5 }).main.verb).toBe('grab');
    expect(l.step({ ...NOTHING, foe: true, grab: 'ready' }, { held: true, speed: 0, at: 1400 }).main.verb).toBe('grab');
    expect(l.step({ ...NOTHING, foe: true, grab: 'ready' }, { held: false, speed: 0, at: 1410 }).main.verb).toBe('strike');
  });
});

function touch(target: EventTarget, type: string, id = 1, x = 700, y = 300): void {
  target.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }), { pointerId: id, pointerType: 'touch' }));
}

let host: HTMLElement, controls: Controls, hud: Hud, bar: Hotbar, layout: LayoutBox, mine: MineBox, clock: number, fought: number;
const one = (what: string): HTMLElement => document.querySelector<HTMLElement>(what)!;
const button = (id: string): HTMLElement => one(`[data-button="${id}"]`);
const words = (what: string): string[] => [...document.querySelectorAll<HTMLElement>(what)].filter((e) => !e.hidden && !(e.parentElement as HTMLElement).hidden).map((e) => e.querySelector('span')?.textContent ?? '');
const tap = (id: string): ControlFrame => {
  touch(button(id), 'pointerdown');
  touch(window, 'pointerup');
  return { ...controls.read() };
};
/** Down, and so many milliseconds later. */
const hold = (id: string, ms: number): void => {
  touch(button(id), 'pointerdown');
  controls.read();
  clock += ms;
  controls.read();
};
const frame = (kind: AntKindId = 'worker', more: Partial<HudFrame> = {}): HudFrame => ({
  body: newBody(kind, world(0, 0), 0), life: grownLife('a1', kind), end: null, topSpeed: 18, place: '', clock: '', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 60, sharpness: '',
  triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1, ...more,
} as HudFrame);

beforeEach(() => {
  localStorage.clear();
  clock = 10_000;
  fought = Infinity;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  document.body.innerHTML = '<div id="app"></div><div id="ui"></div>';
  Object.defineProperty(window, 'innerWidth', { value: 932, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 430, configurable: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  host = one('#app');
  mine = new MineBox();
  layout = new LayoutBox();
  const keys = new PlayerKeys();
  bar = new Hotbar({ who: () => ({ kind: 'worker', growth: 1 }), world: () => ({ fantasyAbilities: 0 }), fought: () => fought });
  controls = new Controls(host, mine, layout, keys, bar);
  hud = new Hud({ settings: new SettingsBox(), mine, layout, keys, hotbar: bar, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
  one('#ui').append(hud.element);
  hud.update(frame());
  controls.read();
});
afterEach(() => {
  controls.dispose();
  hud.dispose();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
});

describe('the hotbar', () => {
  it('has five slots under a thumb with what she can do, and turns its page', () => {
    expect(words('.hotbar .slot')).toEqual(['Bite', 'Grip', 'Help', 'Sense', 'Sting']);
    expect(one('.hotbar-page span').textContent).toBe('Combat');
    tap('page');
    expect([one('.hotbar-page span').textContent, words('.hotbar .slot')]).toEqual(['Survival', ['Reserve', 'Rest', 'Travel', 'Sense', '']]);
    tap('page');
    tap('page');
    expect(one('.hotbar-page span').textContent).toBe('Combat');
  });
  it('stands where one button for each thing stood, and those come back when she wants them', () => {
    const there = (): boolean[] => ['grab', 'eat', 'bite', 'grip', 'rest', 'travel'].map((id) => !(one(`.thumb-${id}`)).hidden);
    expect(there()).toEqual([false, false, false, false, false, false]);
    expect([one('.hotbar').hidden, one('.thumb-main').hidden, one('.more').hidden]).toEqual([false, false, false]);
    mine.change({ buttons: 'each' });
    cockpit.travel = true;
    cockpit.abilities.offer('bite', true, true);
    controls.read();
    expect(there()).toEqual([true, false, true, false, true, true]);
    expect([one('.hotbar').hidden, one('.thumb-main').hidden, one('.more').hidden, one('.acts').hidden]).toEqual([true, true, true, true]);
    expect(layout.items.some((i) => i.id === 'hotbar')).toBe(false);
  });
  it('presses what lies in a slot, and the big button and the slot say the same of it', () => {
    cockpit.abilities.offer('bite', true, true);
    const press = vi.spyOn(cockpit.abilities, 'press'), letGo = vi.spyOn(cockpit.abilities, 'letGo');
    touch(button('slot-1'), 'pointerdown');
    controls.read();
    expect([press.mock.calls, letGo.mock.calls]).toEqual([[['bite']], []]);
    touch(window, 'pointerup');
    controls.read();
    expect(letGo.mock.calls).toEqual([['bite']]);
    cockpit.abilities.step(0.1, { kind: 'worker', growth: 1, stamina: 1, spent: false });
    cockpit.abilities.did('bite');
    controls.read();
    expect([button('slot-1'), button('main')].map((b) => [b.dataset.state, b.dataset.flash])).toEqual([['cooling', 'landed-1'], ['cooling', 'landed-1']]);
    tap('main');
    expect(press.mock.calls).toEqual([['bite'], ['bite']]);
  });
  it('says what keeps her from it: too tired, put away, or not hers yet', () => {
    const state = (who: object, away?: object): (string | undefined)[] => {
      cockpit.abilities.step(0.1, { kind: 'worker', growth: 1, stamina: 1, spent: false, ...who }, undefined, away as never);
      controls.read();
      return [button('slot-1').dataset.state, String(button('slot-1').querySelector('.use-why')!.innerHTML !== '')];
    };
    expect(state({})).toEqual(['far', 'false']);
    expect(state({ stamina: 0, spent: true })).toEqual(['tired', 'true']);
    expect(state({}, { unequipped: ['bite'] })).toEqual(['unequipped', 'true']);
  });
  it('lies her down when the finger lifts, and not before', () => {
    tap('page');
    touch(button('slot-2'), 'pointerdown');
    expect(controls.read().rest).toBe(false);
    touch(window, 'pointerup');
    expect(controls.read().rest).toBe(true);
    // Slid off it, it was a look round.
    touch(button('slot-2'), 'pointerdown');
    touch(window, 'pointermove', 1, 760, 300);
    touch(window, 'pointerup', 1, 760, 300);
    expect(controls.read().rest).toBe(false);
  });
});

describe('what goes in a slot', () => {
  it('is asked when one is held, and a tap puts it there', () => {
    hold('slot-5', 300);
    expect(one('.chooser').hidden).toBe(true);
    clock += 400;
    controls.read();
    expect(one('.chooser').hidden).toBe(false);
    expect(words('.chooser .slot')).toEqual(['Bite', 'Grip', 'Sting', 'Help', 'Sense', 'Reserve', 'Rest', 'Travel', 'Items', 'Empty']);
    touch(window, 'pointerup');
    expect(one('.chooser').hidden).toBe(false);
    tap('pick-rest');
    expect([one('.chooser').hidden, words('.hotbar .slot')]).toEqual([true, ['Bite', 'Grip', 'Help', 'Sense', 'Rest']]);
  });
  it('is asked of one that is turned on and off as well: that begins only when the finger lifts', () => {
    const pressed = vi.spyOn(cockpit.abilities, 'press');
    cockpit.abilities.offer('sense', true, true);
    hold('slot-4', 100);
    expect(pressed).not.toHaveBeenCalled();
    touch(window, 'pointerup');
    controls.read();
    expect([pressed.mock.calls, cockpit.abilities.now('sense').down]).toEqual([[['sense']], false]);
    // Held for longer, it is asked what is to go there, and nothing begins.
    hold('slot-4', 600);
    expect([one('.chooser').hidden, words('.chooser .slot').at(-1)]).toEqual([false, 'Empty']);
    touch(window, 'pointerup');
    controls.read();
    expect(pressed).toHaveBeenCalledTimes(1);
  });
  it('or taken out again, or changed with another', () => {
    hold('slot-1', 600);
    touch(window, 'pointerup');
    tap('slot-3');
    expect(words('.hotbar .slot')).toEqual(['Help', 'Grip', 'Bite', 'Sense', 'Sting']);
    hold('slot-2', 600);
    touch(window, 'pointerup');
    tap('pick-nothing');
    expect(words('.hotbar .slot')).toEqual(['Help', '', 'Bite', 'Sense', 'Sting']);
  });
  it('is no question while holding it does something, and not in a fight', () => {
    cockpit.abilities.offer('grip', true, true);
    hold('slot-2', 900);
    expect(one('.chooser').hidden).toBe(true);
    touch(window, 'pointerup');
    fought = 1;
    hold('slot-5', 600);
    touch(window, 'pointerup');
    tap('pick-rest');
    expect([one('.chooser').hidden, one('.chooser p').textContent]).toEqual([false, 'Not in the middle of a fight']);
    // Any other touch puts it away.
    touch(host, 'pointerdown', 2, 600, 200);
    expect(one('.chooser').hidden).toBe(true);
  });
  it('the big button has a choice of its own, of what she can do', () => {
    hold('main', 600);
    touch(window, 'pointerup');
    expect(words('.chooser .slot')).toEqual(['Bite', 'Grip', 'Sting', 'Help', 'Sense']);
    tap('pick-grip');
    expect([bar.now.main, words('.thumb-main')]).toEqual(['grip', ['Grip']]);
  });
});

describe('the big button', () => {
  it('is for what is before her, and what that is stays as long as the finger does', () => {
    expect([words('.thumb-main'), words('.pill')]).toEqual([['Bite'], []]);
    cockpit.eat = 'eat';
    cockpit.grab = 'ready';
    expect(controls.read()).toMatchObject({ eat: false, here: true });
    expect([words('.thumb-main'), words('.pill')]).toEqual([['Eat'], ['Carry']]);
    expect(cockpit.aims).toEqual({ foe: false, food: true, things: true });
    touch(button('main'), 'pointerdown');
    expect(controls.read().eat).toBe(true);
    // Something else is before her now: under the finger nothing changes.
    cockpit.eat = null;
    cockpit.grab = 'full';
    expect([controls.read().eat, words('.thumb-main'), words('.pill')]).toEqual([true, ['Eat'], ['Carry']]);
    touch(window, 'pointerup');
    controls.read();
    expect([words('.thumb-main'), words('.pill')]).toEqual([['Drop'], []]);
    expect(tap('main')).toMatchObject({ grab: true, eat: false });
  });
  it('is never taken from an animal by a seed, and Bite and Grip stay in their slots all the time', () => {
    cockpit.grab = 'ready';
    controls.read();
    expect([words('.thumb-main'), words('.hotbar .slot').slice(0, 2)]).toEqual([['Carry'], ['Bite', 'Grip']]);
    cockpit.foe = true;
    controls.read();
    expect([words('.thumb-main'), words('.pill'), cockpit.aims]).toEqual([['Bite'], [], { foe: true, food: false, things: false }]);
    const press = vi.spyOn(cockpit.abilities, 'press');
    expect(tap('main').grab).toBe(false);
    // The slot bites whatever the big one says.
    cockpit.foe = false;
    controls.read();
    expect(words('.thumb-main')).toEqual(['Carry']);
    tap('slot-1');
    expect(press.mock.calls).toEqual([['bite'], ['bite']]);
  });
  it('gets her up from where she lies', () => {
    cockpit.repose = 'rest';
    controls.read();
    expect([words('.thumb-main'), words('.pill')]).toEqual([['Get up'], ['Sleep']]);
    expect(tap('main')).toMatchObject({ wake: true, rest: false });
    cockpit.repose = 'rest';
    expect(tap('act')).toMatchObject({ wake: false, rest: true });
    cockpit.repose = 'sleep';
    controls.read();
    expect(tap('main')).toMatchObject({ wake: false, rest: true });
  });
  it('lands her when she flies, and there is no button besides for that', () => {
    cockpit.flies = cockpit.flying = true;
    controls.read();
    expect([words('.thumb-main'), one('.thumb-land').hidden]).toEqual([['Land'], true]);
    expect(tap('main').fly).toBe(true);
    // With one for each it has its own.
    mine.change({ buttons: 'each' });
    controls.read();
    expect([one('.thumb-main').hidden, one('.thumb-land').hidden, cockpit.aims]).toEqual([true, false, { foe: true, food: true, things: true }]);
  });
  it('asks for another attack only while it is one', () => {
    cockpit.grab = 'ready';
    controls.read();
    hold('main', 600);
    expect(one('.chooser').hidden).toBe(true);
  });
});

describe('the little menu', () => {
  it('opens with a tap on the dots, does one thing and is gone', () => {
    expect(one('.more-tray').hidden).toBe(true);
    tap('more');
    expect([one('.more-tray').hidden, words('.more-tray .slot')]).toEqual([false, ['Items', 'Rest', 'Reserve', 'Travel']]);
    expect(tap('do-rest').rest).toBe(true);
    expect(one('.more-tray').hidden).toBe(true);
    // What she has saved is held for, as long as there is something to be had.
    cockpit.reserve = 'eat';
    tap('more');
    touch(button('do-reserve'), 'pointerdown');
    expect([controls.read().reserve, controls.read().reserve]).toEqual([true, true]);
    touch(window, 'pointerup');
    // However short a tap was, it is one mouthful.
    expect([controls.read().reserve, controls.read().reserve]).toEqual([true, false]);
    touch(host, 'pointerdown', 3, 600, 200);
    expect(one('.more-tray').hidden).toBe(true);
  });
});

describe('with a keyboard', () => {
  const key = (code: string, type = 'keydown'): void => void window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
  it('has ten slots with their keys on them, and nothing for thumbs', () => {
    key('KeyW');
    controls.read();
    expect(document.querySelectorAll('.hotbar .slot:not([hidden])')).toHaveLength(10);
    expect([button('slot-1'), button('slot-10')].map((b) => b.querySelector('kbd')?.textContent)).toEqual(['1', '0']);
    expect([one('.stick').hidden, one('.thumb-main').hidden, one('.thumb-jump').hidden, one('.more').hidden]).toEqual([true, true, true, true]);
    // What is before her it still says, with the key for it.
    cockpit.eat = 'drink';
    controls.read();
    expect([words('.pill'), one('.pill kbd').textContent]).toEqual([['Drink'], 'F']);
    cockpit.grab = 'ready';
    controls.read();
    expect([words('.pill'), one('.pill-other kbd').textContent]).toEqual([['Drink', 'Carry'], 'G']);
    // One key for whatever comes first, and the other for the second, or for that where there is only one.
    key('KeyF');
    expect(controls.read()).toMatchObject({ eat: true, grab: false });
    key('KeyF', 'keyup');
    key('KeyG');
    expect(controls.read()).toMatchObject({ grab: true });
    key('KeyG', 'keyup');
    cockpit.eat = null;
    controls.read();
    key('KeyF');
    expect(controls.read()).toMatchObject({ eat: false, grab: true });
    key('KeyF', 'keyup');
    cockpit.grab = 'none';
    key('KeyX');
    expect([one('.more-tray').hidden, [...document.querySelectorAll('.more-tray kbd:not([hidden])')].map((k) => k.textContent)]).toEqual([false, ['N', 'R', 'T']]);
    // A finger on the glass, and all of it is back.
    touch(host, 'pointerdown', 1, 600, 200);
    controls.read();
    expect([document.querySelectorAll('.hotbar .slot:not([hidden])').length, one('.stick').hidden, one('.pill').hidden, words('.thumb-main')]).toEqual([5, false, true, ['Bite']]);
  });
});

describe('calling for help', () => {
  const call = (): { hidden: boolean; button: boolean } => ({ hidden: one('.hud-foe').hidden, button: !one('.foe-call').hidden });
  const about = { about: 'Earthworm', now: { state: 'none', coming: 0, there: 0, seconds: 0 } as never };
  it('has no button in the middle of the screen while Help is in a slot, and has one when it isn’t', () => {
    cockpit.abilities.offer('call', true, true);
    hud.update(frame('worker', { call: { ...about, now: { state: 'quiet', coming: 0, there: 0, seconds: 0 } as never } }));
    expect(call()).toEqual({ hidden: true, button: true });
    // Who it is and what the others do still stands there.
    hud.update(frame('worker', { foe: { name: 'Earthworm', health: 50, most: 60 }, call: { ...about, now: { state: 'coming', coming: 2, there: 0, seconds: 8 } as never } }));
    expect([call(), one('.hud-foe span').textContent, one('.hud-foe em').textContent]).toEqual([{ hidden: false, button: false }, 'Earthworm', '2 nestmates on the way · 8 s']);
    bar.turn('survival');
    hud.update(frame('worker', { call: { ...about, now: { state: 'quiet', coming: 0, there: 0, seconds: 0 } as never } }));
    expect(call()).toEqual({ hidden: false, button: true });
  });
});

describe('Edit controls with a hotbar', () => {
  const pick = (id: string): void => {
    touch(one(`[data-item="${id}"]`), 'pointerdown', 1, 400, 200);
    touch(one(`[data-item="${id}"]`), 'pointerup', 1, 400, 200);
  };
  const begin = (): void => {
    one('.hud-menu').click();
    one('.panel-settings').click();
    one('.set-arrange').click();
  };
  const slideTo = (what: string, value: number): void => {
    const slider = one(what) as HTMLInputElement;
    slider.value = String(value);
    slider.dispatchEvent(new Event('input'));
    slider.dispatchEvent(new Event('change'));
  };
  it('has every new piece in it, and shapes only for what has one', () => {
    begin();
    for (const id of ['stick', 'hop', 'main', 'act', 'more', 'hotbar', 'paces', 'vitals', 'needs', 'view', 'menu', 'quests']) expect(one(`[data-item="${id}"]`).hidden, id).toBe(false);
    expect(document.querySelector('[data-item="grab"]')).toBeNull();
    pick('act');
    expect([...document.querySelectorAll<HTMLButtonElement>('.arrange-shape')].every((b) => b.disabled)).toBe(true);
    // Nobody flies here, so there is no layout for it, and none of its buttons to be seen when something else is picked.
    expect(one('[data-mode="air"]').hidden).toBe(true);
    pick('hotbar');
    expect(document.querySelectorAll('.arrange-ghost')).toHaveLength(0);
  });
  it('turns the hotbar upright and back, takes its words away, and dims it', () => {
    begin();
    pick('hotbar');
    one('[data-look="upright"]').click();
    expect([one('.hotbar').className, one('[data-look="upright"]').getAttribute('aria-pressed')]).toEqual(['hotbar is-upright', 'true']);
    one('[data-look="bare"]').click();
    slideTo('.arrange-fade', 50);
    expect([one('.hotbar').className, one('.hotbar').style.getPropertyValue('--see')]).toEqual(['hotbar is-upright is-bare', '0.5']);
    expect(new LayoutBox().look('hotbar')).toEqual({ upright: true, bare: true, opacity: 0.5 });
    one('[data-look="upright"]').click();
    expect(one('.hotbar').className).toBe('hotbar is-bare');
    one('.arrange-reset').click();
    expect([one('.hotbar').className, layout.look('hotbar')]).toEqual(['hotbar', {}]);
  });
  it('is for the left hand with one tap, and stays so', () => {
    const at = (id: string): number => layout.point(id)!.x;
    const before = ['stick', 'main', 'hop'].map(at);
    begin();
    one('.arrange-hand').click();
    expect(['stick', 'main', 'hop'].map(at)).toEqual(before.map((x) => expect.closeTo(932 - x, 3)));
    expect([one('.arrange-hand').getAttribute('aria-pressed'), new LayoutBox().left]).toEqual(['true', true]);
    expect(at('menu')).toBeGreaterThan(800);
  });
  it('shows where the camera is, and lets a piece lie over it and at the very edge', () => {
    mine.change({ screen: 'iphone-15-plus' });
    begin();
    expect([one('.arrange-camera').hidden, one('.arrange-camera').style.left, one('.arrange-camera').style.width]).toEqual([false, '11px', '37px']);
    layout.put('menu', { x: 30, y: 215 }, 1);
    expect([one('.hud-menu').style.left, one('.hud-menu').style.top]).toEqual(['30px', '215px']);
  });
});

describe('which screen this is', () => {
  it('can be said in the settings, and what nobody moved makes way at once, also when the phone is turned', () => {
    const quests = (): string => one('.hud-quests').style.right;
    let turned = 90;
    Object.defineProperty(window, 'orientation', { get: () => turned, configurable: true });
    mine.change({ screen: 'iphone-15-plus' });
    // Under the map, where the camera can come to be.
    layout.use({ name: '', looks: { needs: { corner: true } }, both: {}, ground: {}, air: {} });
    controls.read();
    expect(quests()).toBe('6.6px');
    turned = -90;
    window.dispatchEvent(new Event('orientationchange'));
    expect(parseFloat(quests())).toBeGreaterThan(40);
    // What she put there herself stays.
    layout.put('quests', { x: 840, y: 167 }, 1);
    turned = 90;
    window.dispatchEvent(new Event('orientationchange'));
    turned = -90;
    window.dispatchEvent(new Event('orientationchange'));
    expect(one('.hud-quests').style.left).toBe('840px');
    delete (window as { orientation?: unknown }).orientation;
  });
});
