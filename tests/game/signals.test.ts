// @vitest-environment jsdom
/** Her signals on her own phone (Joshua, 2026-12-28): what the crosshair is on, the wheel under a thumb and with keys, and what comes out of it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorldPoint } from '../../src/engine/world/coords';
import type { Target } from '../../src/game/aim/contract';
import { meets, Sight } from '../../src/game/aim/Sight';
import { cockpit } from '../../src/game/controls/cockpit';
import { Controls } from '../../src/game/controls/Controls';
import { LayoutBox } from '../../src/game/controls/layout';
import { AskLine } from '../../src/game/controls/AskLine';
import { pointed } from '../../src/game/controls/Wheel';
import type { SurfaceHit, SurfaceWorld } from '../../src/game/ground/surface';
import { Hotbar } from '../../src/game/hotbar/Hotbar';
import { PlayerKeys } from '../../src/game/keys/keys';
import { MineBox, readMine } from '../../src/game/mine';
import { ORDERS, type Told } from '../../src/game/orders/contract';
import { toldWords } from '../../src/game/orders/rules';
import { NOBODY_TO_CARRY } from '../../src/game/orders/rules';
import { RING, Signals, type Aimed, type Burden, type Near } from '../../src/game/orders/Signals';
import { v3, type Vec3 } from '../../src/game/vec';

const thing = (sort: Aimed['sort'], title: string, at: Vec3, more: Partial<Aimed> = {}): Target => ({ sort, name: `${sort} ${title}`, title, at, round: 0.3, foe: '', food: '', ...more });
const WORM = thing('insect', 'Earthworm', v3(0, 0.4, 20), { name: 'i:earthworm:1.-2.0' }), FLY = thing('insect', 'Housefly', v3(4, 0.4, 20), { name: 'i:housefly:1.-2.1', foe: 'Houseflies can’t be hunted yet' });
const told = (more: Partial<Told> = {}): Told => ({ no: 1, by: 'a1', mode: 'assist', duty: 'free', far: 'normal', ...more });
const near = (name: string, group: Near['group'], more: Partial<Near> = {}): Near => ({ name, called: name, kind: 'worker', group, told: null, far: 5, ...more });
const HERS = [near('Amber', 'guardians'), near('Briar', 'guardians'), near('Clover', 'guardians', { kind: 'soldier' })], MATES = Array.from({ length: 9 }, (_, i) => near(`m${i}`, 'colony', { far: 10 + i }));

/** A scrap of leaf she has hold of, by herself, too heavy for her. */
const LEAF: Burden = { name: '1.2.3.4', title: 'Leaf scrap', at: v3(1, 2, 3), mg: 24.3, has: 1, needs: 3, held: true, up: false, food: false };

