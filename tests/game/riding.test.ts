/** Sitting on an animal of hers and going about as one, on her own phone (`control/`): she sits on its back, it goes where the stick points with its own feet, it bites what is before it, and she gets off on free ground. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { COMPANIONS } from '../../src/game/companions/contract';
import { OnFoot } from '../../src/game/companions/OnFoot';
import { setOf } from '../../src/game/hotbar/sets';
import { leaps, RIDE, isRideable, whyNotRide, type How, type Rides } from '../../src/game/control/ride';
import { Saddle } from '../../src/game/control/Saddle';
import { CombinedSurface } from '../../src/game/ground/surface';
import { HUNTER_KEYS } from '../../src/game/hunters/acts';
import type { HunterKey } from '../../src/game/hunters/contract';
import { longOf, TRUNKS } from '../../src/game/hunters/kinds';
import type { Ask } from '../../src/game/life/happenings';
import type { Capability } from '../../src/game/tame/can';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { CREATURE_KEYS } from '../../src/game/wild/species';
import { clearInsects, DT, GROUND, makeBodies, ME, pasture, spot, type Pasture } from './companionsRig';

// Nobody rides what goes on the ground (Joshua, 2026-12-31). All that sitting on somebody needs is kept for what flies, and is tried here on those that have a seat.
vi.mock('../../src/game/tame/can', async (original) => {
  const real = await original<typeof import('../../src/game/tame/can')>();
  return { ...real, canBe: (species: string, what: Capability) => (what === 'mounted' ? species.endsWith('spider') || species === 'black-widow' || species === 'orb-weaver' || species === 'stag-beetle' : real.canBe(species, what)) };
});

beforeAll(makeBodies, 120_000);
afterEach(clearInsects);
const LONG = 120_000;

/** The thumb pushes that way, 0 being along wz, at that pace. */
const push = (turn: number, pace = 5, more: Partial<AntIntent> = {}): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace, ...more });

interface Ride {
  readonly p: Pasture;
  readonly saddle: Saddle;
  readonly animal: OnFoot;
  readonly asked: Ask[];
  /** So many seconds with the thumb so. */
  goes(seconds: number, wish?: AntIntent, each?: () => void): void;
  now: Rides | null;
  readonly life: { food: number; water: number; health: number };
}

async function on(species: HunterKey, how: How = 'ride', at = spot(4, 0)): Promise<Ride> {
  const p = await pasture(), seat = `i:${species}:12.-7.1`;
  // One that lives in a web is out of it.
  p.brings(seat, at, { eager: true });
  p.pass(0.2);
  p.wins(seat);
  p.pass(0.5);
  const animal = p.of(), asked: Ask[] = [], still = new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => p.solids });
  if (!(animal instanceof OnFoot)) throw new Error('it has no feet');
  const saddle = new Saddle({ link: { me: ME, settings: { now: p.settings } as never, ask: (a: Ask) => void asked.push(a), beasts: { rideOf: () => r.now } }, body: p.her, companions: p.companions, seatOf: (name, out) => p.beasts.quarry.saddleOf(name, out), still });
  const r: Ride = {
    p, saddle, animal, asked, now: { on: animal.name, how }, life: { food: 1, water: 1, health: 1 },
    goes(seconds, wish = STILL, each) {
      p.pass(seconds, () => {
        saddle.follows();
        each?.();
        saddle.update(DT, false, r.life);
        saddle.mount?.step(wish);
      });
    },
  };
  r.goes(0.2);
  return r;
}
const RIDDEN = HUNTER_KEYS.filter((key) => isRideable(key, 'ride')), STEERED = HUNTER_KEYS.filter((key) => isRideable(key, 'steer'));

