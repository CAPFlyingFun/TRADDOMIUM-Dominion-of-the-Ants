/** Winning an animal over in peace, the rules alone: what a meal is worth to whom, how many it takes, mistakes, forgetting, the points on top, what it is called, and the book of who trusts whom. */
import { describe, expect, it } from 'vitest';
import approved from '../../balance/master/proposed.json';
import raw from '../../src/game/data/tame.json';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { sortOf } from '../../src/game/life/names';
import { countOf } from '../../src/game/life/points';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { bonusFor, nameFor, ownStats, poolsFor } from '../../src/game/tame/bonus';
import { MOST_TRUSTING, readAllTrusting, TrustBook } from '../../src/game/tame/book';
import { DROP, ownName, STROKE, type Trusting } from '../../src/game/tame/contract';
import { after, bitten, BONUS, canBeWon, FORGETS, likedBy, MEAL, mealsFor, needOf, readTrusting, tamingOf, trustBy, waitsFor, wantsOf, wellOf, worthOf } from '../../src/game/tame/trust';
import { beingOf } from '../../src/game/wild/being';
import type { Being } from '../../src/game/wild/contract';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURE_KEYS, type CreatureKey } from '../../src/game/wild/species';

const MINUTE = 60_000, MEAT = 'm:12', LEAF = '1.2999.-1066.17', FLY = 'i:housefly:12.-7.3', WHO = { name: FLY, generation: 2, by: 'p-anna' } as const;
const FOUR = ['aphid', 'housefly', 'stag-beetle', 'jumping-spider'] as const satisfies readonly CreatureKey[];
/** One of that kind whose level is about that, out of real seats. */
const one = (species: CreatureKey, level: number): Being => [...Array(4000).keys()].map((n) => beingOf(WORLD_SEED, `i:${species}:${n % 40}.${Math.floor(n / 40)}.1`, 0, DEFAULT_SETTINGS)!).sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level))[0];

describe('what it takes', () => {
  it('is what was approved: three sizes, and four who can be won over in peace', () => {
    for (const size of ['small', 'middle', 'large'] as const) {
      const { trust, perLevel, every } = raw.sizes[size];
      expect({ trust: trust[0], perLevel: perLevel[0], every: every[0] }).toEqual(approved.taming.sizes[size]);
    }
    expect([MEAL.worth, MEAL.most, BONUS.most, BONUS.earned]).toEqual([approved.taming.ways.Trust.trustOfOneMeal, approved.taming.foodQualityMost, 0.5, 50]);
    expect(CREATURE_KEYS.filter((key) => canBeWon(key)).sort()).toEqual([...FOUR].sort());
    expect([canBeWon('earthworm'), canBeWon('wolf-spider'), canBeWon('nobody')]).toEqual([false, false, false]);
    // Every number says what it is.
    const said = (v: unknown): boolean => (Array.isArray(v) ? v.length > 2 || (v.length === 2 && typeof v[1] === 'string' && v[1].length > 2) : typeof v === 'object' && v !== null ? Object.entries(v).every(([key, one]) => key === 'says' || said(one)) : false);
    expect(Object.entries(raw).filter(([key]) => key !== 'says' && key !== 'names').every(([, part]) => said(part))).toBe(true);
  });

  it('comes to 8 good meals for a small one, 10 for a large one, and 17 and 25 at the highest level', () => {
    expect((['aphid', 'housefly', 'stag-beetle', 'jumping-spider'] as const).map((key) => [mealsFor(key, 1, 100), mealsFor(key, 150, 100)])).toEqual([[8, 17], [8, 17], [10, 25], [10, 25]]);
    expect([needOf('aphid', 1), needOf('stag-beetle', 150)]).toEqual([800, 2490]);
    // Which is the time that was approved: 4 to 10 minutes and 10 to 25, with a little for the way there and back.
    for (const key of FOUR) for (const [level, least, most] of [[1, 3, 10], [150, 7.5, 25]] as const) {
      const minutes = ((mealsFor(key, level, 100) - 1) * (tamingOf(key).every + 5)) / 60;
      expect([key, level, minutes > least, minutes < most]).toEqual([key, level, true, true]);
    }
  });
});