describe('what she would say', () => {
  let s: Signals;
  beforeEach(() => {
    s = new Signals();
    Object.assign(s, { isOn: true, me: 'a1', near: [...HERS, ...MATES], live: WORM });
  });

  it('the target is the one that was there as the wheel opened, wherever she looks since', () => {
    s.open();
    s.live = FLY;
    expect(s.aim).toBe(WORM);
    s.say('attack');
    expect(s.take()).toEqual([{ who: 'guardians', far: 'normal', order: 'attack', aim: { sort: 'insect', name: WORM.name, title: 'Earthworm', at: WORM.at } }]);
    expect(s.take()).toEqual([]);
    s.close();
    expect(s.aim).toBe(FLY);
  });

  it('one of her own under the crosshair is whom she means, for that order, and then it is all of them again', () => {
    s.live = thing('ant', 'Briar', v3(), { name: 'Briar' });
    s.open();
    expect([s.who, s.one, s.count('one')]).toEqual(['one', 'Briar', 1]);
    s.say('stay');
    expect(s.take()).toEqual([{ who: 'one', one: 'Briar', far: 'normal', order: 'stay' }]);
    s.close();
    // Pointed at first, and the target after her.
    s.live = WORM;
    s.open();
    expect(s.who).toBe('guardians');
    s.pick('one');
    s.say('attack');
    expect(s.take()[0]).toMatchObject({ who: 'one', one: 'Briar', order: 'attack', aim: { title: 'Earthworm' } });
  });

  it('counts who hears her: those who go with her, no more than a few of the colony, and nobody far off', () => {
    expect([s.count('guardians'), s.count('colony'), s.count('all'), s.count('creatures')]).toEqual([3, ORDERS.colony.most, 3 + ORDERS.colony.most, 0]);
    s.near = [...HERS, ...MATES.map((m) => ({ ...m, far: ORDERS.hears.colony + 1 }))];
    expect([s.count('colony'), s.count('all')]).toEqual([0, 3]);
    // Without guardians the wheel begins with whoever there is.
    s.near = MATES;
    s.open();
    expect(s.who).toBe('colony');
  });

  it('speaks to creatures of hers as to anybody else: all of them, or the one under the crosshair', () => {
    expect([s.count('creatures'), s.noCreatures]).toEqual([0, expect.stringMatching(/no creatures of your own/)]);
    s.owns = true;
    expect(s.noCreatures).toMatch(/near enough/);
    const its = (order?: string): string => (order === 'attack' ? 'Dew is no fighter' : ''), dew = near('o:3', 'creatures', { called: 'Dew', kind: null, cant: ({ order }) => its(order) });
    s.near = [...HERS, dew];
    s.pick('creatures');
    s.open();
    expect([s.who, s.count('creatures'), s.count('all')]).toEqual(['creatures', 1, 4]);
    expect([s.whyNot('follow'), s.whyNot('attack')]).toEqual(['', 'Dew is no fighter']);
    s.say('follow');
    expect(s.take()).toEqual([{ who: 'creatures', far: 'normal', order: 'follow' }]);
    s.close();
    // An animal of hers is an animal for the crosshair, and whom she means for the wheel.
    s.live = thing('insect', 'Dew', v3(), { name: 'o:3', foe: 'Dew is yours' });
    s.open();
    expect([s.who, s.one]).toEqual(['one', 'o:3']);
    s.say('stay');
    expect(s.take()).toEqual([{ who: 'one', one: 'o:3', far: 'normal', order: 'stay' }]);
    s.close();
    // Without anybody else the wheel begins with them.
    s.near = [dew];
    s.live = null;
    s.pick('guardians');
    s.open();
    expect(s.who).toBe('creatures');
    // How it takes a fight is no word worth for one that never does.
    expect([toldWords(told({ duty: 'follow' })), toldWords(told({ duty: 'follow' }), false)]).toEqual(['Follow · Assist', 'Follow']);
  });

  it('says why something can’t be said', () => {
    s.open();
    for (const id of ['attack', 'mine', 'gather', 'move', 'stay', 'follow', 'regroup', 'resume'] as const) expect([id, s.whyNot(id)]).toEqual([id, '']);
    s.target = FLY;
    expect(s.whyNot('attack')).toMatch(/can’t be hunted/);
    s.target = thing('spot', 'This spot', v3());
    expect(s.whyNot('attack')).toMatch(/Point at/);
    expect(s.whyNot('move')).toBe('');
    s.target = thing('food', 'Nectar', v3(), { food: 'Nectar can’t be brought home' });
    expect(s.whyNot('gather')).toMatch(/Nectar/);
    s.target = null;
    expect(s.whyNot('move')).toMatch(/ground/);
    expect(s.whyNot('gather')).toBe('');
    s.noGather = 'Too far';
    expect(s.whyNot('gather')).toBe('Too far');
    s.noHelp = 'Nothing near';
    expect(s.whyNot('help')).toBe('Nothing near');
    s.near = [];
    expect(s.whyNot('follow')).toBe('Nobody goes with you');
    // Only a Major is there: she carries nothing home.
    Object.assign(s, { noGather: '', near: [HERS[2]] });
    expect(s.whyNot('gather')).toMatch(/Only workers/);
    // Of the colony only who goes along already has a mode.
    Object.assign(s, { near: MATES, who: 'colony' });
    expect(s.whyNot('passive')).not.toBe('');
    s.near = MATES.map((m) => ({ ...m, told: told({ duty: 'follow' }) }));
    expect(s.whyNot('passive')).toBe('');
  });

  it('help with something heavy is about what she has hold of, else what she points at, and neither the crosshair nor the ground', () => {
    s.open();
    expect(s.whyNot('carry')).toMatch(/Take hold of something/);
    s.load = LEAF;
    expect(s.whyNot('carry')).toBe('');
    s.say('carry');
    expect(s.take()).toEqual([{ who: 'guardians', far: 'normal', order: 'carry', aim: { sort: 'thing', name: LEAF.name, title: 'Leaf scrap', at: LEAF.at }, mg: 24.3 }]);
    s.load = { ...LEAF, title: 'Seed', held: false, has: 0, food: true };
    s.say('carry');
    expect(s.take()[0]).toMatchObject({ aim: { title: 'Seed' }, food: true });
    s.load = { ...LEAF, needs: 13 };
    expect(s.whyNot('carry')).toMatch(/even for 12 ants/);
    // An animal of hers has no jaws for that, nor has anybody who isn't there.
    Object.assign(s, { load: LEAF, near: [near('o:3', 'creatures', { kind: null })], who: 'all' });
    expect(s.whyNot('carry')).toMatch(/can’t carry/);
    s.near = [];
    expect(s.whyNot('carry')).toMatch(/Nobody/);
  });

  it('whoever carries with her stands right before her all the time, and isn’t the one she means by that', () => {
    const helps = near('Briar', 'guardians', { told: told({ task: { order: 'carry', aim: { sort: 'thing', name: LEAF.name, title: 'Leaf scrap', at: LEAF.at } } }) });
    Object.assign(s, { near: [HERS[0], helps, HERS[2]], load: LEAF, live: thing('ant', 'Briar', v3(), { name: 'Briar' }) });
    s.open();
    expect([s.who, s.one]).toEqual(['guardians', null]);
    s.close();
    // Another one of them is meant, as ever; and she too, when it is about something else.
    s.live = thing('ant', 'Amber', v3(), { name: 'Amber' });
    s.open();
    expect([s.who, s.one]).toEqual(['one', 'Amber']);
    s.close();
    Object.assign(s, { load: null, live: thing('ant', 'Briar', v3(), { name: 'Briar' }) });
    s.open();
    expect(s.one).toBe('Briar');
  });

  it('what they hold up for her they bring home, Soldiers as well, and from down in the nest too', () => {
    const holds = near('Clover', 'guardians', { kind: 'soldier', told: told({ task: { order: 'carry', aim: { sort: 'thing', name: LEAF.name, title: 'Seed', at: LEAF.at }, food: true } }) });
    Object.assign(s, { near: [holds], noGather: 'Go outside first', live: thing('spot', 'This spot', v3()) });
    s.open();
    expect(s.whyNot('gather')).toBe('Go outside first');
    s.load = { ...LEAF, food: true, held: false, up: true };
    expect(s.whyNot('gather')).toBe('');
    s.say('gather');
    expect(s.take()).toEqual([{ who: 'guardians', far: 'normal', order: 'gather' }]);
    // A leaf is nothing for the store.
    s.load = { ...LEAF, held: false, up: true };
    expect(s.whyNot('gather')).toBe('Go outside first');
  });

  it('knows how they are to be, when all of them have been told alike', () => {
    expect(s.mode).toBe('assist');
    s.near = HERS.map((h, i) => ({ ...h, told: told({ mode: i === 0 ? 'passive' : 'assist' }) }));
    expect(s.mode).toBeNull();
    s.open();
    s.far = 'far';
    s.say('passive');
    s.say('far');
    expect(s.take()).toEqual([{ who: 'guardians', far: 'far', mode: 'passive' }, { who: 'guardians', far: 'far' }]);
    expect(toldWords(told({ duty: 'stay', mode: 'passive' }))).toBe('Stay · Passive');
    expect(toldWords(told({ duty: 'stay', task: { order: 'attack' } }))).toBe('Attack · Assist');
  });
});

