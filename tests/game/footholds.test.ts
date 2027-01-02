/** Six feet on an animal that goes, turns and leaps (`control/Footholds.ts`; Joshua, 2026-12-31: “Keep feet planted or adjust them naturally as the carrier moves”). */
import { describe, expect, it } from 'vitest';
import { COMPANIONS } from '../../src/game/companions/contract';
import { Footholds, type Stance } from '../../src/game/control/Footholds';
import { newAboard, Passenger } from '../../src/game/control/Passenger';
import { HUNTER_KEYS } from '../../src/game/hunters/acts';
import { leaps } from '../../src/game/control/ride';
import { seatsOn } from '../../src/game/hunters/climbs';
import type { BodyKey } from '../../src/game/hunters/contract';
import { intoFrame, partsOf, skinGap } from '../../src/game/hunters/perches';
import { v3 } from '../../src/game/vec';
import { DT, Goer, starts, WORKER } from './climbRig';

/** A Worker's legs as her model has them (`AntView.stance`), her left ones, and the same on her right. */
export const LEGS: readonly Stance[] = ([[0.397, -0.026, 0.04, [0.069, 0.202, -0.012], 0.553, 0], [0.178, 0.359, 0.035, [0.064, 0.211, 0.093], 0.487, 1], [0.33, -0.515, 0.035, [0.064, 0.187, -0.112], 0.738, 1]] as const)
  .flatMap(([x, z, ankle, [rx, ry, rz], reach, set]) => [1, -1].map((s): Stance => ({ x: x * s, z, ankle, root: [rx * s, ry, rz], reach, set: (s === 1 ? set : 1 - set) as 0 | 1 })));

const fastest = (key: BodyKey): number => (COMPANIONS.paces[key] as readonly number[])[1];
/** It walks, turns, stands, and every 7 s it leaps, if it can. */
function wild(goer: Goer, key: BodyKey, t: number): void {
  const leap = leaps(key) && t % 7 < 0.5;
  goer.step(leap ? 20 : t % 3 < 2 ? fastest(key) * 0.7 : 0, Math.sin(t * 2) * 2, leap ? 'leaps' : undefined, leap ? 4 * Math.sin((t % 7) * 2 * Math.PI) : 0);
}

/** What is seen of her feet in so many frames. Another leg of the animal may come through the one she is on: `deep` is how much of the time a foot of hers is more than 0.03 cm in one, and `longest` for how long at most, s. */
function watch() {
  const was = new Map<number, string>(), runs = [0, 0, 0, 0, 0, 0], p = v3(), n = v3(), seen = { off: 0, all: 0, deep: 0, longest: 0, least: 6, slid: 0, without: 0 };
  return { seen, looks(f: Footholds, goer: Goer): void {
    let holds = 0;
    f.feet.forEach((foot, i) => {
      if (foot.on === null) seen.without += 1;
      if (!foot.holds) return void was.delete(i);
      holds += 1;
      seen.all += 1;
      const gap = skinGap(goer.moves, intoFrame(goer.moves, foot.at, p), n) * goer.moves.frame.size, on = JSON.stringify(foot.on);
      seen.off = Math.max(seen.off, gap);
      runs[i] = gap < -0.03 ? runs[i] + DT : 0;
      if (gap < -0.03) seen.deep += 1;
      seen.longest = Math.max(seen.longest, runs[i]);
      if (was.has(i) && was.get(i) !== on) seen.slid += 1;
      was.set(i, on);
    });
    seen.least = Math.min(seen.least, holds);
  } };
}

