/**
 * AN ANIMAL AS SOMETHING TO HOLD ON TO: it has places by number, and each moves with the part of the body it is on. Whoever holds on (`Holds.ts`)
 * knows no more of it than this, so any animal that can say these two things can be bitten, gripped and walked about on: for a worm
 * the places are its joints (`insects/worm/WormView.ts`), for a beetle they would be its bones.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { dot, set, v3, type Vec3 } from '../vec';

/** Where somebody touches one: which, at which of its places, and how far it is to its skin there, cm. */
export interface Touch {
  readonly id: string;
  readonly place: number;
  readonly gap: number;
}

/** How one of its places is now: its middle (x = wx, y = height, z = wz) and how thick it is there, cm, and its own three ways: across it, out of its back, and along it. */
export interface Seat {
  readonly at: Vec3;
  r: number;
  readonly x: Vec3;
  readonly y: Vec3;
  readonly z: Vec3;
}

export interface Quarry {
  /** The nearest place on any of them to a point, no farther from its skin than `most`, cm. `only`: this one alone. `hers`: those that belong to her as well (`companions/`). Nobody bites those, but she can stand on them. */
  touch(at: WorldPoint, height: number, most: number, only?: string | null, hers?: boolean): Touch | null;
  /** How many places one of them has. 0: it isn't there. */
  placesOf(id: string): number;
  /** How that place is now, into `out`. False: it isn't there. */
  seatOf(id: string, place: number, out: Seat): boolean;
}

/** Animals of several sorts as one: each is known to one of them, by its id. */
export class Quarries implements Quarry {
  constructor(private readonly all: readonly Quarry[]) {}

  touch(at: WorldPoint, height: number, most: number, only: string | null = null, hers = false): Touch | null {
    let best: Touch | null = null, least = most;
    for (const q of this.all) {
      const touch = q.touch(at, height, least, only, hers);
      if (touch === null) continue;
      best = touch;
      least = touch.gap;
    }
    return best;
  }

  placesOf(id: string): number {
    for (const q of this.all) {
      const many = q.placesOf(id);
      if (many > 0) return many;
    }
    return 0;
  }

  seatOf(id: string, place: number, out: Seat): boolean {
    return this.all.some((q) => q.seatOf(id, place, out));
  }
}

export const newSeat = (): Seat => ({ at: v3(), r: 0, x: v3(1, 0, 0), y: v3(0, 1, 0), z: v3(0, 0, 1) });

/** A way in the world as so much of each of a seat's own, and back. */
export const inSeat = ({ x, y, z }: Seat, way: Vec3, out: Vec3): Vec3 => set(out, dot(way, x), dot(way, y), dot(way, z));
export const outOfSeat = ({ x, y, z }: Seat, way: Vec3, out: Vec3): Vec3 =>
  set(out, x.x * way.x + y.x * way.y + z.x * way.z, x.y * way.x + y.y * way.y + z.y * way.z, x.z * way.x + y.z * way.y + z.z * way.z);
