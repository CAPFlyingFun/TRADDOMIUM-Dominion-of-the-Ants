/**
 * GETTING OFF AN ANIMAL: the first free place round it, its sides first and then behind and before it. Never into the ground, water, a hole, or something that stands there. If there is none she stays where she is, on its back, and walks down
 * by herself. Put down out of its jaws she is put before it (`placeDown`).
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { RIDE } from './ride';

const { off: OFF } = RIDE;
/** Which way from it, rad from the way it faces, left being positive. */
const WAYS = [Math.PI / 2, -Math.PI / 2, 2.2, -2.2, Math.PI, 0.9, -0.9, 0] as const;
/** And for one who is put down out of its jaws: before it, and then farther and farther round. */
const BEFORE = [0, 0.5, -0.5, 1, -1, Math.PI / 2, -Math.PI / 2, 2.2, -2.2, Math.PI] as const;
/** On a slope the place is as much higher or lower as the ground goes that way, for each cm of it: an ant walks on far steeper ground. */
const SLOPES = 0.8;
/** A floor looks up at least so much. */
const FLOOR = 0.6;
/** cm: looked for from so far over her middle on down, in so many steps. */
const STEPS = 10, SURE = 0.02;

export interface Place {
  readonly at: WorldPoint;
  readonly height: number;
}
type Animal = Place & { readonly heading: number; readonly long: number };

/** Where one that has her in its jaws can put her down: on free firm ground before it, where nothing is between the two, or else beside it or behind it. Null: there is no such place here, and it keeps her. */
export const placeDown = (animal: Animal, hers: number, still: SurfaceWorld): Place | null => placeAt(animal, hers, still, BEFORE, SLOPES);
/** `still`: the ground with everything on it, but without the animals. `long`: how long the animal is, and `hers`: how long she is, cm. */
export const placeOff = (animal: Animal, hers: number, still: SurfaceWorld): Place | null => placeAt(animal, hers, still, WAYS, 0);

/** `slopes`: then the place may lie so much higher or lower for each cm it is off, and nothing may be in between. */
function placeAt(animal: Animal, hers: number, still: SurfaceWorld, ways: readonly number[], slopes: number): Place | null {
  const { at: { wx, wz }, height, heading, long } = animal, hit = newHit();
  for (const more of [1, 1.5]) for (const way of ways) {
    const far = (long * OFF.beside + hers / 2) * more, steps = OFF.steps + slopes * far, at = world(wx + Math.sin(heading + way) * far, wz + Math.cos(heading + way) * far), soil = still.groundAt(at);
    let y = height + steps, floor = NaN;
    // Down onto whatever lies highest there.
    for (let i = 0; i < STEPS && y > height - steps - SURE; i += 1) {
      const { distance, normal, kind } = still.nearest(at, y, hit);
      if (distance <= SURE) {
        if (normal.y >= FLOOR && kind !== 'drop') floor = y;
        break;
      }
      y -= distance / Math.max(0.35, normal.y);
    }
    const water = still.waterAt(at);
    if (!Number.isFinite(floor) || Math.abs(floor - height) > steps || floor < soil - 0.3 || (water !== null && water > floor)) continue;
    // With her there nothing is in her: neither beside her nor over her.
    if (still.nearest(at, floor + OFF.room + SURE, hit).distance < OFF.room * 0.8) continue;
    if (slopes > 0 && !isClear(animal, { at, height: floor }, still)) continue;
    return { at, height: floor };
  }
  return null;
}

/** Nothing stands between the two, a little over the ground. */
function isClear({ at: { wx, wz }, height, long }: Animal, to: Place, still: SurfaceWorld): boolean {
  const hit = newHit(), over = Math.max(OFF.room * 2, long * 0.16), n = Math.max(3, Math.ceil(Math.hypot(to.at.wx - wx, to.at.wz - wz) / 0.3));
  for (let i = 1; i < n; i += 1) {
    const k = i / n, at = world(wx + (to.at.wx - wx) * k, wz + (to.at.wz - wz) * k), y = Math.max(still.groundAt(at), height + (to.height - height) * k) + over;
    if (still.nearest(at, y, hit).distance < 0.02) return false;
  }
  return true;
}
