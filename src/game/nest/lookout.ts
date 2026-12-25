/**
 * A WARNING ON THE WAY OUT: as she comes up to a mouth from inside, how many
 * players are close outside it. No names and no places, only that somebody is
 * there. Once each time she comes up, and again if somebody arrives while she waits.
 *
 * Pure.
 */
import type { NestPlan } from './plan';

/** Measured from the middle of the nest, cm. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** cm: this near a mouth she is about to go out, and this far from every one she has gone back in. How far off somebody outside counts. */
export const AT_THE_MOUTH = 11, GONE_BACK = 16, CLOSE_OUTSIDE = 150;

export class Lookout {
  private warned = 0;

  /** `her`: null when she is outside. `outside`: every other player who isn't in the nest. Returns what to tell her, or nothing. */
  update(plan: NestPlan, her: Spot | null, outside: readonly Spot[]): string {
    if (her === null) {
      this.warned = Infinity;
      return '';
    }
    let near = Infinity, mouth = plan.mouths[0];
    for (const m of plan.mouths) {
      const d = Math.hypot(m.at.x - her.x, m.at.y - her.y, m.at.z - her.z);
      if (d < near) {
        near = d;
        mouth = m;
      }
    }
    if (near > GONE_BACK) this.warned = 0;
    if (near > AT_THE_MOUTH) return '';
    const count = outside.filter((o) => Math.hypot(o.x - mouth.at.x, o.y - mouth.at.y, o.z - mouth.at.z) < CLOSE_OUTSIDE).length;
    if (count <= this.warned) return '';
    this.warned = count;
    return count === 1 ? 'Somebody is close outside' : `${count} players are close outside`;
  }
}
