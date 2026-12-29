/**
 * HOW IT HOLDS ITSELF, as a list of numbers: how high it stands, how it leans, how wide its jaws are. An act only says what it wants (`Want`), and every number goes there softly from what it was. So one act flows into the next
 * and nothing pops, whichever comes after which. What goes to and fro (breath, trembling, shaking) is told as how far, and put on at the end, or it would be smoothed away.
 *
 * All but the first dozen are the animal's own (`beetle/pose.ts`, `spider/pose.ts` for all spiders).
 *
 * Pure.
 */
import type { BodyKey, Moved } from './contract';
import { W, WISH } from './feet';

/** What every animal has. Lengths in cm at its mean size, angles in radians. */
export const RISE = 0, AHEAD = 1, ASIDE = 2, NOD = 3, TURN = 4, TILT = 5;
/** How far it trembles, cm; how far it throws itself from side to side, rad; how far it weaves on its feet, rad; how much its belly swells with a breath, a share; and how much it lies on the ground instead of standing, 0..1. */
export const SHIVER = 6, WAG = 7, WEAVE = 8, BREATH = 9, LIES = 10;
/** How far it swings its whole body about while its feet stay where they are, cm. Which way and how often: `Kind.swings`. */
export const SWINGS = 11;
/** From here on they are the species' own. */
export const OWN = 12;
export const POSTURE = 28;

/** What an act wants. It is empty at the beginning of every frame. */
export class Want {
  readonly v = new Float64Array(POSTURE);
  /** For each leg what `feet.ts` calls a wish. Where a free foot is to be is told as if the animal stood still: it goes with the part of the body the leg hangs on. */
  readonly legs: Float64Array;
  /** How quickly it gets there, s. */
  ease = 0.1;
  /** It stands about with nothing to do. */
  calm = false;
  /** Its feet stay where they are, whatever its body does. */
  holds = false;
  /** It comes to a stop here and now, however fast it was: its feet are set down round it. */
  stops = false;
  /** Its way is made in jerks, cm from one to the next. 0: evenly. */
  jerks = 0;

  constructor(legs: number) {
    this.legs = new Float64Array(legs * WISH);
  }

  clear(): void {
    this.v.fill(0);
    this.legs.fill(0);
    this.ease = 0.1;
    this.calm = this.holds = this.stops = false;
    this.jerks = 0;
  }

  /** Leg `i` is wanted in the air, its foot there. */
  free(i: number, x: number, y: number, z: number): void {
    const w = i * WISH;
    this.legs[w + W.free] = 1;
    this.legs[w + W.x] = x;
    this.legs[w + W.y] = y;
    this.legs[w + W.z] = z;
  }

  /** Its place on the ground is so much farther out from the body and ahead, and it steps there in so many seconds. */
  place(i: number, side: number, out: number, ahead: number, takes = 0): void {
    const w = i * WISH;
    this.legs[w + W.left] = out * side;
    this.legs[w + W.ahead] = ahead;
    this.legs[w + W.takes] = takes;
  }

  /** And so much farther out and ahead than has been said already. */
  shift(i: number, side: number, out: number, ahead: number): void {
    const w = i * WISH;
    this.legs[w + W.left] += out * side;
    this.legs[w + W.ahead] += ahead;
  }

  steep(i: number, more: number): void {
    this.legs[i * WISH + W.steep] = more;
  }

  /** Its knee goes over to behind by so much, rad, less than 0 to before it: for a foot behind the body that is out to its side, and so the leg goes round whatever is in between. */
  bows(i: number, more: number): void {
    this.legs[i * WISH + W.bows] = more;
  }
}

/** What an act can go by besides `Moved`. */
export interface Self {
  /** Seconds it has been seen, for whatever goes on all the time. */
  clock: number;
  /** How far it has come since it began with what it is at, cm at its size. */
  come: number;
  /** In and out again, -1..1. It goes faster the deeper it breathes. */
  breath: number;
  /** Where whoever it looks at is, from the way it faces: to its left and up, rad, and how far, cm at its size. `sees`: it looks at somebody at all. */
  left: number;
  up: number;
  far: number;
  sees: boolean;
  /** How fast it goes, cm/s at the size of its plan. */
  speed: number;
  /** Strides so far, and how much it is going, 0..1. */
  cycle: number;
  going: number;
  /** A few numbers of its own, 0..1, and to which side it falls. */
  readonly own: readonly number[];
  readonly falls: 1 | -1;
}

/** What it does with its body and legs while it is at that. */
export type Pose = (want: Want, m: Moved<BodyKey>, self: Self) => void;
