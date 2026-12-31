// @vitest-environment jsdom
/** Winning an animal over, on the screen: the big button with its ring and the pill beside it, the layout with a button for each thing, the card when one becomes hers, and that she keeps still for a meal whatever the thumb does. */
import { Drowsy } from '../../src/game/knock/Drowsy';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import type { AntView } from '../../src/game/ants/AntView';
import { cockpit } from '../../src/game/controls/cockpit';
import { Controls, type ControlFrame } from '../../src/game/controls/Controls';
import { Hud, type HudFrame } from '../../src/game/controls/Hud';
import { doesNow } from '../../src/game/controls/WonCard';
import type { Load } from '../../src/game/ground/load';
import { CombinedSurface } from '../../src/game/ground/surface';
import { LOOK } from '../../src/game/ground/things';
import type { Ask } from '../../src/game/life/happenings';
import { Happenings } from '../../src/game/life/happenings';
import { grownLife } from '../../src/game/life/life';
import type { Recruited } from '../../src/game/life/recruited';
import { MineBox } from '../../src/game/mine';
import type { WorldLink } from '../../src/game/net/link';
import { Feeding } from '../../src/game/scene/Feeding';
import { speedAt } from '../../src/game/ants/paces';
import { DEFAULT_SETTINGS, SettingsBox } from '../../src/game/settings';
import { Hers } from '../../src/game/tame/Hers';
import { MEAL } from '../../src/game/tame/trust';
import { v3 } from '../../src/game/vec';
import { Wilds } from '../../src/game/wild/Wilds';
import { GIFTS } from '../../src/game/wildlife/habits';

const BEETLE = 'i:stag-beetle:12.-7.3', DT = 1 / 30;
const one = (what: string): HTMLElement => document.querySelector<HTMLElement>(what)!;
const touch = (target: EventTarget, type: string): void => void target.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: 700, clientY: 300, bubbles: true, cancelable: true }), { pointerId: 1, pointerType: 'touch' }));
const pearl = (more: Partial<Recruited> = {}): Recruited => ({
  id: 'o:3', owner: 'p-anna01', species: 'housefly', name: 'Buzz', home: null, steered: 'itself', since: 1, size: 1, points: { wild: {}, bonus: {}, earned: {} }, told: { no: 0, by: 'a1', mode: 'assist', duty: 'follow', far: 'normal' },
  life: { growth: 1, level: 1, xp: 0, health: 1, stamina: 1, food: 1, water: 1, lived: 0 }, abilities: [], ...more,
});

let controls: Controls, hud: Hud, mine: MineBox, named: [string, string][];
const frame = (more: Partial<HudFrame> = {}): HudFrame => ({
  body: newBody('worker', world(0, 0), 0), life: grownLife('a1', 'worker'), end: null, topSpeed: 18, place: '', clock: '', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 60, sharpness: '', triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1, ...more,
} as HudFrame);
const press = (what: string): ControlFrame => {
  touch(one(what), 'pointerdown');
  touch(window, 'pointerup');
  return { ...controls.read() };
};

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div><div id="ui"></div>';
  Object.defineProperty(window, 'innerWidth', { value: 844, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 390, configurable: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  mine = new MineBox();
  named = [];
  controls = new Controls(one('#app'), mine);
  hud = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, onNamed: (id, name) => void named.push([id, name]), version: 'v' });
  one('#ui').append(hud.element);
  hud.update(frame());
  controls.read();
});
afterEach(() => {
  controls.dispose();
  hud.dispose();
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
});

