/**
 * WHAT LIES BETWEEN THE THREADS OF A CLOSE SHEET: triangles from knot to knot, so that it can be drawn as cloth (`Web.cloth`).
 *
 * Pure.
 */
import type { Steps } from './steps';

/** So many points in one step. */
const STEP = 24;

/** Points as they lie seen from above, joined to triangles so that none of them is within the circle round another three (Bowyer and Watson). Three to each, by number, in the order in which their upper side is up. */
export function* spans(x: readonly number[], z: readonly number[]): Steps<number[]> {
  const many = x.length;
  if (many < 3) return [];
  const mx = (Math.min(...x) + Math.max(...x)) / 2, mz = (Math.min(...z) + Math.max(...z)) / 2, wide = Math.max(Math.max(...x) - Math.min(...x), Math.max(...z) - Math.min(...z), 1e-3) * 20;
  // Three more round all of them, to begin with.
  const px = [...x, mx - wide, mx + wide, mx], pz = [...z, mz - wide, mz - wide, mz + wide];
  let all: { readonly a: number; readonly b: number; readonly c: number; readonly ox: number; readonly oz: number; readonly r2: number }[] = [];
  const add = (a: number, b: number, c: number): void => {
    const ax = px[a], az = pz[a], bx = px[b] - ax, bz = pz[b] - az, cx = px[c] - ax, cz = pz[c] - az, d = 2 * (bx * cz - bz * cx);
    if (Math.abs(d) < 1e-9) return;
    const b2 = bx * bx + bz * bz, c2 = cx * cx + cz * cz, ux = (cz * b2 - bz * c2) / d, uz = (bx * c2 - cx * b2) / d;
    // With y up, x and z turn the other way round.
    all.push(d < 0 ? { a, b, c, ox: ax + ux, oz: az + uz, r2: ux * ux + uz * uz } : { a, b: c, c: b, ox: ax + ux, oz: az + uz, r2: ux * ux + uz * uz });
  };
  add(many, many + 1, many + 2);
  for (let i = 0; i < many; i += 1) {
    if (i % STEP === STEP - 1) yield;
    const sides = new Map<string, readonly [number, number]>(), rest: typeof all = [];
    for (const t of all) {
      if ((t.ox - px[i]) ** 2 + (t.oz - pz[i]) ** 2 >= t.r2) {
        rest.push(t);
        continue;
      }
      // What two of those that go have in common goes with them.
      for (const [a, b] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]] as const) if (!sides.delete(`${b} ${a}`)) sides.set(`${a} ${b}`, [a, b]);
    }
    all = rest;
    for (const [a, b] of sides.values()) add(a, b, i);
  }
  return all.filter(({ a, b, c }) => a < many && b < many && c < many).flatMap(({ a, b, c }) => [a, b, c]);
}
