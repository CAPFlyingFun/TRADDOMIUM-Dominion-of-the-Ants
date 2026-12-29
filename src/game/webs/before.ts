/**
 * A PLACE TO STAND BEFORE A WEB, for whoever wants to look at one and walk into it (Settings, DEV): on the ground, far enough off that all of it is in the picture and none of it on her, and with nothing between her eyes and its middle.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { v3, type Vec3 } from '../vec';

/** cm: so far from its rim she stands, so high over the ground her eyes are, and no more than so much higher or lower than under the web the ground is there. */
const OFF = 14, EYES = 1.2, STEEP = 12;
/** So many ways round it are looked at, and so many spots between her eyes and its middle, the last of them short of whatever it hangs from. */
const WAYS = 16, SPOTS = 12, AS_FAR = 0.85;
const hit = newHit();

/** x = wx, y = height, z = wz. Null: something is in the way all round it. */
export function standBefore({ at, across }: { readonly at: Vec3; readonly across: number }, surface: Pick<SurfaceWorld, 'groundAt' | 'nearest'>): Vec3 | null {
  const far = across / 2 + OFF, under = surface.groundAt(world(at.x, at.z));
  let best: Vec3 | null = null, most = 0;
  for (let k = 0; k < WAYS; k += 1) {
    const a = (k / WAYS) * 2 * Math.PI, x = at.x + Math.cos(a) * far, z = at.z + Math.sin(a) * far, y = surface.groundAt(world(x, z));
    if (Math.abs(y - under) > STEEP) continue;
    // All of the way counts, and not only where it is narrowest: that is at her eyes, for the ground is under them.
    let free = 0;
    for (let i = 0; i < SPOTS; i += 1) {
      const t = (i / (SPOTS - 1)) * AS_FAR, high = y + EYES, { distance } = surface.nearest(world(x + (at.x - x) * t, z + (at.z - z) * t), high + (at.y - high) * t, hit);
      if (distance < EYES / 3) {
        free = 0;
        break;
      }
      free += Math.min(distance, 2 * EYES);
    }
    if (free <= most) continue;
    most = free;
    best = v3(x, y, z);
  }
  return best;
}
