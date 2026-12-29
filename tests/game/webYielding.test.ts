/** How a web gives while somebody is in it: a few rounds in every frame, and it comes to the same as all at once. */
import { describe, expect, it } from 'vitest';
import { v3, type Vec3 } from '../../src/game/vec';
import { knotAt, PATTERNS, sortOf, threadsIn, type Pattern, type Web } from '../../src/game/webs/contract';
import { planWeb } from '../../src/game/webs/plan';
import { given } from '../../src/game/webs/tight';
import { Yielding, type Hold } from '../../src/game/webs/Yielding';
import { siteFor } from './websSites';

const made = new Map<Pattern, Web>(), none = (): boolean => false;
const webOf = (pattern: Pattern): Web => {
  const web = made.get(pattern) ?? planWeb(siteFor(pattern, 4), 4)!;
  made.set(pattern, web);
  return web;
};
const farthest = (a: Float32Array, b: Float32Array): number => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
const spot = (web: Web, thread: number, along: number): Vec3 => {
  const a = knotAt(web, web.from[thread]), b = knotAt(web, web.to[thread]);
  return v3(a.x + (b.x - a.x) * along - web.at.x, a.y + (b.y - a.y) * along - web.at.y, a.z + (b.z - a.z) * along - web.at.z);
};
const settle = (y: Yielding, rounds = 8): number => {
  let frames = 0;
  while (!y.isStill && frames < 600) {
    y.goes(rounds);
    frames += 1;
  }
  return frames;
};
/** The longest threads of a sort, for somebody to hold. */
const longest = (web: Web, sort: string): number => {
  const long = (i: number): number => { const a = knotAt(web, web.from[i]), b = knotAt(web, web.to[i]); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); };
  return Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => sortOf(web, i) === sort).reduce((m, i) => (long(i) > long(m) ? i : m));
};

describe('a web gives while somebody is in it', () => {
  it('stays as it is as long as nobody touches it', () => {
    for (const pattern of PATTERNS) {
      const web = webOf(pattern), y = new Yielding(web);
      expect(y.isStill).toBe(true);
      y.sets(none, []);
      y.goes(20);
      expect([y.isStill, farthest(y.knots, web.knots)]).toEqual([true, 0]);
    }
  });

  it.each(PATTERNS)('a %s comes to the same as when it is worked out at once, whatever is torn', (pattern) => {
    const web = webOf(pattern), isTorn = (i: number): boolean => i % 17 === 3, y = new Yielding(web), all = given(web, { torn: isTorn });
    y.sets(isTorn, []);
    settle(y);
    // But for the crumbs that hang on nothing any more: here they are where they were built, there they were left.
    const held = new Set<number>();
    web.held.forEach((h, k) => { if (h >= 0 || web.stays[k] > 0) held.add(k); });
    for (let more = true; more;) {
      more = false;
      for (let i = 0; i < threadsIn(web); i += 1) if (!isTorn(i) && held.has(web.from[i]) !== held.has(web.to[i])) {
        held.add(web.from[i]).add(web.to[i]);
        more = true;
      }
    }
    for (const k of held) for (let c = 0; c < 3; c += 1) expect(Math.abs(y.knots[k * 3 + c] - all[k * 3 + c])).toBeLessThan(0.03);
  });

  it('it goes where she is, the more the nearer, and back again when she lets go', () => {
    const web = webOf('wheel'), i = longest(web, 'spiral'), at = spot(web, i, 0.5), y = new Yielding(web), hold = (down: number): Hold[] => [{ thread: i, along: 0.5, at: v3(at.x, at.y - down, at.z), loose: false }];
    y.sets(none, hold(1.5));
    settle(y);
    const drop = (k: number): number => web.knots[k * 3 + 1] - y.knots[k * 3 + 1], [a, b] = [web.from[i], web.to[i]];
    expect(Math.min(drop(a), drop(b))).toBeGreaterThan(0.02);
    expect(Math.max(...Array.from(web.give, (_, k) => drop(k)))).toBeCloseTo(Math.max(drop(a), drop(b)), 5);
    // Twice as low, twice as far, from where it is just now and not from the beginning.
    const was = drop(a);
    y.sets(none, hold(3));
    settle(y);
    expect(drop(a)).toBeCloseTo(2 * was, 2);
    y.sets(none, []);
    const frames = settle(y);
    expect(farthest(y.knots, web.knots)).toBeLessThan(0.01);
    // It springs back in a moment, and not by and by.
    expect(frames).toBeLessThan(60);
  });

  it('goes smoothly: in no frame does a knot jump farther than she has gone', () => {
    const web = webOf('tangle'), i = longest(web, 'foot'), at = spot(web, i, 0.95), y = new Yielding(web);
    let was = Float32Array.from(y.knots), worst = 0;
    // A foot has come loose and pulls her up, three cm in a third of a second.
    for (let f = 0; f < 60; f += 1) {
      y.sets(none, [{ thread: i, along: 0.95, at: v3(at.x, at.y + Math.min(3, f * 0.15), at.z), loose: true }]);
      y.goes(8);
      if (f > 0) worst = Math.max(worst, farthest(y.knots, was));
      was = Float32Array.from(y.knots);
    }
    expect(worst).toBeLessThan(0.16);
  });

  it('what is held stays held: nothing it is fastened to moves', () => {
    for (const pattern of PATTERNS) {
      const web = webOf(pattern), y = new Yielding(web);
      y.sets((i) => i % 5 === 0, []);
      settle(y);
      web.held.forEach((h, k) => { if (h >= 0) for (let c = 0; c < 3; c += 1) expect(y.knots[k * 3 + c]).toBe(web.knots[k * 3 + c]); });
    }
  });
});
