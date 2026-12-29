/**
 * WHO TOUCHES WHICH THREAD. Asked for every body near a web in every frame, so each web is sorted into small boxes of space once, and a body looks only into those it is in.
 *
 * A body is a ball, and between two frames it goes a way: whatever it swept over on that way counts, or somebody who flies fast would slip through between two pictures.
 *
 * It goes by the web AS IT WAS BUILT. How far it gives where somebody hangs in it is for the eye (`tight.ts`); if touches went by that, one who hangs would let go of a thread by pulling at it.
 *
 * Pure.
 */
import { v3, type Vec3 } from '../vec';
import { threadsIn, type Web } from './contract';

export interface Body {
  /** The middle of it: x = wx, y = height, z = wz. */
  readonly at: Vec3;
  /** How far round that it reaches, cm. An ant with her legs. */
  readonly round: number;
  /** Where its middle was a frame ago. */
  readonly was?: Vec3;
}
export interface Touch {
  thread: number;
  /** Where on it, 0 at `from` .. 1 at `to`. */
  along: number;
  /** There is glue at that spot. */
  sticky: boolean;
  /** The spot, x = wx, y = height, z = wz. */
  at: Vec3;
  /** How far it is from the middle of the body, or from the way that took, cm. */
  near: number;
}

/** A box is so wide, cm. A thread is written down in every box it goes through, by spots no farther apart than half of that. */
const BOX = 2, SPOT = BOX / 2;

interface Boxes {
  readonly low: Vec3;
  readonly high: Vec3;
  readonly wide: number;
  readonly deep: number;
  readonly first: Uint32Array;
  readonly threads: Uint16Array;
  /** Which question looked at a thread last. */
  readonly asked: Uint32Array;
  asking: number;
}
const known = new WeakMap<Web, Boxes>();

function boxesOf(web: Web): Boxes {
  const { knots, from, to } = web, many = threadsIn(web), low = v3(Infinity, Infinity, Infinity), high = v3(-Infinity, -Infinity, -Infinity);
  for (let k = 0; k < knots.length; k += 3) {
    low.x = Math.min(low.x, knots[k]);
    low.y = Math.min(low.y, knots[k + 1]);
    low.z = Math.min(low.z, knots[k + 2]);
    high.x = Math.max(high.x, knots[k]);
    high.y = Math.max(high.y, knots[k + 1]);
    high.z = Math.max(high.z, knots[k + 2]);
  }
  const boxes = (a: number, b: number): number => Math.floor((b - a) / BOX) + 1, wide = boxes(low.x, high.x), tall = boxes(low.y, high.y), deep = boxes(low.z, high.z), first = new Uint32Array(wide * tall * deep + 1);
  /** Every box a thread goes through, once and in order. */
  const through = (i: number, into: (box: number) => void): void => {
    const a = from[i] * 3, b = to[i] * 3, x = knots[a], y = knots[a + 1], z = knots[a + 2], dx = knots[b] - x, dy = knots[b + 1] - y, dz = knots[b + 2] - z, spots = Math.ceil(Math.hypot(dx, dy, dz) / SPOT);
    for (let n = 0, last = -1; n <= spots; n += 1) {
      const t = spots === 0 ? 0 : n / spots, box = (Math.floor((y + dy * t - low.y) / BOX) * deep + Math.floor((z + dz * t - low.z) / BOX)) * wide + Math.floor((x + dx * t - low.x) / BOX);
      if (box !== last) into(box);
      last = box;
    }
  };
  for (let i = 0; i < many; i += 1) through(i, (box) => { first[box + 1] += 1; });
  for (let b = 1; b < first.length; b += 1) first[b] += first[b - 1];
  const threads = new Uint16Array(first[first.length - 1]), next = first.slice();
  for (let i = 0; i < many; i += 1) through(i, (box) => { threads[next[box]++] = i; });
  return { low, high, wide, deep, first, threads, asked: new Uint32Array(many), asking: 0 };
}

/**
 * Which threads that body touches, the nearest first, written into `out`, which comes back. Torn ones it doesn't. With a bigger `round` the same says what it could swing into.
 */
export function touching(web: Web, isTorn: (thread: number) => boolean, { at, round, was = at }: Body, out: Touch[]): Touch[] {
  out.length = 0;
  const { knots, from, to, glue, at: mid } = web, ax = was.x - mid.x, ay = was.y - mid.y, az = was.z - mid.z, bx = at.x - mid.x, by = at.y - mid.y, bz = at.z - mid.z, reach = round + SPOT / 2;
  let boxes = known.get(web);
  if (boxes === undefined) known.set(web, boxes = boxesOf(web));
  const { low, high, wide, deep, first, threads, asked } = boxes, x0 = Math.min(ax, bx) - reach, x1 = Math.max(ax, bx) + reach, y0 = Math.min(ay, by) - reach, y1 = Math.max(ay, by) + reach, z0 = Math.min(az, bz) - reach, z1 = Math.max(az, bz) + reach;
  if (x1 < low.x || x0 > high.x || y1 < low.y || y0 > high.y || z1 < low.z || z0 > high.z) return out;
  const box = (v: number, from_: number, to_: number): number => Math.floor((Math.min(to_, Math.max(from_, v)) - from_) / BOX), wx = bx - ax, wy = by - ay, wz = bz - az, ww = wx * wx + wy * wy + wz * wz;
  boxes.asking += 1;
  for (let j = box(y0, low.y, high.y); j <= box(y1, low.y, high.y); j += 1) for (let k = box(z0, low.z, high.z); k <= box(z1, low.z, high.z); k += 1) for (let n = box(x0, low.x, high.x); n <= box(x1, low.x, high.x); n += 1) {
    const here = (j * deep + k) * wide + n;
    for (let e = first[here]; e < first[here + 1]; e += 1) {
      const i = threads[e];
      if (asked[i] === boxes.asking) continue;
      asked[i] = boxes.asking;
      // Where the thread and the way of the body come nearest to one another: two straight pieces.
      const a = from[i] * 3, b = to[i] * 3, px = knots[a], py = knots[a + 1], pz = knots[a + 2], ux = knots[b] - px, uy = knots[b + 1] - py, uz = knots[b + 2] - pz, uu = ux * ux + uy * uy + uz * uz, rx = px - ax, ry = py - ay, rz = pz - az;
      const uw = ux * wx + uy * wy + uz * wz, ur = ux * rx + uy * ry + uz * rz, wr = wx * rx + wy * ry + wz * rz, span = uu * ww - uw * uw, held = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
      let t = span > 1e-9 * uu * ww ? held((uw * wr - ur * ww) / span) : 0;
      const s = ww > 1e-12 ? held((uw * t + wr) / ww) : 0;
      t = uu > 1e-12 ? held((uw * s - ur) / uu) : 0;
      const dx = rx + ux * t - wx * s, dy = ry + uy * t - wy * s, dz = rz + uz * t - wz * s, near = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (near > round || isTorn(i)) continue;
      out.push({ thread: i, along: t, sticky: glue[i * 2 + 1] > 0 && t >= glue[i * 2] - 1e-6 && t <= glue[i * 2 + 1] + 1e-6, at: v3(mid.x + px + ux * t, mid.y + py + uy * t, mid.z + pz + uz * t), near });
    }
  }
  return out.sort((p, q) => p.near - q.near || p.thread - q.thread);
}
