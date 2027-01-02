/**
 * THE FLIES THAT ARE SOMEBODY'S, as something to stand on (`fight/quarry.ts`): an ant on one goes where it goes, by her own feet (`fight/Holds.ts`). Nobody bites into one here, and the wild ones are nobody's to climb: they are up before she is near.
 *
 * Its places are its joints, by their numbers and one more.
 *
 * Pure.
 */
import type { WorldPoint } from '../../../engine/world/coords';
import type { Quarry, Seat, Touch } from '../../fight/quarry';
import type { Jointed } from '../../hunters/bodies';
import { intoFrame, jointOf, perchOn, skinGap } from '../../hunters/perches';
import { set, v3 } from '../../vec';

const p = v3(), n = v3();

export class FlyQuarry implements Quarry {
  /** `names`: all there are just now. */
  constructor(private readonly names: () => Iterable<string>, private readonly jointsOf: (name: string) => Jointed | null) {}

  touch(at: WorldPoint, height: number, most: number, only: string | null = null, hers = false): Touch | null {
    let best: Touch | null = null, least = most;
    for (const id of hers ? this.names() : []) {
      const parts = only === null || only === id ? this.jointsOf(id) : null;
      if (parts === null) continue;
      const { frame: { at: mid, size }, kind: { key }, reach } = parts;
      if (Math.hypot(mid.x - at.wx, mid.y - height, mid.z - at.wz) > reach * size + least) continue;
      const perch = perchOn(parts, set(p, at.wx, height, at.wz), least);
      if (perch === null) continue;
      least = Math.max(0, skinGap(parts, intoFrame(parts, set(p, at.wx, height, at.wz), p), n) * size);
      best = { id, place: jointOf(key, perch.part) + 1, gap: least };
    }
    return best;
  }

  placesOf(id: string): number {
    return (this.jointsOf(id)?.rig.p.length ?? 0) / 3;
  }

  seatOf(id: string, place: number, out: Seat): boolean {
    const parts = this.jointsOf(id), j = place - 1;
    if (parts === null || j < 0 || j * 3 >= parts.rig.p.length) return false;
    const { rig: { p: at, r } } = parts;
    parts.world(at, j * 3, out.at);
    parts.way(r, j * 9, out.x);
    parts.way(r, j * 9 + 3, out.y);
    parts.way(r, j * 9 + 6, out.z);
    out.r = 0;
    return true;
  }
}
