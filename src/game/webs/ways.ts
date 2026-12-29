/**
 * THE WAYS IN A WEB: which threads meet at a knot, how long each of them is, which thread is nearest to a place, and the shortest way from one place on it to another. Worked out once for a web and kept, for a web itself never changes: only which
 * of its threads are torn does, and that is asked every time.
 *
 * WHO WALKS THERE is its spider. She goes on what is dry and holds: the frame, the spokes, the hub, the tangle and the sheet. Down a foot to the ground she goes as well, for she knows where its glue is. On the sticky spiral she never sets a foot,
 * nor on the white ribbon. A torn thread is no way.
 *
 * All places here are cm from the web's own middle (`Web.at`), as its knots are.
 *
 * Pure.
 */
import { set, v3, type Vec3 } from '../vec';
import { sortOf, threadsIn, type Sort, type Web } from './contract';
import { atOnce, type Steps } from './steps';

/** A place on a web: on which thread, and how far along it, 0 where it begins (`from`) .. 1 at its other end (`to`). */
export interface On {
  readonly thread: number;
  readonly t: number;
}
/** And one that is near something: so far off, cm. */
export interface Near extends On {
  readonly off: number;
}
/** From one place to another: over these knots in this order, by which thread from each of them to the next, and so long all of it is, cm. */
export interface Way {
  readonly knots: readonly number[];
  readonly threads: readonly number[];
  readonly long: number;
}

/** On these its spider walks. */
const BEARS: ReadonlySet<Sort> = new Set<Sort>(['frame', 'spoke', 'hub', 'tangle', 'sheet', 'foot']);
/** cm: going round by a stone or a twig the web is fastened to counts as so much longer, for there she has no room under her. */
const FASTENED = 3;
/** cm: threads are looked up by cubes so wide. And so many of them are sorted into those in one go. */
const CUBE = 1.6, PIECE = 150;

const none = (): boolean => false;
/** A number for a cube: a web is never so wide that two of them had the same. */
const key = (i: number, j: number, k: number): number => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);

export class Ways {
  /** cm, by thread. */
  readonly long: Float32Array;
  /** The threads that meet at a knot: `threads` from `first[knot]` up to `first[knot + 1]`. */
  readonly first: Uint32Array;
  readonly threads: Uint16Array;
  private readonly bearing: Uint8Array;
  /** For the way that is being looked for: how far it is to a knot, from which one it goes there and on which thread, and in which search that was found out. */
  private readonly cost: Float64Array;
  private readonly by: Int32Array;
  private readonly on: Int32Array;
  private readonly found: Uint32Array;
  private readonly done: Uint32Array;
  private search = 0;
  /** Knots to look at next, the most promising first: a heap. */
  private readonly heap: number[] = [];
  private readonly worth: number[] = [];
  /** Which threads go through a cube, and in which question a thread was looked at last. */
  private cubes: Map<number, number[]> | null = null;
  private readonly asked: Uint32Array;
  private question = 0;

  constructor(readonly web: Web) {
    const { from, to } = web, many = threadsIn(web), knots = web.knots.length / 3, first = new Uint32Array(knots + 1), threads = new Uint16Array(2 * many);
    this.long = Float32Array.from(from, (a, i) => this.apart(a, to[i]));
    this.bearing = Uint8Array.from(from, (_, i) => (BEARS.has(sortOf(web, i)) ? 1 : 0));
    for (let i = 0; i < many; i += 1) {
      first[from[i] + 1] += 1;
      first[to[i] + 1] += 1;
    }
    for (let k = 0; k < knots; k += 1) first[k + 1] += first[k];
    const next = first.slice();
    for (let i = 0; i < many; i += 1) {
      threads[next[from[i]]++] = i;
      threads[next[to[i]]++] = i;
    }
    this.first = first;
    this.threads = threads;
    this.cost = new Float64Array(knots);
    this.by = new Int32Array(knots);
    this.on = new Int32Array(knots);
    this.found = new Uint32Array(knots);
    this.done = new Uint32Array(knots);
    this.asked = new Uint32Array(many);
  }

  /** Does its spider walk on that one, as long as it is whole? */
  bears(thread: number): boolean {
    return this.bearing[thread] === 1;
  }

  knot(knot: number, out: Vec3): Vec3 {
    const { knots } = this.web;
    return set(out, knots[knot * 3], knots[knot * 3 + 1], knots[knot * 3 + 2]);
  }

  /** Where that place is. */
  at({ thread, t }: On, out: Vec3): Vec3 {
    const { knots, from, to } = this.web, a = from[thread] * 3, b = to[thread] * 3;
    return set(out, knots[a] + (knots[b] - knots[a]) * t, knots[a + 1] + (knots[b + 1] - knots[a + 1]) * t, knots[a + 2] + (knots[b + 2] - knots[a + 2]) * t);
  }

