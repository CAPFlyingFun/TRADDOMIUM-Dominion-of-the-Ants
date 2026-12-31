/**
 * WHAT HAS HAPPENED TO THE WILD ONES: the host's book of every seat that is no longer as it was in the beginning, and each phone's copy of it, as with what was eaten from (`forage/Stock.ts`). Who sits in a seat follows from its
 * name and the generation (`being.ts`); all that has to be remembered is which generation that is, and how it is with it.
 *
 *   bitten        so much of its health is left. It mends by itself, evenly, and from nothing it is whole again in `mends` minutes (`data/creatures.json`). Once it is whole nobody can tell that anybody was ever at it
 *   got away      it is the same one, and stays under for `wait` minutes. Then it is back, as hurt as it still is by then
 *   brought down  its seat is empty for `wait` minutes, and for as long as there is anything left of it to eat. Then somebody new sits there, one generation on: another level, other points, another size
 *
 * WALKING AWAY CHANGES NOTHING. A square that is forgotten and made again asks here who is in it. Time is the world's own: in a world of one's own it stands still while nobody plays, so nobody comes back to a stranger.
 *
 * THE HOST WRITES, the phones are told (`kind: 'wild'`). Only the host ever says that somebody new has come. What one still has left it reckons from the bites it has found right; how an animal has got its strength back in its tunnel
 * it is told when that has got away (`lives`).
 *
 * NO MORE THAN `MOST_KEPT` are remembered, about 50 letters each, and twice that while one is hurt. Then the host forgets the one nobody has touched for longest, and says so: it is its first one's again. There are 100 to 400 worms in a square of 16 m, so
 * nearly every one that is brought down sat in another seat, and the most has to be so many that whoever lives at one nest for years never gets there.
 *
 * Pure. The server runs this file.
 */
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { sortOf } from '../life/names';
import type { WorldSettings } from '../settings';
import { beingOf } from './being';
import type { Being, LevelSettings, Seat } from './contract';
import { statsOf } from './numbers';
import { CREATURES, isCreature } from './species';

export const MOST_KEPT = 2000;
/** How many are told of at once: up to 3,400 letters. */
export const SEATS_AT_ONCE = 30;
/** Who somebody is is kept for so many at once: more than are ever about. */
const KNOWN = 64;
/** Of one that hasn't been brought down there is always something left, whatever has been reckoned. */
const LEAST = 0.02;
const MINUTE = 60_000;

const rowOf = (name: string): (typeof CREATURES)[keyof typeof CREATURES] | null => {
  const species = name.split(':')[1] ?? '';
  return isCreature(species) ? CREATURES[species] : null;
};

/** What there is to say of a seat by now. */
function asOf(seat: Seat, worldMs: number): Seat {
  const { name, generation, left = 1, at = worldMs, until = 0, dead } = seat;
  if (dead === true) return seat;
  const mends = (rowOf(name)?.mends ?? 1) * MINUTE, now = Math.min(1, left + Math.max(0, worldMs - at) / mends);
  return { name, generation, ...(now < 1 ? { left: Math.round(now * 1e4) / 1e4, at: Math.round(worldMs) } : {}), ...(until > worldMs ? { until } : {}) };
}

/** Is there anything to say of it? */
const isNews = ({ generation, left = 1, until, dead }: Seat): boolean => generation > 0 || left < 1 || until !== undefined || dead === true;

export class Wilds {
  /** How often a seat has become somebody else's. Whoever has made an animal of a seat looks again when it has changed. */
  changes = 0;
  private readonly seats = new Map<string, Seat>();
  /** Who somebody is, by seat, as it was worked out when they were asked for first, and by which settings. */
  private readonly known = new Map<string, Being>();
  private knownBy: LevelSettings | null = null;

  constructor(readonly seed: number = WORLD_SEED) {}

  /** Which of those who ever sat there it is, 0 being the first. */
  generationOf(name: string): number {
    return this.seats.get(name)?.generation ?? 0;
  }

  /** Whoever sits there, or will be back there. Null: there is no such animal. Worked out once and then kept, for a fight or a screen may ask in every frame. */
  who(name: string, settings: LevelSettings): Being | null {
    const generation = this.generationOf(name), { known } = this;
    if (this.knownBy !== settings) {
      known.clear();
      this.knownBy = settings;
    }
    const was = known.get(name);
    if (was?.generation === generation) return was;
    const who = beingOf(this.seed, name, generation, settings);
    if (who === null) return null;
    if (known.size >= KNOWN) known.delete(known.keys().next().value as string);
    known.set(name, who);
    return who;
  }

  /** Is it there, for anybody to meet? */
  isIn(name: string, worldMs: number): boolean {
    const seat = this.seats.get(name);
    return seat === undefined || (seat.dead !== true && worldMs >= (seat.until ?? 0));
  }

