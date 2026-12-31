/**
 * GETTING OFF AN ANIMAL: the first free place round it, its sides first and then behind and before it. Never into the ground, water, a hole, or something that stands there. If there is none she stays where she is, on its back, and walks down
 * by herself.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { RIDE } from './ride';

const { off: OFF } = RIDE;
/** Which way from it, rad from the way it faces, left being positive. */
const WAYS = [Math.PI / 2, -Math.PI / 2, 2.2, -2.2, Math.PI, 0.9, -0.9, 0] as const;
/** A floor looks up at least so much. */
const FLOOR = 0.6;
/** cm: looked for from so far over her middle on down, in so many steps. */
const STEPS = 6, SURE = 0.02;

export interface Place {
  readonly at: WorldPoint;
  readonly height: number;
}

/** `still`: the ground with everything on it, but without the animals. `long`: how long the animal is, and `hers`: how long she is, cm. */
export function placeOff(animal: Place & { readonly heading: number; readonly long: number }, hers: number, still: SurfaceWorld): Place | null {
  const { at: { wx, wz }, height, heading, long } = animal, hit = newHit();
  for (const more of [1, 1.5]) for (const way of WAYS) {
    const far = (long * OFF.beside + hers / 2) * more, at = world(wx + Math.sin(heading + way) * far, wz + Math.cos(heading + way) * far), soil = still.groundAt(at);
    let y = height + OFF.steps, floor = NaN;
    // Down onto whatever lies highest there.
    for (let i = 0; i < STEPS && y > height - OFF.steps - SURE; i += 1) {
      const { distance, normal, kind } = still.nearest(at, y, hit);
      if (distance <= SURE) {
        if (normal.y >= FLOOR && kind !== 'drop') floor = y;
        break;
      }
      y -= distance / Math.max(0.35, normal.y);
    }
    const water = still.waterAt(at);
    if (!Number.isFinite(floor) || Math.abs(floor - height) > OFF.steps || floor < soil - 0.3 || (water !== null && water > floor)) continue;
    // With her there nothing is in her: neither beside her nor over her.
    if (still.nearest(at, floor + OFF.room + SURE, hit).distance < OFF.room * 0.8) continue;
    return { at, height: floor };
  }
  return null;
}
