/**
 * THE QUESTS THERE ARE. What they ask for, what they pay and what the Queen says is all in `data/quests.json`; this only
 * gives it types, and says when a quest can be had. `QuestKeeper.ts` hears what is done for them, `journal.ts` shows them.
 *
 * An `id` never changes, for saves know a quest by it. One that asks for something else than it did gets a higher `revision`.
 *
 * Pure. The server runs this file.
 */
import quests from '../data/quests.json';
import type { WorldPoint } from '../../engine/world/coords';
import type { FoodId } from '../forage/foods';
import { siteOf, type Landmark } from '../nest/catalog';
import type { Layer } from './view';

/** What she eats or drinks: some food where it is found, or what she carries in her crop. */
export type Taken = FoodId | 'crop';

/**
 * What has to be done, and how often. Mouthfuls of something, different pieces of food laid down in the store of the
 * quest's nest, standing on top of that nest's landmark, places round about where she hasn't been, or falling asleep at home.
 */
export type Goal =
  | { readonly do: 'drink' | 'eat'; readonly of: readonly Taken[]; readonly count: number }
  | { readonly do: 'deliver' | 'climb' | 'explore' | 'sleep'; readonly count: number };

export interface Quest {
  readonly id: string;
  readonly revision: number;
  readonly layer: Layer;
  /** One of those a new ant learns the game by (`lessons/list.ts`). */
  readonly intro?: boolean;
  readonly title: string;
  /** Why an ant would do that. The Queen says it. */
  readonly why: string;
  /** In a few words. `{what}` stands for the landmark. */
  readonly task: string;
  readonly goal: Goal;
  readonly xp: number;
  /** 0..1 of a whole growing up. */
  readonly growth: number;
  /** Those that have to be finished before it is offered. */
  readonly after: readonly string[];
}

/** In the order they are shown. */
export const QUESTS = quests.quests as readonly Quest[];

const BY_ID = new Map(QUESTS.map((q) => [q.id, q]));

/** The quest of this id, or null: a save can know of one that is no longer there. */
export const questOf = (id: string): Quest | null => BY_ID.get(id) ?? null;

export const landmarkOf = (nest: string): Landmark | null => siteOf(nest)?.landmark ?? null;

/** Is there everything at this nest that the quest needs? */
export const canBeDone = ({ goal }: Quest, nest: string): boolean => goal.do !== 'climb' || landmarkOf(nest) !== null;

/** Mouthfuls no farther apart than `apartSeconds` are one drink or one meal, once they come to this share of what she can hold. */
export const SITTING = quests.sitting;
/** She has been in a region once she was there for so long without a break, s. */
export const REGION_SECONDS = quests.regionSeconds;
/** Exploring, a place counts that is so far from every other that did and from where she set out, and from the middle of her nest, cm. */
export const EXPLORE = quests.explore;
/** So long asleep in her own nest is having slept there, s. */
export const ASLEEP_SECONDS = quests.asleepSeconds;
/** How long she has to stand on top of something, s. */
export const ON_TOP_SECONDS = quests.onTop.seconds;

/**
 * Are her feet on top of it? The top of a blade is a point and that of a leaf a hand's breadth to an ant, so it is enough to be
 * near, by a little and a tenth of how tall it stands: 1.4 cm on one of 8, 3.6 on one of 30. In a flower
 * she stands in the middle, up to a twelfth of its height under the tips of its petals.
 */
export function isOnTop({ at: top, height: high, tall }: Landmark, at: WorldPoint, height: number): boolean {
  const near = quests.onTop.near + quests.onTop.share * tall, x = at.wx - top.wx, z = at.wz - top.wz;
  return Math.abs(height - high) <= near && x * x + z * z <= near * near;
}
