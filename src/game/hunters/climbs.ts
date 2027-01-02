/**
 * THE WAY OVER AN ANIMAL'S BODY, from where somebody is on it to her seat, or down to the ground (`control/Passenger.ts`; Joshua, 2026-12-31: “My ant continues crawling naturally along the leg and body”).
 *
 * IT IS FOUND ONCE, on the animal as it stands still, and written down by its parts (`perches.ts`). However it holds itself later, the way bends with it. It follows from the kind and the two ends alone, so every phone finds the same one.
 *
 *   ON A LEG      along it, and round to its upper side as she goes
 *   ON THE TRUNK  over the skin by the shortest way there is. First from spot to spot of a net over all of it, where it costs more to pass close by a hip, and then that is drawn tight like a thread, which keeps outside of the body and of its legs
 *   ON A MANDIBLE toward the head, as on a leg toward the hip
 *   ON A WING     along it to its hinge, on the side of it she is on, and from there over the trunk
 *   DOWN          to the foot that is nearest by that way, but for its first two
 *
 * Pure.
 */
import { RIDE } from '../control/ride';
import { normalize, v3, type Vec3 } from '../vec';
import type { PartsKey } from './contract';
import { BODIES, sizeOf, type Jointed } from './bodies';
import type { Egg } from './moves';
import { barGap, carried, eggGap, limbOf, limbsOf, perchAt, pointed, wingOf, type Perch } from './perches';
import { BARS } from './places';
import type { Rig } from './rig';

/** So near to one another, of its length, the spots of a way are, and no nearer than that on a tiny one's leg. */
const DENSE = 0.012;
/** In a net: how near its spots are to one another, of its length and of the thinnest of the egg, how many there are at the most on one egg, and with how many others each is tied. */
const NET = [0.05, 0.55] as const, MOST = 240, TIES = 10, BRIDGES = 14;
/** Close by a hip it costs so many times as much, and close is so much of its length. A thread keeps half as far off. */
const HIPS = 5, CLOSE = 0.06;
/** So near to the trunk, of its length, she steps over onto it from a leg: where that goes in it moves too much. */
const OVER = 0.03;
/** So often it is pulled at. */
const PULLS = 260;

/** One spot of a way. `n`: the way out of the skin there, in the same measure as `at`. */
interface Spot extends Perch {
  readonly n: readonly [number, number, number];
}

const way = v3();

/** The trunk of one that stands still: how far from its skin, and out of it. Where two parts are near, out of both. */
function trunkGap(eggs: readonly Egg[], p: Vec3, out: Vec3, soft = 0): number {
  let least = Infinity, x = 0, y = 0, z = 0;
  for (const egg of eggs) least = Math.min(least, eggGap(egg, p.x, p.y, p.z, way));
  for (const egg of eggs) {
    const gap = eggGap(egg, p.x, p.y, p.z, way), k = soft > 0 ? Math.exp(-(gap - least) / soft) : Number(gap === least);
    x += way.x * k;
    y += way.y * k;
    z += way.z * k;
  }
  out.x = x;
  out.y = y;
  out.z = z;
  normalize(out);
  return least;
}
const nearest = (eggs: readonly Egg[], p: Vec3): number => {
  let best = 0, least = Infinity;
  eggs.forEach((egg, i) => {
    const gap = eggGap(egg, p.x, p.y, p.z, way);
    if (gap < least) [best, least] = [i, gap];
  });
  return best;
};

