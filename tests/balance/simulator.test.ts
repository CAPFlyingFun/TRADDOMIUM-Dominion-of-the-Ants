import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { battle, RULES } from '../../balance/sim/battle';
import { many, wilson } from '../../balance/sim/many';
import { ANT_CASTES, FIRE_ANTS, IDS, inGame, speciesRow, STAGE_KEYS, WORKBOOK } from '../../balance/sim/master';
import { rngOf } from '../../balance/sim/rng';
import { liveSheet, liveWorm, workbookSheet } from '../../balance/sim/sheet';
import { MODIFIERS, SPECIES, SPECIES_IDS } from '../../src/game/ants/species';
import { biteOf } from '../../src/game/fight/prey';
import { startOf } from '../../src/game/life/growth';

const near = (a: number, b: number, off = 1e-3): void => expect(Math.abs(a - b)).toBeLessThan(off * Math.max(1, Math.abs(b)));

describe('the numbers a battle is made of', () => {
  it('names the four ants as the game does, and nothing the game has not got', () => {
    expect(FIRE_ANTS.map(inGame).sort()).toEqual([...SPECIES_IDS].sort());
    for (const id of FIRE_ANTS) expect(speciesRow(id).latin.toLowerCase().replace(' ', '-')).toBe(inGame(id));
    for (const to of Object.values(IDS.modifiers)) expect(MODIFIERS).toContain(to);
  });

  it('comes to what the workbook’s own Combat Lab comes to: a Red Worker and a Black Soldier', () => {
    const red = workbookSheet({ species: 'ant.fire.red', caste: 'worker' }), black = workbookSheet({ species: 'ant.fire.black', caste: 'soldier' });
    near(red.health, 1000); near(black.health, 1552.5); near(black.armor, 0.276); near(black.weight as number, 155.25); near(black.stamina, 115.5); near(red.attacks[1].hit, 105); near(black.speed, 12.96); near(black.taken.venom, 1.05); near((black.torpor as { most: number }).most, 1000);
    // Its Level Lab: a recruited Red Worker, wild level 100, 28 points in health with what it won, 5 earned since.
    near(workbookSheet({ species: 'ant.fire.red', caste: 'worker', rank: 'recruited', level: 100, points: { health: 28 }, earned: { health: 5 } }).health, 3483);
    near(workbookSheet({ species: 'ant.fire.red', caste: 'worker', rank: 'player', level: 50, points: { health: 10 } }).health, 1080);
    // Its KO Lab: stung again and again by that Red Worker she is dead after 93 s and 24 stings, at a twentieth of what would knock her out.
    const sting = { ...red.attacks[0], costs: 0, needs: 0 }, idle = { ...black, attacks: [], heals: 0 };
    const r = battle([{ sheet: { ...red, attacks: [sting] } }], [{ sheet: { ...idle, zones: { body: 1 } } }], rngOf(1), { hits: 1 });
    expect(r.by).toBe('death');
    expect(r.sides[0].attacks).toBeGreaterThanOrEqual(22);
    expect(r.sides[0].attacks).toBeLessThanOrEqual(25);
    expect(r.sides[1].torporMost).toBeLessThan(0.1);
  });

  it('takes the game’s numbers from the game', () => {
    for (const caste of ANT_CASTES) for (const stage of STAGE_KEYS) near(liveSheet({ species: 'ant.fire.red', caste, stage }).attacks[0].hit, biteOf({ kind: caste, growth: startOf(stage) }));
    expect(liveSheet({ species: 'ant.fire.black', caste: 'worker' }).health).toBe(550);
    // Neutral, the four are one and the same.
    const [first, ...others] = FIRE_ANTS.map((species) => ({ ...liveSheet({ species, caste: 'soldier' }), name: '', key: '' }));
    for (const other of others) expect(other).toEqual(first);
    expect(liveWorm().health).toBe(150);
  });

  it('has a number for everything, whatever is asked of it', () => {
    for (const species of FIRE_ANTS) for (const caste of ANT_CASTES) for (const stage of STAGE_KEYS) for (const staminaBy of ['max', 'base'] as const) {
      const s = workbookSheet({ species, caste, stage, staminaBy, level: 50, points: { stamina: 40 } });
      for (const v of [s.health, s.armor, s.weight, s.stamina, s.speed, s.heals, s.recovers, s.runs, ...s.attacks.flatMap((x) => [x.hit, x.costs, x.needs, x.cooldown, x.reach])]) expect(Number.isFinite(v)).toBe(true);
    }
    // By its group's stamina, more of her own buys more bites. By her own, as the workbook has it, it buys none.
    const bites = (staminaBy: 'max' | 'base', points: number): number => { const s = workbookSheet({ species: 'ant.fire.red', caste: 'worker', staminaBy, level: 100, points: { stamina: points } }); return s.stamina / s.attacks[1].costs; };
    near(bites('max', 90), bites('max', 0));
    expect(bites('base', 90)).toBeGreaterThan(bites('base', 0) * 1.5);
  });

  it('counts growth, caste, species and levels once each', () => {
    for (const species of FIRE_ANTS) for (const caste of ANT_CASTES) for (const stage of STAGE_KEYS) for (const s of [liveSheet({ species, caste, stage, modified: true }), workbookSheet({ species, caste, stage })]) expect(new Set(s.layers).size).toBe(s.layers.length);
    const { ant } = WORKBOOK.groups, row = speciesRow('ant.fire.black').times;
    near(workbookSheet({ species: 'ant.fire.black', caste: 'soldier', stage: 'juvenile' }).health, ant.stats.health * (row.health as number) * 1.35 * 0.4);
    near(liveSheet({ species: 'ant.fire.black', caste: 'soldier', stage: 'juvenile', modified: true }).health, 290 * 1.15);
  });
});

