/** Who the wild ones are: a level, points dealt by chance, a size and an age, and that they stay who they are, on every phone and on the server (Joshua and ChatGPT, 2026-12-28). */
import { describe, expect, it } from 'vitest';
import { lengthMmAt } from '../../src/engine/creatures/population';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { cellCentre } from '../../src/engine/world/objects/cells';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { mulberry32 } from '../../src/engine/world/random';
import { PREY } from '../../src/game/fight/prey';
import { HUNTER_KEYS, isHunter } from '../../src/game/hunters/acts';
import { WILD, WILD_IDS } from '../../src/game/insects/wild';
import { insectName } from '../../src/game/life/names';
import { countOf, STAT_IDS, type StatId } from '../../src/game/life/points';
import { NESTS } from '../../src/game/nest/catalog';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { beingOf, deal } from '../../src/game/wild/being';
import type { Being } from '../../src/game/wild/contract';
import { levelAt, metresFromNest, rangeOf, SPREADS, spreadOf, type Band } from '../../src/game/wild/levels';
import { calledOf, statsOf, xpOf } from '../../src/game/wild/numbers';
import { CREATURE_KEYS, CREATURES, eligible, isCreature, type CreatureKey } from '../../src/game/wild/species';
import { regionAt, REGIONS } from '../../src/game/world/regions';

const WORM = 'i:earthworm:9.-4.1';
const who = (name: string, generation = 0, settings: Partial<WorldSettings> = {}): Being => beingOf(WORLD_SEED, name, generation, { ...DEFAULT_SETTINGS, ...settings })!;
/** So many of a kind, one from each square, all far from any nest. */
const some = (species: CreatureKey, many: number, settings: Partial<WorldSettings> = {}, generation = 0): Being[] => Array.from({ length: many }, (_, i) => who(insectName(species, i % 160, Math.floor(i / 160) - 60, 0), generation, settings));
const mean = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0) / all.length;
/** How much two things have to do with each other, −1..1. */
const together = (a: readonly number[], b: readonly number[]): number => {
  const [ma, mb] = [mean(a), mean(b)], spread = (v: readonly number[], m: number): number => Math.sqrt(mean(v.map((x) => (x - m) ** 2)));
  return mean(a.map((x, i) => (x - ma) * (b[i] - mb))) / (spread(a, ma) * spread(b, mb));
};

