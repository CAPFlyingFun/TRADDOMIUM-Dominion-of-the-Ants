/** Hunger, thirst, mending, growing and dying, as sums. */
import { describe, expect, it } from 'vitest';
import { STAGES } from '../../src/game/life/growth';
import { grownLife, HIGHEST_LEVEL, learn, newLife, xpFor, type Life } from '../../src/game/life/life';
import { die, ENOUGH, firstTime, isDead, isWellFed, live, wake, xpOfStage } from '../../src/game/life/needs';
import { mostOf, numberOf, quicker } from '../../src/game/life/stats';

const STEP = 0.05;
/** Minutes until something is so, in steps as the host takes them. */
function minutesUntil(life: Life, so: () => boolean, each: () => void = () => {}): number {
  let t = 0;
  for (; !so() && t < 4 * 3600; t += STEP) {
    live(life, STEP);
    each();
  }
  return t / 60;
}

describe('hunger and thirst', () => {
  it('a full stomach lasts a grown worker an hour, a soldier and a flyer forty minutes, and longer once she has put points in it', () => {
    for (const [kind, lasts] of [['worker', 60], ['soldier', 40], ['flyer', 40]] as const) {
      for (const bar of ['food', 'water'] as const) {
        const her = grownLife('a1', kind);
        expect(minutesUntil(her, () => her[bar] === 0)).toBeCloseTo(lasts, 1);
      }
    }
    const trained = Object.assign(grownLife('a1', 'worker'), { level: 50, points: { food: 40 } });
    expect(minutesUntil(trained, () => trained.food === 0, () => { trained.water = 1; })).toBeCloseTo((60 * mostOf(trained, 'food')) / 500, 1);
  });

  it('a hatchling is hungry again sooner', () => {
    const her = newLife('a1', 'worker'), lasts = minutesUntil(her, () => her.food === 0, () => { her.growth = 0; });
    expect(lasts).toBeCloseTo(25, 1);
  });

  it('with either one empty full health lasts eight minutes, and with both no less', () => {
    for (const empty of [{ food: 0 }, { water: 0 }, { food: 0, water: 0 }]) {
      const her = Object.assign(grownLife('a1', 'worker'), empty);
      expect(minutesUntil(her, () => isDead(her))).toBeCloseTo(500 / 60, 1);
    }
  });

  it('she mends slowly, a little quicker lying down and asleep, and only with more than a third of both', () => {
    const her = Object.assign(grownLife('a1', 'worker'), { health: 0.1 });
    const mends = (food: number, water: number, repose: 'up' | 'rest' | 'sleep' = 'up'): number => {
      const was = Object.assign(her, { food, water }).health;
      live(her, 1, 1, repose);
      return her.health - was;
    };
    expect(mends(1, 1) * 550).toBeCloseTo(1.55, 6);
    expect(mends(1, 1, 'rest') * 550).toBeCloseTo(1.55 * 1.15, 6);
    expect(mends(1, 1, 'sleep') * 550).toBeCloseTo(1.55 * 1.5, 6);
    expect([mends(ENOUGH - 0.01, 1), mends(1, ENOUGH - 0.01)]).toEqual([0, 0]);
    expect(isWellFed({ food: 0.34, water: 0.34 })).toBe(true);
  });

  it('nothing goes past its ends, and a bad number changes nothing', () => {
    const her = newLife('a1', 'worker');
    for (const bad of [NaN, -5, 0]) live(her, bad);
    expect(her).toEqual(newLife('a1', 'worker'));
    live(her, 1e9);
    expect([her.food, her.water, her.health, her.growth]).toEqual([0, 0, 0, 0]);
  });
});

