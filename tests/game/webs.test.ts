/** Spider webs as graphs (Joshua, 2026-12-28: "can we procedurally make realistic spider webs"): each is right for its spider, hangs on what is there, and is the same wherever it is worked out. */
import { describe, expect, it } from 'vitest';
import { dot, v3, type Vec3 } from '../../src/game/vec';
import { knotAt, PATTERNS, PLANS, sortOf, threadsIn, type Pattern, type Sort, type Web } from '../../src/game/webs/contract';
import { LATER, Net, roundIt } from '../../src/game/webs/net';
import { planWeb } from '../../src/game/webs/plan';
import { given } from '../../src/game/webs/tight';
import { acrossOf } from '../../src/game/webs/wheel';
import { AT, siteFor } from './websSites';

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1), made = new Map<string, Web>();
function webOf(pattern: Pattern, seed: number): Web {
  const key = `${pattern} ${seed}`, web = made.get(key) ?? planWeb(siteFor(pattern, seed), seed);
  if (web === null) throw new Error(`${key}: none`);
  made.set(key, web);
  return web;
}
const each = (web: Web, sort: Sort): number[] => Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => sortOf(web, i) === sort);
const place = (web: Web, k: number): Vec3 => v3(web.knots[k * 3], web.knots[k * 3 + 1], web.knots[k * 3 + 2]);
const long = (web: Web, i: number): number => {
  const a = place(web, web.from[i]), b = place(web, web.to[i]);
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
};
const mean = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0) / all.length;

describe('pulled tight', () => {
  const bare = (): Net => new Net({ pattern: 'tangle', at: v3(), faces: v3(0, 1, 0), across: 10, holds: [v3(-10, 0, 0), v3(10, 0, 0), v3(0, 10, 0)].map((at) => ({ at, out: v3(0, 1, 0), strong: 1 })) });

  it('a knot comes to where its threads hold one another', () => {
    const net = bare(), k = net.knot(3, 7, 2);
    net.thread(net.hold(0), k, 'tangle', { pull: 1 });
    net.thread(k, net.hold(1), 'tangle', { pull: 1 });
    net.settle();
    // Between two that pull alike it is on the straight way from one to the other.
    expect(net.where(k).y).toBeCloseTo(0, 5);
    expect(net.where(k).z).toBeCloseTo(0, 5);
    // A third one draws it aside, the weaker the less.
    const aside = (pull: number): number => {
      const other = bare(), m = other.knot(0, 0, 0);
      for (const [i, p] of [[0, 1], [1, 1], [2, pull]] as const) other.thread(m, other.hold(i), 'tangle', { pull: p });
      other.settle();
      return other.where(m).y;
    };
    expect(aside(1)).toBeGreaterThan(aside(LATER));
    expect(aside(LATER)).toBeGreaterThan(aside(0.1));
    expect(aside(0.1)).toBeGreaterThan(0.1);
  });

  it('a thread that is split goes on as two, and is sticky where it was', () => {
    const net = bare(), i = net.thread(net.hold(0), net.hold(1), 'foot', { glue: [0.75, 1] }), k = net.split({ thread: i, t: 0.5 });
    expect(net.where(k)).toEqual(v3(0, 0, 0));
    expect([net.from.length, net.long(net.from[0], net.to[0]), net.long(net.from[1], net.to[1])]).toEqual([2, 10, 10]);
    net.settle();
    const web = net.done(1, k);
    expect([...web.glue]).toEqual([1, 1, 0.5, 1]);
    // Right at its end it is that end, and no crumb of a thread is left.
    expect(net.split({ thread: 0, t: 0.001 })).toBe(net.hold(0));
  });

  it('goes round a middle as evenly as what there is allows', () => {
    const holds = Array.from({ length: 24 }, (_, i) => ({ angle: ((i * 5) % 24) * (Math.PI / 12) - Math.PI, far: 30 + (i % 4), strong: 0.8 })), picked = roundIt(holds, 6);
    expect(picked).toHaveLength(6);
    const angles = picked.map((i) => holds[i].angle), gaps = angles.map((a, k) => (angles[(k + 1) % 6] - a + 4 * Math.PI) % (2 * Math.PI));
    expect(Math.max(...gaps)).toBeLessThan(1.6);
    expect(roundIt([], 5)).toEqual([]);
  });
});