/** Flat ground, and a wall across it at `z`, so high. */
const ground = (wall: { readonly z: number; readonly high: number } | null = null): SurfaceWorld => ({
  groundAt: () => 0, waterAt: () => null,
  nearest: ({ wz }: WorldPoint, height: number, out: SurfaceHit) => {
    out.distance = height;
    if (wall !== null) out.distance = Math.min(out.distance, Math.hypot(Math.max(0, Math.abs(wz - wall.z) - 0.5), Math.max(0, height - wall.high)));
    return out;
  },
});

describe('what the crosshair is on', () => {
  const eye = v3(0, 3, -4), her = v3(0, 0.1, 0), to = (x: number, y: number, z: number): Vec3 => {
    const d = v3(x - eye.x, y - eye.y, z - eye.z), l = Math.hypot(d.x, d.y, d.z);
    return v3(d.x / l, d.y / l, d.z / l);
  };
  const sees = (all: readonly Target[], dir: Vec3, wall: Parameters<typeof ground>[0] = null, lying: Target | null = null): Aimed | null => new Sight({ surface: () => ground(wall), all: () => all, lying: () => lying }).look({ from: eye, way: dir }, her, 3);

  it('is whatever lies nearest to the line, near enough to her, and else the ground', () => {
    expect(sees([WORM, FLY], to(0, 0.4, 20))?.title).toBe('Earthworm');
    expect(sees([WORM, FLY], to(4, 0.4, 20))?.title).toBe('Housefly');
    expect(sees([thing('insect', 'Far', v3(0, 0.4, ORDERS.aim.insect + 5))], to(0, 0.4, 100))?.sort).toBe('spot');
    const spot = sees([], to(2, 0, 12));
    expect(spot).toMatchObject({ sort: 'spot' });
    expect(Math.hypot(spot!.at.x - 2, spot!.at.y, spot!.at.z - 12)).toBeLessThan(0.6);
    // Up into the sky there is nothing.
    expect(sees([], to(0, 30, 20))).toBeNull();
    expect(sees([], to(2, 0, 12), null, thing('thing', 'Seed', v3(2, 0, 12)))?.title).toBe('Seed');
  });

  it('is nothing that something stands before, and nobody who is beside the eye', () => {
    expect(sees([WORM], to(0, 0.4, 20), { z: 10, high: 4 })?.sort).toBe('spot');
    expect(sees([WORM], to(0, 0.4, 20), { z: 10, high: 0.3 })?.title).toBe('Earthworm');
    expect(sees([thing('ant', 'Amber', v3(0, 1.5, -2))], to(0, 0.4, 20))?.sort).toBe('spot');
    expect(meets(ground(), eye, v3(0, 1, 0), 50)).toBeNull();
  });

  it('is found without asking for the ground more than about a hundred times', () => {
    let asked = 0;
    const flat = ground(), counts: SurfaceWorld = { ...flat, nearest: (at, height, out) => (asked += 1, flat.nearest(at, height, out)) };
    meets(counts, v3(0, 0.8, 0), to(0, 2.95, 40), 208);
    expect(asked).toBeLessThanOrEqual(110);
  });
});