describe('who sits in a seat', () => {
  it('is somebody for good: these very ones, on any machine', () => {
    // Written down on 2026-12-28. If one of them is somebody else, so is every wild animal on the island. (Their levels are Joshua's bands of v3.0.83; before, the first was of level 37 and the third of level 2. Sizes are what they were.)
    expect(who(WORM)).toEqual({ name: WORM, generation: 0, species: 'earthworm', caste: null, level: 83, wild: { health: 82 }, size: 0.9265702795725194, growth: 1, stage: 'adult', from: world(15_200, -5_600) });
    expect(who('i:earthworm:9.-4.2', 1)).toMatchObject({ level: 142, wild: { health: 141 }, size: 0.8142866564389749 });
    expect(who('i:earthworm:1594.-572.80')).toMatchObject({ level: 23, wild: { health: 22 }, size: 1.5166229520825618 });
    expect(who('i:jumping-spider:300.200.0')).toMatchObject({ level: 63, wild: { health: 19, stamina: 17, bite: 26 }, size: 1.058769941396479 });
    expect(who('i:stag-beetle:300.200.0', 2)).toMatchObject({ level: 112, wild: { health: 42, stamina: 35, bite: 34 }, size: 1.2063895137532215 });
    expect([who('i:aphid:9.-4.7').level, who('i:housefly:9.-4.1').level]).toEqual([86, 128]);
  });

  it('is the same one whoever asks, in whatever order, and however often', () => {
    const names = Array.from({ length: 60 }, (_, i) => insectName(CREATURE_KEYS[i % CREATURE_KEYS.length], 40 + i, -i, i % 7)), first = names.map((n) => who(n));
    expect([...names].reverse().map((n) => who(n)).reverse()).toEqual(first);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });

  it('is somebody else with the next generation, in the next seat, of another kind and in another world', () => {
    const others = [who(WORM), who(WORM, 1), who(WORM, 2), who('i:earthworm:9.-4.2'), who('i:stag-beetle:9.-4.1'), who('i:earthworm:9.-3.1'), beingOf(WORLD_SEED + 1, WORM, 0, DEFAULT_SETTINGS)!];
    expect(new Set(others.map((b) => `${b.level}/${b.size}`)).size).toBe(others.length);
  });

  it('is as long as the engine draws it and lets it move, whichever generation', () => {
    for (const species of WILD_IDS) for (const generation of [0, 1, 5]) for (let n = 0; n < 40; n += 1) {
      expect(who(insectName(species, 12, -7, n), generation).size * WILD[species].lengthMm).toBeCloseTo(lengthMmAt(WILD[species], WORLD_SEED, { cx: 12, cz: -7 }, n, generation), 9);
    }
    for (const species of ['jumping-spider', 'stag-beetle'] as const) {
      const { lengthMm = 0, lengthRangeMm = [] } = CREATURES[species], long = some(species, 4000).map((b) => b.size * lengthMm);
      expect(Math.min(...long)).toBeGreaterThanOrEqual(lengthRangeMm[0]);
      expect(Math.max(...long)).toBeLessThanOrEqual(lengthRangeMm[1]);
      expect(mean(long) / lengthMm).toBeCloseTo(1, 1);
    }
  });

  it('is nobody under a name that is none, and each seat has one name only', () => {
    for (const name of ['', 'n:0', 'i:toString:1.2.0', 'i:ant:1.2.0', 'i:earthworm:01.2.0', 'i:earthworm:-0.2.0', 'i:earthworm:1.2', 's:dew:1.2.0']) expect(beingOf(WORLD_SEED, name, 0, DEFAULT_SETTINGS), name).toBeNull();
    expect([isCreature('earthworm'), isCreature('toString'), isCreature('ant')]).toEqual([true, false, false]);
  });
});

