/**
 * THE QUESTS THERE ARE. What they ask for, what they pay and what the Queen says is all in `data/quests.json`; this only
 * gives it types, and says when a quest can be had. `QuestKeeper.ts` hears what is done for them, `journal.ts` shows them.
 *
 * An `id` never changes, for saves know a quest by it. One that asks for something else than it did gets a higher `revision`.
 *
 * TWO SORTS, by `place`. Those of the tutorial anthill (`school/`) are its lessons: there is one at a time, in the order they stand
 * in. Those of the world are offered to whoever has come out. Three of the lessons (`sweet-discovery`, `first-drink` and
 * `stock-the-nursery`) were taught outside up to v3.0.50, and whoever has one open from then still finishes it out there.
 *
 *   `retired`   nobody gets it any more, but whoever has it can finish it.
 *   `was`       the lesson that asked for the same before there was a tutorial anthill: whoever had that then isn't asked again.
 *
 * STILL TO COME, after `lay-of-the-land`: the worm with the call for help, and finding a resting burrow (`r:…`).
 *
 * Pure. The server runs this file.
 */
import quests from '../data/quests.json';
import type { WorldPoint } from '../../engine/world/coords';
import type { FoodId } from '../forage/foods';
import { siteOf, type Landmark } from '../nest/catalog';
import type { RoomName } from '../nest/plan';
import { isIn, SCHOOL } from '../school/contract';
import type { Profile, QuestState } from './profile';
import type { Layer } from './view';

/** What she eats or drinks: some food where it is found, or what she carries in her crop. */
export type Taken = FoodId | 'crop';

/**
 * What has to be done, and how often. Mouthfuls of something, different pieces of food laid down in the store of the
 * quest's nest, standing on top of that nest's landmark, places round about where she hasn't been, or falling asleep at home.
 * And in the tutorial anthill: walking into a room, putting some by in her second stomach when she is full, having some of
 * that, landing on the raised soil after a hop, bites at a husk, and a call that was answered.
 */
export type Goal =
  | { readonly do: 'drink' | 'eat'; readonly of: readonly Taken[]; readonly count: number }
  | { readonly do: 'go'; readonly to: RoomName; readonly count: number }
  | { readonly do: 'deliver' | 'climb' | 'explore' | 'sleep' | 'save' | 'use' | 'hop' | 'bite' | 'call'; readonly count: number };

export interface Quest {
  readonly id: string;
  readonly revision: number;
  readonly layer: Layer;
  readonly place: 'school' | 'world';
  readonly retired?: boolean;
  readonly was?: string;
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

/** The lessons of the tutorial anthill, one after another. */
export const LESSON_QUESTS: readonly Quest[] = QUESTS.filter((q) => q.place === 'school');
/** And what the world asks of whoever has come out. */
export const WORLD_QUESTS: readonly Quest[] = QUESTS.filter((q) => q.place === 'world' && q.retired !== true);

/** What she is at: on a visit to the tutorial anthill its lessons once more, and all her own wait for her outside. */
export const questsOf = (profile: Pick<Profile, 'quests' | 'visit'>): Profile['quests'] => profile.visit ?? profile.quests;

/** Has she learned all there is to learn in there, this time? */
export const isThrough = (profile: Pick<Profile, 'quests' | 'visit'>): boolean => LESSON_QUESTS.every(({ id }) => questsOf(profile).some((q) => q.id === id && q.nest === SCHOOL && q.status === 'done'));

/** In the tutorial anthill there is only what is learned there. Everything else waits outside. */
export const isHere = (profile: Pick<Profile, 'school'>, { nest }: Pick<QuestState, 'nest'>): boolean => !isIn(profile) || nest === SCHOOL;

/** Is she asked for something like that just now? */
export const asks = (profile: Profile, does: Goal['do']): boolean => questsOf(profile).some((q) => q.status === 'open' && isHere(profile, q) && questOf(q.id)?.goal.do === does);

const BY_ID = new Map(QUESTS.map((q) => [q.id, q]));

/** The quest of this id, or null: a save can know of one that is no longer there. */
export const questOf = (id: string): Quest | null => BY_ID.get(id) ?? null;

export const landmarkOf = (nest: string): Landmark | null => siteOf(nest)?.landmark ?? null;

/** Is there everything at this nest that the quest needs? */
export const canBeDone = ({ goal }: Quest, nest: string): boolean => goal.do !== 'climb' || landmarkOf(nest) !== null;

/** Is she asked for the same already, under the name it had before there was a tutorial anthill? */
const wasAsked = ({ was }: Quest, { quests, school: { how } }: Pick<Profile, 'quests' | 'school'>): boolean => how === 'before' && was !== undefined && quests.some((q) => q.id === was);

/** May she be asked for this now or later: could it be done at her nest, and hasn't she been asked for as much before? */
export const isForHer = (quest: Quest, profile: Pick<Profile, 'quests' | 'school'>, nest: string): boolean => canBeDone(quest, nest) && !wasAsked(quest, profile);

/** How many quests of the introduction are still before her: those of the world that she is at, and those that come after them. `nest`: the one she lives in. */
export function stillToLearn(profile: Pick<Profile, 'quests' | 'school'>, nest: string): number {
  const { quests } = profile, has = (id: string): boolean => quests.some((q) => q.id === id), comes = (id: string): boolean => {
    const quest = questOf(id);
    return quest !== null && isForHer(quest, profile, nest) && quest.after.every((a) => has(a) || comes(a));
  };
  return quests.filter((q) => q.status === 'open' && questOf(q.id) !== null).length + WORLD_QUESTS.filter(({ id }) => !has(id) && comes(id)).length;
}

/** Mouthfuls no farther apart than `apartSeconds` are one drink or one meal, once they come to this share of what she can hold. */
export const SITTING = quests.sitting;
/** She has been in a region once she was there for so long without a break, s. */
export const REGION_SECONDS = quests.regionSeconds;
/** Exploring, a place counts that is so far from every other that did and from where she set out, and from the middle of her nest, cm. */
export const EXPLORE = quests.explore;
/** So long asleep in her own nest is having slept there, s. */
export const ASLEEP_SECONDS = quests.asleepSeconds;
/** In the ground so near the middle of her nest she is in it, cm. The host doesn't know the ground, and who sleeps on the mound sleeps at home too. */
export const HOME_WIDE = 45;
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
