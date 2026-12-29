/**
 * ALL OF THEM THERE ARE NEAR HER, thinking. Who lives where is asked of whoever knows (`MindsOptions.seats`, for instance `seatsBy` in `lairs.ts`). Each of them near enough gets a mind of its own, and keeps it for as long as it is near.
 *
 *   NEAR HER     within a metre or so: every frame, over whatever lies there
 *   FARTHER OFF  over the bare ground. The pebbles and stems there have not been laid out yet, which takes long, and nobody can see from there what it goes through. In turns, a few times a second, but for one that is after somebody, and one
 *                that is seen well enough (`MindsOptions.isWatched`): that would go by jerks
 *   FAR AWAY     it is forgotten. When she comes back it is at its own place again. Who it is and how hurt it is `wild/` remembers
 *   TOO MANY     as soon as more live round her than there is room for among all wild animals (`MindsOptions.room`), the farthest are forgotten as well, though never one that is after somebody
 *
 * One list says where all of them are (`moved`, for `HunterBodies.update`), one whom somebody has to be kept from (`threats`), and one what they have done in this frame (`blows`, for the host). They are the same lists every time.
 *
 * WHOEVER BITES ONE asks for its wounds by name (`prey`), and says there where and how hard. `prey` and `leave` are two of the four things a fight wants of `Fighters` (`fight/contract.ts`). The other two, all their places and how a dead one
 * lies, the bodies know (`Hunters`).
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../../engine/world/coords';
import type { IsLaidOut, SurfaceWorld } from '../../ground/surface';
import { HUNTER_KEYS } from '../acts';
import type { HunterKey, Moved } from '../contract';
import type { Around, Bar, Blow, HunterSeat, Somebody, Threat, Wounded } from './contract';
import { mindOf } from './make';
import type { Mind } from './Mind';
import { Wounds } from './Wounds';

export interface MindsOptions {
  /** Those who live within so many cm of there and are about. It is asked now and then, not in every frame. */
  readonly seats: (at: WorldPoint, within: number) => readonly HunterSeat[];
  /** The ground with everything that lies and grows on it, and its water, but without animals. */
  readonly ground: SurfaceWorld;
  /** Is this one seen so well that it has to go on in every frame, wherever it is? By its name. Left out: none is. */
  readonly isWatched?: (name: string) => boolean;
  /** Is everything there that lies near a place? Left out: it always is. */
  readonly isLaidOut?: IsLaidOut;
  /** How many of a kind may think at once, when the nearest of them are so far off, cm, nearest first (`wildlife/budget.ts`). Asked whenever it is asked who lives there. Left out: all of them. */
  readonly room?: (species: HunterKey, far: readonly number[]) => number;
}

export interface MindsFrame {
  /** Where she is, round whom they are, and how high, cm. Left out: on the ground. */
  readonly at: WorldPoint;
  readonly height?: number;
  /** Everybody they may notice, she among them. All that are alive. */
  readonly all: readonly Somebody[];
  /** Those who bar their way (`Around.bars`). Left out: nobody does. */
  readonly bars?: readonly Bar[];
  /** 0 the darkest night .. 1 broad day. */
  readonly light: number;
  /** So many times as likely they begin with somebody (`Around.temper`). Left out: 1. */
  readonly temper?: number;
  readonly dt: number;
  /** What one of them has left of its health, 0..1, by its name: the host's word. 0: it is dead. */
  readonly left: (name: string) => number;
}

/** cm: so far off they are made, and from so far off they are forgotten. */
const LIVES = 500, FORGOTTEN = 620;
/** cm she has gone, and s that have passed, until it is asked anew who lives there. */
const GOES = 80, ASKS = 4;
/** cm: so near her it goes by everything there is, and so much farther off not any more, or one on the border would change all the time. That near the game has laid it all out round her (`PlantSolids.prepare`). */
const NEAR = 50, SLACK = 15;
/** cm: so far round its middle it goes about with its feet. */
const SPREADS = 5;
/** One that is farther off thinks in every so many frames. */
const TURNS = 8;
/** So many new ones get up in one frame, the nearest first: when a whole crowd is there at once, not all of them do so in the same. */
const COMES = 3;
/** One that thinks already counts as so much nearer than it is, or two that are equally far off would take turns. */
const KEEPS = 0.85;

interface One {
  readonly mind: Mind;
  readonly wounds: Wounds;
  isNear: boolean;
  /** Nobody knows yet how high the ground is where it stands. */
  isNew: boolean;
  /** Seconds it hasn't been moved for yet, and which frame is its turn. */
  waits: number;
  readonly turn: number;
}

export class Minds {
  readonly moved: Moved[] = [];
  readonly threats: Threat[] = [];
  readonly blows: Blow[] = [];
  private readonly all = new Map<string, One>();
  private readonly around: { -readonly [K in keyof Around]: Around[K] };
  private frame = 0;
  private asked: WorldPoint | null = null;
  private since = Infinity;
  private made = 0;
  /** A piece of the ground has been laid out in this frame, for one of them. */
  private laid = false;

  constructor(private readonly options: MindsOptions) {
    this.around = { all: [], light: 1, ground: options.ground, temper: undefined, bars: undefined };
  }