describe('how high it has come', () => {
  const MANY = 12_000, HARD = [1, 2, 3] as const, FIRST: Readonly<Record<number, readonly Band[]>> = { 1: SPREADS.easy, 2: SPREADS.middling, 3: SPREADS.hard }, ALL = Object.entries(SPREADS);
  /** Squares in the middle of regions that are so hard, far from any other. */
  const SQUARES = Object.fromEntries(HARD.map((d) => [d, REGIONS.filter((r) => r.difficulty === d).flatMap(({ at }) => {
    const cx = Math.floor(at.wx / 1600), cz = Math.floor(at.wz / 1600);
    return Array.from({ length: 400 }, (_, i) => ({ cx: cx + (i % 20) - 10, cz: cz + Math.floor(i / 20) - 10 }));
  })]));
  const levelsOf = (d: number, species: CreatureKey, many: number, settings: Partial<WorldSettings> = {}): number[] => Array.from({ length: many }, (_, i) => { const all = SQUARES[d], { cx, cz } = all[i % all.length]; return who(insectName(species, cx, cz, Math.floor(i / all.length)), 0, settings).level; });
  /** % of them from this level to that. */
  const share = (all: readonly number[], from: number, to: number): number => (100 * all.filter((l) => l >= from && l <= to).length) / all.length;
  const froms = (bands: readonly Band[]): readonly number[] => bands.map((_, i) => (i === 0 ? 1 : bands[i - 1].to + 1));
  /** The chance of each level by the plain meaning of the bands: of its band by how many levels that has, and only what lies between the lowest and the highest counts. */
  function chances(bands: readonly Band[], lowest: number, highest: number): Map<number, number> {
    const each = bands.flatMap(({ to, share: of }, i) => Array.from({ length: to - froms(bands)[i] + 1 }, (_, k) => [froms(bands)[i] + k, of / (to - froms(bands)[i] + 1)] as const)).filter(([l]) => l >= lowest && l <= highest), all = each.reduce((sum, [, c]) => sum + c, 0);
    return new Map(each.map(([l, c]) => [l, c / all]));
  }
  /** As many of them in each band as it says, but for chance. */
  function fits(all: readonly number[], bands: readonly Band[], what: string, off = 1.6): void {
    const sum = bands.reduce((n, b) => n + b.share, 0);
    bands.forEach(({ to, share: of }, i) => expect(Math.abs(share(all, froms(bands)[i], to) - (100 * of) / sum), `${what}, ${froms(bands)[i]} to ${to}: ${share(all, froms(bands)[i], to)}`).toBeLessThan(off));
  }

  it('goes by Joshua’s bands: how many of a hundred are up to level 50, 90, 110, 130 and 150, by how hard the region is', () => {
    const table = [SPREADS.easy, SPREADS.middling, SPREADS.hard].map((bands) => bands.map(({ to, share: of }) => [to, of]));
    expect(table).toEqual([[[50, 75], [90, 15], [110, 5], [130, 3], [150, 2]], [[50, 60], [90, 20], [110, 8], [130, 7], [150, 5]], [[50, 45], [90, 22], [110, 12], [130, 11], [150, 10]]]);
    for (const bands of table) expect(bands.reduce((sum, [, of]) => sum + of, 0)).toBe(100);
    for (const d of HARD) {
      expect(spreadOf(DEFAULT_SETTINGS, d)).toBe(FIRST[d]);
      expect(SQUARES[d].every((cell) => regionAt(cellCentre(cell)).difficulty === d)).toBe(true);
      for (const species of CREATURE_KEYS) {
        const all = levelsOf(d, species, MANY);
        fits(all, FIRST[d], `${species} in a region ${d}`);
        // Within a band each level is as likely as the next, and every level there is somebody has.
        expect(Math.abs(share(all, 1, 25) - share(all, 26, 50))).toBeLessThan(2.2);
        expect(new Set(all).size).toBe(150);
      }
    }
  });

  it('is never lower for the same rank in a harder region, and on the whole higher', () => {
    let higher = 0;
    for (let i = 0; i <= 10_000; i += 1) {
      const [easy, middling, hard] = HARD.map((d) => levelAt(i / 10_000, 1, 150, FIRST[d]));
      expect(easy <= middling && middling <= hard, `${i}: ${easy} ${middling} ${hard}`).toBe(true);
      if (easy < middling && middling < hard) higher += 1;
    }
    expect(higher).toBeGreaterThan(9000);
    const means = HARD.map((d) => Math.round(mean(levelsOf(d, 'earthworm', 20_000))));
    expect(means).toEqual([41, 53, 66]);
  });

  it('is the same everywhere with the other two settings: any level alike, and the middling bands in a mirror', () => {
    for (const d of HARD) {
      expect([spreadOf({ wildSpread: 2 }, d), spreadOf({ wildSpread: 3 }, d)]).toEqual([SPREADS.alike, SPREADS.mirror]);
      const alike = levelsOf(d, 'earthworm', MANY, { wildSpread: 2 });
      for (let i = 0; i < 6; i += 1) expect(Math.abs(share(alike, 25 * i + 1, 25 * i + 25) - 100 / 6)).toBeLessThan(1.6);
      fits(levelsOf(d, 'earthworm', MANY, { wildSpread: 3 }), SPREADS.mirror, `the mirror in a region ${d}`);
    }
    expect(SPREADS.mirror.map(({ to, share: of }) => [to, of])).toEqual([[20, 5], [40, 7], [60, 8], [100, 20], [150, 60]]);
    for (let i = 0; i < 1000; i += 1) expect(levelAt((i + 0.37) / 1000, 1, 150, SPREADS.mirror)).toBe(151 - levelAt(1 - (i + 0.37) / 1000, 1, 150, SPREADS.middling));
  });

  it('is cut off at the lowest and the highest level of the world, and what is left counts by its chance per level', () => {
    const RANKS = 60_000, odd: readonly Band[] = [{ to: 7, share: 3 }, { to: 8, share: 0 }, { to: 61, share: 11 }, { to: 150, share: 0.5 }];
    for (const bands of [...ALL.map(([, b]) => b), odd]) for (const [lowest, highest] of [[1, 150], [20, 100], [45, 55], [60, 60], [131, 150], [1, 2], [50, 91]]) {
      const got = new Map<number, number>(), meant = chances(bands, lowest, highest);
      for (let i = 0; i < RANKS; i += 1) { const l = levelAt((i + 0.5) / RANKS, lowest, highest, bands); got.set(l, (got.get(l) ?? 0) + 1 / RANKS); }
      for (let l = lowest; l <= highest; l += 1) if (Math.abs((got.get(l) ?? 0) - (meant.get(l) ?? 0)) > 2.5 / RANKS) throw new Error(`${lowest} to ${highest}: ${l} is ${got.get(l)} and should be ${meant.get(l)}`);
      expect([...got.values()].reduce((x, y) => x + y, 0)).toBeCloseTo(1, 6);
    }
    // In words: from 41 on there are 10 levels left of the first band, 12 of the 60, against 20 + 8 + 7 + 5.
    const high = levelsOf(2, 'stag-beetle', MANY, { wildLowest: 41 });
    expect([Math.min(...high), Math.max(...high)]).toEqual([41, 150]);
    expect(Math.abs(share(high, 41, 50) - (100 * 12) / 52)).toBeLessThan(1.6);
    expect(Math.abs(share(high, 131, 150) - (100 * 5) / 52)).toBeLessThan(1.6);
  });

  it('is never lower for a higher rank, whatever the bands and wherever they are cut off', () => {
    for (const [id, bands] of ALL) for (const [lowest, highest] of [[1, 150], [13, 97], [50, 51], [88, 143]]) {
      let was = lowest;
      for (let i = 0; i <= 20_000; i += 1) {
        const l = levelAt(i / 20_000, lowest, highest, bands);
        if (l < was || l > highest) throw new Error(`${id}, ${lowest} to ${highest}: ${l} after ${was}`);
        was = l;
      }
      expect([levelAt(0, lowest, highest, bands), was]).toEqual([lowest, highest]);
    }
  });

  it('is the same on any machine at the very border between two bands: the ranks there are have 32 bits', () => {
    const RANGE = 2 ** 32;
    for (const d of HARD) {
      let of = 0;
      for (const { to, share: here } of FIRST[d].slice(0, -1)) {
        of += here;
        const first = Math.ceil((of / 100) * RANGE);
        expect([levelAt((first - 1) / RANGE, 1, 150, FIRST[d]), levelAt(first / RANGE, 1, 150, FIRST[d])]).toEqual([to, to + 1]);
      }
      expect([levelAt(0, 1, 150, FIRST[d]), levelAt((RANGE - 1) / RANGE, 1, 150, FIRST[d])]).toEqual([1, 150]);
    }
  });

  it('is the same rank with any setting: only what level that rank is changes, and nothing else about it', () => {
    const ways = [{}, { wildSpread: 2 }, { wildSpread: 3 }, { wildHighest: 40 }, { wildLowest: 30, wildHighest: 90 }] as const, base = some('earthworm', 600);
    for (const way of ways) {
      const now = some('earthworm', 600, way), order = base.map((_, i) => i).sort((a, b) => base[a].level - base[b].level);
      for (let i = 1; i < order.length; i += 1) if (base[order[i]].level > base[order[i - 1]].level) expect(now[order[i]].level).toBeGreaterThanOrEqual(now[order[i - 1]].level);
      now.forEach((b, i) => expect([b.size, b.growth, b.generation]).toEqual([base[i].size, base[i].growth, base[i].generation]));
    }
  });

  it('stays between the lowest and the highest the world has, whichever way round they are set', () => {
    const within = (settings: Partial<WorldSettings>): readonly [number, number] => { const all = levelsOf(3, 'earthworm', 1500, settings); return [Math.min(...all), Math.max(...all)]; };
    expect(within({ wildLowest: 20, wildHighest: 60, wildSpread: 2 })).toEqual([20, 60]);
    expect(within({ wildLowest: 60, wildHighest: 20, wildSpread: 2 })).toEqual([20, 60]);
    expect(within({ wildLowest: 75, wildHighest: 75 })).toEqual([75, 75]);
    expect(rangeOf({ wildLowest: 90.4, wildHighest: 12.6 })).toEqual({ lowest: 13, highest: 90 });
    for (const [, bands] of ALL) expect([levelAt(-1, 1, 150, bands), levelAt(0.999999999, 1, 150, bands), levelAt(2, 1, 150, bands), levelAt(0.5, 7, 7, bands)]).toEqual([1, 150, 150, 7]);
    // Bands with nobody in them.
    expect(Array.from({ length: 100 }, (_, i) => levelAt(i / 99, 1, 90, [{ to: 30, share: 0 }, { to: 60, share: 1 }, { to: 90, share: 0 }])).every((l) => l > 30 && l <= 60)).toBe(true);
    // A setting from a world that knows more of them than this version, and a region that is harder than any.
    expect([spreadOf({ wildSpread: 99 }, 1), spreadOf({ wildSpread: 1 }, 7), spreadOf({ wildSpread: 1 }, 0)]).toEqual([SPREADS.mirror, SPREADS.hard, SPREADS.easy]);
  });

  it('has nothing to do with how far it is to a nest: by one there are as many strong ones as anywhere else in that region', () => {
    const near: Record<number, number[]> = { 1: [], 2: [], 3: [] };
    for (const { at } of NESTS) {
      const cx = Math.floor(at.wx / 1600), cz = Math.floor(at.wz / 1600);
      for (let x = cx - 1; x <= cx + 1; x += 1) for (let z = cz - 1; z <= cz + 1; z += 1) {
        const middle = cellCentre({ cx: x, cz: z }), metres = metresFromNest(middle);
        // The lairs of spiders and beetles go by this (`hunters/mind/lairs.ts`), and no level.
        expect(metres).toBeCloseTo(Math.min(...NESTS.map((n) => Math.hypot(n.at.wx - middle.wx, n.at.wz - middle.wz))) / 100, 6);
        if (metres <= 20) for (let n = 0; n < 40; n += 1) near[regionAt(middle).difficulty].push(who(insectName('earthworm', x, z, n)).level);
      }
    }
    for (const d of HARD) {
      expect(near[d].length).toBeGreaterThan(6000);
      fits(near[d], FIRST[d], `by a nest in a region ${d}`, 2);
    }
    expect(metresFromNest(world(0, 0) as WorldPoint)).toBe(Infinity);
  });

  it('goes by the square of land it is from, to the last one before the border of a region, and stays what it is wherever it has got to', () => {
    // From the middle of an easy region to the middle of a hard one, square by square.
    const [from, to] = [1, 3].map((d) => REGIONS.find((r) => r.difficulty === d)!.at), steps = 4000, seen: { d: number; level: number; alike: number }[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const cx = Math.floor((from.wx + ((to.wx - from.wx) * i) / steps) / 1600), cz = Math.floor((from.wz + ((to.wz - from.wz) * i) / steps) / 1600), name = insectName('earthworm', cx, cz, i % 50);
      seen.push({ d: regionAt(cellCentre({ cx, cz })).difficulty, level: who(name).level, alike: who(name, 0, { wildSpread: 2 }).level });
    }
    expect(new Set(seen.map((s) => s.d)).size).toBeGreaterThan(1);
    // What level its rank is in the bands of that very region: known to a hundred and fiftieth from the setting where all are alike.
    for (const { d, level, alike } of seen) {
      expect(level).toBeGreaterThanOrEqual(levelAt((alike - 1) / 150, 1, 150, FIRST[d]));
      expect(level).toBeLessThanOrEqual(levelAt((alike - 0.000001) / 150, 1, 150, FIRST[d]));
    }
  });
});