describe('which of them', () => {
  it('can be ridden and steered: those on foot, by the one table there is. And a housefly is flown. No worm, no aphid', () => {
    expect([...RIDDEN].sort()).toEqual(['black-widow', 'cane-spider', 'grass-spider', 'jumping-spider', 'orb-weaver', 'stag-beetle', 'wolf-spider']);
    expect(STEERED).toHaveLength(9);
    for (const key of ['earthworm', 'aphid']) expect([isRideable(key, 'ride'), isRideable(key, 'steer')]).toEqual([false, false]);
    expect([isRideable('housefly', 'ride'), isRideable('housefly', 'steer')]).toEqual([false, true]);
    expect(CREATURE_KEYS.filter((key) => isRideable(key, 'steer'))).toHaveLength(10);
  });

  it('carries whom: nobody longer than 0.6 of it, and she has to be beside it and to be allowed', () => {
    const ask = { how: 'ride' as const, kind: 'worker' as AntKindId, species: 'jumping-spider', size: 1, name: 'Hopper', length: 0.45, far: 3, isDown: false, may: true, by: null, settings: { transportWeights: 1 } };
    expect(whyNotRide(ask)).toBe('');
    expect(whyNotRide({ ...ask, length: 0.8 })).toBe('You’re too big to ride Hopper');
    expect(whyNotRide({ ...ask, species: 'stag-beetle', length: 0.8 })).toBe('');
    // How long she is counts only in a world with that switched on, and it is off. All the rest is as ever.
    const off = { ...ask, settings: DEFAULT_SETTINGS };
    expect([whyNotRide({ ...off, length: 0.8 }), whyNotRide({ ...off, length: 30 }), whyNotRide({ ...off, kind: 'flyer' }), whyNotRide({ ...off, far: 20 }), whyNotRide({ ...off, by: 'Ben' })]).toEqual(['', '', 'A Flyer rides nobody. She has wings of her own', 'Get closer to Hopper', 'Ben rides Hopper just now']);
    expect(whyNotRide({ ...ask, far: 20 })).toBe('Get closer to Hopper');
    expect(whyNotRide({ ...ask, how: 'steer', far: 300 })).toBe('');
    expect(whyNotRide({ ...ask, by: 'Ben' })).toBe('Ben rides Hopper just now');
    expect(whyNotRide({ ...ask, may: false })).toBe('You may not ride Hopper');
    expect(whyNotRide({ ...ask, isDown: true })).toBe('Hopper can’t just now');
    // Whoever has wings of her own rides nobody, whatever it is and however small she is. Going about as one she may.
    for (const species of [...CREATURE_KEYS, 'dragonfly']) for (const length of [0.2, 0.8]) expect(whyNotRide({ ...ask, kind: 'flyer', species, size: 3, length })).toBe('A Flyer rides nobody. She has wings of her own');
    expect(whyNotRide({ ...ask, kind: 'flyer', how: 'steer' })).toBe('');
  });
});

