/**
 * TWO PLACES AT ONCE. While the player goes about as an animal, her own ant is somewhere else, and since v3.0.115 that may be far off (Joshua, 2026-12-31: “Remove the existing hard 6-meter cutoff”). Then there have to be webs, wild animals and
 * ground to stand on round both of them. Whoever used to ask how far something is from her asks here how far it is from the nearer of the two.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';

/** cm over the ground to the nearer of the two. `also`: the other one. Left out: there is only one. */
export function toNearer(p: WorldPoint, a: WorldPoint, also?: WorldPoint | null): number {
  const far = Math.hypot(p.wx - a.wx, p.wz - a.wz);
  return also == null ? far : Math.min(far, Math.hypot(p.wx - also.wx, p.wz - also.wz));
}

/** cm. With the two nearer to each other than this whatever is asked round the one is there for the other as well, or all but. */
export const TOGETHER = 50;

/** The other one, if it is far enough off to be asked for by itself. */
export function apartFrom<T extends { readonly at: WorldPoint }>(a: WorldPoint, other: T | null | undefined): T | undefined {
  return other == null || Math.hypot(a.wx - other.at.wx, a.wz - other.at.wz) < TOGETHER ? undefined : other;
}