describe('the points it was dealt', () => {
  it('are one for each level above the first, never one more, and only in what its species has', () => {
    for (const species of CREATURE_KEYS) for (const b of some(species, 1500, { wildSpread: 2 })) {
      const own = eligible(species);
      expect(countOf(b.wild)).toBe(own.length === 0 ? 0 : b.level - 1);
      for (const id of Object.keys(b.wild)) expect(own).toContain(id);
    }
  });

  it('go nowhere the game can’t use them, and never into speed', () => {
    expect(CREATURE_KEYS.map((key) => [key, eligible(key)])).toEqual([['aphid', []], ['earthworm', ['health']], ['housefly', []], ['jumping-spider', ['health', 'stamina', 'bite']], ['stag-beetle', ['health', 'stamina', 'bite']]]);
    for (const key of CREATURE_KEYS) for (const id of Object.keys(CREATURES[key].stats)) expect(STAT_IDS).toContain(id);
    expect(STAT_IDS as readonly string[]).not.toContain('speed');
  });

  it('fall one at a time, each stat as likely as the next, so two of a level are never just alike', () => {
    const all = Array.from({ length: 4000 }, (_, i) => deal(149, ['health', 'stamina', 'bite'], mulberry32(i)));
    for (const id of ['health', 'stamina', 'bite'] as const) {
      const got = all.map((p) => p[id] ?? 0), third = 149 / 3;
      expect(mean(got)).toBeCloseTo(third, 0);
      // As far apart as 149 throws of a die with three sides come out: 5.75.
      expect(Math.sqrt(mean(got.map((v) => (v - third) ** 2)))).toBeCloseTo(Math.sqrt((149 * 2) / 9), 0);
    }
    expect(new Set(all.map((p) => JSON.stringify([p.health, p.stamina, p.bite]))).size).toBeGreaterThan(500);
    expect([deal(5, [], () => 0), deal(0, ['health'], () => 0), deal(3, ['health', 'bite'], () => 0.999)]).toEqual([{}, {}, { bite: 3 }]);
  });
});