  /** The other end of a thread. */
  beyond(thread: number, knot: number): number {
    const { from, to } = this.web;
    return from[thread] === knot ? to[thread] : from[thread];
  }

  private apart(a: number, b: number): number {
    const { knots } = this.web;
    return Math.hypot(knots[a * 3] - knots[b * 3], knots[a * 3 + 1] - knots[b * 3 + 1], knots[a * 3 + 2] - knots[b * 3 + 2]);
  }

  // ---- Which thread is near ---------------------------------------------------------------------

  /** The place on any thread that is nearest to there, no farther off than `within`, cm, or null. `suits`: only on such a one. */
  nearest(at: Vec3, within: number, suits: (thread: number) => boolean = () => true): Near | null {
    let best = -1, where = 0, least = within;
    this.looks(at, within, (thread, t, off) => {
      if (off >= least || !suits(thread)) return;
      least = off;
      best = thread;
      where = t;
    });
    return best < 0 ? null : { thread: best, t: where, off: least };
  }

  /** Every thread that is no farther from there than `within`, cm, each with the place on it that is nearest. In no order. */
  around(at: Vec3, within: number): Near[] {
    const out: Near[] = [];
    this.looks(at, within, (thread, t, off) => {
      if (off <= within) out.push({ thread, t, off });
    });
    return out;
  }

