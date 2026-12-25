/**
 * CAN THE OPEN AIR BE SEEN from in here? If not, the whole island needn't be
 * drawn. Looks along a few lines from the eye to each mouth, all round its rim,
 * and any of them that gets through is enough. Where something is still missed, a
 * mouth shows the bright haze of the horizon instead, never a hole.
 *
 * Pure.
 */
import { cross, normalize, tangent, v3, type Vec3 } from '../vec';
import type { Hollow } from './hollow';
import type { Mouth } from './plan';

/** Round the rim, at these shares of its width. */
const RIMS = [[0, 1], [0.55, 5], [1, 9]] as const;
/** Soil this thin, cm, doesn't stop a look: better to draw the island once too often. */
const THIN = 0.12;

const n = v3();

export function spotsOf(mouths: readonly Mouth[]): Vec3[] {
  const spots: Vec3[] = [], u = v3(), v = v3();
  for (const { at, out, radius } of mouths) {
    normalize(tangent(u, { x: 0, y: 1, z: 0 }, out), { x: 1, y: 0, z: 0 });
    cross(v, out, u);
    for (const [share, count] of RIMS) {
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2, c = Math.cos(a) * share * radius, s = Math.sin(a) * share * radius;
        spots.push(v3(at.x + u.x * c + v.x * s, at.y + u.y * c + v.y * s, at.z + u.z * c + v.z * s));
      }
    }
  }
  return spots;
}

/** Is any of these spots in plain sight from here? All of it measured from the middle of the nest. */
export function seesOut(hollow: Hollow, spots: readonly Vec3[], x: number, y: number, z: number): boolean {
  for (const p of spots) {
    const dx = p.x - x, dy = p.y - y, dz = p.z - z, far = Math.hypot(dx, dy, dz);
    let t = 0, clear = true;
    while (t < far) {
      const wall = hollow.distance(x + (dx * t) / far, y + (dy * t) / far, z + (dz * t) / far, n);
      if (wall > THIN) {
        clear = false;
        break;
      }
      t += Math.max(0.12, -wall * 0.9);
    }
    if (clear) return true;
  }
  return false;
}
