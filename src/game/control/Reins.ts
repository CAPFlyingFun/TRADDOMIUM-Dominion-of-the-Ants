/**
 * WHO IS ON WHICH ANIMAL, AND WHO GOES ABOUT AS ONE: the host's book of it (`docs/CREATURES.md`). One player to an animal, and one animal to a player. It is only in the host's memory: after a restart nobody rides, and no save can ever be stuck
 * with a rider.
 *
 * Whether she may at all is said when she gets on, and again and again as long as it lasts (`stays`): the right can be taken back, a loan can run out, the animal can be struck down, she can be too far away.
 *
 * WHERE ONE IS THAT SOMEBODY GOES ABOUT AS (`spot`). Her own ant may be far behind (Joshua, 2026-12-31), and then there are two places a player is at, and the host goes by both. Her phone says where the animal is. But what her phone is told of the
 * world round it, and what it may do there, goes by this spot: it comes after what is said no faster than one of that kind can go. So nobody looks into, or reaches, a place by saying that the animal is there.
 *
 * Pure. The server runs this file.
 */
import type { Asker } from '../own/contract';
import type { Vec3 } from '../vec';
import type { Sits } from './Passenger';
import type { How, Rides } from './ride';

export interface Rein extends Pick<Rides, 'on' | 'how'> {
  readonly by: Asker;
  /** It went along with her already before she took it. Else it goes back to whoever it belongs to when she lets go of it. */
  readonly led: boolean;
  /** cm, as far as the host believes it: x = wx, y = height, z = wz. And when that was, ms of the host. */
  spot: Vec3;
  seenAt: number;
  /** Whom it has in its jaws and carries, by her id, or null (`hold.ts`). */
  jaws: string | null;
  /** Her own ant holds on to it by herself (`Passenger.ts`), or null. Never both of the two. */
  sits: Sits | null;
}
/** As everybody hears of it. */
export const toldOf = ({ on, how, jaws, sits }: Rein): Rides => ({ on, how, ...(jaws === null ? {} : { jaws }), ...(sits === null ? {} : { sits }) });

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

  begins(by: Asker, on: string, how: How, led: boolean, spot: Vec3, nowMs: number, sits: Sits | null = null): Rein {
    const rein: Rein = { by: { id: by.id, player: by.player }, on, how, led, spot: { ...spot }, seenAt: nowMs, jaws: null, sits };
    this.all.set(by.id, rein);
    return rein;
  }

  /** Somebody goes about as one, and her phone has it there now. `fastest`: how fast one of that kind can go, cm/s. */
  moves(rein: Rein, { x, y, z }: Vec3, fastest: number, nowMs: number): void {
    const { spot } = rein, far = Math.hypot(x - spot.x, y - spot.y, z - spot.z), most = (fastest * Math.max(0, nowMs - rein.seenAt)) / 1000, k = far > most ? most / far : 1;
    rein.seenAt = nowMs;
    rein.spot = { x: spot.x + (x - spot.x) * k, y: spot.y + (y - spot.y) * k, z: spot.z + (z - spot.z) * k };
  }

  /** What takes her own ant along just now, so that she goes as fast as that goes: one she sits on or holds on to, or one that has her in its jaws. Null: she goes by herself. */
  underOf(id: string): string | null {
    const rein = this.of(id);
    return rein !== null && (rein.how === 'ride' || rein.jaws === id || rein.sits !== null) ? rein.on : null;
  }

  /** Where she is besides where her own ant is, or null: she is nowhere else. */
  spotOf(id: string): Vec3 | null {
    const rein = this.of(id);
    return rein?.how === 'steer' ? rein.spot : null;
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
