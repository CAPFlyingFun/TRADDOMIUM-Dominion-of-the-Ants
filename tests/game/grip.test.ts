/** Holding on to an animal: how long her jaws hold, what it costs her, and how many can be on one at a time. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { costOf, drainOf, Grip, holdsFor, strain } from '../../src/game/fight/grip';
import { APART, Holds } from '../../src/game/fight/Holds';
import { HELP } from '../../src/game/fight/prey';
import type { Quarry, Seat, Touch } from '../../src/game/fight/quarry';
import { DEFAULT_SETTINGS, GRIP } from '../../src/game/settings';
import { dot, length, set, v3 } from '../../src/game/vec';

const S = DEFAULT_SETTINGS, worker = { kind: 'worker', growth: 1 } as const, WILD = { wild: 1, size: 1 }, CALM = { wild: 0, size: 1 };
const lasts = (who: Parameters<typeof holdsFor>[0], what = WILD, stamina = 1, settings = S): number => {
  const grip = new Grip();
  for (let t = 0; t < 120; t += 1 / 30) {
    grip.step(who, stamina, what, settings, 1 / 30);
    if (grip.left <= 0) return t;
  }
  return Infinity;
};

describe('how long her jaws hold', () => {
  it('goes by how strong and how grown she is, by her stamina, and by how big the animal is and how wild', () => {
    expect(lasts(worker)).toBeCloseTo(GRIP.lasts, 0);
    expect(lasts({ kind: 'soldier', growth: 1 })).toBeGreaterThan(lasts(worker));
    expect(lasts({ kind: 'worker', growth: 0 })).toBeLessThan(lasts(worker));
    expect(lasts(worker, WILD, 0)).toBeCloseTo(GRIP.lasts * GRIP.tired, 0);
    expect(lasts(worker, { ...WILD, size: 1.6 })).toBeLessThan(lasts(worker));
    expect(lasts(worker, { ...WILD, wild: 0.6 })).toBeGreaterThan(lasts(worker) * 1.5);
    // The world's own number for it.
    expect(lasts(worker, WILD, 1, { ...S, gripStrength: 2 })).toBeCloseTo(2 * lasts(worker), 0);
  });

  it('is for good while the animal is calm, and what has slipped comes back then', () => {
    expect(lasts(worker, { wild: GRIP.calm, size: 1 })).toBe(Infinity);
    const grip = new Grip();
    for (let i = 0; i < 60; i += 1) grip.step(worker, 1, WILD, S, 1 / 30);
    const slipped = grip.left;
    expect(slipped).toBeLessThan(0.85);
    for (let i = 0; i < GRIP.back * 30 + 2; i += 1) grip.step(worker, 1, CALM, S, 1 / 30);
    expect(grip.left).toBe(1);
  });

  it('takes 2 % of all her stamina a second, calm or wild, and none comes back before she lets go', () => {
    expect(drainOf(S)).toBeCloseTo(0.02, 9);
    const her = newBody('worker', world(0, 0), 0);
    for (let i = 0; i < 300; i += 1) strain(her, S, 1 / 30);
    expect(her.stamina).toBeCloseTo(0.8, 6);
    for (let i = 0; i < 40 * 30 + 2; i += 1) strain(her, S, 1 / 30);
    expect([her.stamina, her.spent]).toEqual([0, true]);
    // The world's own number for it.
    expect(drainOf({ ...S, gripStamina: 0.5 })).toBeCloseTo(0.01, 9);
  });

  it('takes a nestmate’s stamina only while it throws itself about', () => {
    expect([costOf(0, S), costOf(GRIP.calm, S)]).toEqual([0, 0]);
    expect(costOf(1, S)).toBeCloseTo(HELP.tires);
    expect(costOf(1, { ...S, gripStamina: 0 })).toBe(0);
    expect(costOf(1, { ...S, gripStamina: 2 })).toBeCloseTo(2 * HELP.tires);
  });
});

/** Not a worm at all: a stick with twenty places on it, a centimetre apart, that can be moved and rolled. */
class Stick implements Quarry {
  up = 5;
  turned = 0;
  there = true;
  touch(at: { wx: number; wz: number }, height: number, most: number): Touch | null {
    let best: Touch | null = null;
    for (let place = 0; place < 20; place += 1) {
      const gap = Math.hypot(at.wx - place, height - this.up, at.wz) - 0.5;
      if (gap < (best?.gap ?? most)) best = { id: 'stick', place, gap };
    }
    return best;
  }
  placesOf(): number {
    return this.there ? 20 : 0;
  }
  seatOf(_id: string, place: number, out: Seat): boolean {
    if (!this.there) return false;
    const s = Math.sin(this.turned), c = Math.cos(this.turned);
    set(out.at, place, this.up, 0);
    out.r = 0.5;
    set(out.z, 1, 0, 0);
    set(out.y, 0, c, s);
    set(out.x, 0, -s, c);
    return true;
  }
}
const on = (place: number): AntBody => Object.assign(newBody('worker', world(place, 0), 5.5), { growth: 1 });
const step = (holds: Holds, who: string, body: AntBody): boolean => {
  let is = true;
  for (let i = 0; i < 40; i += 1) is = holds.carry(who, body, 1 / 30);
  return is;
};

