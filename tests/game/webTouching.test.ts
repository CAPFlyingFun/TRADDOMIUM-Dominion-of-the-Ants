/** Who touches which thread of a web, and how the web gives when somebody hangs in it (Joshua, 2026-12-28: "could cause the player to get stuck"). */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../src/engine/world/random';
import { v3, type Vec3 } from '../../src/game/vec';
import { knotAt, PATTERNS, sortOf, threadsIn, WEIGHT, type Pattern, type Web } from '../../src/game/webs/contract';
import { planWeb } from '../../src/game/webs/plan';
import { given, hung, type Hanging } from '../../src/game/webs/tight';
import { touching, type Body, type Touch } from '../../src/game/webs/touching';
import { siteFor } from './websSites';

const made = new Map<string, Web>(), whole = (): boolean => false;
function webOf(pattern: Pattern, seed: number): Web {
  const key = `${pattern} ${seed}`, web = made.get(key) ?? planWeb(siteFor(pattern, seed), seed);
  if (web === null) throw new Error(`${key}: none`);
  made.set(key, web);
  return web;
}
const far = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), mix = (a: Vec3, b: Vec3, t: number): Vec3 => v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
const on = (web: Web, thread: number, along: number): Vec3 => mix(knotAt(web, web.from[thread]), knotAt(web, web.to[thread]), along);

/** The same without any boxes, thread by thread and in small steps: what `touching` has to come to. */
function slowly(web: Web, { at, round, was = at }: Body): Map<number, number> {
  const out = new Map<number, number>(), steps = Math.max(1, Math.ceil(far(at, was) / 0.04));
  for (let i = 0; i < threadsIn(web); i += 1) {
    const a = knotAt(web, web.from[i]), b = knotAt(web, web.to[i]), long2 = far(a, b) ** 2;
    let near = Infinity;
    for (let n = 0; n <= steps; n += 1) {
      const p = mix(was, at, n / steps), t = long2 < 1e-12 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y) + (p.z - a.z) * (b.z - a.z)) / long2));
      near = Math.min(near, far(p, mix(a, b, t)));
    }
    if (near <= round) out.set(i, near);
  }
  return out;
}
/** Bodies all about a web, some at rest and some that have come a way since the last frame. */
function bodies(web: Web, many: number): Body[] {
  const r = mulberry32(web.seed * 91 + 7), some = (): number => (r() - 0.5) * web.across * 1.2;
  return Array.from({ length: many }, (_, i) => {
    // Every other one right by a thread, or most of them would touch nothing.
    const near = on(web, Math.floor(r() * threadsIn(web)), r()), at = i % 2 === 0 ? v3(near.x + (r() - 0.5) * 0.8, near.y + (r() - 0.5) * 0.8, near.z + (r() - 0.5) * 0.8) : v3(web.at.x + some(), web.at.y + some(), web.at.z + some());
    return { at, round: 0.15 + 0.6 * r(), ...(i % 3 === 0 ? {} : { was: v3(at.x + (r() - 0.5) * 6, at.y + (r() - 0.5) * 6, at.z + (r() - 0.5) * 6) }) };
  });
}

describe('who touches which thread', () => {
  it.each(PATTERNS)('finds every thread of a %s that a body is near, and no other', (pattern) => {
    const web = webOf(pattern, 3), out: Touch[] = [];
    let some = 0;
    for (const body of bodies(web, 36)) {
      const slow = slowly(web, body), found = new Map(touching(web, whole, body, out).map(({ thread, near }) => [thread, near]));
      // Those right at the edge may go either way: the slow one goes in steps.
      for (const [thread, near] of slow) if (near < body.round - 0.01) expect(found.has(thread)).toBe(true);
      for (const [thread, near] of found) {
        expect(near).toBeLessThanOrEqual(body.round);
        if (near < body.round - 0.01) expect(slow.get(thread) ?? Infinity).toBeCloseTo(near, 1);
        some += 1;
      }
    }
    expect(some).toBeGreaterThan(25);
  });

  it('says the nearest first, each once, and where on it', () => {
    const web = webOf('wheel', 1), out: Touch[] = [];
    for (const body of bodies(web, 40)) {
      const got = touching(web, whole, { ...body, round: 1.6 }, out);
      expect(got).toBe(out);
      expect(new Set(got.map(({ thread }) => thread)).size).toBe(got.length);
      got.forEach(({ thread, along, at, near }, i) => {
        expect(near).toBeGreaterThanOrEqual(got[Math.max(0, i - 1)].near);
        expect(far(at, on(web, thread, along))).toBeLessThan(1e-4);
      });
    }
  });

  it('sticks where there is glue: all along a spiral, never on a spoke, and on a widow’s foot only at its lowest end', () => {
    const wheel = webOf('wheel', 2), widow = webOf('tangle', 2), of = (web: Web, sort: string): number => Array.from({ length: threadsIn(web) }, (_, i) => i).find((i) => sortOf(web, i) === sort && far(knotAt(web, web.from[i]), knotAt(web, web.to[i])) > 0.4)!;
    const sticks = (web: Web, thread: number, along: number): boolean => touching(web, whole, { at: on(web, thread, along), round: 0.01 }, []).find((t) => t.thread === thread)!.sticky;
    expect([0.1, 0.5, 0.9].map((t) => sticks(wheel, of(wheel, 'spiral'), t))).toEqual([true, true, true]);
    expect([0.1, 0.5, 0.9].map((t) => sticks(wheel, of(wheel, 'spoke'), t))).toEqual([false, false, false]);
    const foot = of(widow, 'foot'), long = far(knotAt(widow, widow.from[foot]), knotAt(widow, widow.to[foot]));
    // An ant is half a cm high: she runs into the last nine millimetres of it.
    expect(sticks(widow, foot, 1 - 0.3 / long)).toBe(true);
    expect(sticks(widow, foot, 0.3)).toBe(false);
  });

  it('nobody slips through between two pictures, however fast', () => {
    const web = webOf('wheel', 3), i = Array.from({ length: threadsIn(web) }, (_, k) => k).find((k) => sortOf(web, k) === 'spiral')!, mid = on(web, i, 0.5), { faces } = web, off = (k: number): Vec3 => v3(mid.x + faces.x * k, mid.y + faces.y * k, mid.z + faces.z * k);
    // Three metres a second, a frame of a thirtieth: ten cm, with the web in the middle of it.
    expect(touching(web, whole, { at: off(5), round: 0.3 }, [])).toEqual([]);
    expect(touching(web, whole, { at: off(-5), round: 0.3 }, [])).toEqual([]);
    expect(touching(web, whole, { at: off(5), was: off(-5), round: 0.3 }, []).map(({ thread }) => thread)).toContain(i);
  });

  it('a torn thread touches nobody', () => {
    const web = webOf('tangle', 1), body: Body = { at: on(web, 40, 0.5), round: 0.5 }, all = touching(web, whole, body, []).map(({ thread }) => thread);
    expect(all).toContain(40);
    expect(touching(web, (i) => i === 40, body, []).map(({ thread }) => thread)).toEqual(all.filter((i) => i !== 40));
    expect(touching(web, () => true, body, [])).toEqual([]);
  });
});

