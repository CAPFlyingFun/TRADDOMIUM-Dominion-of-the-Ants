/**
 * A WEB WHILE IT IS BEING BUILT: knots are made and threads drawn between them, a new thread is fastened somewhere along an old one, and at last all of it is pulled tight.
 *
 * PULLED TIGHT (`settle`) means that at every knot the threads that meet there hold one another (`tight.ts`). Each pulls as hard as its sort does (`SILK`), however long it was as it was drawn. The same sums say how far each
 * knot gives when all of the web is pushed, as by the wind.
 *
 * WHOEVER IS FASTENED LATER PULLS LESS. A thread that hangs on another is drawn less tight than that one (`LATER`), and so the ones that were there first stay nearly straight. If all pulled alike a tangle would draw itself
 * together to a star.
 *
 * Pure.
 */
import { v3, type Vec3 } from '../vec';
import { SILK, SORTS, type Site, type Sort, type Web } from './contract';
import { atOnce, type Steps } from './steps';
import { relaxes, WAYS } from './tight';

/** How hard a thread pulls against the weaker of the two it is fastened to, and what every one of them pulls at the least: a thread on a thread on a thread would hang quite limp. */
export const LATER = 0.4, LEAST = 0.05;
/** No thread counts as shorter than this, cm: two knots that lie on one another would pull without end. */
const SHORT = 0.02;

export interface Kind {
  /** How hard it pulls, if not as all of its sort do. */
  readonly pull?: number;
  readonly glue?: readonly [number, number];
  readonly slack?: number;
  readonly along?: number;
  readonly apart?: readonly [number, number];
  readonly rank?: number;
}

/** A place on a thread: which one, how far along it, 0..1, and how far off that was, cm. */
export interface Spot {
  readonly thread: number;
  readonly t: number;
  readonly off: number;
}

const NONE: readonly [number, number] = [0, 0], WIDE: readonly [number, number] = [1e3, 1e3];

export class Net {
  readonly x: number[] = [];
  readonly y: number[] = [];
  readonly z: number[] = [];
  readonly held: number[] = [];
  /** How hard each keeps to where it was built, in the measure of `pull` to a cm: thick silk of many threads has a shape of its own. */
  private readonly stays: number[] = [];
  readonly from: number[] = [];
  readonly to: number[] = [];
  readonly sort: Sort[] = [];
  readonly pull: number[] = [];
  private readonly glue: (readonly [number, number])[] = [];
  private readonly slack: number[] = [];
  private readonly along: number[] = [];
  private readonly apart: (readonly [number, number])[] = [];
  private readonly rank: number[] = [];
  private readonly fastened = new Map<number, number>();
  /** Triangles of cloth, three knots to each, and how deep and how close that is at each of its knots (`Web.cloth`). */
  private readonly cloth: number[] = [];
  private readonly how = new Map<number, readonly [number, number]>();
  /** Since it was settled last: how far each knot gives when all of them are pushed alike, and how hard each thread draws its two together for every cm they are apart. */
  private gives = new Float64Array(0);
  private taut = new Float64Array(0);

  constructor(private readonly site: Site) {}

  /** Cm from the middle of the web. */
  knot(x: number, y: number, z: number, hold = -1, stays = 0): number {
    this.x.push(x);
    this.y.push(y);
    this.z.push(z);
    this.held.push(hold);
    this.stays.push(stays);
    return this.x.length - 1;
  }

  /** The knot at one of the site's holds, always the same one. */
  hold(i: number): number {
    let knot = this.fastened.get(i);
    if (knot === undefined) {
      const { at } = this.site, { at: h } = this.site.holds[i];
      this.fastened.set(i, knot = this.knot(h.x - at.x, h.y - at.y, h.z - at.z, i));
    }
    return knot;
  }

  thread(from: number, to: number, sort: Sort, { pull = SILK[sort].pull, glue = NONE, slack = 0, along = 0, apart = WIDE, rank = 7 }: Kind = {}): number {
    this.from.push(from);
    this.to.push(to);
    this.sort.push(sort);
    this.pull.push(pull);
    this.glue.push(glue);
    this.slack.push(slack);
    this.along.push(along);
    this.apart.push(apart);
    this.rank.push(rank);
    return this.from.length - 1;
  }

  /** Cloth between three knots. */
  covers(a: number, b: number, c: number): void {
    this.cloth.push(a, b, c);
  }
  /** How deep down in a tube a knot is, and how close the cloth is there, 0..1. */
  weaves(knot: number, deep: number, close: number): void {
    this.how.set(knot, [deep, close]);
  }

  /** A line of threads through all of these knots. */
  line(knots: readonly number[], sort: Sort, kind: Kind = {}): void {
    let along = kind.along ?? 0;
    for (let i = 1; i < knots.length; i += 1) {
      this.thread(knots[i - 1], knots[i], sort, { ...kind, along });
      along += this.long(knots[i - 1], knots[i]);
    }
  }