describe('the big button', () => {
  const big = (): string[] => [one('.thumb-main span').textContent!, one('.thumb-main').dataset.state!, one('.thumb-main').dataset.verb ?? ''];

  it('says what she could do for the animal before her, and one press of it is a meal. Her bite is on the small one', () => {
    cockpit.tends = { who: BEETLE, verb: 'feed', dim: false, along: 0 };
    cockpit.foe = true;
    controls.read();
    expect([big(), one('.pill-other').hidden, one('.acts .pill span').textContent]).toEqual([['Feed', 'ready', 'feed'], true, 'Bite']);
    expect([press('.thumb-main').eat, cockpit.gives, cockpit.abilities.now('bite').down]).toEqual([false, true, false]);
    cockpit.gives = false;
    // The small one bites, and does nothing else.
    touch(one('.acts .pill'), 'pointerdown');
    expect([cockpit.gives, cockpit.abilities.now('bite').down]).toEqual([false, true]);
    touch(window, 'pointerup');
    controls.read();
    expect(cockpit.abilities.now('bite').down).toBe(false);
    cockpit.tends = { who: 'i:aphid:1.1.1', verb: 'stroke', dim: false, along: 0 };
    cockpit.foe = false;
    controls.read();
    expect(big()).toEqual(['Stroke', 'ready', 'stroke']);
  });

  it('has a ring that fills with the meal, and again until the animal wants more', () => {
    const ring = (): string[] => [one('.thumb-main .ability-ring').style.getPropertyValue('--left'), String(one('.thumb-main .ability-ring').classList.contains('is-empty'))];
    cockpit.tends = { who: BEETLE, verb: 'feed', dim: false, along: 0.5 };
    controls.read();
    expect([big()[1], ring()]).toEqual(['ready', ['50.0px', 'false']]);
    cockpit.tends = { who: BEETLE, verb: 'feed', dim: true, along: 0.25 };
    controls.read();
    expect([big()[1], ring()]).toEqual(['cooling', ['75.0px', 'false']]);
    cockpit.tends = { who: BEETLE, verb: 'feed', dim: true, along: 0 };
    controls.read();
    expect([big()[1], ring()[1]]).toEqual(['far', 'true']);
    // And then it is her attack again.
    cockpit.tends = null;
    controls.read();
    expect(big()).toEqual(['Bite', expect.any(String), '']);
  });

  it('with a keyboard it stands on the pill with its key, and her attack keeps the key it has', () => {
    const key = (code: string, type = 'keydown'): void => void window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    cockpit.tends = { who: BEETLE, verb: 'feed', dim: false, along: 0 };
    cockpit.foe = true;
    key('KeyW');
    key('KeyW', 'keyup');
    controls.read();
    const pills = [...document.querySelectorAll<HTMLElement>('.acts .pill')].filter((p) => !p.hidden).map((p) => p.querySelector('span')!.textContent);
    expect([cockpit.hands, pills]).toEqual(['keys', ['Feed', 'Bite']]);
    // F is for what is before her, and G for the second.
    key('KeyF');
    expect([cockpit.gives, cockpit.abilities.now('bite').down]).toEqual([true, false]);
    key('KeyF', 'keyup');
  });

  it('where there is one for each thing, the one to eat with does it, and she doesn’t eat herself meanwhile', () => {
    mine.change({ buttons: 'each' });
    const eat = (): (string | boolean)[] => [one('.thumb-eat').hidden, one('.thumb-eat span').textContent!];
    controls.read();
    expect(eat()[0]).toBe(true);
    cockpit.tends = { who: BEETLE, verb: 'feed', dim: false, along: 0 };
    cockpit.eat = 'drink';
    controls.read();
    expect(eat()).toEqual([false, 'Feed']);
    touch(one('.thumb-eat'), 'pointerdown');
    expect([cockpit.gives, controls.read().eat, controls.read().eat]).toEqual([true, false, false]);
    touch(window, 'pointerup');
    controls.read();
    // While it only waits, what there is to drink comes first.
    cockpit.tends = { who: BEETLE, verb: 'feed', dim: true, along: 0.3 };
    controls.read();
    expect(eat()).toEqual([false, 'Drink']);
    expect(press('.thumb-eat').eat).toBe(true);
  });
});

