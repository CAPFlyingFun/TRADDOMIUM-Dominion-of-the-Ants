/**
 * WHO IS ON WHICH ANIMAL, AND WHO GOES ABOUT AS ONE: the host's book of it (`docs/CREATURES.md`). One player to an animal, and one animal to a player. It is only in the host's memory: after a restart nobody rides, and no save can ever be stuck
 * with a rider.
 *
 * Whether she may at all is said when she gets on, and again and again as long as it lasts (`stays`): the right can be taken back, a loan can run out, the animal can be struck down, she can be too far away.
 *
 * Pure. The server runs this file.
 */
import type { Asker } from '../own/contract';
import type { How, Rides } from './ride';

export interface Rein extends Rides {
  readonly by: Asker;
  /** It went along with her already before she took it. Else it goes back to whoever it belongs to when she lets go of it. */
  readonly led: boolean;
}

export class Reins {
  private readonly all = new Map<string, Rein>();

  /** What she goes about on, or as, by her id. */
  of(id: string): Rein | null {
    return this.all.get(id) ?? null;
  }

  /** And who does so with this animal. */
  on(animal: string): Rein | null {
    for (const rein of this.all.values()) if (rein.on === animal) return rein;
    return null;
  }

  begins(by: Asker, on: string, how: How, led: boolean): Rein {
    const rein: Rein = { by: { id: by.id, player: by.player }, on, how, led };
    this.all.set(by.id, rein);
    return rein;
  }

  ends(id: string): Rein | null {
    const rein = this.of(id);
    this.all.delete(id);
    return rein;
  }

  list(): readonly Rein[] {
    return [...this.all.values()];
  }
}