describe('a meal', () => {
  it('is worth the more the better it likes it, and what it doesn’t eat nobody can give it', () => {
    // An aphid wants to be stroked, and nothing to eat.
    expect([worthOf('aphid', STROKE), worthOf('aphid', DROP), worthOf('aphid', MEAT, 'earthworm', 60)]).toEqual([100, 0, 0]);
    for (const key of FOUR.slice(1)) expect(worthOf(key, STROKE)).toBe(0);
    // A drop is just the thing for a beetle, a fly takes it gladly, and a spider now and then.
    expect([worthOf('stag-beetle', DROP), worthOf('housefly', DROP) > 75, worthOf('housefly', DROP) < 90, worthOf('jumping-spider', DROP) < 60]).toEqual([100, true, true, true]);
    expect([worthOf('stag-beetle', LEAF), worthOf('housefly', LEAF), worthOf('jumping-spider', LEAF)]).toEqual([90, 70, 0]);
    // Meat: a fly likes nothing better, a beetle never touches it, and a spider goes by whose it is.
    expect([worthOf('housefly', MEAT, 'earthworm', 20), worthOf('stag-beetle', MEAT, 'earthworm', 60)]).toEqual([100, 0]);
    expect([wantsOf('jumping-spider', MEAT, 'housefly'), wantsOf('jumping-spider', MEAT, 'earthworm')]).toEqual([1, 0.3]);
    // A big piece counts more than a drop, and no more than twice.
    expect([5, 20, 30, 40, 400].map((holds) => worthOf('housefly', MEAT, 'earthworm', holds))).toEqual([100, 100, 150, 200, 200]);
    expect([worthOf('earthworm', DROP), worthOf('wolf-spider', MEAT, 'housefly', 60), worthOf('housefly', 'a1'), worthOf('housefly', FLY)]).toEqual([0, 0, 0, 0]);
  });

  it('is said in words, out of its own prey table', () => {
    expect(FOUR.map(likedBy)).toEqual(['', 'meat, something sweet and rotten leaves', 'something sweet and rotten leaves', 'flies and meat']);
    expect([likedBy('earthworm'), likedBy('wolf-spider')]).toEqual(['', '']);
  });
});

describe('trust', () => {
  it('grows with every good meal, and a mistake takes one of them away', () => {
    let t = after(null, WHO, 100, true, 1000);
    expect(t).toEqual({ ...WHO, trust: 100, meals: 1, well: 1, at: 1000 });
    t = after(after(t, WHO, 80, true, 40_000), WHO, 80, false, 80_000);
    expect(t).toMatchObject({ trust: 80, meals: 3, well: 2, at: 80_000 });
    // There is no less than none.
    expect(after(after(null, WHO, 80, false, 0), WHO, 80, false, 9)).toMatchObject({ trust: 0, meals: 2, well: 0 });
    expect([wellOf(t), wellOf({ meals: 0, well: 0 })]).toEqual([2 / 3, 1]);
  });

  it('is forgotten when nobody comes, a meal every two minutes, after ten', () => {
    const t = after(null, WHO, 100, true, 0), all = { ...t, trust: 450 }, at = (minutes: number): number => trustBy(all, minutes * MINUTE);
    expect([FORGETS.after, FORGETS.each]).toEqual([10, 2]);
    expect([at(1), at(10), at(11.9), at(12), at(14.1), at(18.1), at(20), at(99)]).toEqual([450, 450, 450, 350, 250, 50, 0, 0]);
    // The next meal goes on from what is left.
    expect(after(all, WHO, 100, true, 14.1 * MINUTE)).toMatchObject({ trust: 350, meals: 2, well: 2 });
  });

  it('it wants to be left in peace after a meal, by its size, and much longer after a bite', () => {
    const t = after(null, WHO, 100, true, 0);
    expect([waitsFor('housefly', t, 10_000), waitsFor('housefly', t, 30_000), waitsFor('stag-beetle', t, 30_000)]).toEqual([{ left: 20, of: 30 }, { left: 0, of: 30 }, { left: 20, of: 50 }]);
    const sore = bitten(t, WHO, 40_000);
    expect(sore).toEqual({ ...WHO, trust: 0, meals: 2, well: 1, at: 40_000, bitten: 40_000 });
    expect([waitsFor('housefly', sore, 41_000), waitsFor('housefly', sore, 160_000).left]).toEqual([{ left: 119, of: 120 }, 0]);
  });

  it('whoever goes on biting it has made one mistake, and whom it never trusted has none to lose', () => {
    let t: Trusting = { ...after(null, WHO, 100, true, 0), trust: 500 };
    for (let ms = 0; ms <= 30_000; ms += 600) t = bitten(t, WHO, MINUTE + ms);
    expect(t).toMatchObject({ trust: 400, meals: 2, well: 1, bitten: MINUTE + 30_000 });
    expect(bitten(t, WHO, 2 * MINUTE)).toMatchObject({ trust: 300, meals: 3, well: 1 });
    expect(bitten(null, WHO, 5)).toEqual({ ...WHO, trust: 0, meals: 0, well: 0, at: 5, bitten: 5 });
  });

  it('comes off the wire as it went, and rubbish is none', () => {
    const t = bitten(after(null, WHO, 80, true, 9), WHO, 40_000);
    expect(readTrusting(JSON.parse(JSON.stringify(t)))).toEqual(t);
    for (const bad of [null, 5, {}, { ...t, name: 'a1' }, { ...t, generation: -1 }, { ...t, trust: NaN }, { ...t, well: 9 }, { ...t, meals: 1.5 }, { ...t, at: 'x' }]) expect(readTrusting(bad)).toBeNull();
    // One of an animal only a newer version knows.
    expect(readTrusting({ ...t, name: 'i:ladybug:1.2.0' })).toMatchObject({ name: 'i:ladybug:1.2.0' });
    expect([readAllTrusting('x'), readAllTrusting([t, null, 7, { ...t, by: 'Anna' }]).map(({ by }) => by)]).toEqual([[], ['p-anna', undefined]]);
  });
});

