/**
 * WHERE SOMEBODY SITS ON ONE OF THEM (`control/`): on top of one part of its trunk, by its joints as they are just now, so she goes with that part whatever the animal does. Which part and how far ahead is written down (`seat` in
 * `data/ride.json`). How high its back is there, and which way is up on it, follows from the part itself.
 *
 * Pure. The server could run this file.
 */
import { newSeat, type Seat } from '../fight/quarry';
import { cross, normalize, set, type Vec3 } from '../vec';
import type { BodyKey } from './contract';
import { KINDS, SCALES } from './kinds';
import type { Moves } from './moves';

const spot = new Float64Array(3), own = new Float64Array(9);

/** Its back there: the point on the skin, and its three ways, across, out of it and ahead. False: there is no such part. */
export function saddleAt(moves: Moves, [part, ahead]: readonly [number, number], out: Seat = newSeat()): boolean {
  const { rig, kind: { key } } = moves, egg = KINDS[key as BodyKey].eggs[part];
  if (egg === undefined) return false;
  const { on, at: [, y, z], r: [, b, c] } = egg, plan = ahead / SCALES[key as BodyKey], w = Math.max(-0.9, Math.min(0.9, (plan - z) / c)), high = Math.sqrt(1 - w * w);
  rig.carry(on, 0, y + b * high, z + w * c, spot);
  moves.world(spot, 0, out.at);
  // Out of an egg at that place, in the joint's own ways: as steep as it is long and high.
  const ny = high / b, nz = w / c, long = Math.hypot(ny, nz), j = on * 9, { r } = rig;
  for (let i = 0; i < 3; i += 1) own[i] = (r[j + 3 + i] * ny + r[j + 6 + i] * nz) / long;
  moves.way(own, 0, out.y);
  moves.way(r, j + 6, out.z);
  normalize(out.y);
  square(out.z, out.y);
  cross(out.x, out.y, out.z);
  out.r = b * moves.frame.size;
  return true;
}

function square(way: Vec3, up: Vec3): void {
  const d = way.x * up.x + way.y * up.y + way.z * up.z;
  normalize(set(way, way.x - up.x * d, way.y - up.y * d, way.z - up.z * d));
}
