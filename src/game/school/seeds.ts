/**
 * THE LOOSE SEEDS of the tutorial anthill, which nobody can use up: each goes back to its place a little while after it was
 * brought to the store, and a little longer after it was left lying anywhere else.
 *
 * Pure. The server runs this file.
 */
import school from '../data/school.json';
import type { ThingState, WireSpot } from '../net/things';
import { looseSeeds } from './place';

const { delivered, elsewhere } = school.seedSeconds;
/** Steps of 1/512 cm: so near to its place it is in it. */
const THERE = 4;

export class LooseSeeds {
  /** By name, since when it has been as it is, ms, and which change of it that was. */
  private readonly since = new Map<string, { n: number; at: number }>();

  /** Those that are to lie in their places again, and where. `things`: all that isn't in its own place on the island. */
  *due(things: ReadonlyMap<string, ThingState>, nowMs: number): Generator<{ readonly name: string; readonly at: WireSpot }> {
    for (const seed of looseSeeds()) {
      const now = things.get(seed.name);
      if (now?.by !== undefined) continue;
      if (now?.at !== undefined) {
        if (now.in === undefined && Math.abs(now.at[0] - seed.at[0]) < THERE && Math.abs(now.at[2] - seed.at[2]) < THERE) continue;
        const known = this.since.get(seed.name);
        if (known?.n !== now.n) {
          this.since.set(seed.name, { n: now.n, at: nowMs });
          continue;
        }
        if (nowMs - known.at < (now.in === undefined ? elsewhere : delivered) * 1000) continue;
      }
      yield seed;
    }
  }
}
