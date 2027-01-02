// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { cockpit, type Steers } from '../../src/game/controls/cockpit';
import { Controls, type ControlFrame } from '../../src/game/controls/Controls';
import { Hud, type HudFrame } from '../../src/game/controls/Hud';
import { carryOf, Leading, leadOf, type Before } from '../../src/game/controls/interact';
import { LayoutBox } from '../../src/game/controls/layout';
import { Hotbar } from '../../src/game/hotbar/Hotbar';
import { PlayerKeys } from '../../src/game/keys/keys';
import { grownLife } from '../../src/game/life/life';
import { MineBox } from '../../src/game/mine';
import { SettingsBox } from '../../src/game/settings';

const NOTHING: Before = { repose: 'up', caught: false, tends: null, foe: false, holds: false, eat: null, eatDim: false, eatStore: false, grab: 'none', cuts: false, stores: false };
const says = (more: Partial<Before>, collect = false): string[] => {
  const { main, other } = leadOf({ ...NOTHING, ...more }, collect);
  return [main, other].flatMap((c) => (c === null ? [] : [c.verb + (c.dim ? '?' : '')]));
};
const carries = (more: Partial<Before>, collect = false): string => {
  const { verb, dim } = carryOf({ ...NOTHING, ...more }, collect);
  return verb + (dim ? '?' : '');
};

describe('what comes up on the pill', () => {
  it('is nothing where there is nothing, and never what one of her five buttons does', () => {
    expect([says({}), says({ foe: true }), says({ grab: 'ready' }), says({ grab: 'full' }), says({ holds: true, foe: true })]).toEqual([[], [], [], [], []]);
  });
  it('is food and water, and beside it her inventory where something could go in', () => {
    expect([says({ eat: 'eat' }), says({ eat: 'drink' }), says({ grab: 'ready', collects: true }), says({ eat: 'eat', grab: 'ready', collects: true })]).toEqual([['eat'], ['drink'], ['collect'], ['eat', 'collect']]);
    // Set to Collect, her Carry button does that, and carrying is still one tap away.
    expect([says({ grab: 'ready', collects: true }, true), says({ grab: 'ready', cuts: true, collects: true }, true), says({ grab: 'full', collects: true }, true)]).toEqual([['grab'], ['harvest'], ['drop']]);
  });
  it('has no word of what lies about with an animal before her, but of food', () => {
    expect([says({ foe: true, grab: 'ready', collects: true }), says({ foe: true, eat: 'drink' }), says({ foe: true, eat: 'eat', eatDim: true })]).toEqual([[], ['drink'], []]);
  });
  it('is what she could do for an animal she is winning over', () => {
    const feed = { verb: 'feed', dim: false } as const, waits = { verb: 'feed', dim: true } as const, stroke = { verb: 'stroke', dim: false } as const;
    expect([says({ tends: stroke }), says({ tends: feed, foe: true }), says({ tends: feed, eat: 'eat' }), says({ tends: feed, foe: true, holds: true })]).toEqual([['stroke'], ['feed'], ['feed', 'eat'], []]);
    // While it wants to be left in peace that gives way to food, but not where she could fight it too.
    expect([says({ tends: waits }), says({ tends: waits, foe: true, eat: 'eat' }), says({ tends: waits, eat: 'eat' })]).toEqual([['feed?'], ['feed?', 'eat'], ['eat']]);
    expect(says({ tends: feed, foe: true, caught: true })).toEqual(['struggle']);
  });
  it('gets her up first of all, and lying there lets her go on to sleep', () => {
    expect([says({ repose: 'rest', eat: 'eat' }), says({ repose: 'sleep', grab: 'ready' })]).toEqual([['wake', 'sleep'], ['wake']]);
  });
  it('struggles with a web that holds her fast, and gets her off an animal or back into her ant', () => {
    expect([says({ caught: true, eat: 'eat' }), says({ steers: { how: 'ride', near: true } }), says({ steers: { how: 'steer', near: false }, eat: 'eat' })]).toEqual([['struggle'], ['dismount'], ['leave']]);
  });
  it('says dimmed what would come to nothing only where there is nothing else', () => {
    expect([says({ eat: 'eat', eatDim: true }), says({ eat: 'eat', eatDim: true, grab: 'ready' }), says({ eat: 'eat', eatDim: true, grab: 'ready', collects: true })]).toEqual([['eat?'], [], ['collect']]);
  });
  it('stays what it is while it is pressed, and doesn’t flicker with every seed she walks past', () => {
    const l = new Leading(), seed: Before = { ...NOTHING, grab: 'ready', collects: true }, walks = { held: false, speed: 5 };
    expect(l.step(seed, { ...walks, at: 1000 }).main).toBeNull();
    expect(l.step(NOTHING, { ...walks, at: 1080 }).main).toBeNull();
    // The next one, and that she has come up to.
    expect(l.step(seed, { ...walks, at: 1100 }).main).toBeNull();
    expect(l.step(seed, { ...walks, at: 1300 }).main?.verb).toBe('collect');
    // Standing before it there is nothing to wait for.
    expect(new Leading().step(seed, { held: false, speed: 0, at: 5 }).main?.verb).toBe('collect');
    expect(l.step({ ...NOTHING, foe: true }, { held: true, speed: 0, at: 1400 }).main?.verb).toBe('collect');
    expect(l.step({ ...NOTHING, foe: true }, { held: false, speed: 0, at: 1410 }).main).toBeNull();
  });
});

