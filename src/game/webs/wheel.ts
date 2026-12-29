/**
 * THE WHEEL of the garden spider of Hawaiʻi (Argiope appensa), built in the order she builds it.
 *
 *   the frame     from hold to hold round the middle, a corner before each, and where a corner is sharp another thread across it
 *   the spokes    from the hub to the frame, closer to one another below than above, and no two gaps alike
 *   the hub       a fine net, and a few tight dry turns round it. She sits there head down
 *   nothing       all round the hub, but for the spokes: the free zone, through which she changes sides
 *   the spiral    from there out to near the frame, evenly. The hub is above the middle, for down she runs faster than up: so there are more turns below it, and the outermost don't go all the way round but turn back
 *   the ribbons   white zigzags between two spokes, up to four of them, that make an X with her in its middle
 *
 * It isn't quite flat: its holds are where they are, and it hangs between them like a cloth.
 *
 * Pure.
 */
import { cross, dot, normalize, v3, type Vec3 } from '../vec';
import { PLANS, SILK, type Site } from './contract';
import { between, count, halves, roundIt, tie, type Net } from './net';
import type { Steps } from './steps';

const TAU = 2 * Math.PI, UP = v3(0, 1, 0), { wheel: PLAN } = PLANS;
/** A corner stands so much farther out than the spiral goes there, and one blunter than this needs no thread across it, rad. That one runs so far out, against the spiral. */
const CORNER = 1.34, SHARP = 2.25, ACROSS = 1.07;
/** The widest it can span without a hold, rad: any wider, and the frame would run through the hub. */
const SPAN = 2.45;
/** What goes from a corner to its hold carries two sides of the frame, and is pulled so much harder than they are. */
const MOORED = 1.7;
/** Knots round the very middle of the hub. */
const INNER = 8;

interface Flat {
  readonly u: number;
  readonly v: number;
}
/** One straight piece of the frame, between two knots, and what is fastened to it on the way. */
interface Edge {
  readonly a: number;
  readonly b: number;
  readonly on: { readonly t: number; readonly knot: number }[];
}

/** The two ways across something that faces there: level, and up. */
export function acrossOf(faces: Vec3): { readonly u: Vec3; readonly v: Vec3 } {
  const u = normalize(cross(v3(), UP, faces), v3(1, 0, 0));
  return { u, v: normalize(cross(v3(), faces, u)) };
}