interface Net {
  readonly rig: Rig;
  readonly at: readonly Vec3[];
  /** To which others each is tied, and what the way there costs. */
  readonly ties: readonly (readonly (readonly [to: number, cost: number])[])[];
}
const nets = new Map<PartsKey, Net>();
/** How near a spot is to a leg, but for this one: from the middle of each of its pieces out. And out of that leg. */
function legGap(key: PartsKey, rig: Rig, p: Vec3, but: number, out: Vec3): number {
  const { legs } = BODIES[key], own = v3();
  let least = Infinity;
  for (let i = 0; i < legs.length; i += 1) {
    if (i === but) continue;
    for (const q of [0, 1] as const) {
      const j = legs[i].joint + q, k = j * 3, o = j * 9, { p: at, r } = rig, dx = p.x - at[k], dy = p.y - at[k + 1], dz = p.z - at[k + 2];
      const gap = barGap(BARS[key][q], legs[i].long[q], r[o] * dx + r[o + 1] * dy + r[o + 2] * dz, r[o + 3] * dx + r[o + 4] * dy + r[o + 5] * dz, r[o + 6] * dx + r[o + 7] * dy + r[o + 8] * dz, own);
      if (gap >= least) continue;
      least = gap;
      out.x = r[o] * own.x + r[o + 3] * own.y + r[o + 6] * own.z;
      out.y = r[o + 1] * own.x + r[o + 4] * own.y + r[o + 7] * own.z;
      out.z = r[o + 2] * own.x + r[o + 5] * own.y + r[o + 8] * own.z;
    }
  }
  return least;
}
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function netOf(key: PartsKey): Net {
  const made = nets.get(key);
  if (made !== undefined) return made;
  const { eggs, rest, long } = BODIES[key], rig = rest(), at: Vec3[] = [], on: number[] = [], out = v3();
  eggs.forEach((egg, e) => {
    const { at: [x, y, z], r: [a, b, c] } = egg, h = Math.min(NET[0] * long, NET[1] * Math.min(a, b, c)), area = (4 * Math.PI * (a * b + a * c + b * c)) / 3, n = Math.min(MOST, Math.ceil(area / (h * h)));
    for (let i = 0; i < n; i += 1) {
      const up = 1 - (2 * i + 1) / n, w = Math.sqrt(1 - up * up), turn = i * 2.399963229728653, p = v3(x + a * w * Math.cos(turn), y + b * up, z + c * w * Math.sin(turn));
      if (eggs.some((other, o) => o !== e && eggGap(other, p.x, p.y, p.z, way) < 0)) continue;
      at.push(p);
      on.push(e);
    }
  });
  const dear = at.map((p) => {
    const gap = legGap(key, rig, p, -1, out);
    return 1 + HIPS * Math.min(1, Math.max(0, 1 - gap / (CLOSE * long)));
  }), ties: [number, number][][] = at.map(() => []), tie = (a: number, b: number): void => {
    const cost = apart(at[a], at[b]) * (dear[a] + dear[b]) * 0.5;
    ties[a].push([b, cost]);
    ties[b].push([a, cost]);
  };
  for (let i = 0; i < at.length; i += 1) for (const { j } of nearestTo(at, at[i], TIES + 1, (o) => on[o] === on[i])) if (j !== i) tie(i, j);
  // From one egg to the next, where the two are nearest.
  for (let e = 0; e + 1 < eggs.length; e += 1) {
    const pairs: [number, number, number][] = [];
    for (let i = 0; i < at.length; i += 1) if (on[i] === e) for (const { j, far } of nearestTo(at, at[i], 1, (o) => on[o] === e + 1)) pairs.push([far, i, j]);
    for (const [, a, b] of pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, BRIDGES * 2)) tie(a, b);
  }
  const net: Net = { rig, at, ties };
  nets.set(key, net);
  return net;
}
function nearestTo(all: readonly Vec3[], p: Vec3, many: number, counts: (i: number) => boolean): readonly { readonly j: number; readonly far: number }[] {
  const best: { j: number; far: number }[] = [];
  for (let j = 0; j < all.length; j += 1) {
    if (!counts(j)) continue;
    const far = apart(all[j], p);
    if (best.length === many && far >= best[many - 1].far) continue;
    let i = best.length;
    while (i > 0 && best[i - 1].far > far) i -= 1;
    best.splice(i, 0, { j, far });
    if (best.length > many) best.pop();
  }
  return best;
}

/** What the way from there to each spot of the net costs, and from which spot one comes to it. */
function costs({ at, ties }: Net, from: Vec3): { readonly cost: Float64Array; readonly by: Int32Array } {
  const cost = new Float64Array(at.length).fill(Infinity), by = new Int32Array(at.length).fill(-1), done = new Uint8Array(at.length);
  for (const { j, far } of nearestTo(at, from, 6, () => true)) cost[j] = far;
  for (;;) {
    let i = -1;
    for (let j = 0; j < cost.length; j += 1) if (done[j] === 0 && cost[j] < Infinity && (i < 0 || cost[j] < cost[i])) i = j;
    if (i < 0) return { cost, by };
    done[i] = 1;
    for (const [j, more] of ties[i]) if (cost[i] + more < cost[j] - 1e-12) {
      cost[j] = cost[i] + more;
      by[j] = i;
    }
  }
}
const costTo = (net: Net, { cost }: ReturnType<typeof costs>, to: Vec3): { readonly last: number; readonly cost: number } => {
  let last = -1, least = Infinity;
  for (const { j, far } of nearestTo(net.at, to, 6, () => true)) if (cost[j] + far < least) [last, least] = [j, cost[j] + far];
  return { last, cost: least };
};

