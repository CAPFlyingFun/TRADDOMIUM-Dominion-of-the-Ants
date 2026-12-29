/**
 * WHAT EVERY SPIDER WEARS, CLOSE UP. The first relief is hair: some thousands of single ones laid over one another, all combed toward her end. Each has a number of its own from 0 to 1 (`tones`, the third), so where a tenth of her
 * hair is to be white it is one in ten, whole, and a white spot frays out into the black as it does on her. The second relief is bare skin with fine wrinkles: for jaws, for what is under the hair of her feet, and for all of one who has none.
 *
 * Whether the hair is black, brown or cream is not in here but in the points it lies on, and in the second colour of each kind (`SkinLook`). So there is this one cloth for all of them.
 *
 * Pure.
 */
import { stableHash } from '../../../engine/world/random';
import { evenly, leansOf, weave, type SkinDots } from '../dots';
import type { SkinLook } from '../skin';
import type { Steps } from '../steps';

/** What a skin of it is like, as the jumping spider's is. The others say what is otherwise. */
export const FURRY = Object.freeze<SkinLook>({
  second: [0.46, 0.43, 0.37], edge: 0.12, broad: 0, flecks: 1, dips: 0.28, deep: 0.8, shine: [0.05, 0.05, 0.052], rough: [0.85, 0.06], mirror: 1, velvet: 0.7, flesh: [0.4, 0.29, 0.19],
});

const SIDE = 512;
/** How big a picture is on the jumping spider, cm. The hairs in it are between a quarter and three quarters of a millimetre long. */
export const FUR = 0.24;
/** So many hairs lie on one picture. How long and how wide they are, shares of it, from and to, and how far they lean from straight on, rad. */
const MANY = 2600, LONG = [0.13, 0.3] as const, WIDE = [0.0034, 0.0056] as const, SPREAD = 0.55;

export function* spiderDots(side = SIDE): Steps<SkinDots> {
  const all = side * side, high = new Float32Array(all), top = new Float32Array(all).fill(-1), own = new Float32Array(all).fill(0.5), dark = new Float32Array(all).fill(0.2), bright = new Float32Array(all).fill(0.4), bare = new Float32Array(all);
  const leans = new Uint8Array(all * 4), tones = new Uint8Array(all * 4), hash = (n: number, what: number): number => stableHash(n, what, 0x5b1d);
  for (let n = 0; n < MANY; n += 1) {
    if (n % 12 === 0) yield;
    // Later ones lie on top of earlier ones.
    const layer = n / MANY, long = LONG[0] + (LONG[1] - LONG[0]) * hash(n, 3), wide = (WIDE[0] + (WIDE[1] - WIDE[0]) * hash(n, 4)) * side, lean = (hash(n, 5) - 0.5) * SPREAD, bend = (hash(n, 6) - 0.5) * 0.9, light = hash(n, 7);
    let x = hash(n, 1) * side, y = hash(n, 2) * side;
    const steps = Math.ceil(long * side), id = (n * 0.618034) % 1;
    for (let k = 0; k < steps; k += 1) {
      const t = k / steps, way = lean + bend * t, dx = Math.sin(way), dy = Math.cos(way);
      x += dx;
      y += dy;
      // It gets thinner to its tip, and rises out of the coat.
      const w = wide * (1 - t * t * 0.8), reach = Math.ceil(w);
      for (let q = -reach; q <= reach; q += 1) {
        const off = q / w;
        if (off * off >= 1) continue;
        const px = Math.round(x + dy * q), py = Math.round(y - dx * q), o = (((py % side) + side) % side) * side + (((px % side) + side) % side), h = layer + 0.12 * t;
        if (h <= top[o]) continue;
        const round = 1 - off * off;
        top[o] = h;
        high[o] = wide * (FUR / side) * 0.95 * round + 0.0011 * layer;
        own[o] = id;
        dark[o] = (0.18 + 0.82 * layer ** 1.3) * (0.62 + 0.38 * round);
        bright[o] = 0.25 + 0.5 * light + 0.25 * t;
      }
    }
  }
  const a = (i: number, j: number): number => stableHash(i, j, 201), b = (i: number, j: number): number => stableHash(i, j, 202), c = (i: number, j: number): number => stableHash(i, j, 203);
  for (let j = 0; j < side; j += 1) {
    if (j % 4 === 0) yield;
    for (let i = 0; i < side; i += 1) {
      const x = i / side, y = j / side, o = j * side + i, fold = weave(a, x * 14, y * 40, 14, 40) * 0.6 + weave(b, x * 34, y * 80, 34, 80) * 0.4, grain = weave(c, x * 90, y * 90, 90);
      bare[o] = 0.0011 * fold + 0.00035 * grain;
      tones[o * 4] = Math.round(255 * dark[o]);
      tones[o * 4 + 1] = Math.round(255 * (0.72 + 0.28 * fold));
      tones[o * 4 + 3] = Math.round(255 * bright[o]);
    }
  }
  yield* evenly(own, tones, 2);
  yield* leansOf(high, side, FUR, FUR, leans, 0);
  yield* leansOf(bare, side, FUR, FUR, leans, 2);
  return { side, leans, tones };
}
