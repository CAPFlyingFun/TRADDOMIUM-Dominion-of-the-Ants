/**
 * PUTTING AN ANIMAL TO SLEEP INSTEAD OF KILLING IT (Joshua, 2026-12-26). Only the words and the places for the numbers: nothing in the game uses any
 * of it yet, and what is null hasn't been decided. In a fight she is after one of two things (`INTENTS`), and that says how much of what an ability does
 * hurts, and how much of it makes drowsy. A species says how much of that it takes until it lies senseless, how fast it comes round, and whether it can be tamed then.
 *
 * Pure.
 */
import fight from '../data/fight.json';

export const INTENTS = ['kill', 'knockout'] as const;
export type Intent = (typeof INTENTS)[number];

/** Of what an ability does: the share that hurts, 1 being all of it, and torpor for each of those points. */
export interface IntentSpec {
  readonly damage: number | null;
  readonly torpor: number | null;
}
export const INTENT: Readonly<Record<Intent, IntentSpec>> = fight.intents;

/** Of a species, one as big as in its table. */
export interface TorporSpec {
  /** Points until it is unconscious, and how many of them go again in a second. */
  readonly capacity: number | null;
  readonly recovers: number | null;
  readonly tameable: boolean;
}
