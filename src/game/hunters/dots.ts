/**
 * WHAT THE PICTURES ON THEIR SKIN ARE DRAWN WITH, dot by dot (`spider/fur.ts`, `beetle/skin.ts`): soft noise that goes on without a seam where a picture ends and begins again, and how a height leans.
 *
 * Pure.
 */

import type { Steps } from './steps';

/** Two pictures, dot by dot, four numbers each. `leans`: how the first relief leans, across and along, and how the second does. `tones`: 1 on the skin .. 0 deep down, in the first and in the second; which hair or fleck; the grain. */
export interface SkinDots {
  readonly side: number;
  readonly leans: Uint8Array;
  readonly tones: Uint8Array;
}

const ease = (t: number): number => t * t * (3 - 2 * t);
/** So many rows of dots, or dots, are done at a stretch (`steps.ts`). */
const ROWS = 24, DOTS = 20_000;

/** Soft noise 0..1, the same again after `n` steps either way. */
export function weave(hash: (i: number, j: number) => number, x: number, y: number, n: number, m = n): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = ease(x - ix), fy = ease(y - iy), i0 = ((ix % n) + n) % n, i1 = (i0 + 1) % n, j0 = ((iy % m) + m) % m, j1 = (j0 + 1) % m;
  const a = hash(i0, j0), b = hash(i1, j0), c = hash(i0, j1), d = hash(i1, j1), e = a + (b - a) * fx, f = c + (d - c) * fx;
  return e + (f - e) * fy;
}

/** How a height leans at every dot, into two of the four numbers of a picture. `wide`, `long`: how big the picture is on the animal, cm. */
export function* leansOf(high: Float32Array, side: number, wide: number, long: number, into: Uint8Array, from: number): Steps<void> {
  const across = (2 * wide) / side, along = (2 * long) / side;
  for (let j = 0; j < side; j += 1) {
    if (j % ROWS === ROWS - 1) yield;
    const up = ((j + side - 1) % side) * side, down = ((j + 1) % side) * side, row = j * side;
    for (let i = 0; i < side; i += 1) {
      const x = -(high[row + ((i + 1) % side)] - high[row + ((i + side - 1) % side)]) / across, y = -(high[down + i] - high[up + i]) / along, l = Math.sqrt(x * x + y * y + 1), o = (row + i) * 4 + from;
      into[o] = Math.round(127.5 + (127.5 * x) / l);
      into[o + 1] = Math.round(127.5 + (127.5 * y) / l);
    }
  }
}

/** The same noise, but every value from 0 to 1 is there as often as any other: then a third of it is under a third, and a share of something can be laid by it. Into the number `from` of every dot of a picture. */
export function* evenly(noise: Float32Array, into: Uint8Array, from: number): Steps<void> {
  const STEPS = 1024, many = new Uint32Array(STEPS + 1), at = (v: number): number => Math.min(STEPS - 1, Math.max(0, Math.floor(v * STEPS)));
  for (let o = 0; o < noise.length; o += 1) many[at(noise[o]) + 1] += 1;
  yield;
  for (let i = 1; i <= STEPS; i += 1) many[i] += many[i - 1];
  for (let o = 0; o < noise.length; o += 1) {
    if (o % DOTS === DOTS - 1) yield;
    const v = noise[o], i = at(v), t = Math.min(1, Math.max(0, v * STEPS - i));
    into[o * 4 + from] = Math.round(255 * Math.fround((many[i] + (many[i + 1] - many[i]) * t) / noise.length));
  }
}
