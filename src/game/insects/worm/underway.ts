/**
 * WHAT LIES IN A WORM'S WAY: pebbles, dead leaves, twigs, blades of grass. What is low it crawls over, lifted just so far that
 * nothing of it runs through the worm. What is higher it goes round (`roomAt`, asked by the engine when it picks its way), and
 * it doesn't come up under one. Pure.
 */
import type { WorldPoint } from '../../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../../ground/surface';

/** What is no higher than so many times how thick it is (its radius), it crawls over. */
export const OVER = 1.7;
/** It is a little thicker than at rest where it squeezes, and this much of it hangs into what it lies on (`crawl.ts`). */
const SWOLLEN = 1.3, HANGS = 0.1;
/** Where it looks, in how thick it is: a disc of points under it, so far apart. */
const LOOKS: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let i = -3; i <= 3; i += 1) for (let k = -3; k <= 3; k += 1) if (Math.hypot(i, k) <= 3.3) out.push([(i / 3) * SWOLLEN, (k / 3) * SWOLLEN]);
  return out;
})();
/** From one of those to the middle between four of them: a thin tip that stands between two is met by one of them. */
const BESIDE = (SWOLLEN / 3) * Math.SQRT1_2 * 1.05;

export class Underway {
  private readonly hit = newHit();
  private readonly probe = { wx: 0, wz: 0 };
  private readonly met = { wx: 0, wz: 0, height: 0 };
  /** What lies in the one spot that is being looked at. */
  private here: Pick<SurfaceWorld, 'nearest'>;

  /** `lying`: everything that lies and grows there, without the ground it is on. `isReady`: is that there yet, at this place and height, for whoever can wait for it? */
  constructor(private readonly lying: SurfaceWorld, private readonly groundAt: (at: WorldPoint) => number, private readonly isReady: (at: WorldPoint, height: number) => boolean = () => true) {
    this.here = lying;
  }

  /** There is nothing there that one of this radius, cm, can't crawl over. Or, for one that can wait for the answer, nobody knows yet. */
  readonly roomAt = (at: WorldPoint, radius: number, canWait = false): boolean => {
    const ground = this.groundAt(at);
    return !Number.isFinite(ground) || (canWait && !this.isReady(at, ground)) || this.lying.nearest(at, ground + radius * (OVER + 1), this.hit).distance >= radius;
  };

  /** How far one so thick lifts itself to lie on what is there, cm. NaN: nobody knows yet. */
  readonly liftAt = (at: WorldPoint, thick: number): number => {
    const ground = this.groundAt(at), wide = thick * SWOLLEN, high = thick * OVER;
    if (!Number.isFinite(ground)) return 0;
    if (!this.isReady(at, ground)) return NaN;
    // Nothing in the place it would take up: that is one question, and nearly always the answer.
    if (this.lying.nearest(at, ground + wide, this.hit).distance >= wide * 1.1) return 0;
    // All the others are about that one spot, and there may be hundreds of leaves and twigs round it.
    this.here = this.lying.about?.(at, ground + high / 2, Math.hypot(wide, high) + thick) ?? this.lying;
    let lift = 0;
    for (const [x, z] of LOOKS) {
      this.probe.wx = at.wx + x * thick;
      this.probe.wz = at.wz + z * thick;
      if (!this.meet(this.probe as unknown as WorldPoint, ground + high * 1.1, ground - BESIDE * thick, BESIDE * thick)) continue;
      // Its belly is round: at its side a thing may stand higher.
      const { met } = this, off = Math.hypot(met.wx - at.wx, met.wz - at.wz);
      if (off < wide) lift = Math.max(lift, met.height - ground - (wide - Math.sqrt(wide * wide - off * off)) + HANGS * wide);
    }
    return Math.min(high, lift);
  };

  /** The first of what is there that comes within `beside` of a point let down from `from` to `floor`, and where that is. */
  private meet(at: WorldPoint, from: number, floor: number, beside: number): boolean {
    const { hit, met } = this;
    for (let height = from, i = 0; i < 24 && height > floor; i += 1) {
      const { distance, normal } = this.here.nearest(at, height, hit);
      if (distance <= beside) {
        met.wx = at.wx - normal.x * distance;
        met.wz = at.wz - normal.z * distance;
        met.height = height - normal.y * distance;
        return true;
      }
      height -= distance - beside * 0.9;
    }
    return false;
  }
}