  /** Those that could be that near, each once: how far along it the place is that is nearest, and how far off. */
  private looks({ x, y, z }: Vec3, within: number, each: (thread: number, t: number, off: number) => void): void {
    const cubes = (this.cubes ??= atOnce(this.cut())), { knots, from, to } = this.web, { asked } = this, low = (v: number): number => Math.floor((v - within) / CUBE), high = (v: number): number => Math.floor((v + within) / CUBE);
    this.question += 1;
    for (let i = low(x); i <= high(x); i += 1) for (let j = low(y); j <= high(y); j += 1) for (let k = low(z); k <= high(z); k += 1) {
      const there = cubes.get(key(i, j, k));
      if (there === undefined) continue;
      for (const thread of there) {
        if (asked[thread] === this.question) continue;
        asked[thread] = this.question;
        const a = from[thread] * 3, b = to[thread] * 3, ax = knots[a], ay = knots[a + 1], az = knots[a + 2], dx = knots[b] - ax, dy = knots[b + 1] - ay, dz = knots[b + 2] - az, l2 = dx * dx + dy * dy + dz * dz;
        const t = l2 < 1e-12 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l2)), ox = ax + dx * t - x, oy = ay + dy * t - y, oz = az + dz * t - z;
        each(thread, t, Math.sqrt(ox * ox + oy * oy + oz * oz));
      }
    }
  }

  /** What the first question would have to work out, a little at a time, for whoever has a web made long before somebody is near it. */
  *readies(): Steps<void> {
    this.cubes ??= yield* this.cut();
  }

  /** Every thread into all the cubes it goes through. */
  private *cut(): Steps<Map<number, number[]>> {
    const cubes = new Map<number, number[]>(), { from } = this.web, p = v3();
    for (let i = 0; i < from.length; i += 1) {
      if (i % PIECE === PIECE - 1) yield;
      const steps = Math.ceil(this.long[i] / (CUBE * 0.25)) + 1;
      let last = NaN;
      for (let s = 0; s <= steps; s += 1) {
        this.at({ thread: i, t: s / steps }, p);
        const at = key(Math.floor(p.x / CUBE), Math.floor(p.y / CUBE), Math.floor(p.z / CUBE));
        if (at === last) continue;
        last = at;
        const there = cubes.get(at);
        if (there === undefined) cubes.set(at, [i]);
        else if (there[there.length - 1] !== i) there.push(i);
      }
    }
    return cubes;
  }

  // ---- The way there ----------------------------------------------------------------------------

  /** The shortest way over threads that bear her and are whole, or null: there is none. */
  between(from: On, to: On, isTorn: (thread: number) => boolean = none): Way | null {
    const { web, cost, by, on, done, heap, worth, long } = this, isWhole = (thread: number): boolean => this.bearing[thread] === 1 && !isTorn(thread), goal = this.at(to, v3());
    if (!isWhole(from.thread) || !isWhole(to.thread)) return null;
    this.begins();
    let best = from.thread === to.thread ? Math.abs(from.t - to.t) * long[from.thread] : Infinity, last = -1;
    this.reach(web.from[from.thread], from.t * long[from.thread], -1, -1, goal);
    this.reach(web.to[from.thread], (1 - from.t) * long[from.thread], -1, -1, goal);
    const ends = [[web.from[to.thread], to.t * long[to.thread]], [web.to[to.thread], (1 - to.t) * long[to.thread]]] as const;
    while (heap.length > 0 && worth[0] < best) {
      const knot = this.pop();
      if (done[knot] === this.search) continue;
      done[knot] = this.search;
      const far = cost[knot];
      for (const [end, rest] of ends) if (end === knot && far + rest < best) {
        best = far + rest;
        last = knot;
      }
      const through = far + (web.held[knot] >= 0 && by[knot] >= 0 ? FASTENED : 0);
      for (let i = this.first[knot]; i < this.first[knot + 1]; i += 1) {
        const thread = this.threads[i];
        if (isWhole(thread)) this.reach(this.beyond(thread, knot), through + long[thread], knot, thread, goal);
      }
    }
    if (best === Infinity) return null;
    const knots: number[] = [], threads: number[] = [];
    let round = 0;
    for (let k = last; k >= 0; k = by[k]) {
      // The way round by a fastened knot counted for more than it is long.
      if (k !== last && web.held[k] >= 0 && by[k] >= 0) round += FASTENED;
      knots.push(k);
      if (by[k] >= 0) threads.push(on[k]);
    }
    return { knots: knots.reverse(), threads: threads.reverse(), long: best - round };
  }

  /** A knot as a place on one of the threads that bear her there and are whole, or null: there is none. */
  placeAt(knot: number, isTorn: (thread: number) => boolean = none): On | null {
    for (let i = this.first[knot]; i < this.first[knot + 1]; i += 1) {
      const thread = this.threads[i];
      if (this.bearing[thread] === 1 && !isTorn(thread)) return { thread, t: this.web.from[thread] === knot ? 0 : 1 };
    }
    return null;
  }

  /** How far every knot is from this one along whole threads, cm, or Infinity: nothing leads there. Along all of them, for a jolt goes along each, or only along those that bear her. */
  farFrom(knot: number, isTorn: (thread: number) => boolean = none, bears = false): Float32Array {
    const { cost, done, heap, long, web: { knots } } = this, out = new Float32Array(knots.length / 3).fill(Infinity);
    this.begins();
    this.reach(knot, 0, -1, -1, null);
    while (heap.length > 0) {
      const k = this.pop();
      if (done[k] === this.search) continue;
      done[k] = this.search;
      out[k] = cost[k];
      for (let i = this.first[k]; i < this.first[k + 1]; i += 1) {
        const thread = this.threads[i];
        if (!isTorn(thread) && (!bears || this.bearing[thread] === 1)) this.reach(this.beyond(thread, k), cost[k] + long[thread], k, thread, null);
      }
    }
    return out;
  }

  private begins(): void {
    this.search += 1;
    this.heap.length = this.worth.length = 0;
  }

  /** It is so far to that knot by this way. If that is shorter than any before it is looked at in its turn. */
  private reach(knot: number, far: number, from: number, thread: number, goal: Vec3 | null): void {
    const { search, done, found, cost } = this;
    if (done[knot] === search || (found[knot] === search && cost[knot] <= far)) return;
    found[knot] = search;
    cost[knot] = far;
    this.by[knot] = from;
    this.on[knot] = thread;
    this.push(knot, goal === null ? far : far + this.offFrom(knot, goal));
  }

  private offFrom(knot: number, { x, y, z }: Vec3): number {
    const { knots } = this.web;
    return Math.hypot(knots[knot * 3] - x, knots[knot * 3 + 1] - y, knots[knot * 3 + 2] - z);
  }

  private push(knot: number, value: number): void {
    const { heap, worth } = this;
    let i = heap.length;
    heap.push(knot);
    worth.push(value);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (worth[up] <= value) break;
      heap[i] = heap[up];
      worth[i] = worth[up];
      i = up;
    }
    heap[i] = knot;
    worth[i] = value;
  }

  private pop(): number {
    const { heap, worth } = this, top = heap[0], knot = heap.pop() as number, value = worth.pop() as number, all = heap.length;
    if (all === 0) return top;
    let i = 0;
    for (;;) {
      let down = 2 * i + 1;
      if (down >= all) break;
      if (down + 1 < all && worth[down + 1] < worth[down]) down += 1;
      if (worth[down] >= value) break;
      heap[i] = heap[down];
      worth[i] = worth[down];
      i = down;
    }
    heap[i] = knot;
    worth[i] = value;
    return top;
  }
}

const KNOWN = new WeakMap<Web, Ways>();
/** Those of a web, always the same ones. */
export function waysOf(web: Web): Ways {
  let ways = KNOWN.get(web);
  if (ways === undefined) KNOWN.set(web, ways = new Ways(web));
  return ways;
}
