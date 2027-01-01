/**
 * HOW EACH WHO FLIES FLIES: the numbers, out of one table (`data/flight.json`). The flying itself is the same for all (`air.ts`): speeding up, weight and air, turning, taking off and coming down. What makes a fly a fly and a Flyer ant a Flyer ant
 * is only what stands here (Joshua and ChatGPT, 2026-12-31: “speed and maneuverability are independent settings”).
 *
 *   ONE MORE   is a row in the table, and its species in `FLIERS`. Whoever goes about as it is a body with that in `as` (`ants/body.ts`)
 *
 * Pure.
 */
import data from '../data/flight.json';
import { plain } from '../told';

export interface Flight {
  /** Time constants, s: answering the stick, slowing with hands off, answering Up and Down, and answering a tilted phone. */
  readonly quickens: number;
  readonly coasts: number;
  readonly lifts: number;
  readonly yokes: number;
  /** Shares of its flying speed: the quickest climb and the quickest way down it is asked for, and the most it ever goes. */
  readonly climbs: number;
  readonly sinks: number;
  readonly dives: number;
  /** How briskly it comes round, a second. */
  readonly turns: number;
  /** Hands off the stick it stands in the air, or goes on at `drifts` of its speed. And sent straight back it keeps its face to the front. */
  readonly hovers: boolean;
  readonly drifts: number;
  readonly backs: boolean;
  /** s of level flight on a full bar, and how many times as much climbing takes. */
  readonly lasts: number;
  readonly climbCosts: number;
  /** Out of breath: how fast it still goes, and how fast it comes down. */
  readonly glides: number;
  readonly glideSinks: number;
  /** For so long, s, it pushes away from what it stood on, so hard. */
  readonly leaves: number;
  readonly leavesBy: number;
  /** Touching something slower than this it lands. Faster, it brakes so hard, a second. */
  readonly lands: number;
  readonly brakes: number;
  /** Told to land it comes down on its wings. If not, it folds them and falls. */
  readonly settles: boolean;
  /** How it holds itself: the lean into a turn and the nose down to speed up, rad; how soon its body follows, s, and how fast at the most, rad/s. */
  readonly banks: number;
  readonly noses: number;
  readonly follows: number;
  readonly whirls: number;
}

/** One who is no ant: what of it an ant has in her kind and in the settings of the world. */
export interface Flier extends Flight {
  /** cm/s in the air and on its feet, and mg. */
  readonly speed: number;
  readonly walks: number;
  readonly weighs: number;
}

const RAD = Math.PI / 180, raw = plain(data) as { readonly flyer: Flight; readonly housefly: Flier };
const ready = <F extends Flight>(row: F): F => Object.freeze({ ...row, banks: row.banks * RAD });

/** The Flyer ant's. How fast she is says `flightSpeedOf` (`kinds.ts`). */
export const FLYER: Flight = ready(raw.flyer);
/** And those of the animals a player can go about as, by species. */
export const FLIERS = Object.freeze({ housefly: ready(raw.housefly) });
export type FlierId = keyof typeof FLIERS;
export const isFlier = (species: string): species is FlierId => Object.hasOwn(FLIERS, species);

/** Somebody who is no ant and is moved as one (`AntBody.as`): how long it is, cm, and how it gets about. */
export interface Mover {
  readonly length: number;
  readonly flight: Flier;
}