for (const pattern of PATTERNS) describe(`every ${pattern}`, () => {
  it('is the same out of the same seed and place, and another one out of another', () => {
    for (const seed of [1, 2]) {
      const a = webOf(pattern, seed), b = planWeb(siteFor(pattern, seed), seed)!;
      for (const what of ['knots', 'from', 'to', 'sort', 'glue', 'give'] as const) expect(b[what], what).toEqual(a[what]);
      expect(planWeb(siteFor(pattern, seed), seed + 100)!.knots).not.toEqual(a.knots);
    }
  });

  it('is whole: every thread goes from one knot to another, and all of it hangs on something', () => {
    for (const seed of SEEDS) {
      const web = webOf(pattern, seed), many = web.knots.length / 3, near: number[][] = Array.from({ length: many }, () => []);
      expect(web.knots.every(Number.isFinite) && web.give.every(Number.isFinite)).toBe(true);
      expect([web.give.length, web.held.length, web.glue.length, web.apart.length]).toEqual([many, many, 2 * threadsIn(web), 2 * threadsIn(web)]);
      for (let i = 0; i < threadsIn(web); i += 1) {
        expect(web.from[i]).not.toBe(web.to[i]);
        expect(long(web, i)).toBeLessThan(web.across * 2);
        near[web.from[i]].push(web.to[i]);
        near[web.to[i]].push(web.from[i]);
      }
      const seen = new Set<number>(), next = [web.held.findIndex((h) => h >= 0)];
      while (next.length > 0) for (const k of near[next.pop()!]) if (!seen.has(k)) next.push(...(seen.add(k), [k]));
      // The few that hang on another hold by themselves are whole too.
      expect(seen.size / many).toBeGreaterThan(0.93);
      expect(web.heart).toBeLessThan(many);
      // What is fastened gives nothing, and something in it gives most.
      expect(Math.max(...web.give)).toBeCloseTo(1, 5);
      web.held.forEach((h, k) => expect(h < 0 || web.give[k] === 0).toBe(true));
    }
  });

  it('is fastened where there is something, to the hundredth of a millimetre in the middle of the island', () => {
    const site = siteFor(pattern, 3), web = webOf(pattern, 3), used = [...web.held].flatMap((h, k) => (h < 0 ? [] : [[h, k] as const]));
    expect(new Set(used.map(([h]) => h)).size).toBeGreaterThanOrEqual(pattern === 'wheel' ? 3 : 8);
    for (const [h, k] of used) {
      const { x, y, z } = knotAt(web, k), { at } = site.holds[h], off = Math.hypot(x - at.x, y - at.y, z - at.z);
      // A tent and a tube are as wide as they are.
      expect(off).toBeLessThan((pattern === 'tangle' || pattern === 'funnel') && off > 0.01 ? 9 : 0.001);
    }
  });

  it('has nothing to hang on where there is nothing', () => {
    expect(planWeb({ ...siteFor(pattern, 1), holds: [] }, 1)).toBeNull();
    // All on one side of it.
    expect(pattern === 'wheel' ? planWeb({ ...siteFor(pattern, 1), holds: siteFor(pattern, 1).holds.filter(({ at }) => at.x > AT.x) }, 1) : null).toBeNull();
  });
});

