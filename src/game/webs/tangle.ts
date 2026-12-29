/**
 * THE BLACK WIDOW'S TANGLE, in the order she makes it.
 *
 *   the lines    long threads from stone to stone and root to root, right across the place
 *   the sheet    one thread after another, each from somewhere on the ones that are there to somewhere else on them: close in the middle, thinner outward, and no two meshes alike
 *   over it      the same more loosely, up to whatever is above
 *   the tent     thick and white against the best sheltered stone. She sits in it by day
 *   the feet     from the sheet straight down to the ground, pulled tight, and sticky only on their last centimetre. Whoever walks into one tears it off the ground, and is pulled up by it
 *
 * Pure.
 */
import { cross, dot, normalize, v3, type Vec3 } from '../vec';
import { PLANS, type Site, type Sort } from './contract';
import { between, count, halves, LATER, on, tie, type Net } from './net';
import type { Steps } from './steps';

const TAU = 2 * Math.PI, { tangle: PLAN } = PLANS;
/** The ground is what looks up at least so much and lies so far under the sheet, cm. */
const LEVEL = 0.5, UNDER = 2;
/** The tent: so many knots, so many of them at its mouth, so many threads that hold it to the stone round it, and so long against how wide it is. */
const TENT = 105, MOUTH = 12, GUYS = 22, LONG = 1.9;
/** How hard the sheet draws its long threads together, against what a thread on others does otherwise. And what a foot pulls at the least: it has to jump up when it comes loose. */
const EASY = 0.5, TIGHT = 0.1;
/** So many threads are one step (`steps.ts`). */
const PACE = 8;
/** How hard the thick silk of the tent keeps its shape. */
const STIFF = 2.5;

export interface Seen {
  /** By number in the site's holds. */
  readonly i: number;
  readonly to: Vec3;
  readonly out: Vec3;
  readonly angle: number;
  readonly far: number;
  readonly strong: number;
}
/** The holds as they lie round the middle of a web that spreads out level. */
export const seenFrom = ({ at, holds }: Site): readonly Seen[] => holds.map(({ at: h, out, strong }, i) => {
  const to = v3(h.x - at.x, h.y - at.y, h.z - at.z);
  return { i, to, out, angle: Math.atan2(to.z, to.x), far: Math.hypot(to.x, to.z), strong };
});
/** What is under it, and everything else: the ground farther out than it is wide counts to that, there it can hang as well. */
export const parted = (all: readonly Seen[], wide = Infinity): { readonly floor: readonly Seen[]; readonly walls: readonly Seen[] } => {
  const isFloor = ({ out, to, far }: Seen): boolean => out.y > LEVEL && to.y < -UNDER && far < wide * 1.12;
  return { floor: all.filter(isFloor), walls: all.filter((h) => !isFloor(h)) };
};
export const turned = (a: number, b: number): number => Math.abs(((((a - b) % TAU) + 3 * Math.PI) % TAU) - Math.PI);

/** Two threads that end nearer to one another than this, cm, are in one another's way. How many there are in the way of one that is to end there. */
const CROWDED = 2.6;
export const crowd = (ends: readonly Vec3[], { x, y, z }: Vec3): number => ends.reduce((n, e) => n + Math.max(0, 1 - Math.hypot(e.x - x, e.y - y, e.z - z) / CROWDED), 0);

/** Long threads from hold to hold that pass near the middle, and no two of them to the same corner if there is another one. */
export function lines(net: Net, from: readonly Seen[], many: number, near: number, random: () => number, sort: Sort, slack = 0): number {
  const ends: Vec3[] = [], pairs = from.flatMap((a, k) => from.slice(k + 1).map((b) => {
    const dx = b.to.x - a.to.x, dz = b.to.z - a.to.z, long = Math.hypot(dx, dz) || 1, by = Math.abs(a.to.x * dz - a.to.z * dx) / long;
    return { a, b, by, worth: by / near + 1.1 * random() - 0.35 * turned(a.angle, b.angle) - 0.4 * (a.strong + b.strong) };
    // From the ground to the ground one would lie on it.
  })).filter(({ a, b, by }) => by < near && turned(a.angle, b.angle) > 0.9 && a.to.y + b.to.y > -2 * UNDER);
  let drawn = 0;
  while (drawn < many && pairs.length > 0) {
    const busy = new Map(from.map(({ i, to }) => [i, crowd(ends, to)])), cost = pairs.map(({ a, b, worth }) => worth + 1.4 * ((busy.get(a.i) ?? 0) + (busy.get(b.i) ?? 0)));
    const [{ a, b }] = pairs.splice(cost.reduce((best, c, k) => (c < cost[best] ? k : best), 0), 1);
    net.thread(net.hold(a.i), net.hold(b.i), sort, { pull: 1, slack: slack * random() });
    ends.push(a.to, b.to);
    drawn += 1;
  }
  return drawn;
}

