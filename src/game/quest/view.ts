/**
 * WHAT THE SCREEN IS TOLD ABOUT QUESTS. Whoever draws them knows nothing of how they are kept, and whoever keeps them
 * nothing of how they are drawn: `journal.ts` makes these out of a profile, and `controls/` shows them.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';

export type Layer = 'personal' | 'local' | 'colony' | 'story';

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
  readonly xp: number;
  /** Where to go for it, when that is one place, or null. */
  readonly to: { readonly at: WorldPoint; readonly what: string } | null;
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
