/**
 * A NEST IN ITS PLACE: the mound on the ground and the hollow under it.
 *
 * The mound is only higher ground, so everything that asks how high the ground is
 * knows of it. The hollow is cut out of that (`carve`), and from then on floors,
 * walls and ceilings are surfaces like any other: she walks in without a door.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { SurfaceHit } from '../ground/surface';
import { set, v3 } from '../vec';
import type { Footways } from './footways';
import { Hollow } from './hollow';
import { moundOver, planNest, type NestPlan } from './plan';

/** How widely the rim of the mouth is rounded, cm. */
export const LIP = 0.8;
/** cm of soil that is certainly over the hollow this deep: no need to ask how high the ground is. */
const DEEP = 6;
/** cm round the middle of a mouth, and past its rim: farther off the ground is whole. */
const ROUND = 8;

const n = v3();

export class Nest {
  readonly plan: NestPlan;
  readonly hollow: Hollow;
  /** The height the survey's ground has in its middle: where the plan's y is 0. */
  base = 0;
  /** How widely the rim of its mouths is rounded, cm. */
  readonly lip: number;
  /** Where one can walk in it (`footwaysOf`). Null: nobody has asked yet. */
  footways: Footways | null = null;

  /** `plan`: laid out already, as a worm's tunnel is (`fight/tunnel.ts`), which has no mound. */
  constructor(readonly at: WorldPoint, readonly design: number, seed: number, faces: number, plan: NestPlan = planNest(design, seed, faces)) {
    this.plan = plan;
    this.lip = plan.lip ?? LIP;
    this.hollow = new Hollow(this.plan);
  }

  /** Is the mound or the hollow anywhere near, seen from above? */
  under(wx: number, wz: number, spare = 0): boolean {
    const { low, high } = this.hollow, x = wx - this.at.wx, z = wz - this.at.wz, r = this.plan.mound.radius;
    return x > Math.min(low.x, -r) - spare && x < Math.max(high.x, r) + spare && z > Math.min(low.z, -r) - spare && z < Math.max(high.z, r) + spare;
  }

  /** How much higher the ground is here because of the mound, cm. */
  mound(wx: number, wz: number): number {
    return moundOver(this.plan.mound, wx - this.at.wx, wz - this.at.wz);
  }

  /** How far a point is outside the hollow, cm: negative in it. */
  outside(wx: number, height: number, wz: number): number {
    return this.hollow.distance(wx - this.at.wx, height - this.base, wz - this.at.wz, n);
  }

  /** How far it still is from a place on the ground to where a mouth begins to cut it away, cm. Less than nothing: that is on its rim, or over the hole. Far from every mouth: Infinity. `ground` is the ground's height there. */
  whole(wx: number, wz: number, ground: number): number {
    const x = wx - this.at.wx, z = wz - this.at.wz;
    for (const { at, radius } of this.plan.mouths) if (Math.abs(x - at.x) < radius + ROUND && Math.abs(z - at.z) < radius + ROUND) return this.outside(wx, ground, wz) - this.lip;
    return Infinity;
  }

  /** Is this point in the hollow, with the ground over it? `ground` is the ground's height there. */
  holds(wx: number, height: number, wz: number, ground: number): boolean {
    return height < ground && this.under(wx, wz) && this.outside(wx, height, wz) < 0;
  }

  /** Deep enough under it all that nothing but the hollow matters. */
  isDeep(wx: number, height: number, wz: number): boolean {
    // A nest lies under level ground. A tunnel goes on wherever the ground does.
    return this.plan.mound.radius > 0 && height - this.base < -DEEP && this.under(wx, wz);
  }

  /** Cut the hollow out of the ground. `hit` holds the nearest ground as if it were whole. */
  carve(at: WorldPoint, height: number, hit: SurfaceHit): void {
    const x = at.wx - this.at.wx, y = height - this.base, z = at.wz - this.at.wz, { hollow: { low, high }, lip } = this;
    if (x < low.x || x > high.x || z < low.z || z > high.z || y < low.y || y > high.y) return;
    // In the hollow the ground is as far as the wall; in the air over the mound it is as far as it was.
    const wall = -this.hollow.distance(x, y, z, n), h = Math.min(1, Math.max(0, 0.5 + (0.5 * (wall - hit.distance)) / lip));
    if (h <= 0) return;
    const { normal } = hit;
    set(normal, normal.x * (1 - h) - n.x * h, normal.y * (1 - h) - n.y * h, normal.z * (1 - h) - n.z * h);
    const l = Math.sqrt(normal.x * normal.x + normal.y * normal.y + normal.z * normal.z);
    if (l > 1e-6) set(normal, normal.x / l, normal.y / l, normal.z / l);
    else set(normal, 0, 1, 0);
    hit.distance = hit.distance * (1 - h) + wall * h + lip * h * (1 - h);
    hit.kind = 'soil';
  }

  /**
   * What is under a point, straight down from a height: the floor of the hollow if there is a way down to it, else null,
   * and it is the ground. `ground` is the ground's height there.
   */
  floorUnder(wx: number, from: number, wz: number, ground: number): number | null {
    if (!this.under(wx, wz)) return null;
    const lowest = this.base + this.hollow.low.y;
    let y = Math.min(from, ground - this.lip);
    if (this.outside(wx, y, wz) >= 0) return null;
    let above = y;
    while (y > lowest) {
      const room = -this.outside(wx, y, wz);
      if (room < 0.003) break;
      above = y;
      // A room's distance is an estimate, so not quite all of it at once.
      y -= room * 0.85;
    }
    // And where even that was too far, in the broad low rooms, back up to the floor.
    for (let i = 0; i < 12 && this.outside(wx, y, wz) > 0.003; i += 1) {
      const middle = (above + y) / 2;
      if (this.outside(wx, middle, wz) > 0) y = middle;
      else above = middle;
      if (i === 11) y = above;
    }
    return y;
  }
}
