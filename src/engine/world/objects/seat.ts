/**
 * SETTING LITTER DOWN.
 *
 * A fallen leaf or a twig is placed by one point on a survey with a reading
 * every 14 m. From a metre up that is lying on the ground. From an ant's eye it
 * hovers wherever the real ground, with its bumps, is lower than the survey
 * thought. This says how far to move one so that it lies there: some of it
 * touching, a little of it pressed in, the rest bridging the hollows.
 *
 * The renderer and the climbing both ask, so what she sees is what she stands on.
 *
 * Pure.
 */
import type { PlantInstanceTransform } from './plantTransform';

/** The underside of each shape at a few points, in the shape's own units (`leafGeometry`, `twigGeometry`). */
const LEAF: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [0, 1, 0], [0.35, 0.2, 0], [0.5, 0.45, 0], [0.32, 0.78, 0], [-0.35, 0.2, 0], [-0.5, 0.45, 0], [-0.32, 0.78, 0],
];
/** Along a twig: how far, how far its middle strays sideways, and how thick it is there. */
const TWIG: readonly (readonly [number, number, number])[] = [[0, 0, 1], [0.18, 0.06, 0.92], [0.35, 0.12, 0.84], [0.52, 0.08, 0.74], [0.7, 0.04, 0.64], [0.85, 0.11, 0.5], [1, 0.18, 0.36]];

/** This share of the points ends up touching or pressed in. A twig is long and stiff: pressed as far in as a leaf, one end would vanish. */
const TOUCHING_LEAF = 0.35;
const TOUCHING_TWIG = 0.17;

/** And then this much deeper, cm, so the touching parts are held and not just met. */
const PRESSED = 0.03;

const gaps: number[] = [];

/**
 * What to add to the height of a leaf or twig standing at (wx, wz) with its foot
 * at `foot`. 0 for everything that grows. `groundAt` is the ground she walks on.
 */
export function seatOf(family: string, t: PlantInstanceTransform, wx: number, wz: number, foot: number, groundAt: (wx: number, wz: number) => number): number {
  const leaf = family === 'leaf';
  if (!leaf && family !== 'twig') return 0;
  gaps.length = 0;
  for (const [a, b, c] of leaf ? LEAF : TWIG) {
    const u = (leaf ? a : b) * t.scaleX, v = (leaf ? b : a) * t.scaleY;
    const x = wx + t.origin.x + t.x.x * u + t.y.x * v;
    const y = foot + t.origin.y + t.x.y * u + t.y.y * v - (leaf ? 0 : c * t.scaleX);
    const z = wz + t.origin.z + t.x.z * u + t.y.z * v;
    gaps.push(y - groundAt(x, z));
  }
  gaps.sort((p, q) => p - q);
  return -gaps[Math.floor((gaps.length - 1) * (leaf ? TOUCHING_LEAF : TOUCHING_TWIG))] - PRESSED;
}