/** Over the trunk from one spot of it to another. `but`: the leg she comes from or goes to, which is in nobody's way. Null: there is no way. */
function across(key: PartsKey, from: Vec3, to: Vec3, but: number, all = costs(netOf(key), from)): Spot[] | null {
  const net = netOf(key), { eggs, long } = BODIES[key], { last } = costTo(net, all, to);
  if (last < 0) return null;
  const line: Vec3[] = [to];
  for (let i = last; i >= 0; i = all.by[i]) line.unshift(net.at[i]);
  line.unshift(from);
  // As many spots as it takes, all equally far from one another.
  const far = line.slice(1).reduce((sum, p, i) => sum + apart(p, line[i]), 0), n = Math.max(2, Math.ceil(far / (DENSE * long))), p: Vec3[] = [], out = v3();
  for (let i = 0, k = 0, gone = 0; i <= n; i += 1) {
    const want = (far * i) / n;
    while (k < line.length - 2 && gone + apart(line[k], line[k + 1]) < want) gone += apart(line[k], line[k += 1]);
    const t = Math.min(1, Math.max(0, (want - gone) / (apart(line[k], line[k + 1]) || 1)));
    p.push(v3(line[k].x + (line[k + 1].x - line[k].x) * t, line[k].y + (line[k + 1].y - line[k].y) * t, line[k].z + (line[k + 1].z - line[k].z) * t));
  }
  const pushed = (q: Vec3): void => {
    const hip = legGap(key, net.rig, q, but, out), room = CLOSE * long * 0.5 - hip;
    if (room > 0) {
      q.x += out.x * room;
      q.y += out.y * room;
      q.z += out.z * room;
    }
    for (let j = 0; j < 2; j += 1) {
      const gap = trunkGap(eggs, q, out);
      if (gap >= 0) break;
      q.x -= out.x * gap;
      q.y -= out.y * gap;
      q.z -= out.z * gap;
    }
  };
  for (let round = 0; round < PULLS; round += 1) for (let i = 1 + (round & 1); i < n; i += 2) {
    const a = p[i - 1], b = p[i + 1], q = p[i];
    q.x = (a.x + b.x) / 2;
    q.y = (a.y + b.y) / 2;
    q.z = (a.z + b.z) / 2;
    pushed(q);
  }
  return p.map((q) => {
    trunkGap(eggs, q, out, 0.02 * long);
    return { ...perchAt(nearest(eggs, q), q.x, q.y, q.z), n: [out.x, out.y, out.z] as const };
  });
}

/** Where a spot of the trunk, or of a leg, is while the animal stands still. */
function atRest(key: PartsKey, { part, at: [x, y, z] }: Perch): Vec3 {
  const to = new Float64Array(3);
  carried({ rig: netOf(key).rig, kind: BODIES[key] }, part, x, y, z, to);
  return v3(to[0], to[1], to[2]);
}

/** Along a leg from so far on it, and round to its upper side: toward its hip until the trunk is right there, or to its tip. */
function along(key: PartsKey, leg: number, from: { readonly piece: 0 | 1 | 2; readonly z: number; readonly turn: number }, down: boolean): Spot[] {
  const { eggs, long } = BODIES[key], limb = limbsOf(key)[leg], out: Spot[] = [], step = DENSE * long, n = v3();
  let { piece, z, turn } = from;
  for (;;) {
    const { r: [ra, rb], long: L } = limb[piece], r = ra + (rb - ra) * (z / L), s = Math.sin(turn), c = Math.cos(turn), spot: Spot = { ...perchAt(eggs.length + leg * 3 + piece, s * r, c * r, z), n: [s, c, 0] };
    out.push(spot);
    if (!down && piece === 0 && (z <= 0 || trunkGap(eggs, atRest(key, spot), n) <= OVER * long)) return out;
    if (down && piece === 2 && z >= L) return out;
    turn -= Math.sign(turn) * Math.min(Math.abs(turn), step / (1.5 * r));
    if (down ? z >= L : z <= 0) {
      piece = (piece + (down ? 1 : -1)) as 0 | 1 | 2;
      z = down ? 0 : limb[piece].long;
    } else z = down ? Math.min(L, z + step) : Math.max(0, z - step);
  }
}
const onLeg = ({ piece, at: [x, y, z] }: { readonly piece: 0 | 1 | 2; readonly at: readonly [number, number, number] }, long: number): { readonly piece: 0 | 1 | 2; readonly z: number; readonly turn: number } => ({ piece, z: Math.min(long, Math.max(0, z)), turn: Math.atan2(x, y) });
/** Over a wing to its hinge, straight, and on the side of it she is on. */
function offWing(key: PartsKey, { part, at: [x, y, z] }: Perch): Spot[] {
  const { pads, long } = BODIES[key], { at: [px, py, pz], r: [a, b, c] } = pads[wingOf(key, part) ?? 0], side = y < py ? -1 : 1, far = Math.hypot(x, z - ROOT * c), n = Math.max(1, Math.ceil(far / (DENSE * long))), out = v3();
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = x * (1 - t), w = z + (ROOT * c - z) * t, flat = Math.min(1, ((u - px) / a) ** 2 + ((w - pz) / c) ** 2), spot = perchAt(part, u, py + side * b * Math.sqrt(1 - flat), w);
    eggGap(pads[0], spot.at[0], spot.at[1], spot.at[2], out);
    return { ...spot, n: [out.x, out.y, out.z] as const };
  });
}
/** Right on the skin of the trunk where a leg goes into it. */
function rootOf(key: PartsKey, spot: Spot): Vec3 {
  const { eggs } = BODIES[key], p = atRest(key, spot), out = v3();
  for (let i = 0; i < 6; i += 1) {
    const gap = trunkGap(eggs, p, out);
    p.x -= out.x * gap;
    p.y -= out.y * gap;
    p.z -= out.z * gap;
  }
  return p;
}

