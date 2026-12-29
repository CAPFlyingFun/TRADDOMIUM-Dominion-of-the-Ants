/** What comes of getting into the webs of the other spiders, played out (`balance/studies/webs-arena.ts`): that they are fair, held to with fewer plays than the study has (`balance/studies/webs-others.ts`). The black widow's is `webArena.test.ts`. */
import { describe, expect, it } from 'vitest';
import { caught, type CaughtOptions, type Result, type Role } from '../../balance/studies/webs-arena';
import { CREATURES } from '../../src/game/wild/species';

const share = (all: readonly Result[], is: (r: Result) => boolean): number => Math.round((100 * all.filter(is).length) / all.length);
const out = (all: readonly Result[]): number => share(all, (r) => r.by === 'out'), dead = (all: readonly Result[]): number => share(all, (r) => r.by === 'dead');
const grown = (kind: Role['kind'], plays: Role['plays']): Role => ({ kind, plays });

describe('in the wheel of an orb weaver', () => {
  const HERS: CaughtOptions = { species: 'orb-weaver', pattern: 'wheel', light: 1 };

  it('a grown Flyer who keeps her nerve gets out, one who minds the spider’s first sign mostly, and one who hammers away hardly', () => {
    const calm = caught([grown('flyer', 'calm')], 30, HERS), heeds = caught([grown('flyer', 'heeds')], 30, HERS), wild = caught([grown('flyer', 'wild')], 20, HERS);
    expect(out(calm)).toBeGreaterThanOrEqual(85);
    expect(out(heeds)).toBeGreaterThanOrEqual(70);
    expect(dead(wild)).toBeGreaterThan(dead(calm) + 20);
    // Nobody is bitten out of the blue.
    for (const { bite } of [...calm, ...heeds, ...wild]) expect(bite).toBeGreaterThan(5);
  }, 60_000);

  it('those who hover before her and bite drive her off, and she hurts nobody who keeps out of her web', () => {
    const [one, two] = [1, 2].map((n) => caught(Array.from({ length: n }, () => grown('flyer', 'hovers')), 10, { ...HERS, hunger: 0.7, most: 240 }));
    expect(share(two, (r) => r.by === 'won' || r.by === 'kept')).toBeGreaterThanOrEqual(90);
    expect(dead([...one, ...two])).toBeLessThanOrEqual(5);
  }, 60_000);

  it('she is what the workbook says: 1500 health and an attack of 155 are a spider’s, and what of them is hers', () => {
    const { stats, xp } = CREATURES['orb-weaver'];
    expect(stats.health?.base).toBeCloseTo(1500 * 0.85 * 0.55, -1);
    expect(stats.bite?.base).toBeCloseTo(155 * 0.12, 0);
    expect(xp).toBe(420);
  });
});

describe('in the loose web of a cellar spider', () => {
  const HERS: CaughtOptions = { species: 'cellar-spider', pattern: 'loose', light: 0 };

  it('a grown Worker gets out whatever she does but hammer away, and one who minds only the spider’s first sign nearly always', () => {
    const calm = caught([grown('worker', 'calm')], 24, HERS), heeds = caught([grown('worker', 'heeds')], 24, HERS), flyer = caught([grown('flyer', 'heeds')], 24, HERS);
    expect(out(calm)).toBeGreaterThanOrEqual(90);
    expect(out(heeds)).toBeGreaterThanOrEqual(80);
    expect(out(flyer)).toBeGreaterThanOrEqual(80);
    // Her silk comes first, from a way off, and her bite long after.
    for (const { bite, silk } of [...calm, ...heeds, ...flyer]) expect([bite > 8, bite > silk || bite === Infinity]).toEqual([true, true]);
  }, 60_000);

  it('a hatchling who struggles is in danger, and gets out more often than not', () => {
    const small = caught([{ kind: 'worker', stage: 'hatchling', plays: 'struggles' }], 30, HERS);
    expect(out(small)).toBeGreaterThan(50);
    expect(dead(small)).toBeGreaterThan(5);
  }, 60_000);

  it('she is what the workbook says: 0.55 of a spider’s health and bite, and very light', () => {
    const { stats, xp, weight } = CREATURES['cellar-spider'];
    expect(stats.health?.base).toBeCloseTo(1500 * 0.55 * 0.55, -1);
    expect(stats.bite?.base).toBeCloseTo(155 * 0.55 * 0.12, 1);
    expect(weight).toBeLessThan(CREATURES['black-widow'].weight);
    expect(xp).toBe(270);
  });
});
