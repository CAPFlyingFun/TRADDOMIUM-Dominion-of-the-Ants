/**
 * SOMEBODY ELSE'S ANIMAL THAT WAITS, and that this phone walks as long as nobody else does (`own/Waiting.ts`): spiders and beetles. It has a mind like one of her own that was told to stay (`companions/OnFoot.ts`): it is where it was left, looks about,
 * bites back whoever goes for it and comes back to its place. It begins with nobody, sees to no hunger, and no player and nobody of theirs is anything to it.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { COMPANIONS } from '../companions/contract';
import { sortOf } from '../life/names';
import type { OwnSeen } from '../tame/contract';
import type { Vec3 } from '../vec';
import { isHunter } from './acts';
import type { HunterSeat, Led, SeatNow } from './mind/contract';

/** cm: from so near it is walked here, and until it is so far off. As with those who live there (`mind/Minds.ts`). */
const COMES = 600, GOES = 720;

export interface KeptOptions {
  /** Those of others that wait near here, as the host has said. */
  readonly waiting: () => Iterable<OwnSeen>;
  /** As another phone has it, or null: none walks it. */
  readonly of: (name: string) => Led | null;
  /** Where it is on this phone just now, or null: nowhere. */
  readonly moved: (name: string) => { readonly at: WorldPoint; readonly height: number; readonly forward: Vec3 } | null;
}

export class Kept {
  private readonly all = new Map<string, HunterSeat>();
  private readonly seats: HunterSeat[] = [];

  constructor(private readonly o: KeptOptions) {}

  /** Once a frame: those that are this phone's to walk just now, each the same seat for as long as it is. `near`: cm from there to whoever is here. */
  now(near: (at: WorldPoint) => number): readonly HunterSeat[] {
    const { all, seats, o: { waiting, of, moved } } = this;
    seats.length = 0;
    for (const seen of waiting()) {
      const { id, waits } = seen;
      if (waits === undefined || !isHunter(seen.species) || of(id) !== null) continue;
      const was = all.get(id);
      if (near(moved(id)?.at ?? world(waits[0], waits[2])) > (was === undefined ? COMES : GOES)) continue;
      seats.push(was ?? this.sits(seen, waits));
    }
    if (all.size === 0 && seats.length === 0) return seats;
    all.clear();
    for (const seat of seats) all.set(seat.name, seat);
    return seats;
  }

  private sits({ id, species, size, stats: [health, stamina, bite] }: OwnSeen, [x, y, z, faces, meek]: NonNullable<OwnSeen['waits']>): HunterSeat {
    if (!isHunter(species)) throw new Error(`a ${species} has no mind`);
    const { moved } = this.o, at = world(x, z), [slowest] = COMPANIONS.paces[species] as readonly [number, number];
    // Seen a moment ago it goes on from there.
    const now = (): SeatNow => {
      const was = moved(id);
      return was === null ? { at, height: y, heading: faces, hunger: 0 } : { at: was.at, height: was.height, heading: Math.atan2(was.forward.x, was.forward.z), hunger: 0 };
    };
    return {
      name: id, species, size, at, stats: { health, stamina, bite }, get now() { return now(); },
      serves: { spares: (who) => sortOf(who) !== 'insect', foe: null, to: at, near: COMPANIONS.beside.near, pace: slowest * Math.sqrt(size), faces, isFree: false, isMeek: meek === 1 },
    };
  }
}