describe('a battle on paper', () => {
  const red = { sheet: workbookSheet({ species: 'ant.fire.red', caste: 'worker' }) };
  it('goes the same way for the same seed, and another for another', () => {
    const one = battle([red], [red], rngOf(7)), again = battle([red], [red], rngOf(7));
    expect(again).toEqual(one);
    expect(new Set(Array.from({ length: 20 }, (_, i) => battle([red], [red], rngOf(i)).seconds)).size).toBeGreaterThan(5);
    expect(many('a', [red], [red], {}, 50)).toEqual(many('a', [red], [red], {}, 50));
  });

  it('is fair: neither side is the better one to stand on', () => {
    const live = { sheet: liveSheet({ species: 'ant.fire.red', caste: 'worker' }) };
    for (const [name, one] of [['fair', red], ['fair, the game', live]] as const) {
      const { sides, draws } = many(name, [one], [one], {}, 4000);
      expect(Math.abs(sides[0].wins - sides[1].wins), name).toBeLessThan(4.5);
      expect(draws).toBeLessThan(5);
    }
  });

  it('lets one who comes late come just that much later', () => {
    const still = { sheet: { ...liveSheet({ species: 'ant.fire.red', caste: 'soldier' }), attacks: [] } }, falls = (late: number): number => many('late', [{ sheet: liveSheet({ species: 'ant.fire.red', caste: 'soldier' }), late }], [still], {}, 60).seconds.median;
    expect(Math.abs(falls(3) - falls(0) - 3)).toBeLessThan(0.6);
  });

  it('lets the slow one be caught and the one with wings get away', () => {
    const flyer = { sheet: workbookSheet({ species: 'ant.fire.red', caste: 'flyer' }), leaves: 0.4 }, aphid = { sheet: workbookSheet({ species: 'aphid.pea', rank: 'wild' }) };
    expect(many('aphid', [red], [aphid], {}, 100).sides[0].wins).toBeGreaterThan(95);
    expect(many('wings', [red], [flyer], {}, 100).by.flight).toBeGreaterThan(80);
  });

  it('puts to sleep, and wakes a player when her time is up', () => {
    const only = (id: 'ko_bite') => ({ sheet: workbookSheet({ species: 'ant.fire.red', caste: 'worker', uses: [id] }), spares: true }), still = { sheet: { ...workbookSheet({ species: 'ant.fire.red', caste: 'worker' }), attacks: [] } };
    const ends = many('ko', [only('ko_bite')], [still], {}, 100);
    expect(ends.by.knockout).toBeGreaterThan(90);
    const wakes = battle([only('ko_bite'), only('ko_bite')], [still], rngOf(3), { asleep: 'wakes', most: 120 });
    expect(wakes.sides[1].timesAsleep).toBeGreaterThan(0);
    expect(wakes.sides[1].secondsAsleep / wakes.sides[1].timesAsleep).toBeLessThanOrEqual(RULES.asleepMost + 0.2);
  });

  it('puts to sleep by what comes on slowly alone, when there is enough of it', () => {
    const spider = workbookSheet({ species: 'spider.wolf', rank: 'wild', uses: ['fang'] }), still = { ...spider, attacks: [], health: 1e6, stamina: 100 };
    expect(many('slow', [{ sheet: spider }], [{ sheet: still }], {}, 40).by.knockout).toBeGreaterThan(90);
  });

  it('counts who is at her, and not who happens to strike in the same moment', () => {
    const one = { sheet: liveSheet({ species: 'ant.fire.red', caste: 'worker' }) }, five = [one, one, one, one, one], falls = (rules: object): number => many('crowd', [one], five, rules, 60).seconds.median;
    const all = falls({}), less = falls({ crowdFrom: 3, crowdTimes: 0.5 }), first = falls({ crowdFrom: 1, crowdTimes: 0 });
    expect(less).toBeGreaterThan(all * 1.15);
    // Only the first of them does anything: about as long as one to one, and she has their whole breath to outlast.
    expect(first).toBeGreaterThan(all * 3);
  });

  it('wakes whoever is hurt enough, when that is the rule', () => {
    const drugged = { sheet: workbookSheet({ species: 'ant.fire.red', caste: 'worker', uses: ['ko_bite'] }) }, still = { sheet: { ...workbookSheet({ species: 'ant.fire.red', caste: 'soldier' }), attacks: [] } };
    const sleeps = (wakesBy: number): number => many('wakes', [drugged, drugged, drugged], [still], { asleep: 'wakes', wakesBy, asleepMost: 60 }, 60).sides[1].secondsAsleep;
    expect(sleeps(1)).toBeGreaterThan(5);
    expect(sleeps(0.02)).toBeLessThan(sleeps(1) * 0.7);
  });

  it('never makes health out of nothing, and says how sure it is', () => {
    const r = many('sum', [red, red], [{ sheet: workbookSheet({ species: 'spider.wolf', rank: 'wild' }) }], {}, 200);
    for (const s of r.sides) { expect(s.health).toBeGreaterThanOrEqual(0); expect(s.health).toBeLessThanOrEqual(1); expect(s.stamina).toBeLessThanOrEqual(1); }
    near(Object.values(r.by).reduce((a, b) => a + b, 0), 100, 0.01);
    const [lo, hi] = wilson(500, 1000);
    near(lo, 0.469, 0.01); near(hi, 0.531, 0.01);
  });
});

describe('the game', () => {
  it('knows nothing of any of this, and its species are as neutral as before', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|json)$/.test(f) ? [p] : []; });
    for (const f of [...files('src'), ...files('worker/src')]) expect(/from\s+['"][^'"]*\/balance\//.test(readFileSync(f, 'utf8')), f).toBe(false);
    for (const id of SPECIES_IDS) for (const m of MODIFIERS) expect(SPECIES[id].modifiers[m] ?? 1).toBe(1);
  });
});