/** So near to its hinge, a share of half its length, she steps off a wing. */
const ROOT = 0.06;
const a = new Float64Array(3);

export class Way {
  /** How far along each of its spots is, and all of it, cm of the plan. */
  private readonly far: readonly number[];
  readonly long: number;
  /** The leg it goes along, or -1: none. */
  readonly leg: number;

  constructor(key: PartsKey, readonly spots: readonly Spot[]) {
    const far = [0];
    for (let i = 1; i < spots.length; i += 1) far.push(far[i - 1] + apart(atRest(key, spots[i - 1]), atRest(key, spots[i])));
    this.far = far;
    this.long = far[far.length - 1];
    this.leg = spots.reduce((leg, { part }) => Math.max(leg, limbOf(key, part)?.leg ?? -1), -1);
  }

  /** The spot of it that is the last before there. */
  private before(along: number): number {
    const { far } = this;
    let i = 0, top = far.length - 1;
    while (top - i > 1) {
      const mid = (i + top) >> 1;
      if (far[mid] <= along) i = mid;
      else top = mid;
    }
    return i;
  }

  /** On which part that is, so far along it. */
  partAt(along: number): number {
    const i = this.before(along);
    return this.spots[along >= this.long ? this.spots.length - 1 : i].part;
  }

  /** So far along it: where that is in the animal's frame just now, and out of the skin. */
  at(moves: Jointed, along: number, p: Vec3, n: Vec3): void {
    const { far, spots } = this, i = this.before(along), top = Math.min(i + 1, far.length - 1);
    const t = top === i ? 0 : Math.min(1, Math.max(0, (along - far[i]) / (far[top] - far[i] || 1)));
    p.x = p.y = p.z = n.x = n.y = n.z = 0;
    for (const [k, w] of [[i, 1 - t], [top, t]] as const) {
      if (w === 0) continue;
      const { part, at: [x, y, z], n: [nx, ny, nz] } = spots[k];
      carried(moves, part, x, y, z, a);
      pointed(moves, part, nx, ny, nz, way);
      p.x += a[0] * w;
      p.y += a[1] * w;
      p.z += a[2] * w;
      n.x += way.x * w;
      n.y += way.y * w;
      n.z += way.z * w;
    }
    normalize(n);
  }
}

const join = (up: Spot[], over: Spot[] | null): Spot[] | null => (over === null ? null : [...up, ...over]);
const ways = new Map<string, Way>();