describe('her six feet on an animal', () => {
  it.each(HUNTER_KEYS)('stay within 0.03 cm of the skin of a %s for a minute of walking, turning and leaping, and at least three of them hold', (key) => {
    const goer = new Goer(key), from = starts(key)[0], [to] = seatsOn(key, WORKER, 1), rider = new Passenger({ from, to, since: 0 }), is = newAboard(), feet = new Footholds(LEGS), { seen, looks } = watch();
    for (let t = 0; t < 60; t += DT) {
      wild(goer, key, t);
      rider.step(goer.moves, WORKER, t * 1000, DT, is);
      feet.step(goer.moves, { at: is.at, up: is.up, forward: is.forward, low: is.isThere ? 0.1 : 0 }, WORKER, is.speed, DT);
      looks(feet, goer);
    }
    expect(seen.off).toBeLessThan(0.03);
    expect(seen.deep / seen.all).toBeLessThan(0.01);
    expect(seen.longest).toBeLessThan(0.1);
    expect(seen.least).toBeGreaterThanOrEqual(3);
    expect(seen.slid).toBe(0);
    expect(seen.without).toBe(0);
  }, 30_000);

  it.each(HUNTER_KEYS)('and all the way up a %s from every leg, and from the mandibles', (key) => {
    const { seen, looks } = watch();
    for (const from of starts(key)) {
      const goer = new Goer(key), [to] = seatsOn(key, WORKER, 1), rider = new Passenger({ from, to, since: 0 }), is = newAboard(), feet = new Footholds(LEGS);
      for (let t = 0; t < 40 && !is.isThere; t += DT) {
        wild(goer, key, t);
        rider.step(goer.moves, WORKER, t * 1000, DT, is);
        feet.step(goer.moves, { at: is.at, up: is.up, forward: is.forward, low: 0 }, WORKER, is.speed, DT);
        looks(feet, goer);
      }
    }
    expect(seen.off).toBeLessThan(0.03);
    expect(seen.deep / seen.all).toBeLessThan(0.01);
    expect(seen.longest).toBeLessThan(0.1);
    expect(seen.least).toBeGreaterThanOrEqual(3);
  }, 30_000);

  it('come to rest when she lies still on one that stands', () => {
    const goer = new Goer('stag-beetle'), [to] = seatsOn('stag-beetle', WORKER, 1), rider = new Passenger({ from: to, to, since: 0 }), is = newAboard(), feet = new Footholds(LEGS);
    let late = 0;
    for (let t = 0; t < 10; t += DT) {
      goer.step(0, 0);
      rider.step(goer.moves, WORKER, t * 1000, DT, is);
      const changes = feet.step(goer.moves, { at: is.at, up: is.up, forward: is.forward, low: 0.1 }, WORKER, is.speed, DT);
      if (t > 5) late += changes;
    }
    expect(late).toBe(0);
  });

  it('don’t stand in one another: six ants on one stag beetle', () => {
    const goer = new Goer('stag-beetle'), seats = seatsOn('stag-beetle', WORKER, 1).slice(0, 6), all = seats.map(() => new Footholds(LEGS)), riders = seats.map((to) => new Passenger({ from: to, to, since: 0 })), is = newAboard();
    expect(seats).toHaveLength(6);
    let near = 0, pairs = 0;
    for (let t = 0; t < 20; t += DT) {
      wild(goer, 'stag-beetle', t);
      riders.forEach((rider, i) => {
        rider.step(goer.moves, WORKER, t * 1000, DT, is);
        all[i].step(goer.moves, { at: is.at, up: is.up, forward: is.forward, low: 0.1 }, WORKER, is.speed, DT, all);
      });
      all.forEach((a, i) => all.forEach((b, j) => {
        if (j > i) for (const p of a.feet) for (const q of b.feet) {
          if (!p.holds || !q.holds) continue;
          pairs += 1;
          if (Math.hypot(p.at.x - q.at.x, p.at.y - q.at.y, p.at.z - q.at.z) < 0.01) near += 1;
        }
      }));
    }
    expect(pairs).toBeGreaterThan(10_000);
    expect(near).toBe(0);
  }, 30_000);

  it('hold on to a mandible of a stag beetle as to a leg', () => {
    const key: BodyKey = 'stag-beetle', jaw = starts(key).find(({ part }) => part >= partsOf(key) - 6);
    expect(jaw).toBeDefined();
    const goer = new Goer(key), rider = new Passenger({ from: jaw!, to: jaw!, since: 0 }), is = newAboard(), feet = new Footholds(LEGS), { seen, looks } = watch();
    for (let t = 0; t < 10; t += DT) {
      wild(goer, key, t);
      rider.step(goer.moves, WORKER, t * 1000, DT, is);
      feet.step(goer.moves, { at: is.at, up: is.up, forward: is.forward, low: 0.1 }, WORKER, is.speed, DT);
      looks(feet, goer);
    }
    expect(seen.off).toBeLessThan(0.03);
    expect(seen.without).toBe(0);
    expect(new Set(feet.feet.map(({ on }) => on!.part)).size).toBeGreaterThan(0);
    expect(feet.feet.filter(({ on }) => on!.part >= partsOf(key) - 6).length).toBeGreaterThanOrEqual(3);
  });
});