// ---- The wheel ---------------------------------------------------------------------------------

function touch(target: EventTarget, type: string, id = 1, x = 512, y = 340): void {
  target.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }), { pointerId: id, pointerType: 'touch' }));
}
const one = (what: string): HTMLElement => document.querySelector<HTMLElement>(what)!;
const button = (id: string): HTMLElement => one(`[data-button="${id}"]`);
let bar: Hotbar;
let controls: Controls, mine: MineBox, layout: LayoutBox, clock: number;
const tap = (id: string): void => {
  touch(button(id), 'pointerdown');
  touch(window, 'pointerup');
  controls.read();
};
/** What the world would write: what she looks at, for everybody and for the wheel. */
const looksAt = (on: Target | null): void => {
  cockpit.signals.live = on;
  Object.assign(cockpit.sees, { isOn: true, on, far: 5 });
};
const middle = (): string[] => ['b', 'span', 'i'].map((t) => one(`.wheel-mid ${t}`).textContent ?? '');
const key = (code: string): boolean => {
  const e = new KeyboardEvent('keydown', { code, cancelable: true, bubbles: true });
  window.dispatchEvent(e);
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  controls.read();
  return e.defaultPrevented;
};

describe('the wheel', () => {
  beforeEach(() => {
    localStorage.clear();
    clock = 10_000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    document.body.innerHTML = '<div id="app"></div>';
    Object.defineProperty(window, 'innerWidth', { value: 932, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 430, configurable: true });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
    mine = new MineBox();
    layout = new LayoutBox();
    bar = new Hotbar({ who: () => ({ kind: 'worker', growth: 1 }), world: () => ({ fantasyAbilities: 0 }), fought: () => Infinity });
  controls = new Controls(one('#app'), mine, layout, new PlayerKeys(), bar);
    Object.assign(cockpit.signals, { isOn: true, me: 'a1', near: [...HERS, ...MATES], noHelp: 'There’s nothing dangerous near' });
    looksAt(WORM);
    controls.read();
  });
  afterEach(() => {
    controls.dispose();
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
  });

  it('opens with a tap on the slot that calls for help in the tutorial anthill, and a tap says one of them', () => {
    expect(button('slot-2').textContent).toContain('Signal');
    expect(one('.wheel').hidden).toBe(true);
    tap('slot-2');
    expect(one('.wheel').hidden).toBe(false);
    expect(middle()).toEqual(['Earthworm', '3 guardians', 'Close']);
    expect(document.querySelectorAll('.wheel-one')).toHaveLength(RING.length);
    tap('signal-attack');
    expect(one('.wheel').hidden).toBe(true);
    expect(cockpit.signals.take()).toMatchObject([{ order: 'attack', who: 'guardians', aim: { title: 'Earthworm' } }]);
    // In there it is the plain button it always was, and the lesson speaks of it by that name.
    cockpit.signals.isOn = false;
    controls.read();
    expect(button('slot-2').textContent).toContain('Help');
    cockpit.abilities.offer('call', true, true);
    tap('slot-2');
    expect(one('.wheel').hidden).toBe(true);
    expect(cockpit.abilities.wish('call')).toBe('does');
  });

  it('says of one that has a level how strong it is, on a line of its own', () => {
    cockpit.signals.live = thing('insect', 'Earthworm · level 150', v3(0, 0.4, 20));
    controls.read();
    tap('slot-2');
    expect(middle()).toEqual(['Earthworm\nlevel 150', '3 guardians', 'Close']);
  });

  it('opens under a finger that stays down, which slides to one of them and lets go', () => {
    const slide = (dx: number, dy: number): void => {
      touch(button('slot-2'), 'pointerdown');
      controls.read();
      touch(window, 'pointermove', 1, 512 + dx, 340 + dy);
      controls.read();
    };
    slide(0, -60);
    expect(one('.wheel').classList.contains('is-held')).toBe(true);
    expect([middle()[0], one('.is-help').classList.contains('is-at')]).toEqual(['Help!', true]);
    // On to the next. She neither looks nor walks meanwhile.
    touch(window, 'pointermove', 1, 512 + 42, 340 - 50);
    expect(controls.read()).toMatchObject({ turn: 0, tilt: 0, moveX: 0, moveY: 0 });
    expect(middle()[0]).toBe('Attack');
    touch(window, 'pointerup', 1, 512 + 42, 340 - 50);
    controls.read();
    expect(cockpit.signals.take()).toMatchObject([{ order: 'attack' }]);
    expect(one('.wheel').hidden).toBe(true);
    // Back in the middle nothing is said, however quickly.
    slide(0, -60);
    touch(window, 'pointermove', 1, 516, 344);
    touch(window, 'pointerup', 1, 516, 344);
    controls.read();
    expect([one('.wheel').hidden, cockpit.signals.take()]).toEqual([true, []]);
    // Held for long and lifted where it was: the same.
    touch(button('slot-2'), 'pointerdown');
    clock += 900;
    controls.read();
    touch(window, 'pointerup');
    controls.read();
    expect(one('.wheel').hidden).toBe(true);
    // The phone took the finger away.
    slide(42, -50);
    touch(window, 'pointercancel', 1, 554, 290);
    controls.read();
    expect([one('.wheel').hidden, cockpit.signals.take()]).toEqual([true, []]);
  });

  it('closes with a tap on its middle, beside it, on its button, and when another button is used, and stays while she walks and looks', () => {
    const open = (): boolean => !one('.wheel').hidden;
    tap('slot-2');
    tap('signal-close');
    expect(open()).toBe(false);
    tap('slot-2');
    tap('slot-2');
    expect(open()).toBe(false);
    tap('slot-2');
    // The other thumb drags to look, and the stick is pushed: neither is a tap.
    touch(one('#app'), 'pointerdown', 4, 760, 200);
    touch(window, 'pointermove', 4, 700, 210);
    expect(controls.read().turn).not.toBe(0);
    touch(window, 'pointerup', 4, 700, 210);
    touch(one('#app'), 'pointerdown', 5, 85, 330);
    touch(window, 'pointermove', 5, 85, 270);
    expect(controls.read().moveY).toBeGreaterThan(0.5);
    touch(window, 'pointerup', 5, 85, 270);
    controls.read();
    expect(open()).toBe(true);
    expect(cockpit.signals.target).toBe(WORM);
    touch(one('#app'), 'pointerdown', 6, 760, 200);
    touch(window, 'pointerup', 6, 761, 201);
    controls.read();
    expect(open()).toBe(false);
    tap('slot-2');
    tap('jump');
    expect(open()).toBe(false);
  });

  it('says in its middle why something can’t be said, and what came of a mode, and stays open for both', () => {
    cockpit.signals.live = thing('spot', 'This spot', v3());
    tap('slot-2');
    expect(button('signal-attack').classList.contains('is-off')).toBe(true);
    tap('signal-attack');
    expect(middle()).toEqual(['', 'Point at what they should attack', 'Close']);
    clock += 3000;
    controls.read();
    expect(middle()[0]).toBe('This spot');
    tap('signal-help');
    expect(middle()[1]).toMatch(/nothing dangerous/);
    tap('signal-mode-passive');
    expect(cockpit.signals.take()).toMatchObject([{ mode: 'passive' }]);
    cockpit.signals.heard = '3 guardians: Passive. They keep out of every fight';
    controls.read();
    expect(middle()[1]).toMatch(/^3 guardians: Passive/);
    // Let go over one that can't be said, there is nothing left to say it in: the line at the top does.
    tap('signal-close');
    touch(button('slot-2'), 'pointerdown');
    touch(window, 'pointermove', 1, 554, 290);
    touch(window, 'pointerup', 1, 554, 290);
    expect(cockpit.notice).toBe('Point at what they should attack');
  });

  it('is for whom she picks on the left, and as far behind her as she picks on the right, for good', () => {
    tap('slot-2');
    expect(button('signal-who-one').hidden).toBe(true);
    expect([...document.querySelectorAll('.is-who .wheel-chip:not([hidden]) b')].map((b) => b.textContent)).toEqual(['3', '6', '', '9']);
    tap('signal-who-creatures');
    expect([cockpit.signals.who, middle()[1]]).toEqual(['guardians', 'You have no creatures of your own yet']);
    tap('signal-who-all');
    expect(button('signal-who-all').classList.contains('is-there')).toBe(true);
    clock += 3000;
    controls.read();
    expect(middle()[1]).toBe('9 allies');
    tap('signal-far-far');
    expect([mine.now.followFar, readMine(JSON.parse(localStorage.getItem('dominion.mine')!)).followFar]).toEqual(['far', 'far']);
    expect(cockpit.signals.take()).toEqual([{ who: 'all', far: 'far' }]);
    tap('signal-follow');
    expect(cockpit.signals.take()).toMatchObject([{ who: 'all', order: 'follow', far: 'far' }]);
  });

  it('with keys the numbers say it, and Escape closes it before it opens the menu', () => {
    let heard = 0;
    const listens = (): void => { heard += 1; };
    window.addEventListener('keydown', listens);
    key('Digit2');
    expect(one('.wheel').hidden).toBe(false);
    expect(one('.wheel').classList.contains('is-keys')).toBe(true);
    const before = heard;
    expect(key('Digit7')).toBe(true);
    expect([heard, cockpit.signals.take()[0].order, one('.wheel').hidden]).toEqual([before, 'follow', true]);
    key('Digit2');
    key('Escape');
    expect([one('.wheel').hidden, cockpit.signals.take()]).toEqual([true, []]);
    expect(heard).toBe(before + 1);
    key('Escape');
    expect(heard).toBe(before + 2);
    window.removeEventListener('keydown', listens);
  });

  it('names what is to be carried in its middle, with its weight and how many it takes, but not over somebody she looks at', () => {
    const weighs = (): string => one('.wheel-mid em').textContent ?? '';
    Object.assign(cockpit.signals, { load: LEAF, live: thing('spot', 'This spot', v3()) });
    tap('slot-2');
    expect([...middle(), weighs()]).toEqual(['Leaf scrap', '3 guardians', 'Close', '24 mg · 1 of 3 ants']);
    expect(button('signal-carry').classList.contains('is-off')).toBe(false);
    // As it is now, and not as it was.
    cockpit.signals.load = { ...LEAF, has: 3, up: true };
    controls.read();
    expect(weighs()).toBe('24 mg · 3 ants');
    tap('signal-carry');
    expect(cockpit.signals.take()).toMatchObject([{ who: 'guardians', order: 'carry', aim: { name: LEAF.name }, mg: 24.3 }]);
    // One of her own before her is named beside it.
    cockpit.signals.live = thing('ant', 'Clover', v3(), { name: 'Clover' });
    tap('slot-2');
    expect([...middle(), weighs()]).toEqual(['Leaf scrap', 'Clover', 'Close', '24 mg · 3 ants']);
    tap('signal-close');
    cockpit.signals.who = 'guardians';
    cockpit.signals.live = WORM;
    tap('slot-2');
    expect([middle()[0], weighs()]).toEqual(['Earthworm', '']);
    // With the finger on it, what she has hold of is what it is about.
    tap('signal-close');
    touch(button('slot-2'), 'pointerdown');
    controls.read();
    touch(window, 'pointermove', 1, 512, 400);
    controls.read();
    expect([middle()[0], weighs()]).toEqual(['Carry', '24 mg · 3 ants']);
    touch(window, 'pointerup', 1, 512, 400);
    expect(cockpit.signals.take()).toMatchObject([{ order: 'carry' }]);
    // Something she only points at.
    Object.assign(cockpit.signals, { load: { ...LEAF, held: false, has: 0 }, live: thing('spot', 'This spot', v3()) });
    controls.read();
    key('Digit2');
    expect([middle()[0], weighs()]).toEqual(['Leaf scrap', '24 mg · takes 3 ants']);
    expect(one('.is-carry kbd').textContent).toBe('0');
    key('Digit0');
    expect([cockpit.signals.take()[0].order, one('.wheel').hidden]).toEqual(['carry', true]);
  });

  it('calls for help from its top when there is something to call about', () => {
    cockpit.signals.noHelp = '';
    cockpit.abilities.offer('call', true, true);
    controls.read();
    expect(button('slot-2').classList.contains('is-hot')).toBe(true);
    tap('slot-2');
    expect(button('signal-help').classList.contains('is-off')).toBe(false);
    tap('signal-help');
    expect(cockpit.abilities.wish('call')).toBe('does');
    expect(one('.wheel').hidden).toBe(true);
  });

  it('without a slot for it the crosshair itself opens it', () => {
    bar.put(1, null);
    controls.read();
    expect(one('.crosshair').dataset.button).toBe('signal-open');
    tap('signal-open');
    expect(one('.wheel').hidden).toBe(false);
    expect(one('.crosshair').hidden).toBe(true);
    tap('signal-stay');
    expect(cockpit.signals.take()).toMatchObject([{ order: 'stay' }]);
    // Even when she doesn't want to see it.
    mine.change({ crosshair: 'off' });
    controls.read();
    expect([one('.crosshair').hidden, one('.crosshair').classList.contains('is-bare')]).toEqual([false, true]);
  });

  it('the crosshair lights up on somebody, stands higher from behind her than out of her own eyes, and is there as she wants it', () => {
    const cross = one('.crosshair');
    expect([cross.hidden, cross.classList.contains('is-on'), cross.querySelector('span')!.textContent, cross.style.top]).toEqual([false, true, 'Earthworm', '36%']);
    expect(cross.dataset.button).toBeUndefined();
    cockpit.firstPerson = true;
    looksAt({ ...thing('ant', 'Clover', v3()), name: 'Clover' });
    cockpit.signals.near = [near('Clover', 'guardians', { told: told({ duty: 'stay' }) })];
    controls.read();
    expect([cross.querySelector('span')!.textContent, cross.style.top]).toEqual(['Clover · Stay · Assist', '50%']);
    mine.change({ crosshair: 'target' });
    looksAt(thing('spot', 'This spot', v3()));
    controls.read();
    expect(cross.hidden).toBe(true);
    looksAt(WORM);
    controls.read();
    expect(cross.hidden).toBe(false);
    mine.change({ crosshair: 'off' });
    controls.read();
    expect(cross.hidden).toBe(true);
    // The wheel goes for what is there all the same.
    tap('slot-2');
    expect(middle()[0]).toBe('Earthworm');
    // A menu closes it.
    cockpit.panelOpen = true;
    controls.read();
    expect(cockpit.signals.isOpen).toBe(false);
  });

  it('a finger points at the nearest of them all the way round', () => {
    expect(pointed(3, -10)).toBeNull();
    RING.forEach((_, i) => {
      const turn = (i / RING.length) * Math.PI * 2;
      expect(pointed(Math.sin(turn) * 50, -Math.cos(turn) * 50)).toBe(i);
      expect(pointed(Math.sin(turn + 0.27) * 50, -Math.cos(turn + 0.27) * 50)).toBe(i);
    });
  });
});

