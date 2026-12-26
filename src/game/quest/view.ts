/**
 * WHAT THE SCREEN IS TOLD ABOUT QUESTS. Whoever draws them knows nothing of how they are kept, and whoever keeps them
 * nothing of how they are drawn: `journal.ts` makes these out of a profile, and `controls/` shows them.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';

export type Layer = 'personal' | 'local' | 'colony' | 'story';

/** What has to be found for a quest. Where the nearest one is `guide/` says. */
export type Seeks =
  /** Something to drink or to eat: any of these (`forage/foods.ts`). */
  | { readonly sort: 'water' | 'food'; readonly of: readonly string[] }
  /** Seeds, and then the store of this nest. */
  | { readonly sort: 'seed'; readonly nest: string }
  /** The top of something, by its own name, cm above the sea. */
  | { readonly sort: 'climb'; readonly name: string; readonly at: WorldPoint; readonly height: number; readonly what: string }
  /** Nothing in particular: whatever there is where she hasn't been. */
  | { readonly sort: 'explore' }
  /** The nest she lives in. */
  | { readonly sort: 'home'; readonly nest: string };

export interface QuestRow {
  readonly id: string;
  readonly title: string;
  /** Why an ant would do that, in a sentence. The Queen says it. */
  readonly why: string;
  /** What to do, in a few words: `Bring food to the store`. */
  readonly task: string;
  readonly layer: Layer;
  readonly done: number;
  readonly of: number;
  readonly finished: boolean;
  /** One of those she learns the game by. */
  readonly intro: boolean;
  readonly xp: number;
  /** What there is to look for, or null: she is through with it. */
  readonly seeks: Seeks | null;
}

export interface MilestoneRow {
  readonly id: string;
  readonly title: string;
  /** How far she is, and what comes next, in words: `1.2 m`, `10 m`. Next is '' once she has them all. */
  readonly now: string;
  readonly next: string;
  /** The way from the last one to the next, 0..1. */
  readonly share: number;
  /** How many of them she has. */
  readonly reached: number;
}

export interface Journal {
  /** Open ones first, in the order they come. */
  readonly quests: readonly QuestRow[];
  readonly milestones: readonly MilestoneRow[];
}
