/** What an animal can carry in its jaws and what that leaves of its speed (`control/hold.ts`), with the weights there are in the game. */
import { describe, expect, it } from 'vitest';
import type { AntKindId } from '../../src/game/ants/kinds';
import { canRise, apartFrom, antWeighs, canHold, capacityOf, holdsWith, isNearEnough, HOLD, isTaken, leftBy, lightOf, loadRatio, riddenBy, riddenLight, ridesAs, roomBeside, weightCounts, whyNotHold } from '../../src/game/control/hold';
import { placeDown } from '../../src/game/control/off';
import { CombinedSurface } from '../../src/game/ground/surface';
import { isRideable } from '../../src/game/control/ride';
import { world } from '../../src/engine/world/coords';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { massOf } from '../../src/game/webs/bodies';
import { CREATURE_KEYS } from '../../src/game/wild/species';

/** As it is for now: no weight counts. And with the switch on, for which all the sums are. */
const OFF = DEFAULT_SETTINGS, ON = { ...DEFAULT_SETTINGS, transportWeights: 1 };
const NONE = { health: 0, stamina: 0, food: 0, water: 0, bite: 0, speed: 0, carry: 0 };
type Beast = Parameters<typeof whyNotHold>[0]['it'];
const beast = (species: string, more: Partial<Beast> = {}): Beast => ({ species, size: 1, name: 'Hopper', points: { wild: NONE, bonus: NONE, earned: NONE }, bag: undefined, ...more }) as unknown as Beast;
const grown = (kind: AntKindId, bag = 0, jaws = 0): number => antWeighs({ kind, growth: 1 }, bag, jaws, ON);
const why = (it: Beast, mg: number, more: { kept?: string; isFull?: boolean } = {}): string => whyNotHold({ it, mg, settings: ON, kept: '', isFull: false, ...more });
const leaves = (species: string, kind: AntKindId, size = 1): number => Math.round(leftBy(loadRatio(beast(species, { size }), { jaws: grown(kind), bag: 0 }, ON)) * 100);

describe('what it can carry', () => {
  it('is whoever goes on foot and has jaws to hold with. A housefly has none', () => {
    expect(CREATURE_KEYS.filter(canHold).sort()).toEqual(CREATURE_KEYS.filter((key) => isRideable(key, 'steer') && key !== 'housefly').sort());
    expect([holdsWith('wolf-spider'), holdsWith('stag-beetle'), holdsWith('housefly'), holdsWith('aphid')]).toEqual(['fangs', 'mandibles', '', '']);
    expect(why(beast('housefly'), 1)).toBe('Hopper can’t carry your ant');
  });

  it('a grown Worker takes a little from a wolf spider, much from an ant-mimic, and a cellar spider creeps', () => {
    expect(Object.fromEntries(CREATURE_KEYS.filter(canHold).map((key) => [key, leaves(key, 'worker')]))).toMatchInlineSnapshot(`
      {
        "ant-mimic": 30,
        "black-widow": 87,
        "cane-spider": 99,
        "cellar-spider": 16,
        "grass-spider": 95,
        "jumping-spider": 89,
        "orb-weaver": 95,
        "stag-beetle": 97,
        "wolf-spider": 96,
      }
    `);
    expect(Math.abs(leaves('wolf-spider', 'worker') - 96)).toBeLessThanOrEqual(1);
    expect(Math.abs(leaves('ant-mimic', 'worker') - 30)).toBeLessThanOrEqual(2);
    expect(Math.abs(leaves('cellar-spider', 'worker') - 16)).toBeLessThanOrEqual(2);
    for (const species of ['ant-mimic', 'cellar-spider']) for (const kind of ['soldier', 'flyer'] as const) expect(why(beast(species), grown(kind)), `${species} ${kind}`).toBe('Your ant is too heavy for Hopper');
    for (const species of CREATURE_KEYS.filter((key) => canHold(key) && key !== 'ant-mimic' && key !== 'cellar-spider')) for (const kind of ['worker', 'soldier', 'flyer'] as const) expect(why(beast(species), grown(kind)), `${species} ${kind}`).toBe('');
  });

  it('goes by how big it is, by its points in carrying, and by what the world has for that', () => {
    const plain = capacityOf(beast('wolf-spider'), ON);
    expect(capacityOf(beast('wolf-spider', { size: 1.2 }), ON) / plain).toBeCloseTo(1.728, 2);
    expect(capacityOf(beast('wolf-spider', { points: { wild: { ...NONE, carry: 5 }, bonus: { ...NONE, carry: 3 }, earned: { ...NONE, carry: 2 } } as never }), ON)).toBeGreaterThan(plain * 1.05);
    expect(capacityOf(beast('wolf-spider'), { carryTimes: 2 * ON.carryTimes })).toBeCloseTo(2 * plain, 6);
  });
});