describe('sitting on it', () => {
  it.each(RIDDEN)('%s: she is on its back, faces as it does, and stays right there however it goes', async (species) => {
    const r = await on(species), { p: { her }, animal } = r, long = longOf(species) * animal.r.size, top = (COMPANIONS.paces[species] as readonly [number, number])[1] * Math.sqrt(animal.r.size);
    let least = Infinity, most = 0, jumps = 0, was = { ...her, at: her.at }, level = 1, along = 1;
    r.goes(4, push(1.2), () => {
      const dx = her.at.wx - animal.at.wx, dz = her.at.wz - animal.at.wz, high = her.height - animal.height;
      expect(Math.hypot(dx, dz)).toBeLessThan(0.45 * long);
      least = Math.min(least, high);
      most = Math.max(most, high);
      level = Math.min(level, her.up.y);
      along = Math.min(along, her.forward.x * animal.ahead.x + her.forward.z * animal.ahead.z);
      jumps = Math.max(jumps, Math.hypot(her.at.wx - was.at.wx, her.height - was.height, her.at.wz - was.at.wz));
      was = { ...her, at: her.at };
    });
    // Well off the ground, and not over it either.
    expect(least).toBeGreaterThan(0.08 * long);
    expect(most).toBeLessThan(1.1 * TRUNKS[species].back * animal.r.size);
    expect(level).toBeGreaterThan(0.75);
    expect(along).toBeGreaterThan(0.6);
    expect(jumps).toBeLessThan(top * DT * 2.5 + 0.12);
    expect([her.mode, her.speed]).toEqual(['surface', 0]);
  }, LONG);

  it.each(RIDDEN)('%s: goes where the stick points, as fast as its kind goes and no faster, and stands when it is let go of', async (species) => {
    const r = await on(species), { animal } = r, top = (COMPANIONS.paces[species] as readonly [number, number])[1] * Math.sqrt(animal.r.size), from = animal.at;
    let fastest = 0;
    r.goes(1.5, push(-0.8));
    const mid = animal.at;
    r.goes(1.5, push(-0.8), () => { fastest = Math.max(fastest, animal.speed); });
    const dx = animal.at.wx - mid.wx, dz = animal.at.wz - mid.wz;
    expect(Math.atan2(dx, dz)).toBeCloseTo(-0.8, 0.8);
    expect(Math.hypot(animal.at.wx - from.wx, animal.at.wz - from.wz)).toBeGreaterThan(top);
    expect(fastest).toBeGreaterThan(0.6 * top);
    expect(fastest).toBeLessThan(1.05 * top);
    r.goes(0.5);
    const stood = animal.at;
    r.goes(1);
    expect(Math.hypot(animal.at.wx - stood.wx, animal.at.wz - stood.wz)).toBeLessThan(0.05);
  }, LONG);

  it('is slower at a slower pace, and with a full inventory', async () => {
    const r = await on('wolf-spider'), { animal } = r;
    r.goes(1.5, push(0));
    const rush = animal.speed;
    r.goes(1, push(0, 1));
    expect(animal.speed).toBeLessThan(0.3 * rush);
    animal.rider = 200;
    r.goes(1, push(0));
    expect(animal.speed).toBeLessThan(0.9 * rush);
    expect(animal.speed).toBeGreaterThan(0.5 * rush);
  }, LONG);

  it('goes round a stone it is steered against, and never into it', async () => {
    const r = await on('stag-beetle'), { p, animal } = r, { wx, wz } = animal.at;
    p.solids.push({ shape: 'ellipsoid', kind: 'pebble', x: wx + 0.4, y: GROUND + 1, z: wz + 8, rx: 2, ry: 2, rz: 2, up: v3(0, 1, 0), side: v3(1, 0, 0) } as never);
    let least = Infinity;
    r.goes(4, push(0), () => { least = Math.min(least, Math.hypot(animal.at.wx - wx - 0.4, animal.at.wz - wz - 8)); });
    expect(least).toBeGreaterThan(1.7);
    expect(animal.at.wz - wz).toBeGreaterThan(9);
  }, LONG);
});

describe('what it does for her', () => {
  it.each(RIDDEN)('%s: bites a wild one before it by its own blow, and is hers to steer again', async (species) => {
    const r = await on(species), { p, animal, saddle } = r, foe = 'i:stag-beetle:12.-7.4', reach = longOf(species) * animal.r.size;
    r.goes(1, push(0));
    r.goes(0.3);
    const { wx, wz } = animal.at;
    p.brings(foe, world(wx + animal.ahead.x * reach * 2.4, wz + animal.ahead.z * reach * 2.4));
    r.goes(0.3);
    expect(saddle.before).toBe(foe);
    for (let i = 0; i < 4 && !p.asked.some((a) => a.ask === 'struck'); i += 1) {
      saddle.strikes(saddle.before);
      r.goes(4);
    }
    const blows = p.asked.filter((a): a is Extract<Ask, { ask: 'struck' }> => a.ask === 'struck' && a.by === animal.name);
    expect(blows.length).toBeGreaterThan(0);
    expect(new Set(blows.map(({ whom }) => whom))).toEqual(new Set([foe]));
    p.beasts.minds.leave(foe);
    p.out.length = 0;
    r.goes(3.5);
    const from = animal.at;
    r.goes(2, push(1));
    expect(Math.hypot(animal.at.wx - from.wx, animal.at.wz - from.wz)).toBeGreaterThan(2);
  }, LONG);

  it('says so when nothing is in reach, and has nobody of anybody’s before it', async () => {
    const r = await on('wolf-spider'), { p, saddle } = r;
    expect(saddle.before).toBeNull();
    saddle.strikes(saddle.before);
    expect(saddle.news()).toBe('Nothing in reach');
    const seat = 'i:stag-beetle:12.-7.2', { animal } = r;
    p.brings(seat, world(animal.at.wx + animal.ahead.x * 3, animal.at.wz + animal.ahead.z * 3));
    p.pass(0.3);
    p.wins(seat);
    r.goes(0.5);
    expect(saddle.before).toBeNull();
  }, LONG);

  it('the jumping spider leaps ahead with her on its back. Nobody else does', async () => {
    const r = await on('jumping-spider'), { p: { her }, animal } = r, from = animal.at;
    let high = 0;
    r.goes(DT, push(0, 5, { jump: true }));
    r.goes(1, STILL, () => { high = Math.max(high, animal.height - GROUND); expect(her.height).toBeGreaterThan(animal.height + 0.05); });
    expect(high).toBeGreaterThan(0.3);
    expect(Math.hypot(animal.at.wx - from.wx, animal.at.wz - from.wz)).toBeGreaterThan(1.5);
    const b = await on('stag-beetle');
    let up = 0;
    b.goes(DT, { ...STILL, jump: true });
    b.goes(1, STILL, () => { up = Math.max(up, b.animal.height - GROUND); });
    expect(up).toBeLessThan(0.1);
  }, LONG);
});