describe('whoever holds on', () => {
  it('goes where it goes, on its skin and never under it, and any animal will do', () => {
    const stick = new Stick(), holds = new Holds(stick), her = on(7);
    expect(holds.take('a1', 'stick', 7, her)).not.toBeNull();
    stick.up = 9;
    stick.turned = 0.8;
    expect(step(holds, 'a1', her)).toBe(true);
    expect(Math.hypot(her.height - 9, her.at.wz)).toBeCloseTo(0.51, 1);
    expect(her.at.wx).toBeCloseTo(7, 3);
    expect(length(her.forward)).toBeCloseTo(1, 5);
    expect(dot(her.forward, her.up)).toBeCloseTo(0, 5);
    // Rolled right over, she is at its side and not in the ground.
    stick.turned = Math.PI;
    step(holds, 'a1', her);
    expect(her.up.y).toBeGreaterThan(0);
    stick.there = false;
    expect(holds.carry('a1', her, 1 / 30)).toBe(false);
  });

  it('has a place of her own: as many as there is room for, no two at one', () => {
    const stick = new Stick(), holds = new Holds(stick), names = ['a1', 'c:n:0:1', 'c:n:0:2', 'c:n:0:3'];
    names.forEach((who, i) => {
      const place = 2 + i * APART;
      expect(holds.isFree({ id: 'stick', place }, who)).toBe(true);
      holds.take(who, 'stick', place, on(place));
      expect(holds.isFree({ id: 'stick', place: place + 1 }, 'another')).toBe(false);
      expect(holds.isFree({ id: 'stick', place: place + 1 }, who)).toBe(true);
    });
    expect(new Set(names.map((who) => holds.at(who)!.place)).size).toBe(names.length);
    // One lets go: the others hold on, and hers is free.
    holds.letGo(names[1]);
    expect(names.map((who) => holds.at(who) !== undefined)).toEqual([true, false, true, true]);
    expect(holds.isFree({ id: 'stick', place: 2 + APART }, 'another')).toBe(true);
    holds.clear('a1');
    expect(names.map((who) => holds.at(who) !== undefined)).toEqual([true, false, false, false]);
  });

  it('takes the free place nearest to one that is taken, if her jaws get there', () => {
    const stick = new Stick(), holds = new Holds(stick), at = (place: number, x = place) => holds.freeBy({ id: 'stick', place, gap: 0 }, 'a2', v3(x, 5.5, 0), 5);
    expect(at(7)).toBe(7);
    holds.take('a1', 'stick', 8, on(8));
    expect(at(7)).toBe(4);
    expect(at(9)).toBe(12);
    expect(holds.freeBy({ id: 'stick', place: 7, gap: 0 }, 'a2', v3(7, 5.5, 0), 1)).toBeNull();
    // Its very ends are none.
    expect(at(0)).toBe(1);
  });
});

describe('whoever only stands on it', () => {
  it('is taken along, walks about as she likes, and is left behind when it is gone from under her', () => {
    const stick = new Stick(), holds = new Holds(stick), her = on(7);
    holds.stand('a1', her);
    expect(holds.under('a1')).toBe('stick');
    stick.up = 5.4;
    holds.ride('a1', her, 1 / 30);
    expect(her.height).toBeCloseTo(5.9, 5);
    // A step of her own.
    her.at = world(8.1, 0);
    holds.stand('a1', her);
    stick.up = 5.6;
    holds.ride('a1', her, 1 / 30);
    expect([her.at.wx, her.height]).toEqual([expect.closeTo(8.1, 5), expect.closeTo(6.1, 5)]);
    // It leaps away: she isn't dragged through the air.
    holds.stand('a1', her);
    stick.up = 30;
    holds.ride('a1', her, 1 / 30);
    expect(her.height).toBeCloseTo(6.1, 5);
    // And off it she stands on nothing.
    holds.stand('a1', her);
    expect(holds.under('a1')).toBeNull();
  });
});