/** The knot of its hub, or -1: there it can't hang. */
export function* wheel(net: Net, { at, faces, across, holds }: Site, random: () => number): Steps<number> {
  const { u, v } = acrossOf(faces), flat = (knot: number): Flat => ({ u: dot(net.where(knot), u), v: dot(net.where(knot), v) });
  const seen = holds.map(({ at: h, strong }) => {
    const to = v3(h.x - at.x, h.y - at.y, h.z - at.z), a = dot(to, u), b = dot(to, v);
    return { to, angle: Math.atan2(b, a), far: Math.hypot(a, b), strong };
  });
  /** How far out the spiral goes, one way and another: more below than above. */
  const off = (1 - PLAN.above) / (1 + PLAN.above), reach = (angle: number): number => (across / 2) * (1 - off * Math.sin(angle));

  // ---- The frame ------------------------------------------------------------------------
  const picked = roundIt(seen, count(PLAN.holds, random));
  if (picked.length < 3 || picked.some((i, k) => (((seen[picked[(k + 1) % picked.length]].angle - seen[i].angle) % TAU) + TAU) % TAU > SPAN)) return -1;
  const corners = picked.map((i) => {
    const { to, angle, far } = seen[i], out = reach(angle) * CORNER, hold = net.hold(i);
    if (far < out + 1.5) return hold;
    const corner = net.knot((to.x * out) / far, (to.y * out) / far, (to.z * out) / far);
    net.thread(corner, hold, 'frame', { pull: SILK.frame.pull * MOORED });
    return corner;
  });
  const edges: Edge[] = corners.map((a, k) => ({ a, b: corners[(k + 1) % corners.length], on: [] })), point = ({ a, b }: Edge, t: number): Vec3 => {
    const p = net.where(a), q = net.where(b);
    return v3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t);
  };
  const fasten = (edge: Edge, t: number): number => {
    const { x, y, z } = point(edge, t), knot = net.knot(x, y, z);
    edge.on.push({ t, knot });
    return knot;
  };
  const cuts = corners.flatMap((corner, k): Edge[] => {
    const before = edges[(k + corners.length - 1) % corners.length], after = edges[k], c = flat(corner), p = flat(before.a), q = flat(after.b), lp = Math.hypot(p.u - c.u, p.v - c.v), lq = Math.hypot(q.u - c.u, q.v - c.v);
    const angle = Math.acos(Math.max(-1, Math.min(1, ((p.u - c.u) * (q.u - c.u) + (p.v - c.v) * (q.v - c.v)) / (lp * lq)))), far = Math.hypot(c.u, c.v), out = reach(Math.atan2(c.v, c.u)) * ACROSS, long = (far - out) / Math.cos(angle / 2);
    if (angle > SHARP || long < 2) return [];
    const [a, b] = [Math.min(long * (0.85 + 0.3 * random()), 0.42 * lp), Math.min(long * (0.85 + 0.3 * random()), 0.42 * lq)];
    return [{ a: fasten(before, 1 - a / lp), b: fasten(after, b / lq), on: [] }];
  });

  // ---- The spokes ------------------------------------------------------------------------
  const many = count(PLAN.spokes, random), gaps: number[] = [], turn = random() * TAU;
  for (let j = 0, angle = turn; j < many; j += 1) {
    gaps.push((1 + 0.26 * Math.sin(angle)) * (0.8 + 0.4 * random()));
    angle += TAU / many;
  }
  const all = gaps.reduce((a, b) => a + b, 0), angles: number[] = [];
  gaps.reduce((angle, gap) => {
    angles.push(angle);
    return angle + (gap / all) * TAU;
  }, turn);
  const spokes = angles.map((angle, j) => {
    // Out from the hub to whatever of the frame comes first.
    const du = Math.cos(angle), dv = Math.sin(angle);
    let end: { edge: Edge; t: number; far: number } | null = null;
    for (const edge of [...edges, ...cuts]) {
      const p = flat(edge.a), q = flat(edge.b), eu = q.u - p.u, ev = q.v - p.v, turns = du * ev - dv * eu;
      if (Math.abs(turns) < 1e-9) continue;
      const far = (p.u * ev - p.v * eu) / turns, t = (p.u * dv - p.v * du) / turns;
      if (far > 0 && t >= 0 && t <= 1 && (end === null || far < end.far)) end = { edge, t, far };
    }
    if (end === null) return null;
    const { edge, t, far } = end, wide = ((gaps[j] + gaps[(j + many - 1) % many]) / 2 / all) * TAU;
    return { angle, far, wide, end: fasten(edge, t), on: [] as { readonly r: number; readonly knot: number }[] };
  });
  if (spokes.some((s) => s === null)) return -1;
  const spoke = spokes as readonly NonNullable<(typeof spokes)[number]>[];
  /** A knot on one of them, so far out. */
  const knotOn = (j: number, r: number): number => {
    const { end, far, on } = spoke[j], { x, y, z } = net.where(end), s = r / far, knot = net.knot(x * s, y * s, z * s);
    on.push({ r, knot });
    return knot;
  };

  yield;
  // ---- The hub ---------------------------------------------------------------------------
  // A small net with nothing open in its middle. The spokes hang on it, so it is pulled as hard as they are together.
  const heart = net.knot(0, 0, 0), inner = Array.from({ length: INNER }, (_, i) => {
    const a = ((i + 0.6 * random()) / INNER) * TAU, r = PLAN.hub * (0.42 + 0.2 * random());
    return net.knot((u.x * Math.cos(a) + v.x * Math.sin(a)) * r, (u.y * Math.cos(a) + v.y * Math.sin(a)) * r, (u.z * Math.cos(a) + v.z * Math.sin(a)) * r);
  });
  const fine = { apart: [0.2, 0.2] as const, rank: 0 }, taut = { ...fine, pull: (SILK.spoke.pull * many) / INNER }, starts = spoke.map((_, j) => knotOn(j, PLAN.hub * (0.8 + 0.5 * random())));
  inner.forEach((knot, i) => {
    net.thread(knot, inner[(i + 1) % INNER], 'hub', { ...taut, pull: taut.pull * 0.5 });
    net.thread(knot, heart, 'hub', { ...taut, pull: taut.pull * 0.55 });
  });
  starts.forEach((knot, j) => {
    const [first, second] = [...inner].sort((a, b) => net.long(a, knot) - net.long(b, knot));
    net.thread(first, knot, 'spoke', { ...fine, rank: j % 2 === 0 ? 1 : 0 });
    if (j % 2 === 0) net.thread(second, knot, 'hub', fine);
  });
  let along = 0;
  /** One turn after the other, each beginning where the last one ends. `at`: how far out turn `k` is on spoke `j`, or null: it doesn't go there. `gone`: that piece of it is no more. */
  const wind = (at: (k: number, j: number) => number | null, sort: 'hub' | 'spiral', slack: () => number, gone: (from: number, to: number) => boolean = () => false): void => {
    let was: number | null = null;
    for (let k = 0; ; k += 1) {
      let some = false;
      for (let j = 0; j < many; j += 1) {
        const r = at(k, j), knot = r === null ? null : knotOn(j, r);
        if (r !== null && knot !== null) {
          some = true;
          if (was !== null && !gone(was, knot)) {
            const gap = (at(k + 1, j) ?? r + (r - (at(k - 1, j) ?? r - PLAN.gap))) - r;
            net.thread(was, knot, sort, { glue: sort === 'spiral' ? [0, 1] : [0, 0], slack: slack(), along, apart: [gap, gap], rank: halves(k + 1) });
            along += net.long(was, knot);
          }
        }
        was = knot;
      }
      if (!some) return;
    }
  };
  const uneven = spoke.map(() => Array.from({ length: PLAN.turns + 1 }, () => 1 + 0.1 * (random() - 0.5)));
  wind((k, j) => (k < 0 || k >= PLAN.turns ? null : PLAN.hub * 1.3 + PLAN.tight * (k + j / many) * uneven[j][k]), 'hub', () => 0);

  yield;
  // ---- The spiral ------------------------------------------------------------------------
  // She feels for the last turn with a leg and sets the next beside it, so no turn is quite as far off as the one before, and what is off on one spoke is so on the next few as well.
  const uneven2 = Array.from({ length: 80 }, () => [random() - 0.5, random() - 0.5, random() * TAU] as const), first = PLAN.hub * 1.3 + PLAN.tight * PLAN.turns + PLAN.free * (0.85 + 0.3 * random()), rows = spoke.map(({ angle, far }, j) => {
    const last = Math.min(far * (1 - PLAN.margin) - 0.4, reach(angle) * (1.08 + 0.05 * random())), gap = (r: number, k: number): number => {
      const [all, some, from] = uneven2[k % uneven2.length];
      return PLAN.gap * (0.74 + (0.62 * r) / across) * (1 - 0.1 * Math.sin(angle)) * (1 + PLAN.uneven * (all + some * Math.sin(3 * angle + from)));
    }, out: number[] = [];
    for (let r = first + gap(first, 0) * (j / many), k = 0; r < last; r += gap(r, k += 1)) out.push(r + PLAN.gap * 0.16 * (random() - 0.5));
    return out;
  });
  // Most of it is tight, and here and there a piece hangs through.
  // Something has flown through it here and there: most of what was there is gone, and she has drawn a thread or two across.
  const holes = Array.from({ length: count(PLAN.holes, random) }, () => {
    const a = random() * TAU, r = reach(a) * (0.35 + 0.5 * random());
    return { u: r * Math.cos(a), v: r * Math.sin(a), r: between(PLAN.hole, random) };
  });
  wind((k, j) => rows[j][k] ?? null, 'spiral', () => (random() < PLAN.loose ? 0.09 + 0.13 * random() : 0.008 + 0.035 * random()), (from, to) => {
    const p = flat(from), q = flat(to);
    return holes.some((h) => Math.hypot((p.u + q.u) / 2 - h.u, (p.v + q.v) / 2 - h.v) < h.r) && random() < 0.8;
  });
  yield;
  for (const h of holes) for (let n = count([1, 3], random), a = random() * TAU; n > 0; n -= 1, a += 1 + random()) {
    const out = h.r * 1.15, rim = (way: number): Vec3 => v3(u.x * (h.u + Math.cos(way) * out) + v.x * (h.v + Math.sin(way) * out), u.y * (h.u + Math.cos(way) * out) + v.y * (h.v + Math.sin(way) * out), u.z * (h.u + Math.cos(way) * out) + v.z * (h.v + Math.sin(way) * out));
    tie(net, rim(a), rim(a + 2.4 + 1.4 * random()), 2.5, 'tangle', h.r, { slack: 0.05 * random() });
  }
  // Where a turn doesn't go on to the next spoke she has turned back there: it runs along that spoke to the turn after it, by twos on one side and by the other twos on the other, and is one thread from its beginning to its end.
  spoke.forEach(({ on }, j) => {
    const turns = on.filter(({ r }) => r >= first - 1e-6), next = [rows[(j + 1) % many].length, rows[(j + many - 1) % many].length], shift = [j === many - 1 ? 1 : 0, j === 0 ? -1 : 0];
    [0, 1].forEach((side) => {
      for (let k = Math.max(0, next[side] - shift[side]) + side; k + 1 < rows[j].length; k += 2) {
        const [a, b] = [k, k + 1].map((i) => turns.find(({ r }) => r === rows[j][i])?.knot);
        if (a !== undefined && b !== undefined) net.thread(a, b, 'spiral', { glue: [0, 1], slack: 0.12, apart: [0.4, 0.4], rank: 0 });
      }
    });
  });

  yield;
  // ---- The ribbons -----------------------------------------------------------------------
  const arms = [-1, 1].flatMap((up) => [-1, 1].map((side) => ({ up, side, by: random() + (up < 0 ? 0 : 0.55) }))).sort((a, b) => a.by - b.by).slice(0, count(PLAN.arms, random));
  for (const { up, side } of arms) {
    const angle = up * (TAU / 4) + side * (0.42 + 0.22 * random()), into = (j: number): number => (((angle - spoke[j].angle) % TAU) + TAU) % TAU, a = spoke.reduce((best, _, j) => (into(j) < into(best) ? j : best), 0), sides = [a, (a + 1) % many], long = between(PLAN.arm, random);
    const knots: number[] = [];
    for (let r = first * 0.42, i = 0; r < long; i += 1) {
      knots.push(knotOn(sides[i % 2], r));
      r += PLAN.zigzag * (0.8 + 0.4 * random()) * (0.75 + 0.09 * r);
    }
    net.line(knots, 'ribbon');
  }

  // Now each spoke is known from its beginning to its end, and the frame with all that is fastened to it.
  spoke.forEach(({ on, end, far, wide }, j) => {
    const line = [...on].sort((p, q) => p.r - q.r);
    for (let i = 0, run = 0; i < line.length; i += 1) {
      const { r, knot } = line[i], next = line[i + 1] ?? { r: far, knot: end };
      if (next.r - r < 1e-6) continue;
      net.thread(knot, next.knot, 'spoke', { along: run, apart: [r * wide, next.r * wide], rank: halves(j) });
      run += next.r - r;
    }
  });
  for (const { a, b, on } of [...edges, ...cuts]) net.line([a, ...[...on].sort((p, q) => p.t - q.t).map(({ knot }) => knot), b], 'frame');
  yield* net.settles();
  return heart;
}
