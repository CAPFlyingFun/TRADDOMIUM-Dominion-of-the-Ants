/**
 * THE LOOSE SEEDS of the tutorial anthill, which nobody can use up: each goes back to its place a little while after it was
 * brought to the store, and a little longer after it was left lying anywhere else.
 *
 * WHAT IS COLLECTED IS ANOTHER ONE (`spareSeed`): the seed that lay there is for the next hatchling, and what is in her inventory is a real seed from the grass overhead, which she takes out into the world with her.
 * One of those that is left lying in here goes back to where it grew.
 *
 * Pure. The server runs this file.
 */
import { world } from '../../engine/world/coords';
import { STEPS_PER_CM } from '../net/pose';
import school from '../data/school.json';
import type { ThingState, WireSpot } from '../net/things';
import { isInSchool, looseSeeds } from './place';

const { delivered, elsewhere } = school.seedSeconds;
/** Steps of 1/512 cm: so near to its place it is in it. */
const THERE = 4;

export class LooseSeeds {
  /** By name, since when it has been as it is, ms, and which change of it that was. */
  private readonly since = new Map<string, { n: number; at: number }>();

  /** Those that are to lie in their places again, and where. `things`: all that isn't in its own place on the island. */
  *due(things: ReadonlyMap<string, ThingState>, nowMs: number): Generator<{ readonly name: string; readonly at?: WireSpot }> {
    for (const seed of looseSeeds()) {
      const now = things.get(seed.name);
      if (now?.by !== undefined) continue;
      if (now?.at !== undefined || now?.off === true) {
        if (now.at !== undefined && now.in === undefined && Math.abs(now.at[0] - seed.at[0]) < THERE && Math.abs(now.at[2] - seed.at[2]) < THERE) continue;
        const known = this.since.get(seed.name);
        if (known?.n !== now.n) {
          this.since.set(seed.name, { n: now.n, at: nowMs });
          continue;
        }
        if (nowMs - known.at < (now.in === undefined && now.off !== true ? elsewhere : delivered) * 1000) continue;
      }
      yield seed;
    }
    for (const [name] of SPARES) {
      const now = things.get(name);
      if (now?.at === undefined || now.by !== undefined || !isInSchool(world(now.at[0] / STEPS_PER_CM, now.at[2] / STEPS_PER_CM), now.at[1] / STEPS_PER_CM)) continue;
      const known = this.since.get(name);
      if (known?.n !== now.n) this.since.set(name, { n: now.n, at: nowMs });
      else if (nowMs - known.at >= elsewhere * 1000) yield { name };
    }
  }
}

const SPARES = school.spares as unknown as readonly (readonly [string, number])[];
const LOOSE: ReadonlySet<string> = new Set(school.seeds);
/** Is that one of those that lie about in there? */
export const isLoose = (name: string): boolean => LOOSE.has(name);
/** What she who collects one of them has instead: one from the grass overhead that nobody has. Null: all of those are taken. */
export function spareSeed(things: ReadonlyMap<string, ThingState>): { readonly name: string; readonly mg: number } | null {
  const one = SPARES.find(([name]) => { const now = things.get(name); return now === undefined || (now.at === undefined && now.by === undefined && now.off !== true); });
  return one === undefined ? null : { name: one[0], mg: one[1] };
}