describe('“trusts you now”', () => {
  const card = (): HTMLElement => one('.hud-won'), pass = (seconds: number): void => { for (let t = 0; t < seconds; t += 0.5) hud.update(frame({ worldMs: 0 })); };
  let clock = 0;
  beforeEach(() => {
    clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 500));
  });
  afterEach(() => void vi.restoreAllMocks());

  it('says who that is and what it is called, and goes by itself', () => {
    expect(card().hidden).toBe(true);
    hud.trusted(pearl());
    pass(1);
    expect([card().hidden, one('.hud-won small').textContent, one('.hud-won strong').textContent, one('.hud-won > span').textContent]).toEqual([false, 'Housefly trusts you now', 'Buzz', 'It comes along with you']);
    pass(30);
    expect([card().hidden, named]).toEqual([true, []]);
  });

  it('is kept with a tap, or called something else, and takes its time for whoever writes', () => {
    hud.trusted(pearl());
    pass(1);
    one('.won-keep').click();
    pass(2);
    expect([card().hidden, named]).toEqual([true, []]);
    hud.trusted(pearl({ id: 'o:4', species: 'aphid', name: 'Dew' }));
    pass(1);
    one('.won-change').click();
    const box = one('.hud-won input') as HTMLInputElement;
    expect([card().classList.contains('is-typing'), box.value, document.activeElement]).toEqual([true, 'Dew', box]);
    pass(60);
    expect(card().hidden).toBe(false);
    box.value = '  Marigold ';
    one('.won-save').click();
    pass(2);
    expect([card().hidden, named]).toEqual([true, [['o:4', 'Marigold']]]);
    // Nothing at all is no name, and neither is the one it has.
    for (const no of ['  ', 'Buzz']) {
      hud.trusted(pearl());
      pass(1);
      one('.won-change').click();
      (one('.hud-won input') as HTMLInputElement).value = no;
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      pass(2);
    }
    expect([card().hidden, named.length]).toEqual([true, 1]);
  });

  it('says what it does from now on', () => {
    expect([doesNow(pearl({ species: 'aphid' })), doesNow(pearl({ told: { ...pearl().told!, duty: 'stay' } })), doesNow(pearl())]).toEqual([expect.stringContaining('honeydew'), expect.stringContaining('waits'), expect.stringContaining('along')]);
  });
});

