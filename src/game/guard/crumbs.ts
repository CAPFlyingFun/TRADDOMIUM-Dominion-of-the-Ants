/**
 * THE LONG WAY SOMEBODY HAS GONE, in crumbs: a place every so many centimetres, for whoever is far behind. Of the last five metres `Track` (`follow.ts`) knows every half centimetre, up every stem and round every lip. That for a hundred metres would be
 * a lot to keep and to look through. From crumb to crumb she finds a way of her own, and a short one is soon found.
 *
 * Of somebody who flies it is the ground below that counts, where an ant would go at all. So there is none over water, and she has to find a way round by herself, or not.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import type { Place } from '../trail/path';

/** cm from one to the next, and how many are kept: six hundred metres. */
export const EACH = 15, KEPT = 4_000;
/** cm. This near to one she has been there, and from there she goes on to the last that is as near as the second: where the way went round and round she needn't. */
const THERE = 5, SHORT = 25;

export class Crumbs {
  private readonly all: Place[] = [];
  /** How many have been let go of: the first that is left is that one of all there ever were. */
  private first = 0;

  get end(): number {
    return this.first + this.all.length;
  }

  note({ at, height }: Place): void {
    const { all } = this, last = all[all.length - 1] as Place | undefined;
    if (last !== undefined && apart(last, at.wx, height, at.wz) < EACH) return;
    all.push({ at: world(at.wx, at.wz), height });
    if (all.length <= KEPT) return;
    all.splice(0, KEPT / 10);
    this.first += KEPT / 10;
  }

  at(i: number): Place | null {
    return this.all[i - this.first] ?? null;
  }

  /** The one nearest to her, as its number. -1: there is none. */
  nearest({ at, height }: Place): number {
    let best = -1, least = Infinity;
    for (let i = 0; i < this.all.length; i += 1) {
      const far = apart(this.all[i], at.wx, height, at.wz);
      // Of two as near the one farther on.
      if (far > least) continue;
      least = far;
      best = this.first + i;
    }
    return best;
  }

  /** She was on her way to that one: to which now? */
  next(i: number, { at, height }: Place): number {
    const { all, first } = this, now = all[i - first] as Place | undefined;
    if (now === undefined || apart(now, at.wx, height, at.wz) > THERE) return Math.max(i, first);
    let to = i + 1;
    for (let k = all.length - 1; k > i - first; k -= 1) if (apart(all[k], at.wx, height, at.wz) < SHORT) {
      to = first + k;
      break;
    }
    return Math.max(to, i + 1);
  }

  clear(): void {
    this.first += this.all.length;
    this.all.length = 0;
  }
}

const apart = (p: Place, wx: number, height: number, wz: number): number => Math.hypot(p.at.wx - wx, p.height - height, p.at.wz - wz);
