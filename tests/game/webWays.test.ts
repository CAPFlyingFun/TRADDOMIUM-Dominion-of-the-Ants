/** The ways in a web, and how its spider gets about on them (`webs/ways.ts`, `hunters/mind/Climb.ts`). */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../src/engine/world/random';
import { Climb } from '../../src/game/hunters/mind/Climb';
import { dot, v3, type Vec3 } from '../../src/game/vec';
import { PATTERNS, sortOf, threadsIn, type Pattern, type Sort, type Web } from '../../src/game/webs/contract';
import { planWeb } from '../../src/game/webs/plan';
import { waysOf, type On } from '../../src/game/webs/ways';
import { siteFor } from './websSites';

const made = new Map<string, Web>();
const webOf = (pattern: Pattern, seed = 1): Web => {
  const known = made.get(`${pattern} ${seed}`), web = known ?? planWeb(siteFor(pattern, seed), seed);
  if (web === null) throw new Error(`${pattern} ${seed}: none`);
  made.set(`${pattern} ${seed}`, web);
  return web;
};
const each = (web: Web, sort: Sort): number[] => Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => sortOf(web, i) === sort);
const place = (web: Web, k: number): Vec3 => v3(web.knots[k * 3], web.knots[k * 3 + 1], web.knots[k * 3 + 2]);
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe.each(PATTERNS)('the ways in a %s', (pattern) => {
  const web = webOf(pattern), ways = waysOf(web), random = mulberry32(5), some = (many: number): number => Math.floor(random() * many);

  it('says of every knot which threads meet there, and of every thread how long it is', () => {
    for (let k = 0; k < web.knots.length / 3; k += 1) {
      const there = Array.from(ways.threads.slice(ways.first[k], ways.first[k + 1])).sort((a, b) => a - b);
      expect(there).toEqual(Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => web.from[i] === k || web.to[i] === k));
    }
    for (let i = 0; i < threadsIn(web); i += 7) expect(ways.long[i]).toBeCloseTo(apart(place(web, web.from[i]), place(web, web.to[i])), 4);
    expect(waysOf(web)).toBe(ways);
  });

  it('finds the thread that is nearest, as when all are looked at', () => {
    const lowest = Math.min(...Array.from(web.knots).filter((_, i) => i % 3 === 1)), highest = Math.max(...Array.from(web.knots).filter((_, i) => i % 3 === 1));
    for (let n = 0; n < 60; n += 1) {
      const p = v3((random() - 0.5) * web.across, lowest + random() * (highest - lowest), (random() - 0.5) * web.across), suits = n % 2 === 0 ? (): boolean => true : (i: number): boolean => ways.bears(i);
      let least = 2.2;
      for (let i = 0; i < threadsIn(web); i += 1) {
        if (!suits(i)) continue;
        const a = place(web, web.from[i]), b = place(web, web.to[i]), d = v3(b.x - a.x, b.y - a.y, b.z - a.z), t = Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z) / Math.max(1e-12, dot(d, d))));
        least = Math.min(least, apart(p, v3(a.x + d.x * t, a.y + d.y * t, a.z + d.z * t)));
      }
      const near = ways.nearest(p, 2.2, suits);
      if (least >= 2.2) expect(near).toBeNull();
      else {
        expect(near!.off).toBeCloseTo(least, 4);
        expect(apart(p, ways.at(near!, v3()))).toBeCloseTo(least, 4);
      }
      // And all of them that are near, each once.
      const all = ways.around(p, 1.4);
      expect(new Set(all.map(({ thread }) => thread)).size).toBe(all.length);
      for (const one of all) expect(apart(p, ways.at(one, v3()))).toBeCloseTo(one.off, 4);
      if (n % 2 === 0) expect(Math.min(Infinity, ...all.map(({ off }) => off))).toBeCloseTo(least < 1.4 ? least : Infinity, 4);
    }
  });

  it('finds the shortest way over threads that bear her, thread by thread, and none that is torn', () => {
    const bearing = Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => ways.bears(i));
    // A wheel has no way round a spoke that is torn: with many of them gone nothing leads anywhere.
    for (const share of [0, pattern === 'wheel' ? 0.01 : 0.25]) {
      const torn = new Set(bearing.filter(() => random() < share)), isTorn = (i: number): boolean => torn.has(i);
      let found = 0;
      for (let n = 0; n < 40; n += 1) {
        const from = some(web.knots.length / 3), to = some(web.knots.length / 3), a = ways.placeAt(from, isTorn), b = ways.placeAt(to, isTorn), way = a === null || b === null ? null : ways.between(a, b, isTorn), far = ways.farFrom(from, isTorn, true)[to];
        if (way === null) {
          expect(from === to ? Infinity : far).toBe(Infinity);
          continue;
        }
        found += 1;
        // From one end of a thread to its other end it goes by no knot at all.
        if (way.knots.length === 0) {
          expect(way.long).toBeCloseTo(far, 3);
          continue;
        }
        let long = 0, at = way.knots[0];
        long += at === from ? 0 : ways.long[a!.thread];
        way.threads.forEach((thread, i) => {
          expect(ways.bears(thread) && !isTorn(thread)).toBe(true);
          expect(ways.beyond(thread, at)).toBe(way.knots[i + 1]);
          at = way.knots[i + 1];
          long += ways.long[thread];
        });
        long += at === to ? 0 : ways.long[b!.thread];
        expect(way.long).toBeCloseTo(long, 3);
        // Only a way round by what the web is fastened to counts as longer than it is.
        expect(long).toBeGreaterThan(far - 1e-3);
        if (!way.knots.slice(1, -1).some((k) => web.held[k] >= 0)) expect(long).toBeLessThan(far + 3 * 3 + 1e-3);
      }
      expect(found).toBeGreaterThan(10);
    }
  });

  it('knows how far it is along every thread, sticky or not: a jolt goes along each', () => {
    const all = ways.farFrom(web.heart), hers = ways.farFrom(web.heart, undefined, true);
    expect(all[web.heart]).toBe(0);
    expect(Array.from(all).every((far, k) => far <= hers[k] + 1e-3)).toBe(true);
    // Every thread is one step farther at the most.
    for (let i = 0; i < threadsIn(web); i += 1) expect(Math.abs(all[web.from[i]] - all[web.to[i]])).toBeLessThan(ways.long[i] + 1e-3);
  });
});