describe('what it is worth how well it went', () => {
  it('is half its level at the best, and level 275 is the end of it', () => {
    expect([bonusFor(150, 1), bonusFor(150, 0.5), bonusFor(1, 1), bonusFor(2, 1), bonusFor(99, 0.9), bonusFor(10, 0)]).toEqual([75, 37, 0, 1, 44, 0]);
    expect(150 + bonusFor(150, 1) + BONUS.earned).toBe(275);
  });

  it('is dealt by the animal’s own lot among all its species has, and kept apart from what it had', () => {
    for (const key of FOUR) for (const level of [20, 90]) {
      const who = one(key, level), pools = poolsFor(WORLD_SEED, who, 0.8), again = poolsFor(WORLD_SEED, who, 0.8);
      expect(pools).toEqual(again);
      expect([countOf(pools.wild), countOf(pools.bonus), pools.earned]).toEqual([who.level - 1, bonusFor(who.level, 0.8), {}]);
      if (countOf(who.wild) > 0) expect(pools.wild).toEqual(who.wild);
      // With one more point every one of the others is where it was.
      const more = poolsFor(WORLD_SEED, who, 1);
      for (const [id, n = 0] of Object.entries(pools.bonus)) expect((more.bonus as Record<string, number>)[id]).toBeGreaterThanOrEqual(n);
    }
    // Of two of the same level each has a lot of its own.
    const [a, b] = [one('jumping-spider', 80), { ...one('jumping-spider', 80), name: 'i:jumping-spider:77.1.1' }];
    expect(poolsFor(WORLD_SEED, a, 1).bonus).not.toEqual(poolsFor(WORLD_SEED, b, 1).bonus);
  });

  it('counts in what it can do. The wild ones have what they had', () => {
    const beetle = one('stag-beetle', 60), pools = poolsFor(WORLD_SEED, beetle, 1), was = statsOf(beetle), now = ownStats('stag-beetle', beetle.level, beetle.size, pools);
    expect([now.health! > was.health!, now.bite! > was.bite!, now.stamina! >= was.stamina!]).toEqual([true, true, true]);
    expect(ownStats('stag-beetle', beetle.level, beetle.size, { wild: beetle.wild, bonus: {}, earned: {} })).toEqual(was);
    // An aphid had no use for its level out there. Hers has.
    const aphid = one('aphid', 60), hers = poolsFor(WORLD_SEED, aphid, 1);
    expect([statsOf(aphid).health, aphid.wild, hers.wild.health]).toEqual([undefined, {}, aphid.level - 1]);
    expect(ownStats('aphid', aphid.level, 1, hers).health).toBeCloseTo(110 * (1 + 0.01 * (aphid.level - 1 + bonusFor(aphid.level, 1))), 6);
  });

  it('it is called something that fits it, and no two alike', () => {
    const who = one('housefly', 12), taken = new Set<string>(), names = Array.from({ length: 30 }, () => { const name = nameFor(WORLD_SEED, who, taken); taken.add(name); return name; });
    expect(new Set(names).size).toBe(30);
    expect(names[0]).toBe(nameFor(WORLD_SEED, who, new Set()));
    expect([raw.names.housefly.includes(names[0]), names[12]]).toEqual([true, `${names[0]} 2`]);
    expect(nameFor(WORLD_SEED, one('earthworm', 3), new Set())).toBe('Earthworm');
    for (const key of FOUR) for (const name of raw.names[key]) expect(name).toMatch(/^[A-Z][a-z]{1,11}$/);
    expect([sortOf(ownName(3)), sortOf('o:0'), sortOf('o:x')]).toEqual(['own', null, null]);
  });
});

