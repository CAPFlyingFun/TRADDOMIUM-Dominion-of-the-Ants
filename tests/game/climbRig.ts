/** For the tests of somebody on an animal (`control/Passenger.ts`). */
import type { Moves } from '../../src/game/hunters/moves';
import type { Vec3 } from '../../src/game/vec';

/** How far she is from where she was a moment ago, cm, on whichever part of it that is least: a leg that swings takes her along, and that is no step of hers. */
export class Slips {
  private readonly was = new Map<number, readonly number[]>();
  of({ rig: { joints, p, r }, frame: { size } }: Moves, { x, y, z }: Vec3): number {
    let least = Infinity;
    for (let j = 0; j < joints.length; j += 1) {
      const k = j * 3, d = [x - p[k], y - p[k + 1], z - p[k + 2]], now = [0, 3, 6].map((i) => r[j * 9 + i] * d[0] + r[j * 9 + i + 1] * d[1] + r[j * 9 + i + 2] * d[2]), then = this.was.get(j);
      least = Math.min(least, then === undefined ? 0 : Math.hypot(now[0] - then[0], now[1] - then[1], now[2] - then[2]) * size);
      this.was.set(j, now);
    }
    return least;
  }
}
