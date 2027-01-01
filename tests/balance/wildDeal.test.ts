/** The wild ones by their levels: points dealt by chance in place of one percent a level, that they come to the same on the whole and are never both; how the levels fall in an easy, a middling and a hard region; and that what was measured is what the game has (Joshua and ChatGPT, 2026-12-28). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import proposed from '../../balance/master/proposed.json';
import study from '../../balance/results/wild-deal.json';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { ABILITIES } from '../../src/game/abilities/table';
import { biteOf } from '../../src/game/fight/prey';
import { startOf } from '../../src/game/life/growth';
import { insectName } from '../../src/game/life/names';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { beingOf } from '../../src/game/wild/being';
import { SPREADS } from '../../src/game/wild/levels';
import { statsOf, xpOf } from '../../src/game/wild/numbers';
import { CREATURE_KEYS, CREATURES } from '../../src/game/wild/species';

const FIGHTERS = { 'jumping-spider': 'spider.jumping', 'stag-beetle': 'beetle.stag' } as const, KEYS = ['jumping-spider', 'stag-beetle'] as const;
const mean = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0) / all.length;

describe('points dealt by chance', () => {
  it('come on the whole to what one percent a level came to, at every level, and leave room for luck', () => {
    const rows = study.tables.dealt.filter((r) => r.what === 'power');
    expect(new Set(rows.map((r) => r.level))).toEqual(new Set([1, 10, 25, 50, 100, 150]));
    for (const r of rows) expect(Math.abs(r.ofFlatPercent - 100), `${r.species} ${r.level}`).toBeLessThan(1);
    // The middle eight of ten are within a few percent of each other, and the luckiest of twenty thousand is no monster.
    for (const r of rows.filter((x) => x.level === 150 && x.species !== 'earthworm')) {
      expect(r.p90 / r.p10).toBeGreaterThan(1.05);
      expect(r.p90 / r.p10).toBeLessThan(1.15);
      expect(r.luckiest / r.flat).toBeLessThan(1.2);
      expect(r.unluckiest / r.flat).toBeGreaterThan(0.8);
    }
    // Against one with the flat rule it is an even fight.
    for (const r of study.tables.alike) expect(Math.abs(r.dealtAgainstFlatPercent - 50), `${r.species} ${r.level}`).toBeLessThan(4);
  });

  it('are never on top of that: real ones have so much and no more', () => {
    for (const species of KEYS) {
      const { stats: { health, bite } } = CREATURES[species], all = Array.from({ length: 3000 }, (_, i) => beingOf(WORLD_SEED, insectName(species, i % 160, Math.floor(i / 160) - 40, 0), 0, { ...DEFAULT_SETTINGS, wildLowest: 150, wildHighest: 150 })!);
      const flat = 1 + proposed.levels.wild.perLevel * 149, has = all.map((b) => ({ health: statsOf(b).health! / (health!.base * b.size), bite: statsOf(b).bite! / bite!.base }));
      expect(mean(has.map((h) => h.health)) / flat).toBeCloseTo(1, 1);
      expect(mean(has.map((h) => h.bite)) / flat).toBeCloseTo(1, 1);
      // One on top of the other would be more than six times as much. Nobody of three thousand comes to more than the most the points can give.
      expect(Math.max(...has.map((h) => h.health))).toBeLessThan(flat * 1.5);
      for (const [i, b] of all.entries()) expect(has[i].health).toBeCloseTo(1 + health!.each * (b.wild.health ?? 0), 9);
    }
    // And nothing in the rules knows a flat bonus: the only things that go by the level itself are torpor and what there is to learn.
    expect(Object.keys((JSON.parse(readFileSync('src/game/data/creatures.json', 'utf8')) as { perLevel: object }).perLevel).sort()).toEqual(['torpor', 'xp']);
  });

  it('were measured with the numbers the game has now', () => {
    // Fails when a number in `data/creatures.json` was changed: run `balance/studies/wild-deal.ts` again and look at what it says.
    for (const key of ['earthworm', ...KEYS] as const) expect(study.rows[key]).toEqual(CREATURES[key].stats);
    expect(study.flat).toBe(proposed.levels.wild.perLevel);
    expect(study.spreads).toEqual(SPREADS);
  });
});

describe('the levels', () => {
  const { levels, kinds, places } = study.tables;
  it('fall as the bands say, among the real seats round the real nests: in every sort of region, for every kind and with every setting', () => {
    expect(new Set(levels.map((r) => `${r.spread} ${r.species}`)).size).toBe(Object.keys(SPREADS).length * CREATURE_KEYS.length);
    for (const r of levels) expect(Math.abs(r.foundPercent - r.meantPercent), `${r.spread} ${r.species} ${r.from} to ${r.to}`).toBeLessThan(1);
    for (const [spread, mean, middle] of [['easy', 41, 34], ['middling', 53, 42], ['hard', 66, 60]] as const) for (const r of kinds.filter((k) => k.spread === spread)) {
      expect(Math.abs(r.mean - mean), `${spread} ${r.species}`).toBeLessThan(1);
      expect(Math.abs(r.middle - middle), `${spread} ${r.species}`).toBeLessThanOrEqual(2);
      expect(r.highest).toBe(150);
    }
  });

  it('are not low by a nest any more, and the harder the region the higher they are', () => {
    const now = places.filter((r) => r.when === 'now'), [nest] = places;
    expect(nest).toMatchObject({ when: 'up to v3.0.82', where: '0-20 m from a nest', highest: 10 });
    expect(now.map((r) => [r.where, r.to50, r.to90, r.to110, r.to130, r.to150])).toEqual([['easy region', 75, 15, 5, 3, 2], ['middling region', 60, 20, 8, 7, 5], ['hard region', 45, 22, 12, 11, 10]]);
    for (let i = 1; i < now.length; i += 1) expect(now[i].mean).toBeGreaterThan(now[i - 1].mean + 5);
  });
});

describe('the animals that are to fight back', () => {
  it('are the report’s, in the game’s own points, and the worm weighs what it says', () => {
    // The report's torpor, and twice that since v3.0.117 (Joshua, 2027-01-01: about five times as many stings on average, the rest of it by the level; `docs/STINGS.md`).
    const TWICE = 2;
    const { worker } = proposed.castes.table, grown = worker.adult.health, jaws = ABILITIES.bite.damage!;
    for (const key of KEYS) {
      const row = proposed.animals.table[FIGHTERS[key]], c = CREATURES[key];
      expect(c.stats.health!.base / grown).toBeCloseTo(row.health, 1);
      expect(c.stats.bite!.base / jaws).toBeCloseTo(row.bite, 1);
      expect([c.weight, c.armor, c.speed, c.torpor.capacity]).toEqual([row.weight, row.armorShare, row.speedCmPerSecond, row.torpor * TWICE]);
    }
    expect([CREATURES.earthworm.weight, CREATURES.earthworm.torpor.capacity]).toEqual([proposed.animals.table['worm.earth'].weight, proposed.animals.table['worm.earth'].torpor * TWICE]);
  });
});

describe('whoever goes hunting', () => {
  const { newcomer, hunts, pace, xp } = study.tables;
  it('meets worms that she can’t bring down in one breath as long as she is small, the more of them the harder the region, and hardly any once she is grown', () => {
    // Up to v3.0.82 a Juvenile managed whatever worm she met by a nest. This is what it is now.
    const now = (stage: string): number[] => ['easy', 'middling', 'hard'].map((sort) => newcomer.find((r) => r.ant === `${stage} worker` && r.where === `${sort} region`)!.inOneBreathPercent);
    for (const stage of ['hatchling', 'juvenile', 'adolescent', 'adult']) expect(now(stage), stage).toEqual([...now(stage)].sort((a, b) => b - a));
    expect(now('juvenile').map((v) => Math.round(v / 5) * 5)).toEqual([90, 80, 75]);
    expect(Math.min(...now('hatchling'))).toBeGreaterThan(40);
    expect(Math.min(...now('adult'))).toBeGreaterThan(98);
  });

  it('needs so many bites and learns so much, by the game’s own numbers', () => {
    for (const r of hunts) {
      const stage = r.ant.split(' ')[0] as 'juvenile' | 'adolescent' | 'adult', { health = 0 } = statsOf({ species: 'earthworm', level: r.level, size: 1, wild: { health: r.level - 1 } });
      expect(r.bites, `${r.ant} ${r.level}`).toBe(Math.ceil(health / biteOf({ kind: 'worker', growth: startOf(stage) })));
      expect(r.xp).toBe(Math.round(xpOf({ species: 'earthworm', level: r.level, size: 1 })));
      expect(r.seconds).toBeGreaterThanOrEqual(Math.floor(r.bites * ABILITIES.bite.cooldown!));
    }
  });

  it('gets on faster than up to v3.0.82, for the way to the next worm is as long and the worm worth more', () => {
    const now = pace.filter((r) => r.when === 'now'), was = pace.filter((r) => r.when !== 'now');
    // Against a hunter by a nest as it was, and about half as much again in the hardest region.
    for (const r of now) expect(r.timesAt20, `${r.ant}, ${r.where}`).toBeGreaterThan(Math.max(...was.filter((w) => w.ant === r.ant).map((w) => w.timesAt20)));
    for (const r of now) expect(r.timesAt20).toBeLessThan(1.7);
  });

  it('and no faster with strong ones, or with weak ones: a bite is worth the same at any level', () => {
    for (const r of xp.filter((x) => x.inTheGameNow)) expect(r.ofLevel1Percent).toBe(100);
    expect(xp.filter((x) => x.morePerLevel === 0.01).every((x) => x.inTheGameNow)).toBe(true);
  });
});
