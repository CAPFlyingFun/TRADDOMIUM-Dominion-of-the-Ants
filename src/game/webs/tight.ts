/**
 * HOW A WEB HOLDS ITSELF: at every knot the threads that meet there hold one another, and whoever pushes, hangs in it or tears something out of it moves all the knots a little until they do so again.
 *
 * Each thread draws its two knots together by `taut` for every cm they are apart. That makes one set of equations with as many unknowns as there are knots, worked out by conjugate gradients: a hundred rounds or so through all
 * threads, with nothing in them but sums, so every phone comes to the same.
 *
 * Pure.
 */
import type { Vec3 } from '../vec';
import type { Web } from './contract';
import { atOnce, type Steps } from './steps';

/** Rounds at the most, and how small what is left has to be against what there was, both squared. */
const ROUNDS = 400, ENOUGH = 1e-8;
/** So many of them are one step. */
const STEP = 6;
/** Numbers to a knot: three ways, and one for whatever else is asked of it. */
export const WAYS = 4;

export interface Mesh {
  readonly from: ArrayLike<number>;
  readonly to: ArrayLike<number>;
  /** 0: that one is torn. */
  readonly taut: ArrayLike<number>;
  /** Which are fastened: 0 or more. */
  readonly held: ArrayLike<number>;
  /** How hard each keeps to where it is by itself. */
  readonly stays: ArrayLike<number>;
}

/** `pushed`: what draws at each knot that nothing holds yet, `WAYS` numbers to each. Comes back: how far each has to go until its threads hold that. */
export const relax = (mesh: Mesh, pushed: Float64Array): Float64Array => atOnce(relaxes(mesh, pushed));
/** The same step by step. */
export function* relaxes({ from: a, to: b, taut, held, stays }: Mesh, pushed: Float64Array): Steps<Float64Array> {
  const all = held.length, many = taut.length, from = Int32Array.from(a, (k) => k * WAYS), to = Int32Array.from(b, (k) => k * WAYS), one = new Float64Array(all), r = Float64Array.from(pushed), p = new Float64Array(r.length), draws = new Float64Array(r.length), out = new Float64Array(r.length);
  for (let i = 0; i < many; i += 1) {
    one[a[i]] += taut[i];
    one[b[i]] += taut[i];
  }
  const left = [0, 0, 0, 0], enough = [0, 0, 0, 0], step = [0, 0, 0, 0];
  for (let k = 0, o = 0; k < all; k += 1) {
    const sum = one[k] + stays[k];
    one[k] = held[k] < 0 && one[k] > 0 ? 1 / sum : 0;
    for (let c = 0; c < WAYS; c += 1, o += 1) {
      if (one[k] === 0) r[o] = 0;
      p[o] = r[o] * one[k];
      left[c] += r[o] * p[o];
    }
  }
  for (let c = 0; c < WAYS; c += 1) enough[c] = Math.max(1e-18, left[c] * ENOUGH);
  for (let round = 0; round < ROUNDS && left.some((l, c) => l > enough[c]); round += 1) {
    if (round % STEP === STEP - 1) yield;
    draws.fill(0);
    for (let i = 0; i < many; i += 1) {
      const s = from[i], e = to[i], w = taut[i];
      if (w === 0) continue;
      const d0 = w * (p[s] - p[e]), d1 = w * (p[s + 1] - p[e + 1]), d2 = w * (p[s + 2] - p[e + 2]), d3 = w * (p[s + 3] - p[e + 3]);
      draws[s] += d0;
      draws[s + 1] += d1;
      draws[s + 2] += d2;
      draws[s + 3] += d3;
      draws[e] -= d0;
      draws[e + 1] -= d1;
      draws[e + 2] -= d2;
      draws[e + 3] -= d3;
    }
    step.fill(0);
    for (let k = 0, o = 0; k < all; k += 1) for (let c = 0; c < WAYS; c += 1, o += 1) {
      draws[o] += stays[k] * p[o];
      if (one[k] > 0) step[c] += p[o] * draws[o];
    }
    const next = [0, 0, 0, 0];
    for (let c = 0; c < WAYS; c += 1) step[c] = step[c] > 0 && left[c] > enough[c] ? left[c] / step[c] : 0;
    for (let k = 0, o = 0; k < all; k += 1) for (let c = 0; c < WAYS; c += 1, o += 1) {
      if (one[k] === 0) continue;
      out[o] += step[c] * p[o];
      r[o] -= step[c] * draws[o];
      next[c] += r[o] * r[o] * one[k];
    }
    for (let k = 0, o = 0; k < all; k += 1) for (let c = 0; c < WAYS; c += 1, o += 1) if (step[c] > 0) p[o] = r[o] * one[k] + (next[c] / left[c]) * p[o];
    for (let c = 0; c < WAYS; c += 1) left[c] = step[c] > 0 ? next[c] : 0;
  }
  return out;
}