describe('what gives', () => {
  const far = (web: Web, knots: Float32Array, k: number): number => Math.hypot(knots[k * 3] - web.knots[k * 3], knots[k * 3 + 1] - web.knots[k * 3 + 1], knots[k * 3 + 2] - web.knots[k * 3 + 2]);

  it('is nothing as long as nobody touches it: it holds itself as it is', () => {
    for (const pattern of PATTERNS) {
      const web = webOf(pattern, 2), knots = given(web, {});
      for (let k = 0; k < web.give.length; k += 1) expect(far(web, knots, k)).toBeLessThan(1e-3);
    }
  });

  it('is most where somebody hangs, the less the farther from there, and down', () => {
    for (const pattern of PATTERNS) {
      const web = webOf(pattern, 4), k = [...web.give].findIndex((g) => g > 0.45 && g < 0.75), knots = given(web, { pushes: new Map([[k, v3(0, -1, 0)]]) }), all = Array.from({ length: web.give.length }, (_, i) => far(web, knots, i));
      expect(Math.max(...all)).toBeCloseTo(all[k], 5);
      expect(knots[k * 3 + 1]).toBeLessThan(web.knots[k * 3 + 1] - 0.05);
      // Twice as heavy, twice as far.
      expect(far(web, given(web, { pushes: new Map([[k, v3(0, -2, 0)]]) }), k)).toBeCloseTo(2 * all[k], 2);
      web.held.forEach((h, i) => expect(h < 0 || all[i] === 0).toBe(true));
    }
  });

  it('is what a torn thread has held: its two ends go apart', () => {
    const web = webOf('wheel', 2), i = each(web, 'spoke').find((o) => long(web, o) > 0.5 && web.give[web.from[o]] > 0.4)!, knots = given(web, { torn: (o) => o === i }), at = (k: number): Vec3 => v3(knots[k * 3], knots[k * 3 + 1], knots[k * 3 + 2]), a = at(web.from[i]), b = at(web.to[i]);
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(long(web, i) + 0.02);
  });
});