describe('what it comes to', () => {
  const beetle = (level: number, wild: Being['wild'], size = 1): Pick<Being, 'species' | 'level' | 'size' | 'wild'> => ({ species: 'stag-beetle', level, size, wild });
  const { health, stamina, bite } = CREATURES['stag-beetle'].stats as Readonly<Record<StatId, { base: number; each: number }>>;

  it('is what its species has, its size where that counts, and its points, each once', () => {
    expect(statsOf(beetle(1, {}))).toEqual({ health: health.base, stamina: stamina.base, bite: bite.base, torpor: 2160 });
    const has = statsOf(beetle(61, { health: 30, stamina: 10, bite: 20 }, 1.2));
    expect(has.health).toBeCloseTo(health.base * 1.2 * (1 + 30 * health.each), 9);
    expect(has.stamina).toBeCloseTo(stamina.base * (1 + 10 * stamina.each), 9);
    expect(has.bite).toBeCloseTo(bite.base * (1 + 20 * bite.each), 9);
  });

  it('has nothing in it for the level itself: the points are the level already', () => {
    for (const species of CREATURE_KEYS) {
      const { torpor: a, ...plain } = statsOf({ species, level: 1, size: 1, wild: {} }), { torpor: b, ...high } = statsOf({ species, level: 150, size: 1, wild: {} });
      expect(high).toEqual(plain);
      // Torpor is the one thing that goes by it, on a scale of its own, and nothing uses it yet.
      expect((b as number) / (a as number)).toBeCloseTo(2.49, 9);
    }
    expect(statsOf(beetle(50, { health: 49 }, 1.3)).torpor).toBe(statsOf(beetle(50, { bite: 49 }, 0.9)).torpor);
  });

  it('is for a worm of level 1 what it always was, and for a higher one so much more health and nothing else', () => {
    expect([PREY.earthworm.health, PREY.earthworm.xp, PREY.earthworm.name]).toEqual([150, 80, 'Earthworm']);
    for (const size of [0.8, 1, 1.6]) {
      expect(statsOf({ species: 'earthworm', level: 1, size, wild: {} }).health).toBeCloseTo(150 * size, 9);
      expect(xpOf({ species: 'earthworm', level: 1, size })).toBeCloseTo(80 * size, 9);
    }
    for (const b of some('earthworm', 300)) expect(statsOf(b)).toEqual({ health: expect.closeTo(150 * b.size * (1 + 0.01 * (b.level - 1)), 6), torpor: expect.closeTo(800 * (1 + 0.01 * (b.level - 1)), 6) });
  });

  it('teaches just as much more as there is more to bite through, so no level is worth looking for', () => {
    const worth = some('earthworm', 400).map((b) => xpOf(b) / statsOf(b).health!);
    for (const w of worth) expect(w).toBeCloseTo(80 / 150, 9);
    // Nobody is taken for more than three times as big, and what can't be brought down teaches nothing.
    expect(xpOf({ species: 'earthworm', level: 1, size: 9 })).toBe(240);
    expect([xpOf(who('i:aphid:9.-4.7')), xpOf(who('i:housefly:9.-4.1'))]).toEqual([0, 0]);
  });

  it('is called by its kind and its level', () => {
    expect([calledOf(who(WORM)), calledOf({ species: 'stag-beetle', level: 1 }), calledOf(who('i:aphid:9.-4.7')), calledOf(who('i:housefly:9.-4.1'))]).toEqual(['Earthworm · level 83', 'Stag beetle · level 1', 'Aphid · level 86', 'Housefly · level 128']);
  });
});

