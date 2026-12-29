/**
 * THE STAG BEETLE'S SHELL CLOSE UP. The first relief is for its head, shield and legs: small round pits, each with a rim that catches the light, on skin as fine-grained as leather. The second is for the wing cases: grooves from
 * end to end, four to a picture, with a row of small pits in each. Dust lies in both, in flecks (`tones`, the third number).
 *
 * Pure.
 */
import { stableHash } from '../../../engine/world/random';
import { evenly, leansOf, weave, type SkinDots } from '../dots';
import type { SkinLook } from '../skin';
import type { Steps } from '../steps';

export const LOOK = Object.freeze<SkinLook>({
  second: [0.085, 0.052, 0.029], edge: 0.3, broad: 0.55, dips: 0.42, deep: 0.85, shine: [0.07, 0.055, 0.038], rough: [0.92, 0.17], mirror: 1.15, velvet: 0, flesh: [0.34, 0.23, 0.13],
});

const SIDE = 512;
/** How big a picture is on it, cm: the pits, and the grooves. */
const PITS = 0.215, GROOVED = 0.27;
/** How deep things are, cm: a pit and its rim, a groove, the leather. */
const PIT = 0.0021, RIM = 0.0006, GROOVE = 0.0021, LEATHER = 0.00042;
/** Pits to a picture each way, on an uneven grid, and grooves. */
const GRID = 9, GROOVES = 4, BESIDE = 13;

export function* beetleDots(side = SIDE): Steps<SkinDots> {
  const pits = new Float32Array(side * side), grooves = new Float32Array(side * side), flecks = new Float32Array(side * side), leans = new Uint8Array(side * side * 4), tones = new Uint8Array(side * side * 4);
  const noise = (salt: number) => (i: number, j: number): number => stableHash(i, j, salt), a = noise(101), b = noise(102), c = noise(103), d = noise(104), e = noise(105), f = noise(106), g = noise(107);
  // Where the pits of the first relief are, and how wide: most of them alike, some hardly there.
  const spots = Array.from({ length: GRID * GRID }, (_, n) => {
    const i = n % GRID, j = Math.floor(n / GRID), own = stableHash(i, j, 113);
    return { x: (i + 0.5 + (stableHash(i, j, 111) - 0.5) * 0.85) / GRID, y: (j + 0.5 + (stableHash(i, j, 112) - 0.5) * 0.85) / GRID, r: own < 0.12 ? 0 : (0.0021 + 0.0013 * own) / PITS };
  });
  for (let j = 0; j < side; j += 1) {
    if (j % 8 === 0) yield;
    const y = j / side;
    for (let i = 0; i < side; i += 1) {
      const x = i / side, o = j * side + i, leather = weave(a, x * 46, y * 46, 46) * 0.62 + weave(b, x * 97, y * 97, 97) * 0.38 - 0.5;
      let high = 0;
      // Only the pits near enough to matter.
      const gi = Math.floor(x * GRID), gj = Math.floor(y * GRID);
      for (let q = -1; q <= 1; q += 1) for (let p = -1; p <= 1; p += 1) {
        const s = spots[((gj + q + GRID) % GRID) * GRID + ((gi + p + GRID) % GRID)];
        if (s.r === 0) continue;
        let dx = Math.abs(x - s.x), dy = Math.abs(y - s.y);
        if (dx > 0.5) dx = 1 - dx;
        if (dy > 0.5) dy = 1 - dy;
        const t = Math.sqrt(dx * dx + dy * dy) / s.r;
        if (t < 2.6) high += -PIT * Math.exp(-((t / 0.78) ** 4)) + RIM * Math.exp(-(((t - 1.35) / 0.36) ** 2));
      }
      pits[o] = high + LEATHER * 2 * leather;
      // The wing cases: a groove, the low arch between two, and the small pits in every groove, a little out of line.
      const lane = x * GROOVES, k = Math.floor(lane + 0.5), off = lane - k, bent = off + 0.05 * (weave(c, x * 3, y * 7, 3, 7) - 0.5), line = Math.exp(-((bent / 0.065) ** 2));
      const row = y * BESIDE + stableHash(k % GROOVES, 0, 114), u = row - Math.floor(row) - 0.5, dot = Math.exp(-((u / 0.2) ** 2) - ((bent / 0.085) ** 2));
      grooves[o] = -GROOVE * line - PIT * 0.55 * dot + 0.0007 * (1 - (2 * Math.abs(off)) ** 2) + LEATHER * 2.4 * leather + 0.0009 * (weave(g, x * 9, y * 21, 9, 21) - 0.5);
      flecks[o] = 0.42 * weave(d, x * 5, y * 5, 5) + 0.3 * weave(e, x * 13, y * 13, 13) + 0.28 * weave(f, x * 41, y * 41, 41);
      tones[o * 4] = Math.round(255 * Math.min(1, Math.max(0, 1 + high / PIT + leather * 0.35)));
      tones[o * 4 + 1] = Math.round(255 * Math.min(1, Math.max(0, 1 - 0.7 * line - 0.5 * dot + leather * 0.35)));
      tones[o * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + leather * 0.8 + 0.45 * (flecks[o] - 0.5))));
    }
  }
  evenly(flecks).forEach((v, o) => { tones[o * 4 + 2] = Math.round(255 * v); });
  yield;
  leansOf(pits, side, PITS, PITS, leans, 0);
  yield;
  leansOf(grooves, side, GROOVED, GROOVED, leans, 2);
  return { side, leans, tones };
}