describe('the garden spider’s wheel', () => {
  /** Of each knot of a sort of thread, how far out from the hub it is and which way, in the plane of the wheel. */
  const polar = (web: Web, k: number): { r: number; a: number } => {
    const { u, v } = acrossOf(web.faces), p = place(web, k), h = place(web, web.heart), d = v3(p.x - h.x, p.y - h.y, p.z - h.z);
    return { r: Math.hypot(dot(d, u), dot(d, v)), a: Math.atan2(dot(d, v), dot(d, u)) };
  };
  /** Every spoke as the knots on it, from the frame inward. */
  const spokesOf = (web: Web): number[][] => {
    const frame = new Set(each(web, 'frame').flatMap((i) => [web.from[i], web.to[i]])), inward = new Map(each(web, 'spoke').map((i) => [web.to[i], web.from[i]]));
    return [...inward.keys()].filter((k) => frame.has(k)).map((k) => {
      const line = [k];
      for (let at = inward.get(k); at !== undefined; at = inward.get(at)) line.push(at);
      return line;
    });
  };

  it('has as many spokes as hers, at uneven angles, and closer to one another below than above', () => {
    const below: number[] = [], above: number[] = [];
    for (const seed of SEEDS) {
      const web = webOf('wheel', seed), angles = spokesOf(web).map(([k]) => polar(web, k).a).sort((a, b) => a - b), gaps = angles.map((a, i) => (i === 0 ? a + 2 * Math.PI - angles[angles.length - 1] : a - angles[i - 1]));
      expect(angles.length).toBeGreaterThanOrEqual(PLANS.wheel.spokes[0]);
      expect(angles.length).toBeLessThanOrEqual(PLANS.wheel.spokes[1]);
      expect(Math.max(...gaps) / Math.min(...gaps)).toBeGreaterThan(1.4);
      expect(Math.max(...gaps)).toBeLessThan(0.5);
      gaps.forEach((g, i) => (Math.sin(angles[i]) < -0.5 ? below : Math.sin(angles[i]) > 0.5 ? above : []).push(g));
    }
    expect(mean(below)).toBeLessThan(mean(above) * 0.8);
  });

  it('is sticky all along its spiral and nowhere else', () => {
    for (const seed of SEEDS) {
      const web = webOf('wheel', seed);
      for (let i = 0; i < threadsIn(web); i += 1) expect([web.glue[i * 2], web.glue[i * 2 + 1]]).toEqual(sortOf(web, i) === 'spiral' ? [0, 1] : [0, 0]);
    }
  });

  it('has a hub, nothing round that but spokes and ribbons, and from there out even turns, more of them below than above', () => {
    let down = 0, up = 0;
    for (const seed of SEEDS) {
      const web = webOf('wheel', seed), turns = each(web, 'spiral').map((i) => polar(web, web.to[i])), onHub = new Set(each(web, 'hub').flatMap((i) => [web.from[i], web.to[i]])), sticky = new Set(each(web, 'spiral').flatMap((i) => [web.from[i], web.to[i]])), gaps: number[] = [];
      for (const line of spokesOf(web)) {
        const far = (k: number): number => polar(web, k).r, row = line.filter((k) => sticky.has(k)), first = row[row.length - 1], edge = line.find((k) => onHub.has(k))!;
        // How far the hub goes on this spoke, and where what is sticky begins.
        expect(far(first) - far(edge)).toBeGreaterThan(0.8);
        expect(far(first)).toBeLessThan(6.5);
        expect(line.indexOf(first)).toBeLessThan(line.indexOf(edge));
        gaps.push(...row.slice(1).map((k, i) => { const a = place(web, row[i]), b = place(web, k); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }));
      }
      // Along each of them the gaps from turn to turn are about even, as somebody makes them who measures with a leg.
      expect(gaps.length).toBeGreaterThan(500);
      expect(mean(gaps)).toBeGreaterThan(0.38);
      expect(mean(gaps)).toBeLessThan(0.65);
      const uneven = Math.sqrt(mean(gaps.map((g) => (g - mean(gaps)) ** 2))) / mean(gaps);
      expect(uneven).toBeGreaterThan(0.15);
      expect(uneven).toBeLessThan(0.36);
      down += turns.filter(({ a }) => Math.sin(a) < -0.8).length;
      up += turns.filter(({ a }) => Math.sin(a) > 0.8).length;
    }
    expect(down).toBeGreaterThan(up * 1.4);
  });

  it('isn’t new: here and there a piece hangs through, and there is a hole or two with a thread drawn across', () => {
    for (const seed of SEEDS) {
      const web = webOf('wheel', seed), spiral = each(web, 'spiral'), loose = spiral.filter((i) => web.slack[i] > 0.085);
      expect(loose.length / spiral.length).toBeGreaterThan(0.015);
      expect(loose.length / spiral.length).toBeLessThan(0.12);
      expect(each(web, 'tangle').length).toBeGreaterThan(0);
      expect(each(web, 'tangle').length).toBeLessThan(30);
    }
  });

  it('has a spiral that is one thread: where a turn ends it goes along that spoke to the next', () => {
    let loose = 0, all = 0;
    for (const seed of SEEDS) {
      const web = webOf('wheel', seed), ends = new Map<number, number>();
      for (const i of each(web, 'spiral')) for (const k of [web.from[i], web.to[i]]) ends.set(k, (ends.get(k) ?? 0) + 1);
      all += ends.size;
      loose += [...ends.values()].filter((n) => n === 1).length;
    }
    // Its two ends, those round a hole, and one or two at the rim.
    expect(loose / all).toBeLessThan(0.045);
  });

  it('has its frame bent inward by the spokes that pull at it', () => {
    const web = webOf('wheel', 2), hub = place(web, web.heart), inner = new Set(each(web, 'spoke').flatMap((i) => [web.to[i]]));
    let bent = 0, all = 0;
    const after = new Map(each(web, 'frame').map((i) => [web.from[i], web.to[i]])), before = new Map(each(web, 'frame').map((i) => [web.to[i], web.from[i]]));
    for (const k of inner) {
      const a = before.get(k), b = after.get(k);
      if (a === undefined || b === undefined) continue;
      const p = place(web, a), q = place(web, b), m = place(web, k), d = v3(q.x - p.x, q.y - p.y, q.z - p.z), t = ((m.x - p.x) * d.x + (m.y - p.y) * d.y + (m.z - p.z) * d.z) / dot(d, d), straight = v3(p.x + d.x * t, p.y + d.y * t, p.z + d.z * t);
      all += 1;
      if (Math.hypot(m.x - hub.x, m.y - hub.y, m.z - hub.z) < Math.hypot(straight.x - hub.x, straight.y - hub.y, straight.z - hub.z)) bent += 1;
    }
    expect(all).toBeGreaterThan(20);
    expect(bent / all).toBeGreaterThan(0.95);
  });

  it('has one to four white ribbons, from the hub outward between two spokes', () => {
    const many = new Set<number>();
    for (const seed of SEEDS) {
      const web = webOf('wheel', seed), ribbon = each(web, 'ribbon'), arms = new Set(ribbon.map((i) => { const { a } = polar(web, web.to[i]); return `${Math.sign(Math.sin(a))} ${Math.sign(Math.cos(a))}`; }));
      expect(ribbon.length).toBeGreaterThan(12);
      many.add(arms.size);
      for (const i of ribbon) expect(polar(web, web.to[i]).r).toBeLessThan(PLANS.wheel.arm[1] + 1);
    }
    expect(Math.min(...many)).toBeGreaterThanOrEqual(1);
    expect(many.size).toBeGreaterThan(1);
  });
});