describe('level, size, growth and weight', () => {
  it('are four things, and none follows from another', () => {
    const all = some('jumping-spider', 6000), of = (what: (b: Being) => number): number[] => all.map(what);
    expect(Math.abs(together(of((b) => b.level), of((b) => b.size)))).toBeLessThan(0.04);
    // Of two of a level the longer one has no more points in anything.
    const half = some('jumping-spider', 6000, { wildLowest: 80, wildHighest: 80 });
    expect(Math.abs(together(half.map((b) => b.size), half.map((b) => b.wild.bite ?? 0)))).toBeLessThan(0.04);
    // Fully grown at any level, and what a species weighs in a fight is a number of the species.
    expect(all.every((b) => b.growth === 1 && b.stage === 'adult')).toBe(true);
    expect(Object.keys(all[0])).not.toContain('weight');
  });
});

describe('the species', () => {
  it('are sound, one row each, and all of them are in the game', () => {
    for (const key of CREATURE_KEYS) {
      const c = CREATURES[key];
      expect(c.name).toMatch(/^[A-Z][a-z]+( [a-z]+)?$/);
      expect([c.wait, c.mends, c.weight].every((v) => v > 0)).toBe(true);
      expect(c.growth[0]).toBeLessThanOrEqual(c.growth[1]);
      for (const row of Object.values(c.stats)) expect([row.base > 0, row.each > 0 && row.each <= 0.05]).toEqual([true, true]);
      expect(c.torpor.capacity).toBeGreaterThan(0);
      expect((WILD_IDS as readonly string[]).includes(key) || isHunter(key), key).toBe(c.ready);
    }
    // What brings XP can be brought down, and the other way round.
    expect(CREATURE_KEYS.filter((key) => CREATURES[key].xp !== null)).toEqual([...Object.keys(PREY), ...HUNTER_KEYS]);
  });
});