describe('her Carry button', () => {
  it('is for all that has to do with her jaws', () => {
    expect([carries({}), carries({ grab: 'ready' }), carries({ grab: 'heavy' }), carries({ grab: 'ready', cuts: true }), carries({ grab: 'full' }), carries({ grab: 'full', stores: true })]).toEqual(['grab?', 'grab', 'grab?', 'harvest', 'drop', 'deposit']);
  });
  it('set to Collect puts things in her inventory where that goes, and does the rest as before', () => {
    expect([carries({ grab: 'ready', collects: true }, true), carries({ grab: 'full', collects: true }, true), carries({ grab: 'full', collects: true, stores: true }, true), carries({ grab: 'ready' }, true), carries({ grab: 'full' }, true)]).toEqual(['collect', 'collect', 'deposit', 'grab', 'drop']);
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
  later(ms);
};
/** So many milliseconds go by, and two frames after them. */
const later = (ms: number): void => {
  clock += ms;
  controls.read();
  clock += 16;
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
  bar = new Hotbar({ who: () => ({ kind: 'worker', growth: 1 }), world: () => ({ fantasyAbilities: 0 }), fought: () => fought, items: () => [...cockpit.items.keys()] });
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

/** A finger that lands on one thing and lifts over another. */
const drag = (from: string, to: HTMLElement | null, at = { x: 500, y: 380 }): void => {
  touch(button(from), 'pointerdown', 4, 100, 100);
  touch(window, 'pointermove', 4, 120, 100);
  touch(window, 'pointermove', 4, at.x, at.y);
  touch(to ?? window, 'pointerup', 4, at.x, at.y);
  controls.read();
};
/** Where everything is on the page: jsdom lays nothing out. Ten slots of 50 in a row from 200, at the lower edge. */
const laidOut = (): void => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function box(this: HTMLElement) {
    const n = /^slot-(\d+)$/.exec(this.dataset.button ?? ''), [x, y, w, h] = n !== null ? [200 + (Number(n[1]) - 1) * 54, 360, 50, 49] : this.classList.contains('hotbar') ? [200, 360, 536, 49] : this.classList.contains('arranger') ? [150, 60, 600, 250] : [0, 0, 0, 0];
    return { left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, x, y, toJSON: () => '' } as DOMRect;
  });
};
const FIRST = ['Sense', 'Help', 'Reserve', 'Rest', 'Travel', 'Items', 'Map', 'Journal', 'Stats', ''];

describe('the big buttons and the hotbar', () => {
  const big = (): string[] => ['bite', 'sting', 'grab', 'jump', 'rise', 'land'].filter((id) => !one(`.thumb-${id}`).hidden);
  it('are there all the time: two for a fight, Carry and Hop, and ten slots with no page to turn', () => {
    expect([big(), words('.hotbar .slot')]).toEqual([['bite', 'sting', 'grab', 'jump'], FIRST]);
    expect(document.querySelectorAll('.hotbar .slot:not([hidden])')).toHaveLength(10);
    expect(document.querySelector('[data-button="page"], [data-button="main"]')).toBeNull();
    cockpit.eat = 'eat';
    cockpit.grab = 'ready';
    controls.read();
    expect([words('.thumb-bite'), words('.thumb-grab'), words('.pill')]).toEqual([['Bite'], ['Carry'], ['Eat']]);
  });
  it('with wings has Fly, and in the air Up, Down and Land, with the others where they were', () => {
    hud.update(frame('flyer', { body: { ...newBody('flyer', world(0, 0), 0), growth: 1 } }));
    controls.read();
    expect(big()).toEqual(['bite', 'sting', 'grab', 'jump', 'rise']);
    cockpit.flying = true;
    controls.read();
    expect([big(), words('.thumb-jump'), words('.thumb-rise')]).toEqual([['bite', 'sting', 'grab', 'jump', 'rise', 'land'], ['Down'], ['Up']]);
    expect(tap('land').fly).toBe(true);
  });
  it('for an animal the player moves has its own: its bite, its leap if it leaps, and the way back', () => {
    const bites = { how: 'steer' as const, name: 'Hopper', species: 'jumping-spider', leaps: true, near: true, beset: false, shakes: false, wings: null, speed: 0, paces: [1, 2, 3, 4, 5], vitals: { species: 'jumping-spider', level: 3, health: 10, most: 12, stamina: 1, breath: 1, food: 1, spent: false }, bites: false, leaves: false };
    const steers: Steers = { ...bites };
    cockpit.steers = steers;
    controls.read();
    expect([big(), words('.pill'), words('.thumb-jump'), words('.thumb-bite'), bar.now.creature]).toEqual([['bite', 'grab', 'jump'], ['Back to ant'], ['Leap'], ['Pounce'], 'jumping-spider']);
    expect(button('bite').getAttribute('aria-label')).toBe('Leap and bite');
    tap('bite');
    expect(steers.bites).toBe(true);
    tap('act');
    expect(steers.leaves).toBe(true);
    cockpit.steers = { ...bites, species: 'stag-beetle', leaps: false };
    controls.read();
    expect([big(), words('.thumb-bite'), words('.thumb-sting'), button('sting').dataset.state]).toEqual([['bite', 'sting', 'grab'], ['Charge'], ['Shake off'], 'far']);
    // Her own ant: from too far off, right before it, and in its jaws. The way back is there all the while.
    const carry = (takes?: Steers['takes']): unknown => {
      (cockpit.steers as Steers).takes = takes;
      controls.read();
      return [words('.thumb-grab')[0], button('grab').dataset.state, words('.pill')];
    };
    const attack = (): unknown => [button('bite').dataset.state, button('sting').dataset.state];
    carry('has');
    // What it would need its jaws for is out of use, and nothing else.
    expect(attack()).toEqual(['full', 'far']);
    carry('far');
    expect(attack()).toEqual(['ready', 'far']);
    expect([carry('far'), carry('near'), carry('has')]).toEqual([['Pick up', 'far', ['Back to ant']], ['Pick up', 'ready', ['Pick up', 'Back to ant']], ['Put down', 'ready', ['Put down', 'Back to ant']]]);
    for (const [id, does] of [['grab', 'lifts'], ['act', 'lifts'], ['other', 'leaves']] as const) {
      Object.assign(cockpit.steers as Steers, { lifts: false, leaves: false });
      tap(id);
      expect([does, (cockpit.steers as Steers).lifts, (cockpit.steers as Steers).leaves]).toEqual([does, does === 'lifts', does === 'leaves']);
    }
    (cockpit.steers as Steers).takes = 'never';
    controls.read();
    const beetle = cockpit.steers as Steers, press = vi.spyOn(cockpit.abilities, 'press');
    beetle.beset = true;
    controls.read();
    expect(button('sting').dataset.state).toBe('ready');
    tap('sting');
    // No sting of hers, and no bite.
    expect([beetle.shakes, beetle.bites, press.mock.calls.length]).toEqual([true, false, 0]);
    cockpit.steers = null;
    controls.read();
    expect([big().length, bar.now.creature, words('.thumb-bite'), button('sting').dataset.deed]).toEqual([4, 'ant', ['Bite'], undefined]);
  });
  it('for one that flies are those of all who fly: its deed in the middle, Take off and Land, Ascend and Descend, each in its own place', () => {
    // She has put Bite and Hop somewhere else for her ant.
    layout.put('bite', { x: 500, y: 200 }, 1);
    layout.put('jump', { x: 560, y: 240 }, 1);
    layout.keep();
    const hers = localStorage.getItem('dominion.layouts.2');
    const wings = { flying: false, spent: false, feeds: false }, fly: Steers = { how: 'steer', name: 'Zip', species: 'housefly', leaps: false, near: false, beset: false, wings, speed: 0, paces: [1, 2, 3, 4, 5], vitals: { species: 'housefly', level: 1, health: 1, most: 4, stamina: 1, breath: 1, food: 1, spent: false }, bites: false, shakes: false, leaves: false };
    cockpit.steers = fly;
    hud.update(frame());
    controls.read();
    expect([big(), words('.thumb-bite'), words('.thumb-rise'), words('.pill'), bar.now.creature]).toEqual([['bite', 'rise'], ['Feed'], ['Take off'], ['Back to ant'], 'housefly']);
    const at = (id: string): number[] => [button(id).style.left, button(id).style.top].map((v) => Math.round(parseFloat(v)));
    const main = at('bite'), off = at('rise');
    expect(main).toEqual([932 - 62, 430 - 148]);
    expect(tap('rise').fly).toBe(true);
    Object.assign(wings, { flying: true });
    hud.update(frame());
    controls.read();
    expect([big(), words('.thumb-rise'), words('.thumb-jump'), words('.thumb-land')]).toEqual([['bite', 'jump', 'rise', 'land'], ['Ascend'], ['Descend'], ['Land']]);
    const [up, down, land] = ['rise', 'jump', 'land'].map(at);
    // As in the picture: up over the middle one and down under it, and to the left of those off over on.
    expect([up[1] < main[1], main[1] < down[1], off[0] < main[0], land[0] < main[0], off[1] < land[1], at('bite')]).toEqual([true, true, true, true, true, main]);
    touch(button('rise'), 'pointerdown');
    expect(controls.read().lift).toBe(1);
    touch(window, 'pointerup');
    touch(button('jump'), 'pointerdown');
    expect(controls.read()).toMatchObject({ lift: -1, jump: false });
    touch(window, 'pointerup');
    expect(tap('land').fly).toBe(true);
    tap('bite');
    expect(fly.bites).toBe(true);
    cockpit.steers = { ...fly, near: true, wings: { ...wings, feeds: true } };
    controls.read();
    expect(button('bite').dataset.state).toBe('active');
    // What is moved now is the fly's, in the air, and her ant keeps hers.
    layout.put('land', { x: 640, y: 210 }, 1.1);
    layout.keep();
    const kept = JSON.parse(localStorage.getItem('dominion.layouts.2') ?? '{}') as Record<string, { air: Record<string, unknown>; ground: Record<string, unknown> }>;
    expect([Object.keys(kept.housefly.air), kept.ant]).toEqual([['land'], (JSON.parse(hers ?? '{}') as typeof kept).ant]);
    cockpit.steers = null;
    hud.update(frame());
    controls.read();
    expect([big().length, at('bite')]).toEqual([4, [500, 200]]);
  });
  it('bites the moment the finger lands, and the button says how it is with it', () => {
    cockpit.abilities.offer('bite', true, true);
    const press = vi.spyOn(cockpit.abilities, 'press'), letGo = vi.spyOn(cockpit.abilities, 'letGo');
    touch(button('bite'), 'pointerdown');
    expect(press.mock.calls).toEqual([['bite']]);
    clock += 2000;
    controls.read();
    // Held, it goes on biting, and no menu opens over that.
    expect([letGo.mock.calls, one('.submenu').hidden]).toEqual([[], true]);
    touch(window, 'pointerup');
    controls.read();
    expect(letGo.mock.calls).toEqual([['bite']]);
    cockpit.abilities.step(0.1, { kind: 'worker', growth: 1, stamina: 1, spent: false });
    cockpit.abilities.did('bite');
    controls.read();
    expect([button('bite').dataset.state, button('bite').dataset.flash]).toEqual(['cooling', 'landed-1']);
  });
  it('says what keeps her from it: too tired, put away, or not hers yet', () => {
    const state = (who: object, away?: object): (string | undefined)[] => {
      cockpit.abilities.step(0.1, { kind: 'worker', growth: 1, stamina: 1, spent: false, ...who }, undefined, away as never);
      controls.read();
      return [button('bite').dataset.state, String(button('bite').querySelector('.use-why')!.innerHTML !== '')];
    };
    expect([state({}), state({ stamina: 0, spent: true }), state({}, { unequipped: ['bite'] })]).toEqual([['far', 'false'], ['tired', 'true'], ['unequipped', 'true']]);
  });
  it('lies her down when the finger lifts, and not before', () => {
    touch(button('slot-4'), 'pointerdown');
    expect(controls.read().rest).toBe(false);
    touch(window, 'pointerup');
    expect(controls.read().rest).toBe(true);
    // Slid off it, it was a look round.
    touch(button('slot-4'), 'pointerdown');
    touch(window, 'pointermove', 1, 760, 300);
    touch(window, 'pointerup', 1, 760, 300);
    expect(controls.read().rest).toBe(false);
  });
  it('opens a page of the menu from its slot', () => {
    tap('slot-6');
    expect(cockpit.wantsBag).toBe(true);
    cockpit.pages = ['journal', 'stats'];
    controls.read();
    tap('slot-8');
    expect(cockpit.asks).toBe('journal');
    hud.update(frame());
    expect([cockpit.asks, one('.panel').hidden]).toEqual([null, false]);
  });
  it('has no word of her inventory in the tutorial anthill until its lesson comes', () => {
    cockpit.hasBag = false;
    controls.read();
    expect([words('.hotbar .slot')[5], one('.thumb-grab').classList.contains('has-more')]).toEqual(['', false]);
    // Nor in the tray.
    hold('slot-10', 450);
    expect([one('.arranger').hidden, words('.arranger-row .slot').includes('Items')]).toEqual([false, false]);
  });
});

describe('the submenu of a big button', () => {
  const open = (): void => {
    hold('grab', 450);
    touch(window, 'pointerup');
    controls.read();
  };
  it('opens when it is held for 0.4 seconds, and stays when the finger lifts', () => {
    cockpit.grab = 'ready';
    hold('grab', 340);
    expect(one('.submenu').hidden).toBe(true);
    later(60);
    expect([one('.submenu').hidden, words('.submenu .slot')]).toEqual([false, ['Carry', 'Collect']]);
    touch(window, 'pointerup');
    // And nothing was picked up for that.
    expect([controls.read().grab, one('.submenu').hidden]).toEqual([false, false]);
  });
  it('a short tap does what the button is set to', () => {
    cockpit.grab = 'ready';
    cockpit.collects = true;
    controls.read();
    expect(tap('grab').grab).toBe(true);
    open();
    tap('set-collect');
    expect([one('.submenu').hidden, words('.thumb-grab'), words('.pill')]).toEqual([true, ['Collect'], ['Carry']]);
    expect([tap('grab').grab, cockpit.collect, cockpit.picks]).toEqual([false, true, { grab: 'collect' }]);
    // With nothing that could go in there it carries as before.
    cockpit.collects = false;
    controls.read();
    expect([words('.thumb-grab'), tap('grab').grab]).toEqual([['Carry'], true]);
  });
  it('closes with a second tap on the button, which does nothing else, and with a tap anywhere else', () => {
    cockpit.grab = 'ready';
    open();
    expect([tap('grab').grab, one('.submenu').hidden]).toEqual([false, true]);
    expect(tap('grab').grab).toBe(true);
    open();
    touch(host, 'pointerdown', 2, 600, 200);
    expect(one('.submenu').hidden).toBe(true);
    // But walking on is no reason to put it away.
    touch(window, 'pointerup', 2);
    open();
    touch(host, 'pointerdown', 3, 100, 330);
    expect(one('.submenu').hidden).toBe(false);
  });
  it('never opens while the view is being turned', () => {
    touch(host, 'pointerdown', 2, 600, 200);
    hold('grab', 600);
    expect(one('.submenu').hidden).toBe(true);
    touch(window, 'pointerup', 2);
    touch(window, 'pointerup');
    touch(button('grab'), 'pointerdown');
    touch(window, 'pointermove', 1, 740, 300);
    later(600);
    expect(one('.submenu').hidden).toBe(true);
  });
  it('stays shut when the phone got stuck for a moment under a quick tap', () => {
    cockpit.grab = 'ready';
    touch(button('grab'), 'pointerdown');
    // One frame took 0.7 seconds, and the lift that was made meanwhile is only heard after it.
    clock += 700;
    controls.read();
    touch(window, 'pointerup');
    expect([controls.read().grab, one('.submenu').hidden]).toEqual([true, true]);
  });
  it('is there only for a button that has something to choose from, and says so with a mark', () => {
    expect(['bite', 'sting', 'grab'].map((id) => one(`.thumb-${id}`).classList.contains('has-more'))).toEqual([false, false, true]);
    hold('sting', 900);
    expect(one('.submenu').hidden).toBe(true);
  });
});

describe('what goes in a slot', () => {
  beforeEach(laidOut);
  const openFrom = (slot: number): void => {
    hold(`slot-${slot}`, 450);
    touch(window, 'pointerup');
    controls.read();
  };
  it('is asked when one is held, with everything in the tray that could go there', () => {
    cockpit.items = new Map([['item:3:', 2]]);
    hold('slot-10', 280);
    expect(one('.arranger').hidden).toBe(true);
    later(120);
    expect([one('.arranger').hidden, one('.thumbs').classList.contains('is-arranging')]).toEqual([false, true]);
    touch(window, 'pointerup');
    expect(words('.arranger-row .slot')).toEqual(['Help', 'Sense', 'Reserve', 'Rest', 'Travel', 'Items', 'Map', 'Journal', 'Stats', 'Abilities', 'Chat', 'Settings', 'Controls', 'Seed']);
    // By taps: the slot it was opened from has it, and then others one after another.
    tap('pick-settings');
    expect([one('.arranger').hidden, words('.hotbar .slot')[9]]).toEqual([false, 'Settings']);
    tap('pick-item:3:');
    tap('slot-1');
    expect([words('.hotbar .slot')[0], button('slot-1').querySelector('.use-count')?.textContent]).toEqual(['Seed', '2']);
    tap('slots-done');
    expect(one('.arranger').hidden).toBe(true);
  });
  it('can be dragged there from the tray, changes places with another slot, and out of the bar it is gone', () => {
    openFrom(10);
    // The tenth slot begins at 686.
    drag('pick-settings', button('slot-10'), { x: 700, y: 385 });
    expect(words('.hotbar .slot')[9]).toBe('Settings');
    drag('slot-10', button('slot-1'), { x: 220, y: 385 });
    expect([words('.hotbar .slot')[0], words('.hotbar .slot')[9]]).toEqual(['Settings', 'Sense']);
    drag('slot-10', null, { x: 500, y: 200 });
    expect(words('.hotbar .slot')[9]).toBe('');
    // Let go right beside it she only missed.
    drag('slot-1', null, { x: 500, y: 348 });
    expect(words('.hotbar .slot')[0]).toBe('Settings');
    // And one that the phone takes away has done nothing.
    touch(button('slot-1'), 'pointerdown', 4, 100, 100);
    touch(window, 'pointermove', 4, 500, 200);
    expect(one('.arranger-ghost').hidden).toBe(false);
    touch(window, 'pointercancel', 4, 500, 200);
    expect([one('.arranger-ghost').hidden, words('.hotbar .slot')[0]]).toEqual([true, 'Settings']);
  });
  it('by taps alone two slots change places, one is emptied, and all of it is as it began', () => {
    openFrom(1);
    tap('slot-2');
    expect(words('.hotbar .slot').slice(0, 2)).toEqual(['Help', 'Sense']);
    tap('slot-3');
    tap('slots-clear');
    expect(words('.hotbar .slot')[2]).toBe('');
    tap('slots-standard');
    expect(words('.hotbar .slot')).toEqual(FIRST);
  });
  it('does nothing of what lies there meanwhile, and turns no view', () => {
    openFrom(10);
    expect(tap('slot-4').rest).toBe(false);
    drag('pick-map', null, { x: 300, y: 200 });
    expect(controls.read().turn).toBe(0);
  });
  it('is asked of one that is turned on and off as well: that begins only when the finger lifts', () => {
    const pressed = vi.spyOn(cockpit.abilities, 'press');
    cockpit.abilities.offer('sense', true, true);
    hold('slot-1', 100);
    expect(pressed).not.toHaveBeenCalled();
    touch(window, 'pointerup');
    controls.read();
    expect([pressed.mock.calls, cockpit.abilities.now('sense').down]).toEqual([[['sense']], false]);
    hold('slot-1', 600);
    expect(one('.arranger').hidden).toBe(false);
    touch(window, 'pointerup');
    controls.read();
    expect(pressed).toHaveBeenCalledTimes(1);
  });
  it('is no question while holding it does something, and nothing changes in a fight', () => {
    cockpit.reserve = 'eat';
    hold('slot-3', 900);
    expect([one('.arranger').hidden, controls.read().reserve]).toEqual([true, true]);
    touch(window, 'pointerup');
    fought = 1;
    openFrom(10);
    tap('pick-chat');
    expect([words('.hotbar .slot')[9], one('.arranger p').textContent]).toEqual(['', 'Not in the middle of a fight']);
    // Any other touch puts it away, but not the thumb that walks her.
    touch(host, 'pointerdown', 3, 100, 330);
    expect(one('.arranger').hidden).toBe(false);
    touch(host, 'pointerdown', 2, 600, 200);
    expect(one('.arranger').hidden).toBe(true);
  });
  it('one of her things is taken out with a tap, and a slot whose things are gone stays, with a 0', () => {
    const on = vi.fn();
    cockpit.items = new Map([['item:3:', 1]]);
    bar.put(9, 'item:3:');
    controls.read();
    tap('slot-10');
    expect(cockpit.takesOut).toBe('item:3:');
    cockpit.items = new Map();
    cockpit.takesOut = null;
    controls.read();
    expect([button('slot-10').querySelector('.use-count')?.textContent, button('slot-10').dataset.state]).toEqual(['0', 'far']);
    tap('slot-10');
    expect([cockpit.takesOut, cockpit.notice]).toEqual([null, 'Seed: you have none left']);
    expect(on).not.toHaveBeenCalled();
  });
});

describe('the pill', () => {
  it('is for what is before her, and what that is stays as long as the finger does', () => {
    expect(words('.pill')).toEqual([]);
    cockpit.eat = 'eat';
    cockpit.grab = 'ready';
    cockpit.collects = true;
    expect(controls.read().eat).toBe(false);
    expect([words('.pill'), cockpit.aims]).toEqual([['Eat', 'Collect'], { foe: true, food: true, things: true }]);
    touch(button('act'), 'pointerdown');
    expect(controls.read().eat).toBe(true);
    // Something else is before her now: under the finger nothing changes.
    cockpit.eat = null;
    expect([controls.read().eat, words('.pill')]).toEqual([true, ['Eat', 'Collect']]);
    touch(window, 'pointerup');
    controls.read();
    expect(words('.pill')).toEqual(['Collect']);
    tap('act');
    expect(cockpit.collect).toBe(true);
  });
  it('gets her up from where she lies', () => {
    cockpit.repose = 'rest';
    controls.read();
    expect(words('.pill')).toEqual(['Get up', 'Sleep']);
    expect(tap('act')).toMatchObject({ wake: true, rest: false });
    cockpit.repose = 'rest';
    expect(tap('other')).toMatchObject({ wake: false, rest: true });
    cockpit.repose = 'sleep';
    controls.read();
    expect(tap('act')).toMatchObject({ wake: false, rest: true });
  });
  it('fills as she struggles', () => {
    cockpit.caught = true;
    cockpit.web = { threads: 2, wound: 0, along: 0.5 };
    controls.read();
    expect([words('.pill'), one('.pill-fill').style.transform]).toEqual([['Struggle'], 'scaleX(0.500)']);
  });
});

describe('the little menu', () => {
  it('holds all that lies in no slot, does one thing and is gone', () => {
    expect(one('.more-tray').hidden).toBe(true);
    bar.put(3, null);
    tap('more');
    expect([one('.more-tray').hidden, words('.more-tray .slot')]).toEqual([false, ['Rest', 'Abilities', 'Settings', 'Controls', 'Edit slots'].filter((w) => w !== 'Abilities')]);
    expect(tap('do-rest').rest).toBe(true);
    expect(one('.more-tray').hidden).toBe(true);
    // What she has saved is held for, as long as there is something to be had.
    bar.put(2, null);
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
  it('is a way to arrange them', () => {
    tap('more');
    tap('edit-slots');
    expect([one('.more-tray').hidden, one('.arranger').hidden]).toEqual([true, false]);
  });
});

describe('with a keyboard', () => {
  const key = (code: string, type = 'keydown'): void => void window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
  it('has the keys on the slots, one for each big button, and nothing for thumbs', () => {
    key('KeyW');
    controls.read();
    expect([button('slot-1'), button('slot-10')].map((b) => b.querySelector('kbd')?.textContent)).toEqual(['1', '0']);
    expect([one('.stick').hidden, one('.thumb-bite').hidden, one('.thumb-grab').hidden, one('.thumb-jump').hidden, one('.more').hidden]).toEqual([true, true, true, true, true]);
    // What is before her it still says, with the key for it.
    cockpit.eat = 'drink';
    cockpit.grab = 'ready';
    controls.read();
    expect([words('.pill'), one('.pill kbd').textContent]).toEqual([['Drink'], 'F']);
    key('KeyF');
    expect(controls.read()).toMatchObject({ eat: true, grab: false });
    key('KeyF', 'keyup');
    key('KeyG');
    expect(controls.read()).toMatchObject({ grab: true });
    key('KeyG', 'keyup');
    const press = vi.spyOn(cockpit.abilities, 'press');
    for (const code of ['KeyB', 'KeyJ', 'KeyH', 'Digit1']) {
      key(code);
      controls.read();
      key(code, 'keyup');
    }
    expect(press.mock.calls).toEqual([['bite'], ['sting'], ['sense']]);
    // Lying down, G is for the second of the two.
    cockpit.repose = 'rest';
    controls.read();
    expect([...document.querySelectorAll('.pill kbd')].map((k) => k.textContent)).toEqual(['F', 'G']);
    key('KeyG');
    expect(controls.read()).toMatchObject({ rest: true, grab: false });
    key('KeyG', 'keyup');
    cockpit.repose = 'up';
    bar.put(3, null);
    key('KeyX');
    expect([one('.more-tray').hidden, [...document.querySelectorAll('.more-tray kbd:not([hidden])')].map((k) => k.textContent)]).toEqual([false, ['R']]);
    // A finger on the glass, and all of it is back.
    touch(host, 'pointerdown', 1, 600, 200);
    controls.read();
    expect([one('.stick').hidden, words('.thumb-bite'), button('slot-1').querySelector('kbd')?.className]).toEqual([false, ['Bite'], 'is-number']);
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
    bar.put(1, null);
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
    expect(document.querySelector('[data-item="grip"], .thumb-grip')).toBeNull();
    for (const id of ['stick', 'hop', 'bite', 'sting', 'grab', 'act', 'more', 'hotbar', 'paces', 'vitals', 'needs', 'view', 'menu', 'quests']) expect(one(`[data-item="${id}"]`).hidden, id).toBe(false);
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
  it('goes on from there to what lies in the slots', () => {
    begin();
    expect(one('.arrange-slots').hidden).toBe(true);
    pick('hotbar');
    one('.arrange-slots').click();
    controls.read();
    expect([document.querySelector('.arrange'), one('.panel').hidden, one('.arranger').hidden]).toEqual([null, true, false]);
  });
  it('is for the left hand with one tap, and stays so', () => {
    const at = (id: string): number => layout.point(id)!.x;
    const before = ['stick', 'bite', 'hop'].map(at);
    begin();
    one('.arrange-hand').click();
    expect(['stick', 'bite', 'hop'].map(at)).toEqual(before.map((x) => expect.closeTo(932 - x, 3)));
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
    const sting = (): number => layout.point('sting')!.x;
    let turned = 90;
    Object.defineProperty(window, 'orientation', { get: () => turned, configurable: true });
    mine.change({ screen: 'iphone-15-plus' });
    controls.read();
    // At the edge, where the camera can come to be.
    expect(sting()).toBeCloseTo(880, 0);
    turned = -90;
    window.dispatchEvent(new Event('orientationchange'));
    expect(sting()).toBeLessThan(860);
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