describe('somebody hangs in it', () => {
  const at = (web: Web, p: Vec3): Vec3 => v3(p.x - web.at.x, p.y - web.at.y, p.z - web.at.z);
  /** Whoever holds on to that thread, and to whatever else is within reach of there. */
  const hangs = (web: Web, thread: number, along: number, round: number, pulls = v3(0, -WEIGHT, 0)): Hanging => {
    const p = on(web, thread, along);
    return { at: at(web, p), by: touching(web, whole, { at: p, round }, []).map((t) => ({ thread: t.thread, along: t.along })), pulls };
  };
  const spiral = (web: Web): number => Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => sortOf(web, i) === 'spiral' && far(knotAt(web, web.from[i]), knotAt(web, web.to[i])) > 1.2)[20];

  it('she hangs lower than she took hold, and the web comes down with her', () => {
    const web = webOf('wheel', 2), one = hangs(web, spiral(web), 0.5, 0.4), { knots, hanging: [p] } = hung(web, { hanging: [one] });
    expect(p.y).toBeLessThan(one.at.y - 0.1);
    // Not out of all measure: a cm or a few.
    expect(far(p, one.at)).toBeLessThan(6);
    const down = Array.from(web.give, (_, k) => knots[k * 3 + 1] - web.knots[k * 3 + 1]);
    expect(Math.min(...down)).toBeLessThan(-0.02);
    expect(Math.max(...down)).toBeLessThan(0.05);
  });

  it('by more threads she hangs higher', () => {
    const web = webOf('wheel', 2), i = spiral(web), [by1, by2] = [0.02, 1.4].map((round) => hangs(web, i, 0.5, round)), drop = (h: Hanging): number => h.at.y - hung(web, { hanging: [h] }).hanging[0].y;
    expect(by2.by.length).toBeGreaterThan(by1.by.length);
    expect(drop(by2)).toBeLessThan(drop(by1));
  });

  it('a thread she only holds, without any weight, stays nearly as it was', () => {
    const web = webOf('wheel', 1), one = hangs(web, spiral(web), 0.5, 0.01, v3(0, 0, 0)), { knots, hanging: [p] } = hung(web, { hanging: [one] });
    expect(far(p, one.at)).toBeLessThan(0.02);
    for (let k = 0; k < knots.length; k += 1) expect(Math.abs(knots[k] - web.knots[k])).toBeLessThan(0.02);
  });

  it('a widow’s foot that comes loose draws itself up, and takes along who is light: a quarter of a grown worker, not a whole one', () => {
    for (const seed of [1, 2, 3]) {
      const web = webOf('tangle', seed), foot = Array.from({ length: threadsIn(web) }, (_, i) => i).find((i) => sortOf(web, i) === 'foot')!, low = knotAt(web, web.to[foot]), start = at(web, v3(low.x, low.y + 0.25, low.z));
      const lift = (pulls: Vec3): number => hung(web, { hanging: [{ at: start, by: [{ thread: foot, along: 0.96, loose: true }], pulls }] }).hanging[0].y - start.y;
      // With nobody on it it goes all the way up. How high a worker comes is for the rules to say, and not for the pulls here.
      expect(lift(v3(0, 0, 0))).toBeGreaterThan(lift(v3(0, -WEIGHT / 4, 0)));
      expect(lift(v3(0, -WEIGHT / 4, 0))).toBeGreaterThan(0);
    }
  });

  it('whoever holds nothing any more stays where she is, and so does the web', () => {
    const web = webOf('loose', 2), { knots, hanging: [p] } = hung(web, { hanging: [{ at: v3(1, 2, 3), by: [], pulls: v3(0, -WEIGHT, 0) }] });
    expect(p).toEqual(v3(1, 2, 3));
    expect(knots).toEqual(given(web, {}));
  });
});
