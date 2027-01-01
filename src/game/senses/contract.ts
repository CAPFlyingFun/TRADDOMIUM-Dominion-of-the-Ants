/**
 * WHAT HER FEELERS TELL HER ("Antenna Sense", `docs/SENSES.md`): for a little while she takes in what is round her by smell and touch. What everybody who builds on it agrees on.
 *
 * THE RULE ABOVE ALL OTHERS: it never says where somebody is who is hidden. By sense and by distance:
 *
 *   LIVING THINGS   with nothing solid between them and her: a soft ring of scent round each (`Mark`)
 *                   that stir under the ground or behind something: a tremor in what she stands on, from about that side, and the stronger the nearer (`Tremor`). Never how far, never the place
 *                   that keep still there: nothing at all
 *                   OTHER PLAYERS, and those who go with them: only in the open. Behind anything solid there is nothing of them, no tremor either
 *   FOOD AND WATER  a haze where it is (`Whiff`). Behind a leaf only about where, for the smell of it is in the air, and one can't see through a leaf by smelling
 *   SCENT           the trails that are in the game anyway (`Scent`): where nestmates have brought food from, where somebody has called for help, her own way home, and what a worm leaves at its hole.
 *                   How fresh they are and which way they lead
 *   A MARKED ONE    an animal a Marking Sting has left scent on lays a trail of its own wherever it goes, as long as the mark lasts, and it grows fainter as that runs out. It is a trail like any other:
 *                   it says where it went, never where it is now, and nothing of it is seen through a leaf
 *
 * All of it is worked out on this phone from what it has laid out and been told of anyway, a few times a second. Nothing is asked of the host, and nobody else is told of it.
 *
 * WHO DOES WHAT. That she can do it, how far it reaches, how long it lasts and when she can do it again is an ability like any other (`data/abilities.json`, `abilities/`). `Feelers.ts` says whether she is at it,
 * `notice.ts` what she notices of somebody, `SenseView.ts` how it looks, and `scene/Sensing.ts` gathers what there is.
 *
 * FOR LATER: the same rules are meant for the other way round, when animals notice a player by smell or by what trembles (`docs/SENSES.md`). They go by `noticed` as well.
 *
 * Pure.
 */
import { ABILITIES } from '../abilities/table';
import type { Stance } from '../aim/contract';
import data from '../data/senses.json';
import type { Vec3 } from '../vec';

/**
 * Seconds: it begins to fade after so many (`fades`), all of it is there after so many (`comes`, the nearest first), what is over goes in so many (`goes`), and it is looked round every so many (`every`).
 * WHAT IT TAKES OF HER: she goes no faster than at the easy pace (`slows`: false, and it takes nothing) with her head so far down, rad (`head`).
 * No more of each at once: `marks`, `whiffs`, `tremors` and `trails`, the nearest of them.
 * Somebody stirs who has moved so far since the last look, cm (`stirs`), and counts for so many s more (`remembers`). What nestmates do behind the walls is no news: she feels no more than so many of them (`mates`), so much less of each (`known`, a share), and whatever isn't one of them first. A tremor comes from up to so far beside the true way, rad (`off`); the smell of something hidden lies up to so
 * far beside it, cm (`blur`), and what lies so near together, cm, is one smell (`patch`). `home`: from no farther than this she smells the way home, cm, and a frame takes no more than `laying` ms to feel it out. `alarm`: seconds a call for help can be smelled.
 */
export const FEELERS = Object.freeze(data.feelers);

/** How far it reaches, cm, and how long it goes on, s. */
export const REACH = ABILITIES.sense.least, LASTS = ABILITIES.sense.duration ?? 0;

/** Somebody alive near her. */
export interface Live {
  readonly name: string;
  readonly stance: Stance;
  /** Another player, or somebody who goes with one: they are to be hidden from her as she is from them. */
  readonly isPlayers: boolean;
  /** The part of it that is nearest to her: x = wx, y = height, z = wz, and how thick it is there, cm. */
  readonly at: Vec3;
  readonly round: number;
}

/** Somebody alive who is under the ground, where nobody sees her. Whoever has such animals says so (`Insects.buried`). */
export interface Buried {
  readonly name: string;
  /** The part of it that is nearest, how thick it is there, cm, and a place of its own that moves only when it does. */
  readonly at: Vec3;
  readonly round: number;
  readonly own: Vec3;
}

/** Somebody in the open. */
export interface Mark {
  readonly name: string;
  readonly stance: Stance;
  readonly at: Vec3;
  readonly round: number;
}

/** Something stirs over there. `toward`: about where from, flat, unit. */
export interface Tremor {
  readonly name: string;
  readonly stance: Stance;
  readonly toward: { readonly x: number; readonly z: number };
  /** 0..1, the nearer the stronger. */
  readonly strong: number;
}

/** What something smells of. `mark`: the scent a Tropical ant's Marking Sting left on an animal, which it carries about with it (`knock/stings.ts`). */
export type Smells = 'food' | 'water' | 'home' | 'alarm' | 'hole' | 'mark';

/** The smell of something in the air. */
export interface Whiff {
  readonly name: string;
  readonly smells: Smells;
  /** Where it is, or about where. */
  readonly at: Vec3;
  /** How far round that it hangs, cm. */
  readonly wide: number;
  /** She could see it from here. */
  readonly open: boolean;
  /** 0..1. */
  readonly strong: number;
}

/** A trail of scent, as much of it as is near: along these places it leads, from the first to the last. */
export interface Scent {
  readonly name: string;
  readonly smells: Smells;
  readonly line: readonly { readonly at: Vec3; readonly up: Vec3 }[];
  /** Which place of the whole trail the first of them is, so that it looks the same however much of it is near. */
  readonly from: number;
  /** 0..1: how fresh it is. */
  readonly strong: number;
}
