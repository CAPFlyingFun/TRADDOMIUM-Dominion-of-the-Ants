/**
 * ALL OF THEM THERE ARE NEAR HER, thinking. Who lives where is asked of whoever knows (`MindsOptions.seats`, for instance `seatsBy` in `lairs.ts`). Each of them near enough gets a mind of its own, and keeps it for as long as it is near.
 *
 *   NEAR HER     within a metre or so: every frame, over whatever lies there
 *   FARTHER OFF  over the bare ground. The pebbles and stems there have not been laid out yet, which takes long, and nobody can see from there what it goes through. In turns, a few times a second, but for one that is after somebody
 *   FAR AWAY     it is forgotten. When she comes back it is at its own place again. Who it is and how hurt it is `wild/` remembers
 *
 * One list says where all of them are (`moved`, for `HunterBodies.update`), one whom somebody has to be kept from (`threats`), and one what they have done in this frame (`blows`, for the host). They are the same lists every time.
 *
 * WHOEVER BITES ONE asks for its wounds by name (`prey`), and says there where and how hard. `prey` and `leave` are two of the four things a fight wants of `Fighters` (`fight/contract.ts`). The other two, all their places and how a dead one
 * lies, the bodies know (`Hunters`).
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../../engine/world/coords';
import type { SurfaceWorld } from '../../ground/surface';
import type { Moved } from '../contract';
import type { Around, Bar, Blow, HunterSeat, Somebody, Threat, Wounded } from './contract';
import { mindOf } from './make';
import type { Mind } from './Mind';
import { Wounds } from './Wounds';

export interface MindsOptions {
  /** Those who live within so many cm of there and are about. It is asked now and then, not in every frame. */
  readonly seats: (at: WorldPoint, within: number) => readonly HunterSeat[];
  /** The ground with everything that lies and grows on it, and its water, but without animals. */
  readonly ground: SurfaceWorld;
}

export interface MindsFrame {
  /** Where she is, round whom they are. */
  readonly at: WorldPoint;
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
/** One that is farther off thinks in every so many frames. */
const TURNS = 8;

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

  constructor(private readonly options: MindsOptions) {
    this.around = { all: [], light: 1, ground: options.ground, temper: undefined, bars: undefined };
  }

  /** Once a frame. */
  update({ at, all, bars, light, temper, dt, left }: MindsFrame): void {
    const { moved, threats, blows, around } = this;
    this.frame += 1;
    this.since += dt;
    if (this.asked === null || this.since > ASKS || Math.hypot(this.asked.wx - at.wx, this.asked.wz - at.wz) > GOES) this.asks(at, left);
    around.all = all;
    around.bars = bars;
    around.light = light;
    around.temper = temper;
    moved.length = threats.length = blows.length = 0;
    for (const [name, one] of this.all) {
      const { mind, wounds } = one, { at: there } = mind.moved, far = Math.hypot(there.wx - at.wx, there.wz - at.wz);
      if (far > FORGOTTEN) {
        this.all.delete(name);
        continue;
      }
      one.waits += dt;
      one.isNear = far < NEAR + (one.isNear ? SLACK : 0);
      mind.minds(one.isNear);
      if (!one.isNear && !one.isNew && mind.isCalm && (this.frame + one.turn) % TURNS !== 0) {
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

  /** Who lives round there now? Whoever is here already stays who it is. One that is dead lies there already. */
  private asks(at: WorldPoint, left: MindsFrame['left']): void {
    this.asked = at;
    this.since = 0;
    for (const seat of this.options.seats(at, LIVES)) {
      if (this.all.has(seat.name)) continue;
      const has = left(seat.name);
      if (has <= 0) continue;
      const mind = mindOf(seat);
      this.made += 1;
      this.all.set(seat.name, { mind, wounds: new Wounds(mind, has), isNear: false, isNew: true, waits: 0, turn: this.made });
    }
  }

  /** The mind of this one, or null: it isn't near. */
  find(name: string): Mind | null {
    return this.all.get(name)?.mind ?? null;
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