describe('the black widow’s tangle', () => {
  it('has feet that go straight down to the ground, and are sticky only at their lowest end', () => {
    for (const seed of SEEDS) {
      const web = webOf('tangle', seed), site = siteFor('tangle', seed), feet = each(web, 'foot');
      expect(feet.length).toBeGreaterThan(8);
      for (const i of feet) {
        const top = place(web, web.from[i]), low = place(web, web.to[i]), high = top.y - low.y;
        // Fastened to the ground.
        expect(site.holds[web.held[web.to[i]]].out.y).toBeGreaterThan(0.9);
        expect(high).toBeGreaterThan(1);
        expect(Math.hypot(top.x - low.x, top.z - low.z) / high).toBeLessThan(0.75);
        expect(web.glue[i * 2 + 1]).toBe(1);
        expect((1 - web.glue[i * 2]) * long(web, i)).toBeLessThan(PLANS.tangle.glue * 1.4);
      }
      expect(mean(feet.map((i) => { const top = place(web, web.from[i]), low = place(web, web.to[i]); return Math.hypot(top.x - low.x, top.z - low.z) / (top.y - low.y); }))).toBeLessThan(0.25);
      for (let i = 0; i < threadsIn(web); i += 1) if (sortOf(web, i) !== 'foot') expect(web.glue[i * 2 + 1]).toBe(0);
    }
  });

  it('is close over them, spreads out in all directions, and has its tent up at a stone', () => {
    for (const seed of SEEDS) {
      const web = webOf('tangle', seed), tangle = each(web, 'tangle').length + each(web, 'sheet').length, wide = [0, 2].map((c) => { const all = Array.from({ length: web.knots.length / 3 }, (_, k) => web.knots[k * 3 + c]); return Math.max(...all) - Math.min(...all); });
      expect(tangle).toBeGreaterThan(500);
      expect(Math.min(...wide)).toBeGreaterThan(10);
      // She sits near one of the holds, and over the ground.
      const heart = knotAt(web, web.heart), site = siteFor('tangle', seed);
      expect(Math.min(...site.holds.map(({ at }) => Math.hypot(at.x - heart.x, at.y - heart.y, at.z - heart.z)))).toBeLessThan(4.5);
      expect(heart.y - AT.y).toBeGreaterThan(-3);
    }
  });
});

