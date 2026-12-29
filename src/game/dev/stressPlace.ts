/**
 * WHERE THE STRESS TEST'S INSECTS STAND: a circle one meter across, on the real
 * ground around her. The same numbers every time, so the fortieth insect of one
 * run stands where the fortieth of the last one stood if she hasn't moved. The
 * wildlife test's animals stand in one ten times as wide (`radius`).
 *
 * Pure.
 */
import type { CreatureId } from '../../engine/creatures/species';
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Habitat } from '../../engine/world/habitat';
import { mulberry32 } from '../../engine/world/random';

/** Half the circle, cm. */
export const CIRCLE = 50;

/** Drawn from by chance, each as often as the others. */
export const INSECTS: readonly CreatureId[] = Object.freeze(['queen', 'worker', 'aphid', 'housefly', 'earthworm']);

/** Steeper than this is a cliff, degrees. */
const CLIFF = 58;

const SEED = 0x15_1a_6e;
/** Spots tried for one insect before the circle counts as unusable. */
const TRIES = 48;

export const inCircle = (centre: WorldPoint, at: WorldPoint, margin = 0, radius = CIRCLE): boolean =>
  Math.hypot(at.wx - centre.wx, at.wz - centre.wz) <= radius - margin;

/** What there is to know of the ground to say whether an insect can stand there. */
export interface Stood {
  readonly groundAt: (at: WorldPoint) => number;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  readonly waterAt: (at: WorldPoint) => number | null;
}

export function standable({ groundAt, habitatAt, waterAt }: Stood, at: WorldPoint): boolean {
  if (waterAt(at) !== null || !Number.isFinite(groundAt(at))) return false;
  const h = habitatAt(at);
  return h.kind !== 'sea' && h.lake < 0.5 && !h.channel && h.slopeDegrees < CLIFF;
}

/** Where insect number `index` starts, or null when there is nothing but water and cliff. */
export function spotFor(centre: WorldPoint, index: number, standable: (at: WorldPoint) => boolean, radius = CIRCLE): WorldPoint | null {
  const rand = mulberry32((SEED ^ Math.imul(index + 1, 0x9e3779b9)) | 0);
  for (let i = 0; i < TRIES; i += 1) {
    const r = Math.sqrt(rand()) * radius, a = rand() * Math.PI * 2;
    const at = world(centre.wx + Math.cos(a) * r, centre.wz + Math.sin(a) * r);
    if (standable(at)) return at;
  }
  return null;
}

/** Where an insect at the rim turns to: back through the middle and no further than just past it. */
export function inward(centre: WorldPoint, from: WorldPoint, distance = CIRCLE * 0.7): WorldPoint {
  const dx = centre.wx - from.wx, dz = centre.wz - from.wz, far = Math.hypot(dx, dz);
  if (far < 1e-6) return centre;
  const go = Math.min(distance, far + CIRCLE * 0.3);
  return world(from.wx + (dx / far) * go, from.wz + (dz / far) * go);
}
