/**
 * WHAT A NEST SOUNDS LIKE (Joshua, 2026-12-29: "similar to a cave sound without water dropping unless raining"). A cave, but an ant's: close, quiet and earthy.
 *
 *   THE OUTSIDE is heard through the mouth, dull at once and fainter the farther in she is, and it is gone twice as soon when no mouth can be seen from where she is:
 *   that is a turn of the tunnel between.
 *   THE ROOM has a low tone of its own (`nest-tone`, a loop like the beds), and everything heard in it has a short soft echo of packed soil.
 *   NOW AND THEN a crumb of soil falls, and nestmates scuffle somewhere in the tunnels. In the queen's chamber all of that is deeper and stiller.
 *   NO WATER DRIPS, for there is none. Only while it rains outside (`rainMmHr` of the island's weather), and only near the mouth, a drop comes down it, a few and
 *   at no beat.
 *
 * Pure.
 */
import table from '../data/sfx.json';
import { rngOf, type Rng } from './dsp';
import type { Cue, Spot } from './ear';

const N = table.nest;

const ramp = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export interface NestNow {
  /** The way to the nearest mouth, cm. A nest without one is underground all through (Infinity). Null: she isn't in a nest. */
  readonly toMouth: number | null;
  /** A mouth is in sight from where she is. */
  readonly sees: boolean;
  /** She is in the queen's chamber. */
  readonly queen: boolean;
  /** Rain outside, mm an hour. */
  readonly rain: number;
}

export interface NestMix {
  /** How much of the outside is gone, 0..1 (`mixAt`), and above how many Hz what is left of it is cut off. */
  readonly inside: number;
  readonly dull: number;
  /** The room's own tone: how loud, 0..1, and how deep (1 as it is made). */
  readonly tone: number;
  readonly deep: number;
  /** How much of everything goes through the echo, 0..1. */
  readonly echo: number;
  /** How much stirs, 1 as in a tunnel. And how hard it drips, 0 not at all .. 1. */
  readonly stir: number;
  readonly drips: number;
}

const OUTSIDE: NestMix = Object.freeze({ inside: 0, dull: N.open, tone: 0, deep: 1, echo: 0, stir: 0, drips: 0 });

export function nestAt({ toMouth, sees, queen, rain }: NestNow): NestMix {
  if (toMouth === null) return OUTSIDE;
  const tone = ramp(N.toneFrom, N.toneBy, toMouth);
  return {
    inside: ramp(0, sees ? N.outside : N.outsideUnseen, toMouth),
    // Twice as dull for each stretch of the way in: an ear goes by ratios.
    dull: N.open * (N.dullTo / N.open) ** ramp(0, N.dullBy, toMouth),
    tone: tone * (queen ? N.queen.tone : 1), deep: queen ? N.queen.rate : 1,
    echo: N.echo * ramp(0, N.echoBy, toMouth),
    stir: tone * (queen ? N.queen.stir : 1),
    drips: rain > 0 ? Math.min(1, 0.25 + 0.75 * (rain / N.rainFull)) * (1 - ramp(N.dripNear * 0.4, N.dripNear, toMouth)) : 0,
  };
}

/** Is she in this room? Its middle, half its width and half its height, as the plan has them, and where she is in the nest's own measure. */
export function isInRoom(room: { readonly at: Spot; readonly wide: number; readonly high: number }, x: number, y: number, z: number): boolean {
  return Math.hypot(x - room.at.x, z - room.at.z) < room.wide && Math.abs(y - room.at.y) < room.high * 1.5;
}

/**
 * WHAT STIRS IN THERE BY ITSELF: a crumb, a scuffle, and a drop when it rains. Each waits its own while, by lot, and is somewhere round her, so it comes from a
 * side and from a little way off. From its own seed: nothing here has to be the same on two phones, but it is the same in every test.
 */
export class NestLife {
  private readonly r: Rng;
  private crumb: number;
  private scuffle: number;
  private drip = 0;

  constructor(seed = 20261229) {
    this.r = rngOf(seed);
    this.crumb = this.wait(N.crumb) * 0.5;
    this.scuffle = this.wait(N.scuffle) * 0.5;
  }

  private wait([from, to]: readonly number[]): number {
    return from + (to - from) * this.r();
  }

  private around(her: Spot, id: Cue['id'], low = 0): Cue {
    const turn = this.r() * 2 * Math.PI, far = this.wait(N.around);
    return { id, gain: 1, rate: 1, at: { x: her.x + Math.sin(turn) * far, y: her.y + low, z: her.z + Math.cos(turn) * far } };
  }

  step(mix: NestMix, her: Spot, dt: number, cues: Cue[]): void {
    if (mix.stir > 0) {
      this.crumb -= dt * mix.stir;
      this.scuffle -= dt * mix.stir;
      if (this.crumb <= 0) {
        this.crumb = this.wait(N.crumb);
        cues.push(this.around(her, 'nestCrumb'));
      }
      if (this.scuffle <= 0) {
        this.scuffle = this.wait(N.scuffle);
        cues.push(this.around(her, 'nestScuffle'));
      }
    }
    // Where drips would come in if a nest ever had water of its own. So far only rain does it.
    if (mix.drips <= 0) {
      this.drip = 0;
      return;
    }
    if (this.drip <= 0) this.drip = this.wait(N.drip) / mix.drips;
    this.drip -= dt;
    if (this.drip <= 0) cues.push(this.around(her, 'nestDrip'));
  }
}