/** Its spider sits at the mouth of the tent. */
export function* tangle(net: Net, site: Site, random: () => number): Steps<number> {
  const { across } = site, wide = across / 2, { floor, walls } = parted(seenFrom(site), wide);
  if (walls.length < 4 || floor.length < 5) return -1;
  const shelter = shelterOf(walls, wide);
  if (lines(net, walls, count(PLAN.lines, random), wide * 0.95, random, 'frame') < 4) return -1;

  // ---- The sheet ------------------------------------------------------------------------
  const rises = 0.3 * (shelter.to.y / Math.max(wide, shelter.far)), level = (x: number, z: number): number => rises * (x * Math.cos(shelter.angle) + z * Math.sin(shelter.angle)), mesh = count(PLAN.mesh, random);
  for (let n = 0; n < mesh; n += 1) {
    if (n % PACE === 0) yield;
    const share = n / mesh, r = wide * Math.pow(random(), 0.62), a = random() * TAU, x = r * Math.cos(a), z = r * Math.sin(a), way = random() * TAU, long = (1 - 0.62 * share) * between([2.2, 7.5], random), sort = share > 0.55 ? 'sheet' : 'tangle';
    const from = v3(x, level(x, z) + 0.9 * (random() - 0.5), z), to = v3(x + long * Math.cos(way), 0, z + long * Math.sin(way));
    to.y = level(to.x, to.z) + 0.9 * (random() - 0.5);
    tie(net, from, to, 6.5 - 4.4 * share, sort, 0.7, { slack: 0.012 * random(), apart: [1.1, 1.1], rank: halves(n + 1), much: EASY });
  }

  // ---- Over it ----------------------------------------------------------------------------
  for (let n = 0, many = count(PLAN.over, random); n < many; n += 1) {
    if (n % PACE === 0) yield;
    const r = wide * 1.1 * Math.sqrt(random()), a = random() * TAU, x = r * Math.cos(a), z = r * Math.sin(a), way = random() * TAU, up = between([1.5, 6.5], random), out = between([0.5, 5], random), from = v3(x, level(x, z) + (n % 2 === 0 ? 0 : 2.5 * random()), z), to = v3(x + out * Math.cos(way), from.y + up, z + out * Math.sin(way));
    const hold = walls.reduce((best, h) => (Math.hypot(h.to.x - to.x, h.to.y - to.y, h.to.z - to.z) < Math.hypot(best.to.x - to.x, best.to.y - to.y, best.to.z - to.z) ? h : best)), kind = { slack: 0.02 * random(), apart: [2.4, 2.4], rank: halves(n + 1) } as const;
    if (Math.hypot(hold.to.x - to.x, hold.to.y - to.y, hold.to.z - to.z) < 3.4) {
      const spot = net.nearest(from, 3), pull = spot === null ? 0 : LATER * net.pull[spot.thread];
      if (spot !== null) net.thread(net.split(spot), net.hold(hold.i), 'tangle', { ...kind, pull });
    } else tie(net, from, to, 4, 'tangle', 1.2, kind);
  }

  // ---- The tent ---------------------------------------------------------------------------
  // A funnel of close silk, wool more than cloth, wide where it sits on the stone and open toward the web, with threads all round it to the stone.
  const { to: base, out } = shelter, toward = normalize(v3(-base.x + 0.9 * out.x * wide, level(base.x, base.z) - base.y + 0.6 * out.y * wide, -base.z + 0.9 * out.z * wide)), side = normalize(cross(v3(), Math.abs(toward.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0), toward)), other = cross(v3(), toward, side);
  const lean = dot(side, out), flat = normalize(v3(side.x - out.x * lean, side.y - out.y * lean, side.z - out.z * lean)), round = cross(v3(), out, flat), tent: { readonly s: number; readonly knot: number }[] = [], drawn = new Set<number>();
  while (tent.length < TENT) {
    if (tent.length % (4 * PACE) === 0) yield;
    // Of a few spots the one that is farthest from all the others.
    const [{ s, x, y, z }] = Array.from({ length: 4 }, () => {
      const s = random() ** 1.15, a = random() * TAU, r = PLAN.retreat * (1.3 - 0.95 * s + 0.35 * s * s) * (0.84 + 0.3 * random()), far = PLAN.retreat * LONG * s, c = r * Math.cos(a), d = r * Math.sin(a), at = (one: number, two: number, on: number): number => (one * c + two * d) * on;
      const p = v3(base.x + at(flat.x, round.x, 1 - s) + at(side.x, other.x, s) + toward.x * far, base.y + at(flat.y, round.y, 1 - s) + at(side.y, other.y, s) + toward.y * far, base.z + at(flat.z, round.z, 1 - s) + at(side.z, other.z, s) + toward.z * far);
      return { ...p, s, near: tent.reduce((least, { knot }) => Math.min(least, Math.hypot(net.x[knot] - p.x, net.y[knot] - p.y, net.z[knot] - p.z)), 9) };
    }).sort((p, q) => q.near - p.near);
    tent.push({ s, knot: net.knot(x, y, z, s < 0.07 ? shelter.i : -1, STIFF) });
  }
  yield;
  tent.forEach(({ knot }, i) => {
    const others = tent.map((q, j) => ({ j, off: net.long(knot, q.knot) })).filter(({ j }) => j !== i).sort((p, q) => p.off - q.off);
    for (const { j } of [...others.slice(0, 2), others[3 + Math.floor(6 * random())], others[8 + Math.floor(14 * random())]]) {
      const pair = Math.min(i, j) * TENT + Math.max(i, j);
      if (drawn.has(pair)) continue;
      drawn.add(pair);
      net.thread(knot, tent[j].knot, 'sheet', { apart: [0.5, 0.5], slack: 0.06 * random(), rank: halves(drawn.size) });
    }
  });
  const flank = tent.filter(({ s }) => s > 0.12 && s < 0.8), corners = walls.filter(({ to }) => far3(to, base) > 1.5 && far3(to, base) < 5);
  for (let n = 0; n < GUYS && corners.length > 0 && flank.length > 0; n += 1) {
    const { i, to } = corners[Math.floor(random() * corners.length)], { knot } = flank.reduce((best, q) => (far3(net.where(q.knot), to) < far3(net.where(best.knot), to) ? q : best), flank[Math.floor(random() * flank.length)]);
    net.thread(knot, net.hold(i), 'tangle', { pull: 0.12, slack: 0.03 * random(), apart: [1, 1], rank: halves(n + 1) });
  }
  yield;
  const mouth = [...tent].sort((p, q) => q.s - p.s).slice(0, MOUTH).map(({ knot }) => knot);
  mouth.forEach((knot) => {
    const { x, y, z } = net.where(knot), spot = net.nearest(v3(x + toward.x * 2.2 + 1.6 * (random() - 0.5), y + toward.y * 2.2, z + toward.z * 2.2 + 1.6 * (random() - 0.5)), 5, (thread) => net.sort[thread] !== 'sheet');
    if (spot !== null) net.thread(net.split(spot), knot, 'tangle', { apart: [1, 0.6], rank: 3, pull: 0.3 });
  });
  yield* net.settles();

  // ---- The feet ---------------------------------------------------------------------------
  const feet: Vec3[] = [], many = count(PLAN.feet, random);
  let asked = 0;
  for (const { i, to } of [...floor].sort((a, b) => a.far - b.far)) {
    if (feet.length >= many) break;
    if ((asked += 1) % PACE === 0) yield;
    if (feet.some((f) => Math.hypot(f.x - to.x, f.z - to.z) < 1.1)) continue;
    const top = net.nearest(v3(to.x, level(to.x, to.z), to.z), 2.6, (thread) => net.sort[thread] !== 'foot');
    if (top === null) continue;
    const p = on(net, top), high = p.y - to.y;
    if (high < 1.5 || Math.hypot(p.x - to.x, p.z - to.z) > high * PLAN.slant * 1.4) continue;
    const pull = Math.max(TIGHT, 0.7 * net.pull[top.thread]), knot = net.split(top), foot = net.hold(i), long = net.long(knot, foot);
    net.thread(knot, foot, 'foot', { pull, glue: [Math.max(0, 1 - PLAN.glue / long), 1], apart: [1.4, 1.4] });
    feet.push(to);
  }
  if (feet.length < 4) return -1;
  yield* net.settles();
  return mouth[0];
}

const far3 = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const value = ({ to, out, strong, far }: Seen, wide: number): number => strong + 0.12 * Math.min(5, to.y) - 0.1 * Math.max(0, to.y - 6) - 0.7 * out.y - 0.5 * Math.abs(far / wide - 1.1);
/** The best sheltered one of these: strong, a few cm above the sheet, and best of all it hangs over. */
export const shelterOf = (walls: readonly Seen[], wide: number): Seen => walls.reduce((best, h) => (value(h, wide) > value(best, wide) ? h : best));