  long(a: number, b: number): number {
    return Math.hypot(this.x[a] - this.x[b], this.y[a] - this.y[b], this.z[a] - this.z[b]);
  }

  where(knot: number): Vec3 {
    return v3(this.x[knot], this.y[knot], this.z[knot]);
  }

  /** A new knot on a thread, which is two from then on. Right at one of its ends it is that end. */
  split({ thread, t }: Pick<Spot, 'thread' | 't'>): number {
    const a = this.from[thread], b = this.to[thread], long = this.long(a, b);
    if (t * long < 0.06 || t < 0.02) return a;
    if ((1 - t) * long < 0.06 || t > 0.98) return b;
    const k = this.knot(this.x[a] + (this.x[b] - this.x[a]) * t, this.y[a] + (this.y[b] - this.y[a]) * t, this.z[a] + (this.z[b] - this.z[a]) * t);
    const { pull, glue, slack, along, apart, rank } = this, [g0, g1] = glue[thread], at = (g: number, from: number, to: number): number => Math.min(1, Math.max(0, (g - from) / (to - from)));
    this.to[thread] = k;
    this.thread(k, b, this.sort[thread], { pull: pull[thread], glue: [at(g0, t, 1), at(g1, t, 1)], slack: slack[thread], along: along[thread] + t * long, apart: apart[thread], rank: rank[thread] });
    glue[thread] = [at(g0, 0, t), at(g1, 0, t)];
    return k;
  }

  /** The place on any thread that is nearest to here and suits, or null. */
  nearest({ x, y, z }: Vec3, within: number, suits: (thread: number) => boolean = () => true): Spot | null {
    let best: Spot | null = null, least = within * within;
    for (let i = 0; i < this.from.length; i += 1) {
      const a = this.from[i], b = this.to[i], ax = this.x[a], ay = this.y[a], az = this.z[a], dx = this.x[b] - ax, dy = this.y[b] - ay, dz = this.z[b] - az, l2 = dx * dx + dy * dy + dz * dz;
      const t = l2 < 1e-12 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l2)), ox = ax + dx * t - x, oy = ay + dy * t - y, oz = az + dz * t - z, off = ox * ox + oy * oy + oz * oz;
      if (off >= least || !suits(i)) continue;
      least = off;
      best = { thread: i, t, off: Math.sqrt(off) };
    }
    return best;
  }

  /** Every knot comes to where its threads hold one another. `weight`: what hangs on each knot, in the measure of `pull`: a web full of dew. */
  settle(weight = 0): void {
    atOnce(this.settles(weight));
  }
  /** The same step by step. */
  *settles(weight = 0): Steps<void> {
    const { x, y, z, from, to, held, stays } = this, all = x.length, pushed = new Float64Array(all * WAYS);
    this.taut = Float64Array.from(this.pull, (pull, i) => pull / Math.max(SHORT, this.long(from[i], to[i])));
    this.taut.forEach((w, i) => [x, y, z].forEach((v, c) => {
      const d = w * (v[to[i]] - v[from[i]]);
      pushed[from[i] * WAYS + c] += d;
      pushed[to[i] * WAYS + c] -= d;
    }));
    for (let k = 0; k < all; k += 1) {
      pushed[k * WAYS + 1] -= weight;
      pushed[k * WAYS + 3] = 1;
    }
    const gone = yield* relaxes({ from, to, taut: this.taut, held, stays }, pushed);
    this.gives = Float64Array.from(x, (_, k) => gone[k * WAYS + 3]);
    [x, y, z].forEach((v, c) => {
      for (let k = 0; k < all; k += 1) v[k] += gone[k * WAYS + c];
    });
  }

  /** It is done, and has been settled. Whatever hangs on nothing is left out, and so are knots that no thread goes to. */
  done(seed: number, heart: number): Web {
    const { from, to } = this, all = this.x.length, near: number[][] = Array.from({ length: all }, () => []), reached = new Uint8Array(all), next: number[] = [];
    from.forEach((a, i) => {
      near[a].push(to[i]);
      near[to[i]].push(a);
    });
    this.held.forEach((h, k) => {
      if (h < 0) return;
      reached[k] = 1;
      next.push(k);
    });
    while (next.length > 0) for (const k of near[next.pop() as number]) if (reached[k] === 0) {
      reached[k] = 1;
      next.push(k);
    }
    const number = new Int32Array(all).fill(-1), kept: number[] = [], threads = from.map((_, i) => i).filter((i) => reached[from[i]] === 1 && from[i] !== to[i]);
    for (const i of threads) for (const k of [from[i], to[i]]) if (number[k] < 0) {
      number[k] = kept.length;
      kept.push(k);
    }
    const { gives, how, site: { pattern, across, at, faces } } = this, most = kept.reduce((m, k) => Math.max(m, gives[k]), 1e-9), cloth: number[] = [];
    for (let i = 0; i < this.cloth.length; i += 3) {
      const three = [0, 1, 2].map((c) => number[this.cloth[i + c]]);
      if (three.every((k) => k >= 0)) cloth.push(...three);
    }
    return {
      pattern, seed, across, at, faces, heart: Math.max(0, number[heart]),
      knots: Float32Array.from(kept.flatMap((k) => [this.x[k], this.y[k], this.z[k]])), give: Float32Array.from(kept, (k) => gives[k] / most), held: Int16Array.from(kept, (k) => this.held[k]), stays: Float32Array.from(kept, (k) => this.stays[k]),
      from: Uint16Array.from(threads, (i) => number[from[i]]), to: Uint16Array.from(threads, (i) => number[to[i]]), sort: Uint8Array.from(threads, (i) => SORTS.indexOf(this.sort[i])), taut: Float32Array.from(threads, (i) => this.taut[i]),
      glue: Float32Array.from(threads.flatMap((i) => this.glue[i])), slack: Float32Array.from(threads, (i) => this.slack[i]), along: Float32Array.from(threads, (i) => this.along[i]),
      apart: Float32Array.from(threads.flatMap((i) => this.apart[i])), rank: Uint8Array.from(threads, (i) => this.rank[i]),
      ...(cloth.length === 0 ? {} : { cloth: { of: Uint16Array.from(cloth), how: Float32Array.from(kept.flatMap((k) => how.get(k) ?? [0, 0])) } }),
    };
  }
}