describe('every button an animal has', () => {
  it.each(STEERED)('%s: does what it says, and that lands on somebody', async (species) => {
    const r = await on(species, 'steer'), { p, animal, saddle } = r, foe = species === 'cellar-spider' ? 'i:ant-mimic:12.-7.4' : 'i:stag-beetle:12.-7.4', reach = longOf(species) * animal.r.size, acts = new Set<string>(), watch = (): void => void acts.add(p.beasts.minds.find(animal.name)!.moved.act), { deeds = {}, buttons } = setOf({ creature: species, leaps: leaps(species) });
    const bring = (x: number, z: number): void => {
      p.beasts.minds.leave(foe);
      p.out.length = 0;
      p.brings(foe, world(animal.at.wx + x, animal.at.wz + z));
      r.goes(0.3);
    }, blows = (): string[] => p.asked.flatMap((a) => (a.ask === 'struck' && a.by === animal.name && a.whom === foe ? [a.attack] : []));
    // What Carry does is in `carrying.test.ts`.
    for (const button of buttons.filter((id) => id !== 'grab')) {
      const deed = deeds[button as keyof typeof deeds];
      acts.clear();
      p.asked.length = 0;
      if (button === 'hop') {
        const from = animal.at;
        p.beasts.minds.leave(foe);
        p.out.length = 0;
        r.goes(4, STILL);
        r.goes(DT, push(0, 5, { jump: true }), watch);
        r.goes(1, STILL, watch);
        expect([acts.has('leaps'), Math.hypot(animal.at.wx - from.wx, animal.at.wz - from.wz) > 1.5]).toEqual([true, true]);
      } else if (deed?.does === 'shakes') {
        // Nobody there: it says so, and keeps its breath.
        r.goes(4, STILL);
        p.beasts.minds.leave(foe);
        p.out.length = 0;
        r.goes(6, STILL);
        const { breath } = animal;
        saddle.shakes();
        r.goes(0.3, STILL, watch);
        expect([acts.has('shakes'), saddle.news(), animal.breath >= breath]).toEqual([false, 'Nobody is at its sides', true]);
        // Right at its side, where its jaws don't get.
        bring(animal.ahead.z * 1.2, -animal.ahead.x * 1.2);
        r.goes(0.2);
        expect(animal.isBeset).toBe(true);
        saddle.shakes();
        r.goes(1.5, STILL, watch);
        expect([acts.has('shakes'), blows()]).toEqual([true, ['shake']]);
        expect(animal.breath).toBeLessThan(breath);
      } else {
        r.goes(1, push(0));
        r.goes(0.3);
        bring(animal.ahead.x * Math.max(1.3, reach * 2), animal.ahead.z * Math.max(1.3, reach * 2));
        for (let i = 0; i < 4 && blows().length === 0; i += 1) {
          saddle.strikes(saddle.before);
          r.goes(4, STILL, watch);
        }
        expect(blows().length).toBeGreaterThan(0);
        // The word on it is what is to be seen.
        const says = { Leap: 'leaps', Charge: 'charges', Dart: 'darts', Lunge: 'lunges', Rear: 'rears', Whirl: 'whirls', Drum: 'drums' }[deed!.says.split(' ')[0] as 'Leap'];
        expect([...acts], `${deed!.says}: ${[...acts].join()}`).toContain(says);
      }
    }
  }, LONG);
});