  /** Is there anything written down of whoever sits there? Of all others only the clockwork knows what has become of them (`wildlife/clock.ts`). */
  knows(name: string, worldMs: number): boolean {
    const seat = this.seats.get(name);
    return seat !== undefined && isNews(asOf(seat, worldMs));
  }

  /** How much of its health it has by now, 0..1. */
  leftOf(name: string, worldMs: number): number {
    const seat = this.seats.get(name);
    return seat === undefined ? 1 : seat.dead === true ? 0 : asOf(seat, worldMs).left ?? 1;
  }

  /** How it is with whoever sits there by now, for a phone near it. */
  now(name: string, worldMs: number): Seat {
    const seat = this.seats.get(name);
    return seat === undefined ? { name, generation: 0 } : asOf(seat, worldMs);
  }

  // ---- What the host writes --------------------------------------------------------------

  /** So many points have been bitten off it. `toTheEnd`: whoever writes that sees to it itself that it is dead when nothing is left. */
  hurt(name: string, points: number, worldMs: number, settings: LevelSettings, toTheEnd = false): void {
    const who = this.who(name, settings), most = who === null ? 0 : statsOf(who).health ?? 0, seat = this.seats.get(name);
    if (who === null || most <= 0 || seat?.dead === true) return;
    const { left = 1, at = worldMs } = seat ?? {}, mended = Math.max(0, worldMs - at) / (CREATURES[who.species].mends * MINUTE);
    this.write({ name, generation: who.generation, left: Math.max(toTheEnd ? 1e-4 : LEAST, Math.min(1, left + mended) - points / most), at: worldMs, ...(seat?.until === undefined ? {} : { until: seat.until }) });
  }

  /** They have let go of it and it lives, with so much of its health left. `gone`: it has got away, and stays under for a while. */
  lives(name: string, left: number, gone: boolean, worldMs: number, { wildWait }: Pick<WorldSettings, 'wildWait'>): Seat {
    const wait = (rowOf(name)?.wait ?? 0) * MINUTE * wildWait;
    return this.write({ name, generation: this.generationOf(name), left: Math.min(1, Math.max(LEAST, left)), at: Math.round(worldMs), ...(gone ? { until: Math.round(worldMs + wait) } : {}) });
  }

  /** It has been brought down. */
  falls(name: string, worldMs: number, { wildWait }: Pick<WorldSettings, 'wildWait'>): Seat {
    return this.write({ name, generation: this.generationOf(name), until: Math.round(worldMs + (rowOf(name)?.wait ?? 0) * MINUTE * wildWait), dead: true });
  }

  /** Now and then. The seats somebody new has come to since, and those that are forgotten. `lies`: there is still something left of the one who sat there. */
  renew(worldMs: number, lies: (name: string) => boolean): readonly Seat[] {
    const { seats } = this, fresh: Seat[] = [];
    for (const seat of [...seats.values()]) {
      if (seat.dead === true && worldMs >= (seat.until ?? 0) && !lies(seat.name)) fresh.push(this.write({ name: seat.name, generation: seat.generation + 1 }));
      else if (!isNews(asOf(seat, worldMs))) seats.delete(seat.name);
    }
    for (const name of [...seats.keys()].slice(0, Math.max(0, seats.size - MOST_KEPT))) fresh.push(this.write({ name, generation: 0 }));
    return fresh;
  }

  // ---- What both do -----------------------------------------------------------------------

  /** How it is with a seat, out of a save or from the host. */
  put(seat: Seat): void {
    this.write(seat);
  }

  /** All there is anything to say of, as it is by now: for a save, and for a phone that comes in. */
  list(worldMs: number): Seat[] {
    return [...this.seats.values()].map((seat) => asOf(seat, worldMs)).filter(isNews);
  }

  clear(): void {
    this.seats.clear();
    this.changes += 1;
  }

  /** The last word on a seat. The latest is the last in the book, and one that is as in the beginning isn't in it. */
  private write(seat: Seat): Seat {
    const { seats } = this;
    if (this.generationOf(seat.name) !== seat.generation) this.changes += 1;
    seats.delete(seat.name);
    if (isNews(seat)) seats.set(seat.name, seat);
    return seat;
  }
}

const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Out of a save or off the wire, or null: that is no seat. One of a species only a newer version knows is kept as it is. */
export function readSeat(raw: unknown): Seat | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, generation, left, at, until, dead } = raw as Record<string, unknown>;
  if (sortOf(name) !== 'insect' || !Number.isSafeInteger(generation) || (generation as number) < 0) return null;
  // Without knowing since when nobody can say how much of it has healed: then it has.
  const hurt = typeof left === 'number' && left >= 0 && left < 1 && isTime(at) && dead !== true;
  return { name: name as string, generation: generation as number, ...(hurt ? { left, at } : {}), ...(isTime(until) ? { until } : {}), ...(dead === true ? { dead } : {}) };
}