describe('too heavy for her alone', () => {
  let s: Signals, line: AskLine, now: number;
  const part = (tag: string): HTMLElement => line.element.querySelector(tag) as HTMLElement, show = (rests = false): void => line.show(rests, now);
  beforeEach(() => {
    now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    s = new Signals();
    Object.assign(s, { isOn: true, me: 'a1', near: [...HERS, ...MATES], load: LEAF });
    line = new AskLine(() => s, () => 'far');
    show();
  });
  afterEach(() => vi.restoreAllMocks());

  it('one tap under the line asks everybody near, and there stands who comes, until she can ask again', () => {
    expect([line.element.hidden, part('span').textContent, part('button').hidden, part('em').hidden]).toEqual([false, 'Too heavy alone: it takes 3 ants', false, true]);
    part('button').click();
    expect(s.take()).toEqual([{ who: 'all', far: 'far', order: 'carry', aim: { sort: 'thing', name: LEAF.name, title: 'Leaf scrap', at: LEAF.at }, mg: 24.3 }]);
    s.comes = '2 guardians and 1 nestmate coming to help carry the leaf scrap';
    show();
    expect([part('em').textContent, part('button').hidden, s.comes]).toEqual(['2 guardians and 1 nestmate coming to help carry the leaf scrap', true, '']);
    s.load = { ...LEAF, has: 2 };
    now += 3000;
    show();
    expect([part('span').textContent, part('button').hidden]).toEqual(['2 of 3 ants have it', true]);
    now += 6000;
    show();
    expect([part('em').hidden, part('button').hidden]).toEqual([true, false]);
    // Lifted, there is nothing more to say.
    s.load = { ...LEAF, has: 3, up: true };
    show();
    expect(line.element.hidden).toBe(true);
  });

  it('with nobody near it says so, and where there are some', () => {
    s.near = [near('far', 'colony', { far: ORDERS.hears.colony + 5 }), near('o:3', 'creatures', { kind: null })];
    part('button').click();
    show();
    expect([part('em').textContent, s.take()]).toEqual([NOBODY_TO_CARRY, []]);
    expect(NOBODY_TO_CARRY).toMatch(/round the nest/);
  });

  it('stands where she has put the messages, and makes way for them there', () => {
    const messages = document.createElement('div');
    messages.hidden = true;
    line = new AskLine(() => s, () => 'far', messages);
    show();
    expect([line.element.hidden, line.element.style.position]).toEqual([false, '']);
    messages.hidden = false;
    show();
    // Under each other there is room for both.
    expect(line.element.hidden).toBe(false);
    messages.style.cssText = 'position: fixed; left: 200px; top: 90px;';
    show();
    expect(line.element.hidden).toBe(true);
    messages.hidden = true;
    show();
    expect([line.element.hidden, line.element.style.left]).toEqual([false, '200px']);
  });

  it('is about what she has hold of and can’t lift, and makes way for the wheel and for a menu', () => {
    for (const load of [null, { ...LEAF, held: false }, { ...LEAF, up: true }]) {
      s.load = load;
      show();
      expect(line.element.hidden).toBe(true);
    }
    s.load = LEAF;
    show();
    expect(line.element.hidden).toBe(false);
    show(true);
    expect(line.element.hidden).toBe(true);
    show();
    s.open();
    show();
    expect(line.element.hidden).toBe(true);
  });
});