describe('the book', () => {
  it('has a page for each of them and each player, for as long as that one sits there', () => {
    const book = new TrustBook(), at = 5 * MINUTE;
    expect(book.of(FLY, 0, at, 'p-anna')).toBeNull();
    book.fed(FLY, 0, 'p-anna', 80, true, at);
    book.fed(FLY, 0, 'p-anna', 80, true, at + MINUTE);
    book.fed(FLY, 0, 'p-ben1', 80, false, at);
    expect([book.of(FLY, 0, at, 'p-anna')?.trust, book.of(FLY, 0, at, 'p-ben1')?.trust, book.of(FLY, 1, at, 'p-anna')]).toEqual([160, 0, null]);
    expect([book.list(at).length, book.list(at, 'p-ben1').map(({ by }) => by), book.among(FLY).length]).toEqual([2, ['p-ben1'], 2]);
    // It has forgotten all of it, and that goes by itself.
    expect([book.of(FLY, 0, at + 13.5 * MINUTE, 'p-anna')?.trust, book.of(FLY, 0, at + 40 * MINUTE, 'p-anna'), book.list(at + 40 * MINUTE)]).toEqual([160, null, []]);
    const { changes } = book;
    expect(book.over(FLY).map(({ by }) => by)).toEqual(['p-anna', 'p-ben1']);
    expect([book.changes > changes, book.over(FLY), book.list(at)]).toEqual([true, [], []]);
  });

  it('knows of a bite, and is never longer than it may be', () => {
    const book = new TrustBook();
    book.fed(FLY, 0, 'p-anna', 80, true, 0);
    expect(book.hurt(FLY, 0, 'p-anna', MINUTE)).toMatchObject({ trust: 0, meals: 2, well: 1, bitten: MINUTE });
    expect(book.hurt('i:housefly:1.1.1', 0, 'p-anna', MINUTE)).toMatchObject({ meals: 0, bitten: MINUTE });
    for (let n = 0; n < MOST_TRUSTING + 20; n += 1) book.fed(`i:aphid:${n}.0.0`, 0, 'p-anna', 100, true, 2 * MINUTE);
    book.tidy(2 * MINUTE, () => 0);
    expect([book.list(2 * MINUTE).length, book.of(FLY, 0, 2 * MINUTE, 'p-anna'), book.of('i:aphid:219.0.0', 0, 2 * MINUTE, 'p-anna')?.trust]).toEqual([MOST_TRUSTING, null, 100]);
    // Somebody new sits there.
    book.tidy(2 * MINUTE, (name) => (name === 'i:aphid:219.0.0' ? 1 : 0));
    expect(book.list(2 * MINUTE)).toHaveLength(MOST_TRUSTING - 1);
    book.clear();
    expect(book.list(0)).toEqual([]);
  });
});
