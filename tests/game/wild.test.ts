/** Who the wild ones are: a level, points dealt by chance, a size and an age, and that they stay who they are, on every phone and on the server (Joshua and ChatGPT, 2026-12-28). */
import { describe, expect, it } from 'vitest';
import { lengthMmAt } from '../../src/engine/creatures/population';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { cellCentre } from '../../src/engine/world/objects/cells';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { mulberry32 } from '../../src/engine/world/random';
import { isPrey, PREY } from '../../src/game/fight/prey';
import { WILD, WILD_IDS } from '../../src/game/insects/wild';
import { insectName } from '../../src/game/life/names';
import { countOf, STAT_IDS, type StatId } from '../../src/game/life/points';
import { NESTS } from '../../src/game/nest/catalog';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { beingOf, deal } from '../../src/game/wild/being';
import type { Being } from '../../src/game/wild/contract';
import { HOME, levelAt, metresFromNest, rangeAt, SPREADS, spreadOf } from '../../src/game/wild/levels';
import { calledOf, statsOf, xpOf } from '../../src/game/wild/numbers';
import { CREATURE_KEYS, CREATURES, eligible, isCreature, type CreatureKey } from '../../src/game/wild/species';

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
    // Written down on 2026-12-28. If one of them is somebody else, so is every wild animal on the island.
    expect(who(WORM)).toEqual({ name: WORM, generation: 0, species: 'earthworm', caste: null, level: 37, wild: { health: 36 }, size: 0.9265702795725194, growth: 1, stage: 'adult', from: world(15_200, -5_600) });
    expect(who('i:earthworm:9.-4.2', 1)).toMatchObject({ level: 106, wild: { health: 105 }, size: 0.8142866564389749 });
    expect(who('i:earthworm:1594.-572.80')).toMatchObject({ level: 2, wild: { health: 1 }, size: 1.5166229520825618 });
    expect(who('i:jumping-spider:300.200.0')).toMatchObject({ level: 27, wild: { health: 4, stamina: 5, bite: 17 }, size: 1.058769941396479 });
    expect(who('i:stag-beetle:300.200.0', 2)).toMatchObject({ level: 58, wild: { health: 20, stamina: 17, bite: 20 }, size: 1.2063895137532215 });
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
  const MANY = 12_000;

  it('goes by the weights: of each part of the way there are as many as it says, for every one of the presets', () => {
    expect(SPREADS.map((s) => s.id)).toEqual(['balanced', 'equal', 'high']);
    SPREADS.forEach(({ of }, i) => {
      const all = some('earthworm', MANY, { wildSpread: i + 1 }).map((b) => b.level), sum = of.reduce((a, b) => a + b, 0), part = 150 / of.length;
      of.forEach((weight, k) => expect(all.filter((l) => l > k * part && l <= (k + 1) * part).length / MANY, `${SPREADS[i].id} ${k}`).toBeCloseTo(weight / sum, 1.7));
      expect([Math.min(...all), Math.max(...all)]).toEqual([1, 150]);
    });
    // As it is set, the strong ones are rare.
    const usual = some('earthworm', MANY).map((b) => b.level);
    expect(mean(usual)).toBeGreaterThan(30);
    expect(mean(usual)).toBeLessThan(42);
    expect(usual.filter((l) => l > 100).length / MANY).toBeLessThan(0.07);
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
    const within = (settings: Partial<WorldSettings>): readonly [number, number] => { const all = some('earthworm', 1500, settings).map((b) => b.level); return [Math.min(...all), Math.max(...all)]; };
    expect(within({ wildLowest: 20, wildHighest: 60, wildSpread: 2 })).toEqual([20, 60]);
    expect(within({ wildLowest: 60, wildHighest: 20, wildSpread: 2 })).toEqual([20, 60]);
    expect(within({ wildLowest: 75, wildHighest: 75 })).toEqual([75, 75]);
    for (const { of } of SPREADS) expect([levelAt(0, 1, 150, of), levelAt(0.999999999, 1, 150, of), levelAt(1, 1, 150, of), levelAt(0.5, 7, 7, of)]).toEqual([1, 150, 150, 7]);
    // Parts with nobody in them, and only one.
    expect(Array.from({ length: 100 }, (_, i) => levelAt(i / 100, 1, 90, [0, 1, 0])).every((l) => l > 30 && l <= 60)).toBe(true);
    // A setting from a world that knows more of them than this version.
    expect(spreadOf({ wildSpread: 99 })).toBe(SPREADS[2].of);
  });

  it('is low by a nest and goes up with every step away from it, up to the world’s own', () => {
    const { calm, wild } = HOME, at = (m: number, settings = DEFAULT_SETTINGS): number => rangeAt(m, settings).highest;
    expect([at(0), at(calm), at(wild), at(Infinity)]).toEqual([DEFAULT_SETTINGS.wildHome, DEFAULT_SETTINGS.wildHome, 150, 150]);
    for (let m = 1; m < wild + 20; m += 1) expect(at(m)).toBeGreaterThanOrEqual(at(m - 1));
    // One level more for each metre, more or less, so that whoever walks sees them get stronger.
    expect(at(calm + 50) - at(calm)).toBe(50);
    // A world without strong ones has none by its nests either, and one that has only strong ones has them there too.
    expect(at(0, { ...DEFAULT_SETTINGS, wildHighest: 4 })).toBe(4);
    expect(rangeAt(0, { ...DEFAULT_SETTINGS, wildLowest: 90 })).toEqual({ lowest: 90, highest: 90 });
    expect(at(0, { ...DEFAULT_SETTINGS, wildHome: 150 })).toBe(150);
  });

  it('is never over that by any nest there is, whoever sits there and however often somebody new has come', () => {
    let seen = 0;
    for (const { at } of NESTS) {
      const cx = Math.floor(at.wx / 1600), cz = Math.floor(at.wz / 1600);
      for (let x = cx - 1; x <= cx + 1; x += 1) for (let z = cz - 1; z <= cz + 1; z += 1) {
        const metres = metresFromNest(cellCentre({ cx: x, cz: z })), most = rangeAt(metres, DEFAULT_SETTINGS).highest;
        expect(metres).toBeCloseTo(Math.min(...NESTS.map((n) => Math.hypot(n.at.wx - (x + 0.5) * 1600, n.at.wz - (z + 0.5) * 1600))) / 100, 6);
        for (const n of [0, 5]) for (const generation of [0, 3]) expect(who(insectName('earthworm', x, z, n), generation).level).toBeLessThanOrEqual(most);
        if (metres <= HOME.calm) seen += 1;
      }
    }
    expect(seen).toBeGreaterThan(300);
    expect(metresFromNest(world(0, 0) as WorldPoint)).toBe(Infinity);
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
    expect([xpOf(who('i:aphid:9.-4.7')), xpOf(who('i:stag-beetle:9.-4.1'))]).toEqual([0, 0]);
  });

  it('is called by its kind and its level', () => {
    expect([calledOf(who(WORM)), calledOf({ species: 'stag-beetle', level: 1 })]).toEqual(['Earthworm · level 37', 'Stag beetle · level 1']);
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
  it('are sound, one row each, and those that aren’t in the game yet can’t be met or fought', () => {
    for (const key of CREATURE_KEYS) {
      const c = CREATURES[key];
      expect(c.name).toMatch(/^[A-Z][a-z]+( [a-z]+)?$/);
      expect([c.wait, c.mends, c.weight].every((v) => v > 0)).toBe(true);
      expect(c.growth[0]).toBeLessThanOrEqual(c.growth[1]);
      for (const row of Object.values(c.stats)) expect([row.base > 0, row.each > 0 && row.each <= 0.05]).toEqual([true, true]);
      expect(c.torpor.capacity).toBeGreaterThan(0);
      expect((WILD_IDS as readonly string[]).includes(key), key).toBe(c.ready);
      if (!c.ready) expect([isPrey(key), c.xp]).toEqual([false, null]);
    }
    // What brings XP can be brought down, and the other way round.
    expect(CREATURE_KEYS.filter((key) => CREATURES[key].xp !== null)).toEqual(Object.keys(PREY));
  });
});