describe('a black widow on her web', () => {
  const web = webOf('tangle'), ways = waysOf(web), feet = each(web, 'foot'), heart = ways.placeAt(web.heart)!;
  const begins = (size = 1): Climb => new Climb(web, heart, v3(1, 0, 0), size);
  /** She goes on until she is there. After every frame she is held as anybody is, and hasn't gone farther than she can. */
  const goes = (she: Climb, speed: number, dt: number, each: (t: number) => void = () => undefined): number => {
    const was = v3(she.p.x, she.p.y, she.p.z), up = v3(), way = v3();
    for (let t = 0; t < 60; t += dt) {
      Object.assign(up, she.up);
      Object.assign(way, she.forward);
      const isThere = she.climbs(speed, 5, dt), come = apart(was, she.p);
      Object.assign(was, she.p);
      expect(come).toBeLessThan(speed * dt * 1.02 + 0.02 * (dt / 0.016));
      expect(Math.abs(dot(she.up, she.forward))).toBeLessThan(1e-6);
      expect(dot(she.up, she.up)).toBeCloseTo(1, 6);
      expect(dot(she.forward, she.forward)).toBeCloseTo(1, 6);
      // No jerk: no more than she turns and rolls in such a frame.
      expect(Math.acos(Math.min(1, dot(up, she.up)))).toBeLessThan(16 * dt);
      expect(Math.acos(Math.min(1, dot(way, she.forward)))).toBeLessThan(11 * dt);
      each(t);
      if (isThere) return t;
    }
    throw new Error('she never got there');
  };

  it('hangs under the sheet with her back to the ground, goes down a foot head first, and comes up again', () => {
    for (const dt of [1 / 60, 1 / 20]) for (const foot of [feet[0], feet[7], feet[feet.length - 1]]) {
      const she = begins(), top = place(web, web.from[foot]), ground = place(web, web.to[foot]);
      expect(she.heads({ thread: foot, t: 1 })).toBe(true);
      const all = she.left;
      let hung = 0, moments = 0, down = -1;
      const took = goes(she, 6, dt, () => {
        const isOnFoot = she.p.y < top.y - 1;
        if (!isOnFoot && Math.abs(she.forward.y) < 0.6) {
          moments += 1;
          if (she.up.y < -0.6) hung += 1;
        } else if (she.p.y < top.y - 2.2) down = Math.max(down, she.forward.y);
      });
      expect(all / 6).toBeLessThan(took + dt);
      expect(took).toBeLessThan(all / 6 + 2);
      // Wherever her way isn't steep she hangs under it, but for the moment in which she rolls over.
      expect(moments).toBeGreaterThan(10);
      expect(hung / moments).toBeGreaterThan(0.9);
      // Head first, her back to one side.
      expect(down).toBeLessThan(-0.8);
      expect(apart(she.p, ground)).toBeLessThan(0.02);
      expect(she.on).toEqual({ thread: foot, t: 1 });
      expect(she.heads(heart)).toBe(true);
      goes(she, 6, dt);
      expect(apart(she.p, ways.at(heart, v3()))).toBeLessThan(0.02);
      // There she turns level, and hangs belly up whatever thread she has come by.
      for (let i = 0; i < 90; i += 1) she.turns(v3(1, 0, 0), 5, 1 / 60);
      expect(she.up.y).toBeLessThan(-0.95);
    }
  });

  it('takes hold of a foot from the ground, standing before it, and goes up it', () => {
    const foot = feet[3], ground = place(web, web.to[foot]), she = begins();
    she.mounts({ thread: foot, t: 1 }, v3(ground.x - 0.3, ground.y, ground.z), v3(0, 1, 0), v3(1, 0, 0));
    expect(apart(she.p, ground)).toBeCloseTo(0.3, 5);
    expect(she.up.y).toBeCloseTo(1, 5);
    expect(she.heads({ thread: foot, t: 0 })).toBe(true);
    let highest = 0;
    goes(she, 5, 1 / 60, () => { if (she.p.y < ground.y + 2.5 && she.p.y > ground.y + 1) highest = Math.max(highest, she.forward.y); });
    // Up it head first, her back to where she came from.
    expect(highest).toBeGreaterThan(0.95);
    expect(apart(she.p, place(web, web.from[foot]))).toBeLessThan(0.02);
  });

  it('goes out from a knot to somebody who hangs there loose, stops short of her, and comes back the same way', () => {
    const foot = feet[5], top = place(web, web.from[foot]), her = v3(top.x + 0.4, top.y - 3.5, top.z), she = begins(), isTorn = (i: number): boolean => i === foot, on = ways.placeAt(web.from[foot], isTorn)!;
    expect(she.heads(on, isTorn, her, 0.8)).toBe(true);
    goes(she, 6, 1 / 60);
    expect(apart(she.p, her)).toBeCloseTo(0.8, 2);
    expect(she.on).toEqual({ on, gone: expect.closeTo(apart(top, her) - 0.8, 3) });
    expect(she.foot).toEqual(on);
    expect(she.holds(isTorn)).toBe(true);
    expect(she.heads(heart, isTorn)).toBe(true);
    let least = Infinity;
    goes(she, 6, 1 / 60, () => { least = Math.min(least, apart(she.p, top)); });
    expect(least).toBeLessThan(0.35);
    expect(apart(she.p, ways.at(heart, v3()))).toBeLessThan(0.02);
  });

  it('turns on the spot, to either side and right round, and stays where she is', () => {
    const she = begins(), was = v3(she.p.x, she.p.y, she.p.z);
    for (const way of [v3(-1, 0, 0), v3(0, 0, 1), v3(0.6, 0, -0.8)]) {
      let off = Infinity, t = 0;
      for (; off > 0.05 && t < 3; t += 1 / 60) off = she.turns(way, 5, 1 / 60);
      expect(t).toBeLessThan(1.4);
      expect(apart(she.p, was)).toBeLessThan(1e-6);
    }
  });

  it('takes hold of the next thread when hers has torn, without a jump, and falls only where there is none', () => {
    const she = begins(), foot = feet[2];
    she.heads({ thread: foot, t: 0.5 });
    for (let i = 0; i < 40; i += 1) she.climbs(6, 5, 1 / 60);
    const was = v3(she.p.x, she.p.y, she.p.z), { on } = she;
    if (!('thread' in on)) throw new Error('she is on a thread');
    const torn = new Set([on.thread]), isTorn = (i: number): boolean => torn.has(i);
    expect(she.holds(isTorn)).toBe(true);
    expect((she.on as On).thread).not.toBe(on.thread);
    expect(apart(she.p, was)).toBeLessThan(1e-9);
    she.climbs(6, 5, 1 / 60);
    expect(apart(she.p, was)).toBeLessThan(0.2);
    // She finds another way from there.
    expect(she.heads(heart, isTorn)).toBe(true);
    goes(she, 6, 1 / 60);
    expect(she.holds(() => true)).toBe(false);
  });

  it('stops in the middle of her way and stays there', () => {
    const she = begins();
    she.heads({ thread: feet[1], t: 1 });
    for (let i = 0; i < 50; i += 1) she.climbs(6, 5, 1 / 60);
    const was = v3(she.p.x, she.p.y, she.p.z);
    she.stops();
    for (let i = 0; i < 60; i += 1) expect(she.climbs(6, 5, 1 / 60)).toBe(true);
    expect(apart(she.p, was)).toBeLessThan(0.45);
    expect(she.left).toBe(0);
  });
});

describe('an orb weaver on hers', () => {
  it('goes from the hub out along a spoke and back, her back out of the wheel all the while, and never over the spiral', () => {
    const web = webOf('wheel'), ways = waysOf(web), spokes = each(web, 'spoke'), hub = ways.nearest(place(web, web.heart), 2, (i) => ways.bears(i))!, she = new Climb(web, hub, v3(0, -1, 0));
    expect(Math.abs(dot(she.up, web.faces))).toBeCloseTo(1, 5);
    expect(she.up.y).toBeLessThan(0);
    for (const spoke of [spokes[40], spokes[700], spokes[1200]]) {
      expect(she.heads({ thread: spoke, t: 0.5 })).toBe(true);
      for (let t = 0; t < 30 && !she.climbs(8, 6, 1 / 60); t += 1 / 60) {
        expect(ways.bears(she.foot.thread) && 'thread' in she.on).toBe(true);
        expect(dot(she.up, she.under)).toBeGreaterThan(0.8);
      }
      expect(apart(she.p, ways.at({ thread: spoke, t: 0.5 }, v3()))).toBeLessThan(0.03);
    }
  });
});