/** Somebody who hangs in it by threads. */
export interface Hanging {
  /** Where she took hold of them, cm from the middle of the web, as knots are. */
  readonly at: Vec3;
  /** Which, and where on each, 0..1. `loose`: its lower end is off the ground and at her: a black widow's foot. */
  readonly by: readonly { readonly thread: number; readonly along: number; readonly loose?: boolean }[];
  /** How she pulls, in the measure of `SILK.pull`: straight down with her weight (`WEIGHT`) while she hangs still, more and any way while she struggles. */
  readonly pulls: Vec3;
}

export interface Changes {
  /** Which threads are torn. */
  readonly torn?: (thread: number) => boolean;
  /** What pushes at a knot, by its number, in the measure of `SILK.pull`. */
  readonly pushes?: ReadonlyMap<number, Vec3>;
  readonly hanging?: readonly Hanging[];
}

/** No nearer to a knot than this, a share of the thread, does anybody hold on: a thread of no length would pull without end. */
const END = 0.06;

/**
 * Where all knots of a web are when some of its threads are torn and somebody hangs in it, as `Web.knots`, and where each of those who hang has come to. A thread that somebody holds is two, from its first knot to her and from her to
 * its second. A knot that nothing holds any more stays where it was: what is left there hangs down (`WebView.ts`).
 */
export function hung({ knots, held, stays, from, to, taut }: Web, { torn = () => false, pushes = new Map(), hanging = [] }: Changes): { readonly knots: Float32Array; readonly hanging: Vec3[] } {
  const all = held.length, many = taut.length, more = all + hanging.length, whole = Array.from(taut, (t, i) => (torn(i) ? 0 : t)), a = Array.from(from), b = Array.from(to), pushed = new Float64Array(more * WAYS);
  const at = (k: number, c: number): number => (k < all ? knots[k * 3 + c] : c === 0 ? hanging[k - all].at.x : c === 1 ? hanging[k - all].at.y : hanging[k - all].at.z);
  /** What a thread draws at its two ends, more than it did, or less. */
  const draws = (i: number, k: number, by: number): void => {
    for (let c = 0; c < 3; c += 1) {
      const d = by * (at(k, c) - at(i, c));
      pushed[i * WAYS + c] += d;
      pushed[k * WAYS + c] -= d;
    }
  };
  const holds = new Map<number, { readonly who: number; readonly along: number; readonly loose: boolean }[]>();
  hanging.forEach(({ by }, n) => by.forEach(({ thread, along, loose = false }) => {
    const there = holds.get(thread) ?? [];
    there.push({ who: all + n, along: Math.min(1 - END, Math.max(END, along)), loose });
    holds.set(thread, there);
  }));
  for (let i = 0; i < many; i += 1) {
    const by = holds.get(i);
    if (whole[i] === taut[i] && by === undefined) continue;
    // What it held is held by nobody now, or by the one who hangs there.
    draws(from[i], to[i], -taut[i]);
    whole[i] = 0;
    if (by === undefined || (torn(i) && !by.some(({ loose }) => loose))) continue;
    let last = from[i], was = 0;
    for (const { who, along, loose } of by.sort((p, q) => p.along - q.along)) {
      a.push(last);
      b.push(who);
      whole.push(taut[i] / (loose ? 1 : Math.max(END, along - was)));
      if (loose) {
        last = -1;
        break;
      }
      [last, was] = [who, along];
    }
    if (last < 0) continue;
    a.push(last);
    b.push(to[i]);
    whole.push(taut[i] / Math.max(END, 1 - was));
  }
  for (let i = many; i < whole.length; i += 1) draws(a[i], b[i], whole[i]);
  for (const [k, { x, y, z }] of [...pushes, ...hanging.map(({ pulls }, n) => [all + n, pulls] as const)]) for (const [c, by] of [x, y, z].entries()) pushed[k * WAYS + c] += by;
  const free = new Float64Array(more), fast = new Int32Array(more).fill(-1);
  free.set(stays);
  fast.set(held);
  const gone = relax({ from: a, to: b, taut: whole, held: fast, stays: free }, pushed);
  return {
    knots: Float32Array.from(knots, (v, i) => v + gone[Math.floor(i / 3) * WAYS + (i % 3)]),
    hanging: hanging.map(({ at: { x, y, z } }, n) => ({ x: x + gone[(all + n) * WAYS], y: y + gone[(all + n) * WAYS + 1], z: z + gone[(all + n) * WAYS + 2] })),
  };
}
/** The knots alone. */
export const given = (web: Web, changes: Changes): Float32Array => hung(web, changes).knots;
