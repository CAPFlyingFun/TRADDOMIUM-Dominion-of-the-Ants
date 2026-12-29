/**
 * THE WILD SPECIES AS NUMBERS: what one of level 1 has, what each point is worth to it, and what there is to learn from it. All of it is in `data/creatures.json`, plain data that another engine can read too.
 * How it looks, moves and thinks is the engine's (`engine/creatures/species.ts`), what it does when it is bitten `data/fight.json`, and how many of it there are `data/insects.json`.
 *
 * THE WORM IS AS IT WAS: one of level 1 has the 150 points of health it always had. The two that can't be bitten yet have a level like everybody, and no stat the game could use, so they are dealt nothing (`ready: false`).
 *
 * THOSE THAT FIGHT BACK are as strong as the workbook has them, turned into the game's own points: there a grown Worker has 1000 health and an attack of 100, here she has 550 and a bite of 12. Stamina, armor and speed are the same in both. The first
 * two are the report's (`balance/master/proposed.json`); the wolf spider, the cane spider and the ant mimic are the workbook's v0.4 (v3.0.87). The beetle is Kauaʻi's own flightless stag beetle, which lives nowhere else on earth. How often one of
 * them strikes, from where and how many times its bite that is, says `data/hunters.json`, and only there is anything set for how hard one is to beat.
 *
 * Pure. The server runs this file.
 */
import creatures from '../data/creatures.json';
import type { TorporSpec } from '../fight/torpor';
import { STAT_IDS, type StatId } from '../life/points';

export type CreatureKey = keyof typeof creatures.species;
/** How a kind takes others: it leaves them alone, it stands up for itself, or it goes for them. What it is called on the screen is in the data (`WAYS`). */
export type WaysId = keyof typeof creatures.ways;
export const WAYS: Readonly<Record<WaysId, string>> = Object.freeze(creatures.ways);

/** What a species has of a stat: one of level 1 as big as the mean, and how much more each point is, as a share of that. */
export interface StatRow {
  readonly base: number;
  readonly each: number;
  /** One twice as long has twice as much of it. */
  readonly bySize?: boolean;
  /** False: the game can do nothing with it for this species yet, so no point goes there. */
  readonly ready?: boolean;
}

export interface Creature {
  /** In a word or two, for the screen. */
  readonly name: string;
  readonly latin?: string;
  readonly ways: WaysId;
  /** A line or two about the real animal, for whoever looks at one closely (`inspect/`). */
  readonly says: string;
  /** False: there is none in the game yet. */
  readonly ready: boolean;
  /** What bringing one of level 1 down teaches. Null: it can't be, or nobody has said. */
  readonly xp: number | null;
  /** Minutes until somebody new comes for one that was brought down, or one that got away is back; and until one that is left with next to nothing is whole again. */
  readonly wait: number;
  readonly mends: number;
  /** How grown they are when they come into the world: between these two, each as likely. */
  readonly growth: readonly number[];
  /** In a fight, a grown Worker being 1. Nothing goes by it yet. */
  readonly weight: number;
  readonly stats: Readonly<Partial<Record<StatId, StatRow>>>;
  /** What there is to eat of one that was brought down: what that is called, and how much of it is in one as big as the mean, points. Left out: nothing, so far. */
  readonly meat?: { readonly name: string; readonly holds: number };
  /** What it takes to put one of level 1 to sleep: step 9. */
  readonly torpor: TorporSpec;
  /** Only of those the engine doesn't know yet: how long they are, the mean and from to, mm; what of a hit its shell keeps off, 0..1; and its pace, cm/s. */
  readonly lengthMm?: number;
  readonly lengthRangeMm?: readonly number[];
  readonly armor?: number;
  readonly speed?: number;
}

export const CREATURES = creatures.species as Readonly<Record<CreatureKey, Creature>>;
export const CREATURE_KEYS = Object.keys(CREATURES) as readonly CreatureKey[];
export const isCreature = (species: string): species is CreatureKey => Object.hasOwn(CREATURES, species);

const ELIGIBLE = Object.fromEntries(CREATURE_KEYS.map((key) => [key, STAT_IDS.filter((id) => CREATURES[key].stats[id] !== undefined && CREATURES[key].stats[id]?.ready !== false)])) as unknown as Readonly<Record<CreatureKey, readonly StatId[]>>;

/** The stats of a species a point can go into, always in the same order. */
export const eligible = (species: CreatureKey): readonly StatId[] => ELIGIBLE[species];