describe('the load', () => {
  const it1 = beast('wolf-spider'), all = capacityOf(it1, ON);
  it('is one sum, whatever part of the animal has it, and takes just that share of its top speed', () => {
    const ratio = (jaws: number, bag: number): number => loadRatio(it1, { jaws, bag }, ON);
    expect([ratio(all / 2, 0), ratio(0, all / 2), ratio(all / 4, all / 4)]).toEqual([0.5, 0.5, 0.5]);
    expect([leftBy(0), leftBy(0.25), leftBy(0.5), leftBy(0.9)].map((n) => Number(n.toFixed(6)))).toEqual([1, 0.75, 0.5, 0.1]);
    // Should it come to more meanwhile it creeps, and never goes backwards.
    expect(leftBy(3)).toBeCloseTo(0.1, 6);
    expect(ratio(0, 0)).toBe(0);
  });

  it('of over nine tenths isn’t taken up. Exactly nine tenths is', () => {
    expect([why(it1, all * 0.9), why(it1, all * 0.9001)]).toEqual(['', 'Your ant is too heavy for Hopper']);
  });

  it('counts what it has in its inventory, and nothing is put in there later that brings it over', () => {
    const bag = [{ what: 'sand', mg: all * 0.6 }], full = beast('wolf-spider', { bag: bag as never });
    const mg = grown('worker');
    expect(why(it1, all * 0.35)).toBe('');
    const words = why(full, all * 0.35);
    expect(words).toBe('Hopper carries too much already. Take something out of its inventory');
    expect(roomBeside(it1, mg, ON)).toBeCloseTo(all * 0.9 - mg, 6);
  });

  it('counts what she has in her own inventory and in her jaws', () => {
    expect(grown('worker', 2, 3)).toBeCloseTo(grown('worker') + 5, 6);
    expect(grown('soldier')).toBeGreaterThan(grown('worker'));
    expect(antWeighs({ kind: 'worker', growth: 0.3 }, 0, 0, ON)).toBeLessThan(grown('worker'));
  });

  it('says what has her, and that somebody is in its jaws already', () => {
    expect([why(it1, 1, { kept: 'A web holds your ant' }), why(it1, 1, { isFull: true })]).toEqual(['A web holds your ant', 'Its jaws are full']);
  });
});

describe('whoever holds on to it by her own feet', () => {
  const beetle = beast('stag-beetle'), own = massOf('stag-beetle', 1), left = (mg: number): number => Number(riddenLight(beetle, mg, ON).toFixed(6));
  it('costs it nothing until all of them together weigh more than it does, then a twentieth for each 10 mg, and never more than 95 %', () => {
    expect([left(0), left(own / 2), left(own), left(own + 5), left(own + 10), left(own + 20), left(own + 100), left(own + 190), left(own + 1000)]).toEqual([1, 1, 1, 0.975, 0.95, 0.9, 0.5, 0.05, 0.05]);
    // Twice as long it is far heavier, and bears so many more.
    expect(riddenLight(beast('stag-beetle', { size: 2 }), own + 100, ON)).toBe(1);
  });
  it('is no part of what its jaws and its inventory come to, and with the switch off she costs it nothing at all', () => {
    expect(riddenLight(beetle, 10_000, OFF)).toBe(1);
    expect(riddenBy(beetle, 10_000)).toBeCloseTo(0.05, 6);
    expect(Object.keys(HOLD.riders)).toEqual(['each', 'slows', 'most', 'air']);
  });
  it('on one that flies has numbers of its own, proposed, and as much switched off: 0.3 of its mass and no more, and up to 0.6 of its speed', () => {
    const fly = beast('housefly'), can = 0.3 * massOf('housefly', 1);
    expect([riddenLight(fly, 10_000, OFF), canRise(fly, 10_000, OFF)]).toEqual([1, true]);
    expect([riddenLight(fly, can / 2, ON), canRise(fly, can / 2, ON)]).toEqual([0.7, true]);
    expect(riddenLight(fly, can, ON)).toBeCloseTo(0.4, 6);
    expect([canRise(fly, can * 1.01, ON), canRise(beetle, 10_000, ON)]).toEqual([false, true]);
  });
});