  /** Once a frame. */
  update({ at, height, all, bars, light, temper, dt, left }: MindsFrame): void {
    const { moved, threats, blows, around } = this;
    this.frame += 1;
    this.since += dt;
    if (this.asked === null || this.since > ASKS || Math.hypot(this.asked.wx - at.wx, this.asked.wz - at.wz) > GOES) this.asks(at, left);
    around.all = all;
    around.bars = bars;
    around.light = light;
    around.temper = temper;
    moved.length = threats.length = blows.length = 0;
    this.laid = false;
    let come = COMES;
    for (const [name, one] of this.all) {
      const { mind, wounds } = one, { at: there } = mind.moved, far = Math.hypot(there.wx - at.wx, there.wz - at.wz);
      if (far > FORGOTTEN) {
        this.all.delete(name);
        continue;
      }
      if (one.isNew && come === 0) continue;
      // Nobody is near her while she flies over them: nothing is laid out there. And whoever comes near goes by everything as soon as that is ready for it.
      const floor = one.isNew ? around.ground.groundAt(there) : mind.moved.height, isNear = Math.hypot(far, height === undefined ? 0 : height - floor) < NEAR + (one.isNear ? SLACK : 0);
      one.isNear = isNear && (one.isNear || this.isLaidOut(there, floor));
      if (one.isNew) {
        if (isNear && !one.isNear) continue;
        come -= 1;
      }
      one.waits += dt;
      mind.minds(one.isNear);
      if (!one.isNear && !one.isNew && mind.isCalm && (this.frame + one.turn) % TURNS !== 0 && this.options.isWatched?.(name) !== true) {
        moved.push(mind.moved);
        continue;
      }
      one.isNew = false;
      wounds.step(one.waits, left(name));
      mind.step(one.waits, wounds.left, around);
      one.waits = 0;
      moved.push(mind.moved);
      if (mind.threat !== null) threats.push(mind.threat);
      for (const blow of mind.blows) blows.push(blow);
    }
  }

  /** Is everything there that lies round it? If it isn't, one piece of it is made now, and no more than one in a frame for all of them together. */
  private isLaidOut(at: WorldPoint, height: number): boolean {
    if (this.laid) return false;
    this.laid = this.options.isLaidOut?.(at, height, SPREADS, true) === false;
    return !this.laid;
  }

  /** Who lives round there now? Whoever is here already stays who it is. One that is dead lies there already. */
  private asks(at: WorldPoint, left: MindsFrame['left']): void {
    this.asked = at;
    this.since = 0;
    const come = this.options.seats(at, LIVES).filter(({ name }) => !this.all.has(name)).map((seat) => ({ seat, has: left(seat.name), far: Math.hypot(seat.at.wx - at.wx, seat.at.wz - at.wz) })).filter(({ has }) => has > 0);
    for (const { seat, has } of [...this.roomFor(at, come)].sort((a, b) => a.far - b.far)) {
      const mind = mindOf(seat);
      this.made += 1;
      this.all.set(seat.name, { mind, wounds: new Wounds(mind, has), isNear: false, isNew: true, waits: 0, turn: this.made });
    }
  }

  /** Those of the new ones there is room for: the nearest of them and of those that are here already. Whoever has no room any more is forgotten, unless it is after somebody. */
  private roomFor<T extends { readonly seat: HunterSeat }>(at: WorldPoint, come: readonly T[]): readonly T[] {
    const { room } = this.options, { all } = this, away = (p: WorldPoint): number => Math.hypot(p.wx - at.wx, p.wz - at.wz);
    if (room === undefined) return come;
    return HUNTER_KEYS.flatMap((species) => {
      const near: { readonly far: number; readonly name: string; readonly one: T | null }[] = [];
      for (const [name, { mind }] of all) if (mind.moved.species === species) near.push({ far: mind.isCalm ? KEEPS * away(mind.moved.at) : 0, name, one: null });
      for (const one of come) if (one.seat.species === species) near.push({ far: away(one.seat.at), name: one.seat.name, one });
      near.sort((a, b) => a.far - b.far);
      const many = room(species, near.map(({ far }) => far));
      for (const { far, name, one } of near.slice(many)) if (one === null && far > 0) all.delete(name);
      return near.slice(0, many).map(({ one }) => one).filter((one) => one !== null);
    });
  }

  /** The mind of this one, or null: it isn't near. */
  find(name: string): Mind | null {
    return this.all.get(name)?.mind ?? null;
  }

  /** Does it go by everything that lies there? Then so do its feet. */
  isOnAll(name: string): boolean {
    return this.all.get(name)?.isNear === true;
  }

  /** Its wounds, for whoever fights it, or null: it isn't near, or it is no more. */
  prey(name: string): Wounded | null {
    return this.all.get(name)?.wounds ?? null;
  }

  /** It isn't among the living any more: what is left of it lies there. In the next frame it is asked anew who lives here, and whoever sits in its seat by then gets a mind of its own. */
  leave(name: string): void {
    this.all.delete(name);
    this.since = Infinity;
  }

  /** Questions they put to the ground in the last frame. */
  get questions(): number {
    let all = 0;
    for (const { mind, waits } of this.all.values()) if (waits === 0) all += mind.asked;
    return all;
  }
}
