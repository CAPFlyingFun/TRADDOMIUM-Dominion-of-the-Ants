/** What comes of getting caught in a black widow's web, played out (`balance/studies/webs-arena.ts`): what was asked for, held to with fewer plays than the study has (`balance/studies/webs.ts`). */
import { describe, expect, it } from 'vitest';
import { caught, Caught, type Result, type Role } from '../../balance/studies/webs-arena';
import { HUNTERS } from '../../src/game/hunters/acts';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import { CREATURES } from '../../src/game/wild/species';

const share = (all: readonly Result[], is: (r: Result) => boolean): number => Math.round((100 * all.filter(is).length) / all.length);
const clean = (all: readonly Result[]): number => share(all, (r) => r.by === 'out' && r.silk === Infinity), dead = (all: readonly Result[]): number => share(all, (r) => r.by === 'dead');
const grown = (plays: Role['plays']): Role => ({ kind: 'worker', plays });

describe('caught in a black widow’s web', () => {
  it('a grown Worker who keeps her nerve mostly gets out before the spider is there, one who struggles half the time, and one who hammers away not at all', () => {
    const calm = caught([grown('calm')], 40), holds = caught([grown('struggles')], 40), wild = caught([grown('wild')], 24);
    expect(clean(calm)).toBeGreaterThanOrEqual(65);
    expect(dead(calm)).toBeLessThanOrEqual(8);
    expect(clean(holds)).toBeGreaterThanOrEqual(32);
    expect(clean(holds)).toBeLessThanOrEqual(65);
    expect(dead(holds)).toBeGreaterThanOrEqual(5);
    expect(dead(holds)).toBeLessThanOrEqual(35);
    expect(clean(wild)).toBeLessThanOrEqual(15);
    expect(dead(wild)).toBeGreaterThan(dead(holds));
  }, 60_000);

  it('a hungry spider gets at everybody who throws herself about there: nobody hangs on before her for good', () => {
    // Up to a minute and a half each. One of them (48) swings into another thread just as she lunges, and she has to find a new way to her.
    for (const n of [48, ...Array.from({ length: 24 }, (_, i) => i)]) {
      const r = new Caught([grown('wild')], n, { hunger: 0.9 }).play();
      if (r.by !== 'free') expect([r.by, r.bite < 25], `${n}`).toEqual(['dead', true]);
    }
  }, 60_000);

  it('a hatchling is in real danger, and with three guardians hardly', () => {
    const she: Role = { kind: 'worker', stage: 'hatchling', plays: 'struggles' }, others = [0, 1, 2].map((i): Role => ({ kind: i === 0 ? 'soldier' : 'worker', plays: 'helps', guard: true, beside: true }));
    expect(dead(caught([she], 30))).toBeGreaterThanOrEqual(50);
    expect(dead(caught([she, ...others], 30))).toBeLessThanOrEqual(12);
  }, 60_000);

  it('one grown Worker who comes for the spider loses, two win, and to three she doesn’t come out', () => {
    const [one, two, three] = [1, 2, 3].map((n) => caught(Array.from({ length: n }, (): Role => ({ kind: 'worker', plays: 'fights' })), 16, { hunger: 0.7, most: 180 }));
    expect(dead(one)).toBeGreaterThanOrEqual(90);
    expect(share(two, (r) => r.by === 'won')).toBeGreaterThanOrEqual(85);
    expect(share(three, (r) => r.by === 'won' || r.by === 'kept')).toBeGreaterThanOrEqual(90);
    expect(dead(three)).toBe(0);
  }, 60_000);
});

describe('her numbers', () => {
  it('are the workbook’s: 0.9 of a spider’s health and bite, on the game’s own scale', () => {
    // v0.4: a spider has 1500 health and an attack of 155, and a black widow 0.9 times both. The game takes 0.55 of the one and 0.12 of the other.
    const { stats, xp } = CREATURES['black-widow'];
    expect(stats.health?.base).toBeCloseTo(1500 * 0.9 * 0.55, -1);
    expect(stats.bite?.base).toBeCloseTo(155 * 0.9 * 0.12, 1);
    // As with the other two, by the bites it takes to bring her down.
    expect(xp).toBe(440);
  });

  it('give her the strongest venom of all spiders there are', () => {
    const dose = (species: keyof typeof MINDS): number => Object.values(MINDS[species].attacks).reduce((all, { effects }) => Math.max(all, ...effects.filter(({ id }) => id === 'venom').map(({ strong, lasts }) => strong * lasts * (CREATURES[species].stats.bite?.base ?? 0))), 0);
    expect(dose('black-widow')).toBeGreaterThan(0);
    for (const species of Object.keys(MINDS) as (keyof typeof MINDS)[]) if (species !== 'black-widow') expect(dose(species), species).toBeLessThan(dose('black-widow'));
    expect(Object.keys(HUNTERS['black-widow'].acts)).toContain('combs');
  });
});