describe('her numbers', () => {
  it('are those of the animal in Path of Titans that lives as she does, at the beginning of every stage', () => {
    const at = (kind: 'worker' | 'soldier' | 'flyer', bar: 'health' | 'food' | 'water'): number[] => STAGES.map((s) => mostOf({ caste: kind, speciesId: 'solenopsis-invicta', growth: s.from, points: {} }, bar));
    expect(at('worker', 'health')).toEqual([150, 230, 290, 375, 550]);
    expect(at('soldier', 'health')).toEqual([150, 290, 450, 650, 725]);
    expect(at('flyer', 'health')).toEqual([100, 200, 300, 400, 500]);
    expect([at('worker', 'food'), at('soldier', 'water'), at('flyer', 'food')]).toEqual([[50, 200, 300, 400, 500], [50, 200, 300, 400, 600], [50, 100, 150, 200, 250]]);
    expect((['up', 'rest', 'sleep'] as const).map((r) => quicker(r, 'recovers'))).toEqual([1, 3, 5]);
  });

  it('go up with her without a jump, but for her health, which jumps with each stage and not between two, and she keeps her share of it', () => {
    const her = Object.assign(newLife('a1', 'worker'), { health: 0.5 }), jumps: number[] = [];
    for (let g = 1; g <= 1000; g += 1) {
      const was = mostOf(her, 'food'), healthy = mostOf(her, 'health');
      her.growth = g / 1000;
      expect(mostOf(her, 'food')).toBeGreaterThan(was);
      expect(mostOf(her, 'food') - was).toBeLessThan(0.8);
      if (mostOf(her, 'health') !== healthy) jumps.push(her.growth, mostOf(her, 'health'));
    }
    expect(jumps).toEqual([0.25, 230, 0.5, 290, 0.75, 375, 1, 550]);
    expect(her.health).toBe(0.5);
    expect(numberOf('worker', 'health', 0.24)).toBe(150);
  });
});

describe('growing', () => {
  it('takes a hatchling sixty to ninety minutes when she is looked after, and never goes by a jump', () => {
    const her = newLife('a1', 'worker');
    let was = 0, most = 0;
    const minutes = minutesUntil(her, () => her.growth === 1, () => {
      if (her.food < 0.5) her.food = 1;
      if (her.water < 0.5) her.water = 1;
      expect(her.growth).toBeGreaterThanOrEqual(was);
      most = Math.max(most, her.growth - was);
      was = her.growth;
    });
    expect(minutes).toBeGreaterThan(60);
    expect(minutes).toBeLessThan(90);
    expect(most).toBeLessThan(1e-4);
  });

  it('stops while she goes short, and what she has grown she keeps', () => {
    const her = Object.assign(newLife('a1', 'worker'), { growth: 0.4, food: 0.3 });
    live(her, 60);
    expect(her.growth).toBe(0.4);
    Object.assign(her, { food: 1, water: 1 });
    live(her, 60, 20);
    expect(her.growth).toBeCloseTo(0.4 + 20 / 75, 6);
  });
});

describe('dying', () => {
  it('costs exactly a tenth of the way to the next level, and never a level or anything she has grown, at every stage', () => {
    for (const { from } of STAGES) {
      for (const [level, xp] of [[1, 0], [1, 37], [4, 123], [9, xpFor(9) - 1], [HIGHEST_LEVEL, 0]]) {
        const her = Object.assign(newLife('a1', 'soldier'), { growth: from, level, xp, health: 0 });
        die(her);
        expect(her).toMatchObject({ growth: from, level, health: 0 });
        expect(her.xp).toBeCloseTo(xp * 0.9, 9);
        wake(her);
        expect(her).toMatchObject({ growth: from, level, health: 1, food: 0.5, water: 0.5 });
      }
    }
  });
});

describe('learning', () => {
  it('comes from first times, each of them once', () => {
    const her = newLife('a1', 'worker');
    expect(firstTime(her, 'eat:nectar', 35)).toBe(0);
    expect(firstTime(her, 'eat:nectar', 35)).toBeNull();
    expect(her).toMatchObject({ xp: 35, firsts: ['eat:nectar'] });
    expect(firstTime(her, 'eat:sap', 70)).toBe(1);
    expect(her).toMatchObject({ level: 2, xp: 5 });
  });

  it('every stage teaches her more than the one before, and hatching nothing', () => {
    const all = STAGES.map((s) => xpOfStage(s.from));
    expect(all[0]).toBe(0);
    for (let i = 1; i < all.length; i += 1) expect(all[i]).toBeGreaterThan(all[i - 1]);
    const her = newLife('a1', 'worker');
    learn(her, all.reduce((a, b) => a + b));
    expect(her.level).toBeGreaterThanOrEqual(3);
  });
});
