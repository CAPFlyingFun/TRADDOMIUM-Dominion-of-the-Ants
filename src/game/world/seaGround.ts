/**
 * THE SEA'S VIEW OF THE GROUND.
 *
 * `OceanView` reads the sea floor under every vertex of its two sheets and reads
 * all of them again whenever the ground's revision moves: up to 147,000 heights
 * in one frame. Squares arrive one at a time for the first seconds, nearly all
 * of them kilometres away, so it is told about them once instead of every time:
 * at once when a square lands under the moving water around the camera, and
 * otherwise when everything on its way has arrived.
 *
 * It ends up with exactly the same sea floor. Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Heightfield } from '../../engine/world/heightfield';

/** World units. The near sheet reaches 100 m at the highest quality, and drifts a little off centre as she walks. */
const NEAR_WATER = 12_000;

export interface SeaGround {
  /** The same ground, with a calmer `revision()`. */
  readonly field: Heightfield;
  /** Once a frame, before the sea updates. */
  update(eye: WorldPoint): void;
}

export function makeSeaGround(field: Heightfield, streamer: { readonly busy: boolean }): SeaGround {
  let told = field.revision();
  // Everything but `revision` is the real field's own, tiles and all.
  const calm = Object.create(field) as Heightfield;
  calm.revision = () => told;
  return {
    field: calm,
    update(eye) {
      if (told === field.revision()) return;
      if (!streamer.busy || field.revisionNear(eye, NEAR_WATER) > told) told = field.revision();
    },
  };
}