describe('the dry ones', () => {
  it('have no glue anywhere', () => {
    for (const pattern of ['loose', 'funnel'] as const) for (const seed of SEEDS) expect(Math.max(...webOf(pattern, seed).glue)).toBe(0);
  });

  it('are what their spiders make: long threads and few knots, or a close sheet with a tube at its edge', () => {
    for (const seed of SEEDS) {
      const cellar = webOf('loose', seed), grass = webOf('funnel', seed), size = (web: Web): number => mean(Array.from({ length: threadsIn(web) }, (_, i) => long(web, i)));
      expect(threadsIn(grass)).toBeGreaterThan(threadsIn(cellar) * 1.2);
      expect(size(cellar)).toBeGreaterThan(size(grass));
      // The grass spider waits at the edge, in the mouth of her tube.
      const at = place(grass, grass.heart);
      expect(Math.hypot(at.x, at.z)).toBeGreaterThan(grass.across * 0.25);
    }
  });

  it('and that sheet is cloth between its threads: all of it but its mouth, with the side up that she walks on, and down in the tube the side toward its middle', () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const web = webOf('funnel', seed), { of, how } = web.cloth!, wide = PLANS.funnel.mouth, deep = (k: number): number => how[k * 2], ring = Array.from({ length: web.held.length }, (_, k) => k).filter((k) => deep(k) === 0 && how[k * 2 + 1] === 1), mouth = v3(mean(ring.map((k) => web.knots[k * 3])), 0, mean(ring.map((k) => web.knots[k * 3 + 2])));
      expect(of.length % 3).toBe(0);
      expect(how.length).toBe(2 * web.held.length);
      let sheet = 0, tube = 0, last = Infinity;
      for (let i = 0; i < of.length; i += 3) {
        const three = [of[i], of[i + 1], of[i + 2]], [a, b, c] = three.map((k) => place(web, k)), up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
        expect(new Set(three).size).toBe(3);
        const depth = Math.max(...three.map(deep));
        // What lies deepest is drawn first.
        expect(depth).toBeLessThanOrEqual(last + 1e-6);
        last = depth;
        if (depth > 0) {
          tube += 1;
          continue;
        }
        expect(up).toBeGreaterThan(0);
        sheet += up / 2;
        expect(Math.hypot((a.x + b.x + c.x) / 3 - mouth.x, (a.z + b.z + c.z) / 3 - mouth.z)).toBeGreaterThan(0.65 * wide);
      }
      expect(tube).toBeGreaterThan(200);
      // Nor does a thread run over its mouth.
      for (const i of each(web, 'sheet')) {
        if (deep(web.from[i]) > 0 || deep(web.to[i]) > 0) continue;
        const a = place(web, web.from[i]), b = place(web, web.to[i]), dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((mouth.x - a.x) * dx + (mouth.z - a.z) * dz) / Math.max(1e-9, dx * dx + dz * dz)));
        expect(Math.hypot(a.x + dx * t - mouth.x, a.z + dz * t - mouth.z)).toBeGreaterThan(0.6 * wide);
      }
      // Hardly anything of it is left open.
      const rim = each(web, 'frame').map((i) => place(web, web.from[i])), all = Math.PI * mean(rim.map(({ x, z }) => Math.hypot(x, z))) ** 2;
      expect(sheet).toBeGreaterThan(0.85 * all);
      expect(sheet).toBeLessThan(1.05 * all);
      for (const h of how) expect(h).toBeGreaterThanOrEqual(0);
      for (const h of how) expect(h).toBeLessThanOrEqual(1);
    }
    for (const pattern of ['wheel', 'tangle', 'loose'] as const) expect(webOf(pattern, 1).cloth).toBeUndefined();
  });
});