describe('getting off', () => {
  it.each(RIDDEN)('%s: she stands on free ground right beside it, and it does again what it was told', async (species) => {
    const r = await on(species), { p, saddle, animal, asked } = r, { her } = p, long = longOf(species) * animal.r.size;
    r.goes(1, push(0.5));
    // A stone on the one side of it.
    const left = animal.heading + Math.PI / 2;
    p.solids.push({ shape: 'ellipsoid', kind: 'pebble', x: animal.at.wx + Math.sin(left) * long, y: GROUND + 0.4, z: animal.at.wz + Math.cos(left) * long, rx: 0.7, ry: 0.7, rz: 0.7, up: v3(0, 1, 0), side: v3(1, 0, 0) } as never);
    saddle.ends();
    expect(asked.at(-1)).toEqual({ ask: 'rides', on: null });
    expect([saddle.mount, animal.reins]).toEqual([null, null]);
    expect(her.height).toBeCloseTo(GROUND, 1);
    const far = Math.hypot(her.at.wx - animal.at.wx, her.at.wz - animal.at.wz);
    expect(far).toBeGreaterThan(0.55 * long);
    expect(far).toBeLessThan(2 * long + 0.6);
    expect(Math.hypot(her.at.wx - (p.solids[0] as unknown as { x: number }).x, her.at.wz - (p.solids[0] as unknown as { z: number }).z)).toBeGreaterThan(0.7);
    // The host hasn't heard yet, and says for a moment that she is on it: that isn't believed.
    r.goes(0.5);
    expect(saddle.mount).toBeNull();
    r.now = null;
    p.pass(4, undefined, { speed: 5, turn: 2 });
    expect(p.far()).toBeLessThan(12);
  }, LONG);

  it('she is off at once when she is thrown, when it has no health left, and when the host says so', async () => {
    const thrown = await on('wolf-spider');
    thrown.saddle.struck(false);
    expect(thrown.saddle.mount).not.toBeNull();
    thrown.saddle.struck(true);
    expect([thrown.saddle.mount, thrown.saddle.news()]).toEqual([null, 'You were thrown off']);
    const down = await on('wolf-spider');
    down.p.tamer.struck(down.animal.name, Infinity, down.p.t * 1000);
    down.goes(0.2);
    expect(down.saddle.mount).toBeNull();
    expect(down.p.her.height).toBeCloseTo(GROUND, 1);
    const told = await on('stag-beetle');
    told.now = null;
    told.goes(DT);
    expect([told.saddle.mount, told.animal.reins]).toEqual([null, null]);
  }, LONG);
});

