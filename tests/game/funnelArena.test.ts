/** What comes of walking on the sheet of a grass spider, played out (`balance/studies/funnel-arena.ts`): that it is fair, held to with fewer plays than the study has (`balance/studies/webs-funnel.ts`). */
import { describe, expect, it } from 'vitest';
import { onSheet, type Result, type SheetOptions, type Walker } from '../../balance/studies/funnel-arena';
import { CREATURES } from '../../src/game/wild/species';

const share = (all: readonly Result[], is: (r: Result) => boolean): number => Math.round((100 * all.filter(is).length) / all.length);
const off = (all: readonly Result[]): number => share(all, (r) => r.by === 'off'), dead = (all: readonly Result[]): number => share(all, (r) => r.by === 'dead'), bitten = (all: readonly Result[]): number => share(all, (r) => r.bites > 0);
/** As hungry as the study has her: she comes for a grown Worker, and not for everything. */
const HERS: SheetOptions = { hunger: 0.7, most: 120 };
const grown = (kind: Walker['kind'], plays: Walker['plays']): Walker => ({ kind, plays });

describe('on the sheet of a grass spider', () => {
  it('a grown Worker who walks on is bitten mostly, once, after a sign, and gets off it alive', () => {
    const all = onSheet([grown('worker', 'crosses')], 30, HERS);
    expect(bitten(all)).toBeGreaterThanOrEqual(70);
    expect([off(all), dead(all)]).toEqual([100, 0]);
    for (const { bites, sign, bite, left: [left] } of all) {
      expect(bites).toBeLessThanOrEqual(1);
      // Nobody is bitten out of the blue: her drumming comes first, and a good second before her fangs.
      if (bites > 0) expect(bite - sign).toBeGreaterThan(1.1);
      expect(left).toBeGreaterThan(0.6);
    }
  }, 60_000);

  it('one who runs for the rim at her sign gets away more often than not, and one who steps out of her line nearly always', () => {
    const runs = onSheet([grown('worker', 'runs')], 30, HERS), steps = onSheet([grown('worker', 'sidesteps')], 30, HERS), soldier = onSheet([grown('soldier', 'sidesteps')], 30, HERS);
    expect(bitten(runs)).toBeLessThan(45);
    expect(bitten(steps)).toBeLessThan(30);
    expect(bitten(soldier)).toBeLessThan(25);
    expect(dead([...runs, ...steps, ...soldier])).toBe(0);
  }, 60_000);

  it('one with small feet who creeps across isn’t felt, and the spider never comes', () => {
    const all = onSheet([grown('worker', 'creeps')], 20, HERS);
    expect(share(all, (r) => r.came)).toBe(0);
    expect(bitten(all)).toBe(0);
  }, 60_000);

  it('a hatchling Worker is in danger there, and yet off it alive more often than not', () => {
    const small = onSheet([{ kind: 'worker', stage: 'hatchling', plays: 'crosses' }], 40, HERS);
    expect(off(small)).toBeGreaterThan(80);
    expect(dead(small)).toBeLessThanOrEqual(10);
    // One bite of hers and her venom are a little less than all a hatchling Worker has.
    for (const { bites, by, left: [left] } of small) if (bites === 1 && by === 'off') expect(left).toBeGreaterThan(0);
  }, 60_000);

  it('a Flyer who flew into the threads over it and came down gets off again, on foot or by keeping still', () => {
    const walks = onSheet([grown('flyer', 'lands')], 20, HERS), waits = onSheet([grown('flyer', 'waits')], 20, HERS);
    expect(off([...walks, ...waits])).toBeGreaterThanOrEqual(90);
    expect(dead([...walks, ...waits])).toBe(0);
  }, 60_000);

  it('whoever comes for her and stays on her sheet hardly ever gets her: she keeps to her funnel', () => {
    const three = onSheet(Array.from({ length: 3 }, () => grown('worker', 'fights')), 10, { ...HERS, most: 240 });
    expect(share(three, (r) => r.by === 'kept' || r.by === 'won')).toBeGreaterThanOrEqual(70);
    expect(share(three, (r) => r.by === 'won')).toBeLessThan(40);
  }, 60_000);

  it('she is worked out from the workbook’s spiders: all of their 1500 health and of their attack of 155, in the game’s numbers', () => {
    const { stats, xp, speed, lengthMm } = CREATURES['grass-spider'];
    expect(stats.health?.base).toBeCloseTo(1500 * 0.55, -1);
    expect(stats.bite?.base).toBeCloseTo(155 * 0.12, 1);
    expect([xp, speed, lengthMm]).toEqual([490, 39, 14]);
  });
});