describe('with the switch off, as it is for now', () => {
  const full = (species: string): Beast => beast(species, { bag: [{ what: 'sand', mg: 5000 }] as never }), ask = (it: Beast, mg: number, more: { kept?: string; isFull?: boolean } = {}): string => whyNotHold({ it, mg, settings: OFF, kept: '', isFull: false, ...more });
  it('nobody is too heavy for anybody, with whatever is in the two inventories, and nothing is slower for it', () => {
    expect([weightCounts(OFF), weightCounts(ON)]).toEqual([false, true]);
    for (const species of CREATURE_KEYS.filter(canHold)) for (const kind of ['worker', 'soldier', 'flyer'] as const) {
      const mg = grown(kind, 500, 500), it1 = full(species);
      expect([ask(it1, mg), lightOf(it1, { jaws: mg, bag: 5000 }, OFF), roomBeside(it1, mg, OFF)], `${species} ${kind}`).toEqual(['', 1, Infinity]);
      // And switched on it is another story.
      expect([why(it1, mg) === '', lightOf(it1, { jaws: mg, bag: 5000 }, ON) < 1], `${species} ${kind}`).toEqual([false, true]);
    }
    expect([ridesAs(40, OFF), ridesAs(40, ON)]).toEqual([0, 40]);
  });
  it('what has nothing to do with weight still keeps it from it', () => {
    expect([ask(beast('housefly'), 1), ask(beast('wolf-spider'), 1, { isFull: true }), ask(beast('wolf-spider'), 1, { kept: 'A web holds your ant' })]).toEqual(['Hopper can’t carry your ant', 'Its jaws are full', 'A web holds your ant']);
  });
  it('the sums are there all the same', () => {
    expect([capacityOf(beast('wolf-spider'), OFF), loadRatio(beast('wolf-spider'), { jaws: 3, bag: 2 }, OFF)]).toEqual([capacityOf(beast('wolf-spider'), ON), loadRatio(beast('wolf-spider'), { jaws: 3, bag: 2 }, ON)]);
  });
});

describe('what it can’t do with somebody in its jaws', () => {
  it('is its bite and whatever begins with one. It leaps and shakes itself as ever', () => {
    for (const key of CREATURE_KEYS.filter(canHold)) expect([isTaken(key, 'main'), isTaken(key, 'shakes'), isTaken(key, 'leaps')], key).toEqual([true, false, false]);
    expect(isTaken('housefly', 'main')).toBe(false);
  });
});

describe('where she is put down', () => {
  const on = (slope: number, far = 0): CombinedSurface => new CombinedSurface({ heightAt: (at) => 10 + slope * at.wz - (far !== 0 && at.wz > far ? 30 : 0) }, { solidsNear: () => [] }), animal = { at: world(0, 0), height: 10, heading: 0, long: 2 };
  it('on a slope, up or down, is before it and on the ground there', () => {
    for (const slope of [0.6, 0.3, -0.3, -0.6]) {
      const place = placeDown(animal, 0.45, on(slope))!;
      expect(place.at.wz, String(slope)).toBeGreaterThan(0.9);
      expect(Math.abs(place.height - (10 + slope * place.at.wz))).toBeLessThan(0.1);
    }
  });
  it('never over an edge: there it is beside it or behind it', () => {
    const place = placeDown(animal, 0.45, on(0, 0.5))!;
    expect(place.at.wz).toBeLessThan(0.5);
    expect(place.height).toBeCloseTo(10, 1);
  });
});

describe('near enough', () => {
  it('is before it, within a few cm of its jaws, and about as high', () => {
    const it2 = { at: world(0, 0), height: 10, heading: 0, long: 2 }, is = (x: number, z: number, over = 0): boolean => isNearEnough(apartFrom(it2, { at: world(x, z), height: 10 + over }));
    expect([is(0, 3), is(0, 7.9), is(0, 8.2), is(3, 3), is(4, 0), is(0, -3), is(0, 3, 1.5), is(0, 3, 1.8)]).toEqual([true, true, false, true, false, false, true, false]);
  });
});