describe('going about as one', () => {
  it.each(STEERED)('%s: the player moves it, and she is on her feet where she was: nobody takes her along', async (species) => {
    const r = await on(species, 'steer'), { p: { her }, animal, saddle } = r, lay = { at: her.at, height: her.height }, from = animal.at;
    r.goes(3, push(0.4));
    expect([her.at, her.height, her.repose]).toEqual([lay.at, lay.height, 'up']);
    expect(Math.hypot(animal.at.wx - from.wx, animal.at.wz - from.wz)).toBeGreaterThan(4);
    expect(saddle.mount?.body.at).toEqual(animal.at);
    saddle.ends();
    expect([her.at, her.repose, saddle.mount]).toEqual([lay.at, 'up', null]);
  }, LONG);

  it('goes on however far off her ant is: at 15 m, at 60 m and at a kilometre it is walked as ever, and not a word is said', async () => {
    const r = await on('cane-spider', 'steer'), { saddle, animal, p: { her } } = r, said: string[] = [], { at } = her;
    for (const far of [1_500, 6_000, 100_000]) {
      her.at = world(at.wx - far, at.wz);
      const from = animal.at;
      r.goes(4, push(0), () => void said.push(saddle.news()));
      expect([saddle.how, animal.isAwake]).toEqual(['steer', true]);
      expect(Math.hypot(animal.at.wx - from.wx, animal.at.wz - from.wz)).toBeGreaterThan(40);
    }
    expect(said.filter((words) => words !== '')).toEqual([]);
    // Nobody set it down behind her, as one is that is left behind. And let go of, far from her, it stays where it is.
    saddle.ends();
    r.goes(0.2);
    expect([saddle.mount, animal.isAwake]).toEqual([null, false]);
  }, LONG);

  it('ends where the land ends that is known finely, kilometres from her, and is said long before', async () => {
    const r = await on('cane-spider', 'steer'), { saddle, animal: { at: { wx, wz } }, p: { her } } = r, hears = (far: number): string => {
      her.at = world(wx - far, wz);
      r.goes(DT);
      return saddle.news();
    };
    expect(hears(RIDE.steer.warns - 100)).toBe('');
    expect(hears(RIDE.steer.warns + 100)).toMatch(/can’t go much farther from your ant$/);
    expect([saddle.how, hears(RIDE.steer.warns + 200)]).toEqual(['steer', '']);
    expect(hears(RIDE.steer.far + 100)).toMatch(/was too far from your ant$/);
    expect([saddle.mount, RIDE.steer.far]).toEqual([null, 400_000]);
  }, LONG);

  it('goes on when somebody hurts her there. The player hears once that it goes badly with her, and is back in her before she dies', async () => {
    const r = await on('wolf-spider', 'steer'), { saddle, life } = r, heard: string[] = [], goes = (health: number): void => {
      life.health = health;
      r.goes(0.2, STILL, () => { const words = saddle.news(); if (words !== '') heard.push(words); });
    };
    saddle.struck(false);
    saddle.struck(true);
    for (const health of [0.8, 0.5, 0.24, 0.2, 0.15]) goes(health);
    expect([saddle.how, heard]).toEqual(['steer', ['Your ant is badly hurt']]);
    // Mended, and hurt anew: then she hears of it again.
    for (const health of [0.4, 0.2, 0.55, 0.2]) goes(health);
    expect(heard).toEqual(['Your ant is badly hurt', 'Your ant is badly hurt']);
    goes(0.05);
    expect([saddle.mount, saddle.news() || heard.at(-1)]).toEqual([null, 'Your ant is dying']);
    const dead = await on('wolf-spider', 'steer');
    dead.life.health = 0;
    dead.saddle.update(DT, true, dead.life);
    expect([dead.saddle.mount, dead.saddle.news()]).toEqual([null, 'Your ant has died']);
  }, LONG);

  it('says when she is hungry, and when that begins to cost her', async () => {
    const { saddle, life, goes } = await on('wolf-spider', 'steer');
    life.food = 0.1;
    goes(DT);
    expect(saddle.news()).toBe('Your ant is hungry');
    life.water = 0;
    goes(DT);
    expect([saddle.how, saddle.news()]).toEqual(['steer', 'Your ant is dying of thirst']);
    goes(1);
    expect(saddle.news()).toBe('');
  }, LONG);

  it('camera: far enough off to see all of it, and never inside it', async () => {
    for (const species of RIDDEN) {
      const r = await on(species), kind: AntKindId = 'worker', { length } = r.saddle.mount!;
      expect(length).toBeGreaterThanOrEqual(1.5 * bodyLength({ kind, growth: 1 }, r.p.settings));
      // As near as a pinch goes (2.2 lengths) is still outside of its trunk.
      expect(2.2 * length).toBeGreaterThan(0.8 * r.animal.length);
      clearInsects();
    }
  }, LONG);
});