/** From there to a spot of its trunk, or (null) down to the ground. With no way at all she stays where she is: then it is no longer than nothing. */
export function wayOver(key: PartsKey, from: Perch, to: Perch | null): Way {
  const name = `${key}|${from.part}|${from.at.join()}|${to === null ? '' : `${to.part}|${to.at.join()}`}`, known = ways.get(name);
  if (known !== undefined) return known;
  const { legs } = BODIES[key], limb = limbOf(key, from.part), begins = limb === null ? null : onLeg({ piece: limb.piece, at: from.at }, limbsOf(key)[limb.leg][limb.piece].long), isLeg = limb !== null && limb.leg < legs.length, isWing = wingOf(key, from.part) !== null, out = v3();
  let spots: Spot[] | null = null;
  if (to !== null && limbOf(key, to.part) === null && wingOf(key, to.part) === null) {
    if (isWing) {
      const off = offWing(key, from);
      spots = join(off, across(key, rootOf(key, off[off.length - 1]), atRest(key, to), -1));
    } else if (limb === null || begins === null) spots = across(key, atRest(key, from), atRest(key, to), -1);
    else {
      const up = along(key, limb.leg, begins, false);
      spots = join(up, across(key, rootOf(key, up[up.length - 1]), atRest(key, to), limb.leg));
    }
  } else if (to === null && isLeg && begins !== null) spots = along(key, limb.leg, begins, true);
  else if (to === null) {
    // From a mandible over its root first, and from a wing over its hinge.
    const first = isWing ? offWing(key, from) : limb === null || begins === null ? [] : along(key, limb.leg, begins, false), at = first.length === 0 ? atRest(key, from) : rootOf(key, first[first.length - 1]), all = costs(netOf(key), at);
    let best: { readonly up: Spot[]; readonly leg: number } | null = null, least = Infinity;
    // Not by its first two legs: some of them hold those up to feel about with.
    for (let i = 2; i < legs.length; i += 1) {
      const up = along(key, i, { piece: 2, z: legs[i].long[2], turn: 0 }, false), { cost } = costTo(netOf(key), all, rootOf(key, up[up.length - 1]));
      if (cost >= least) continue;
      least = cost;
      best = { up, leg: i };
    }
    if (best !== null) spots = join(first, across(key, at, rootOf(key, best.up[best.up.length - 1]), best.leg, all))?.concat(best.up.reverse()) ?? null;
  }
  if (spots === null) {
    const { eggs } = BODIES[key];
    const wing = wingOf(key, from.part);
    if (wing !== null) eggGap(BODIES[key].pads[wing], ...from.at, out);
    else if (limb === null) trunkGap(eggs, atRest(key, from), out);
    else {
      const { r, long } = limbsOf(key)[limb.leg][limb.piece];
      barGap(r, long, ...from.at, out);
    }
    spots = [{ ...from, n: [out.x, out.y, out.z] }];
  }
  const made = new Way(key, spots);
  if (ways.size > 60) ways.clear();
  ways.set(name, made);
  return made;
}

/** How much of its back looks up enough to lie on, and how far apart two lie there, of their length: side by side, and one behind the other. Where that gives out they lie on its sides as well, and closer, between the others. */
const LEVEL = 0.4, SIDES = 0.12, BESIDE = 0.5, BEHIND = 1.05;

const seatOf = (key: PartsKey): readonly [number, number] | undefined => (RIDE.seat as Partial<Record<PartsKey, readonly [number, number]>>)[key] ?? RIDE.rides.seats[key];

/** Where somebody so long, cm, can lie on one of such a size: the best place first (`seat` and `seats` in `data/ride.json`), and then the others by how near to that they are. Nobody has a place there on a kind that isn't in the list. */
export function seatsOn(key: PartsKey, length: number, size: number): readonly Perch[] {
  const seat = seatOf(key), { eggs } = BODIES[key], scale = sizeOf(key), l = length / (size * scale), all: { readonly perch: Perch; readonly off: number }[] = [];
  if (seat === undefined) return [];
  const at = (x: number, z: number, least: number): Perch | null => {
    let best = -1, y = -Infinity;
    eggs.forEach(({ at: [ex, ey, ez], r: [a, b, c] }, i) => {
      const u = (x - ex) / a, w = (z - ez) / c, v = 1 - u * u - w * w;
      if (v <= 0 || ey + b * Math.sqrt(v) <= y) return;
      const n = v3(u / a, Math.sqrt(v) / b, w / c);
      if (n.y / Math.hypot(n.x, n.y, n.z) < least) return;
      y = ey + b * Math.sqrt(v);
      best = i;
    });
    return best < 0 ? null : perchAt(best, x, y, z);
  }, z0 = seat[1] / scale;
  for (let j = -8; j <= 8; j += 1) for (let i = -8; i <= 8; i += 1) {
    // Half steps are the places between.
    const between = (i & 1) !== 0 || (j & 1) !== 0, x = (i / 2) * BESIDE * l, z = z0 + (j / 2) * BEHIND * l, perch = at(x, z, i === 0 && j === 0 ? 0 : SIDES);
    if (perch === null) continue;
    const isGood = !between && ((i === 0 && j === 0) || at(x, z, LEVEL) !== null);
    all.push({ perch, off: Math.hypot(x, z - z0) + (i < 0 ? 1e-6 : 0) + (j > 0 ? 1e-5 : 0) + (isGood ? 0 : between ? 2e3 : 1e3) });
  }
  return all.sort((p, q) => p.off - q.off).map(({ perch }) => perch);
}