/** Which of these places round a middle to fasten a web to: so many that go round it as evenly as may be, the strong and near ones first. By number, in the order of their angles; `angle` and `far` say where each is. */
export function roundIt(holds: readonly { readonly angle: number; readonly far: number; readonly strong: number }[], most: number): number[] {
  if (holds.length === 0) return [];
  const cost = holds.map(({ far, strong }) => far * (1.6 - 0.6 * strong)), picked = [cost.indexOf(Math.min(...cost))], TAU = 2 * Math.PI, off = (a: number, b: number): number => ((a - b) % TAU + TAU) % TAU, usual = cost.reduce((a, b) => a + b, 0) / cost.length;
  while (picked.length < Math.min(most, holds.length)) {
    picked.sort((a, b) => holds[a].angle - holds[b].angle);
    let best = -1, least = Infinity;
    // Into the widest gap, near its middle, and rather a near one.
    picked.forEach((a, k) => {
      const next = picked[(k + 1) % picked.length], gap = picked.length === 1 ? TAU : off(holds[next].angle, holds[a].angle);
      holds.forEach((h, i) => {
        const into = off(h.angle, holds[a].angle);
        if (picked.includes(i) || into <= 0 || into >= gap) return;
        const worth = -Math.min(into, gap - into) + (0.5 * cost[i]) / usual;
        if (worth >= least) return;
        least = worth;
        best = i;
      });
    });
    if (best < 0) break;
    picked.push(best);
  }
  return picked.sort((a, b) => holds[a].angle - holds[b].angle);
}

/** One more thread, from the place on the web nearest to `from` to the one nearest to `to`, `much` as tight as a later one is. False: there is nothing near enough, or the two are the same. */
export function tie(net: Net, from: Vec3, to: Vec3, within: number, sort: Sort, least: number, { much = 1, ...kind }: { readonly slack?: number; readonly apart?: readonly [number, number]; readonly rank?: number; readonly much?: number } = {}): boolean {
  const a = net.nearest(from, within);
  if (a === null) return false;
  const b = net.nearest(to, within, (thread) => thread !== a.thread);
  if (b === null || Math.hypot(...apart(net, a, b)) < least) return false;
  // Splitting a thread leaves the numbers of the others as they are.
  const pull = Math.max(LEAST, much * LATER * Math.min(net.pull[a.thread], net.pull[b.thread])), q = net.split(b), p = net.split(a);
  if (p === q) return false;
  net.thread(p, q, sort, { ...kind, pull });
  return true;
}
/** Where that is. */
export const on = (net: Net, { thread, t }: Spot): Vec3 => {
  const a = net.where(net.from[thread]), b = net.where(net.to[thread]);
  return v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
};
const apart = (net: Net, a: Spot, b: Spot): [number, number, number] => {
  const p = on(net, a), q = on(net, b);
  return [p.x - q.x, p.y - q.y, p.z - q.z];
};

/** By chance: somewhere from the first to the second, and a whole number of them. */
export const between = ([from, to]: readonly number[], random: () => number): number => from + (to - from) * random();
export const count = ([from, to]: readonly number[], random: () => number): number => Math.min(to, Math.floor(from + (to - from + 1) * random()));
/** How often a number can be halved: of any that count up every second one has 0, every fourth 1 .. */
export const halves = (n: number): number => (n <= 0 ? 7 : Math.min(7, Math.log2(n & -n)));
