/** What the animals that are hers lift and have room for, and what a load does to them: two stats, one formula with the ants, and nothing at all while they carry nothing. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BAG, bearsOf, liftsOf, type Item } from '../../src/game/bag/bag';
import { breathWith, fliesWith, ladenBy, ladenOf, UNLADEN } from '../../src/game/bag/laden';
import { mostFor, packFor, speedOf } from '../../src/game/carry/weight';
import { COMPANIONS } from '../../src/game/companions/contract';
import { nameOf as thingName } from '../../src/game/ground/thingName';
import { LOOK } from '../../src/game/ground/things';
import { nameOf, SITTING } from '../../src/game/insects/wild';
import { trained } from '../../src/game/life/stats';
import { CARRY, DEFAULT_SETTINGS as S, SETTING_SPECS } from '../../src/game/settings';
import { spendable } from '../../src/game/tame/bonus';
import { world } from '../../src/engine/world/coords';
import { clearInsects, makeBodies, pasture, spot, type Pasture } from './companionsRig';

const LONG = 120_000, wolf = { species: 'wolf-spider', size: 1 } as const, of = (mg: number): Item[] => [{ name: thingName(1, 4, 5, 1), mg, look: LOOK.stone }];

describe('two stats of one that is hers', () => {
  it('each has its own points, worth what an ant’s are, and does nothing for the other', () => {
    const lifts = liftsOf(wolf, {}, S), bears = bearsOf(wolf, {}, S), both = { points: { carry: 12, pack: 12 } };
    expect([liftsOf(wolf, { carry: 12 }, S), bearsOf(wolf, { carry: 12 }, S)]).toEqual([expect.closeTo(lifts * trained(both, 'carry')), bears]);
    expect([liftsOf(wolf, { pack: 12 }, S), bearsOf(wolf, { pack: 12 }, S)]).toEqual([lifts, expect.closeTo(bears * trained(both, 'pack'))]);
  });

  it('can be bought by all that carry, and by no others', () => {
    for (const species of Object.keys(BAG.creatures) as (keyof typeof BAG.creatures & 'wolf-spider')[]) expect(spendable(species), species).toEqual(expect.arrayContaining(['carry', 'pack']));
    expect(spendable('aphid')).toEqual(['health']);
  });

  it('are the world’s to multiply, each by itself, for ants and for animals alike', () => {
    for (const id of ['carryTimes', 'packTimes']) expect(SETTING_SPECS.find((s) => s.id === id)).toMatchObject({ value: 1, min: 0.25, max: 5, live: true });
    const all = (s: typeof S): number[] => [mostFor('worker', s), liftsOf(wolf, {}, s), packFor('worker', s), bearsOf(wolf, {}, s)], [a, b, c, d] = all(S);
    expect(all({ ...S, carryTimes: 3 })).toEqual([3 * a, 3 * b, c, d]);
    expect(all({ ...S, packTimes: 0.5 })).toEqual([a, b, 0.5 * c, 0.5 * d]);
  });
});

describe('a load', () => {
  const lifts = liftsOf(wolf, {}, S), bears = bearsOf(wolf, {}, S), points = { wild: {}, bonus: {}, earned: {} };

  it('slows one that is full as a full inventory does an ant, and nothing does nothing', () => {
    expect(ladenOf({ ...wolf, points }, S)).toBe(UNLADEN);
    expect(ladenOf({ ...wolf, points, bag: of(bears) }, S).slows).toBeCloseTo(speedOf(0, [{ kind: 'soldier', growth: 1, bag: packFor('soldier', S) }], S));
    expect(ladenBy(bears / 2, lifts, bears, S).slows).toBeCloseTo((1 + CARRY.packed) / 2);
  });

  it('is lighter with points in carrying, and heavier when points in the inventory let it take more', () => {
    const with_ = (carry: number, pack: number, mg: number) => ladenOf({ ...wolf, points: { ...points, earned: { carry, pack } }, bag: of(mg) }, S), plain = with_(0, 0, bears), strong = with_(20, 0, bears), wide = bearsOf(wolf, { pack: 20 }, S), big = with_(0, 20, wide);
    expect([strong.slows > plain.slows, strong.burden < plain.burden, big.slows < plain.slows]).toEqual([true, true, true]);
    // With as many in both a full load is as heavy as it was, and there is more of it.
    expect(with_(20, 20, wide).slows).toBeCloseTo(plain.slows);
    // Whoever has more on it than it can have, from before or since the world was changed, still gets on.
    expect(ladenBy(9 * bears, lifts, bears, S)).toEqual({ slows: CARRY.slowest, felt: 1, burden: 1 });
  });

  it('takes breath by how fast it goes and how much it has, and none while it stands', () => {
    const at = (mg: number, effort: number, rate = 3): number => breathWith(ladenBy(mg, lifts, bears, S), effort, rate, 7, S);
    expect([at(0, 1), at(0, 0.3)]).toEqual([3, 3]);
    expect([at(bears * 0.2, 1) < 3, at(bears / 2, 1) < 0, at(bears, 1) < at(bears / 2, 1), at(bears, 0, 7)]).toEqual([true, true, true, 7]);
    expect([fliesWith(UNLADEN, false, S), fliesWith(ladenBy(bears, lifts, bears, S), false, S) > 0]).toEqual([0, true]);
  });
});

describe('beside her', () => {
  beforeAll(makeBodies, 120_000);
  afterEach(clearInsects);
  const gives = (p: Pasture, share: number): void => {
    const r = p.last;
    if (share > 0) r.bag = of(share * bearsOf(r, {}, S));
    else delete r.bag;
    p.tamer.tellOf(r.owner, new Set([r.id]), p.t * 1000);
  };

  it('a spider with nothing on it keeps up with her and is never out of breath, and a loaded one falls behind and gets tired, until she takes it off', async () => {
    const p = await pasture(), seat = 'i:jumping-spider:12.-7.3', at = spot(9);
    p.brings(seat, at, { now: { at, hunger: 0.4, heading: 1 } });
    p.pass(0.2);
    p.wins(seat);
    p.pass(4);
    // As fast as she can go, going along.
    const speed = (COMPANIONS.paces['jumping-spider'] as readonly number[])[1] * Math.sqrt(p.last.size) * 0.92, runs = (s: number): number => { p.pass(s, undefined, { speed }); return p.far(); };
    runs(4);
    const light = runs(6);
    expect(p.of().breath).toBe(1);
    p.pass(6);
    gives(p, 1);
    runs(4);
    const heavy = runs(6), { breath } = p.of();
    expect(heavy).toBeGreaterThan(light + 10);
    expect(breath).toBeLessThan(1);
    gives(p, 0);
    p.pass(20);
    runs(4);
    expect(runs(6)).toBeCloseTo(light, 0);
    expect(p.of().breath).toBe(1);
  }, LONG);

  it('a fly is tired by a load and by nothing else, and sits down when it has no breath left', async () => {
    const p = await pasture(true), sits = () => p.insects.about.find((o) => o.species === 'housefly' && SITTING.has(o.behaviour));
    p.pass(20, () => sits() !== undefined);
    const c = sits()!;
    p.her.at = world(c.at.wx + 6, c.at.wz);
    p.wins(nameOf(c.id) as string);
    p.pass(20, undefined, { speed: 10 });
    expect(p.of().breath).toBe(1);
    gives(p, 1);
    p.pass(20, undefined, { speed: 10 });
    const { breath } = p.of();
    expect(breath).toBeLessThan(0.9);
    expect(breath).toBeGreaterThan(0.6);
    p.of().breath = 0;
    p.pass(3, undefined, { speed: 10 });
    expect(SITTING.has(p.insects.about.find(({ id }) => id === p.last.id)!.behaviour)).toBe(true);
    expect(p.of().breath).toBeGreaterThan(0);
  }, LONG);
});