describe('out in the world', () => {
  /** She stands before a beetle, with the thumb on the stick or not. */
  const stands = (held: Partial<Load> | null = null, still?: CombinedSurface, who = BEETLE) => {
    const asks: Ask[] = [], wild = new Wilds(), happenings = new Happenings(), hers = new Hers(), life = grownLife('a1', 'worker'), won: string[] = [], body = newBody('worker', world(0, 0), 0), calm = { calm: true, fright: Infinity, at: v3(0, 0, 0.4) }, had: number[] = [];
    life.crop.push({ kind: 'honeydew', amount: 100 });
    const link = { me: 'a1', wild, drowsy: new Drowsy(wild), hers, life, happenings, things: new Map([['m:7', { name: 'm:7', piece: { of: 'housefly', mg: 2, worth: 30 } }]]), settings: new SettingsBox(), status: { state: 'solo' }, worldMs: () => 600_000, ask: (ask: Ask) => void asks.push(ask) } as unknown as WorldLink;
    const feeding = new Feeding({
      link, loads: { held: held as Load | null }, fight: () => null, ...(still === undefined ? {} : { still }), won: ({ id }) => void won.push(id), alive: () => [{ sort: 'insect', name: who, title: 'Stag beetle', at: v3(0, 0, 0.8), round: 0.5, foe: '', food: '' }],
      eaters: { moodOf: (name) => (name === who ? calm : null), offers: () => true, had: (_, fills) => void had.push(fills) },
    });
    const view = { mouth: () => true } as unknown as AntView, go = (seconds: number, push = 0, acts = false): boolean[] => {
      const still: boolean[] = [];
      for (let t = 0; t < seconds; t += DT) {
        still.push(feeding.holds(push, acts));
        feeding.update({ body, view, length: 0.45, dt: DT, hunted: false, idle: false });
      }
      return still;
    };
    return { feeding, asks, go, won, hers, happenings, had, body, calm };
  };

  it('she keeps still for a meal by herself, though the thumb is still on the stick from walking up to it', () => {
    const { feeding, asks, go, had } = stands();
    go(0.2, 1);
    expect(cockpit.tends).toMatchObject({ who: BEETLE, verb: 'feed', dim: false });
    cockpit.gives = true;
    const still = go(MEAL.takes + 0.5, 1);
    expect([still[0], still.slice(1, 60).every((s) => s), feeding.isOn]).toEqual([false, true, false]);
    expect([asks, had.map((n) => n > 0)]).toEqual([[expect.objectContaining({ ask: 'feeds', who: BEETLE, gives: 'drop', well: true })], [true]]);
    // It is over: the stick counts again.
    expect(go(0.1, 1).at(-1)).toBe(false);
  });

  it('the last bit she goes by herself, slowly, straight to its mouth, and then she stands. Up a stem too, but not on the underside of anything', () => {
    const { feeding, go, body, calm } = stands();
    go(0.2, 1);
    expect(feeding.nears(body, DEFAULT_SETTINGS)).toEqual({ moveX: 0, moveY: 0 });
    cockpit.gives = true;
    go(0.5, 1);
    // Her mouth is in the middle here, and its is four millimetres off.
    const step = feeding.nears(body, DEFAULT_SETTINGS);
    expect(step).toMatchObject({ moveX: 0, moveY: 1, look: { x: 0, y: 0, z: 1 } });
    expect(speedAt(body, step.pace!, DEFAULT_SETTINGS)).toBeCloseTo(MEAL.nears, 5);
    expect(MEAL.nears).toBeLessThan(GIFTS.still);
    // On the side of a stem that faces west, it sits higher up and a little to the south.
    Object.assign(body.up, { x: -1, y: 0, z: 0 });
    calm.at = v3(0, 0.6, 0.3);
    go(0.1, 1);
    const up = feeding.nears(body, DEFAULT_SETTINGS);
    expect(up.look!.x).toBeCloseTo(1, 5);
    expect(up).toMatchObject({ moveY: expect.closeTo(0.6 / Math.hypot(0.6, 0.3), 5), moveX: expect.closeTo(0.3 / Math.hypot(0.6, 0.3), 5) });
    Object.assign(body.up, { x: 0.1, y: -0.99, z: 0 });
    expect(feeding.nears(body, DEFAULT_SETTINGS)).toEqual({ moveX: 0, moveY: 0 });
    Object.assign(body.up, { x: 0, y: 1, z: 0 });
    calm.at = v3(0, 0, 0.08);
    go(0.1, 1);
    expect(feeding.nears(body, DEFAULT_SETTINGS)).toEqual({ moveX: 0, moveY: 0 });
  });

  it('through a leaf nobody strokes an aphid, but over a pebble she does', () => {
    // It stands on its edge between her and the animal, so high.
    const leaf = (high: number): CombinedSurface => new CombinedSurface({ heightAt: () => -1e9 }, { solidsNear: () => [{ shape: 'slab', kind: 'leaf', x: 0, y: 0, z: 0.25, hx: 3, hy: high, hz: 0.02, up: v3(0, 1, 0), side: v3(1, 0, 0), round: 0 }] });
    const APHID = 'i:aphid:12.-7.3';
    for (const [still, who] of [[undefined, APHID], [leaf(3), undefined], [leaf(0.15), APHID]] as const) {
      const { go } = stands(null, still, APHID);
      go(0.2, 1);
      expect(cockpit.tends?.who).toBe(who);
      cockpit.tends = null;
    }
    // A beetle stays before her all the same, or her bite would come up for a blade of grass between them.
    stands(null, leaf(3)).go(0.2, 1);
    expect(cockpit.tends?.who).toBe(BEETLE);
  });

  it('she goes when it is pushed anew, or when she hops', () => {
    for (const [push, acts] of [[1, false], [0, true]] as const) {
      const { go } = stands();
      go(0.2, 1);
      cockpit.gives = true;
      expect(go(0.5, 1).at(-1)).toBe(true);
      expect(go(0.2, 0).at(-1)).toBe(true);
      expect(go(0.1, push, acts)[0]).toBe(false);
      expect(go(0.1, push, false).at(-1)).toBe(false);
    }
  });

  it('what she has with her is a drop, a piece of meat, or something that rots. A pebble is nothing', () => {
    expect(stands().feeding.brings).toEqual(['nectar', 'sap']);
    expect(stands({ name: 'm:7', look: LOOK.meat }).feeding.brings).toEqual(['nectar', 'sap', 'carrion', 'housefly']);
    expect(stands({ name: '1.2999.-1066.17', look: LOOK.leaf }).feeding.brings).toEqual(['nectar', 'sap', 'litter']);
    expect(stands({ name: '1.2999.-1066.18', look: LOOK.stone }).feeding.brings).toEqual(['nectar', 'sap']);
  });

  it('the world hears when one is hers, and of nobody else’s', () => {
    const { won, hers, happenings, feeding } = stands();
    hers.hears([pearl()]);
    happenings.tell({ what: 'won', who: 'a2', prey: BEETLE, generation: 0, own: 'o:3' });
    happenings.tell({ what: 'won', who: 'a1', prey: BEETLE, generation: 0, own: 'o:9' });
    expect(won).toEqual([]);
    happenings.tell({ what: 'won', who: 'a1', prey: BEETLE, generation: 0, own: 'o:3' });
    feeding.dispose();
    happenings.tell({ what: 'won', who: 'a1', prey: BEETLE, generation: 0, own: 'o:3' });
    expect([won, cockpit.tends]).toEqual([['o:3'], null]);
  });
});
