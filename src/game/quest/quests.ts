/**
 * THE QUESTS THERE ARE. What they ask for, what they pay and what the Queen says is all in `data/quests.json`; this only
 * gives it types, and says when a quest can be had. `QuestKeeper.ts` hears what is done for them, `journal.ts` shows them.
 *
 * An `id` never changes, for saves know a quest by it. One that asks for something else than it did gets a higher `revision`.
 *
 * THREE SORTS, by `place`. Those of the tutorial anthill (`school/`) are its lessons: there is one at a time, in the order they stand
 * in. Those of the world are offered to whoever has come out. Three of the lessons (`sweet-discovery`, `first-drink` and
 * `stock-the-nursery`) were taught outside up to v3.0.50, and whoever has one open from then still finishes it out there.
 * And those at `home` are for whoever begins in her own nest, without the tutorial anthill (Joshua, 2026-12-29: "Water and food had me go
 * outside instead of inside the nest"): her first drink and her first meal are right there, and the world waits until she has had both.
 *
 *   `retired`   nobody gets it any more, but whoever has it can finish it.
 *   `was`       the lesson that asks for the same: whoever has had that isn't asked again, before there was a tutorial anthill or in it.
 *
 * STILL TO COME, after `lay-of-the-land`: the worm with the call for help, and finding a resting burrow (`r:…`).
 *
 * AND THERE ARE LESSONS FOR THE FIRST TIME SHE MEETS SOMETHING (`meets`; Joshua, 2026-12-29: “All of them for a beginner”): a web, a hunter that has noticed her, an animal that can be won over, something too heavy for her
 * alone, those who listen to her. One of these is hers from the start, like any quest of the world, so what she does for it counts whenever she does it; but it stands on her screen only while she is with what it is about
 * (`guide/Near.ts`), and it is no part of the introduction that has to be behind her (`stillToLearn`). A lesson of the tutorial anthill that has a `meets` is one of them as well, for whoever is out in the world without it:
 * a save from before it was there, or one who was past its place in there.
 *
 * Pure. The server runs this file.
 */
import quests from '../data/quests.json';
import type { WorldPoint } from '../../engine/world/coords';
import type { FoodId } from '../forage/foods';
import { siteOf, type Landmark } from '../nest/catalog';
import type { RoomName } from '../nest/plan';
import { isIn, SCHOOL } from '../school/contract';
import type { ModeId, OrderId } from '../orders/contract';
import type { Count, Profile, QuestState } from './profile';
import type { Layer } from './view';

/** What she eats or drinks: some food where it is found, or what she carries in her crop. */
export type Taken = FoodId | 'crop';

/** Small things that are done for a first time and that only her phone knows of: it says so (`ask: 'did'`). She has lowered her feelers, set a waypoint on the map, tracked somebody from its card, got away from a hunter, come close to an animal without startling it, opened the page for travelling, looked closely at a web, felt with her feelers what a spider likes to eat. */
export const TOLD = ['sense', 'mark', 'track', 'heed', 'tend', 'ways', 'web', 'likes'] as const;
export type Told = (typeof TOLD)[number];
/** And those the host sees for itself: a point spent, an order or a mode that somebody has heard, and what there is to winning over one that sleeps: her sting has put it to sleep, she has laid food before it, and it is hers. */
export const TAMES = ['knocked', 'fed', 'won'] as const;
export type Learnt = Told | 'spend' | (typeof TAMES)[number] | OrderId | ModeId;

/** What she can meet out in the world that a lesson is about. `out`: nothing but the open air. `points`: a level's point she hasn't spent. `hurt`: half her health gone. `ways`: a place she can travel from. `sleeper`: one she could put to sleep and win over, or one that sleeps already (`knock/Pupils.ts`). */
export type Meets = 'out' | 'points' | 'hurt' | 'allies' | 'heavy' | 'hunter' | 'tameable' | 'sleeper' | 'ways' | 'web';

/**
 * What has to be done, and how often. Mouthfuls of something, different pieces of food laid down in the store of the
 * quest's nest, standing on top of that nest's landmark, places round about where she hasn't been, or falling asleep at home.
 * And in the tutorial anthill: walking into a room, picking another speed, lying down for a moment, putting some by in her second
 * stomach when she is full, having some of that, collecting something, putting it into the store out of her inventory, landing on the raised soil after a hop, bites at a husk, and a call that was answered.
 * And `learn`: so many of these small things, each of them once.
 */
export type Goal =
  | { readonly do: 'drink' | 'eat'; readonly of: readonly Taken[]; readonly count: number }
  | { readonly do: 'go'; readonly to: RoomName; readonly count: number }
  | { readonly do: 'learn'; readonly of: readonly Learnt[]; readonly count: number }
  | { readonly do: 'deliver' | 'climb' | 'explore' | 'sleep' | 'save' | 'use' | 'hop' | 'bite' | 'call' | 'pace' | 'rest' | 'collect' | 'stow'; readonly count: number };

export interface Quest {
  readonly id: string;
  readonly revision: number;
  readonly layer: Layer;
  readonly place: 'school' | 'home' | 'world';
  readonly retired?: boolean;
  /** A lesson that was put in between the others later on (`skipsOf`). */
  readonly late?: boolean;
  readonly was?: string;
  /** A lesson for the first time she meets this, out in the world. */
  readonly meets?: Meets;
  /** Only where there are wild animals: in a world of her own. */
  readonly wild?: true;
  /** Whoever has this count above nothing knows it already, and is never asked. */
  readonly unless?: Count;
  readonly title: string;
  /** Why an ant would do that. The Queen says it. */
  readonly why: string;
  /** In a few words. `{what}` stands for the landmark. */
  readonly task: string;
  /** Of a lesson that is learned bit by bit: what to do for each of the small things it asks for, in their order. The first she hasn't done yet stands on her screen in place of `task`, all of them in the journal. */
  readonly steps?: Readonly<Partial<Record<Learnt, string>>>;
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
/** What there is to do first in a nest for whoever begins there. */
export const HOME_QUESTS: readonly Quest[] = QUESTS.filter((q) => q.place === 'home');
/** And what the world asks of whoever has come out. */
export const WORLD_QUESTS: readonly Quest[] = QUESTS.filter((q) => (q.place === 'world' || (q.place === 'school' && q.meets !== undefined)) && q.retired !== true);

/** What she is at: on a visit to the tutorial anthill its lessons once more, and all her own wait for her outside. */
export const questsOf = (profile: Pick<Profile, 'quests' | 'visit'>): Profile['quests'] => profile.visit ?? profile.quests;

/** Who has lessons before her or behind her. */
export type Learning = Pick<Profile, 'quests' | 'visit' | 'forward' | 'skips'>;
const stateIn = (profile: Learning, id: string): QuestState | undefined => questsOf(profile).find((q) => q.id === id && q.nest === SCHOOL);

/**
 * What was put in since she was past its place. Out of a save from before that, nobody is sent back for it: not she who is in the middle of the lessons, nor she who had learned them all.
 */
export function skipsOf(profile: Learning): readonly string[] {
  if (profile.skips !== undefined) return profile.skips;
  const last = LESSON_QUESTS.reduce((at, { id }, i) => (stateIn(profile, id) === undefined ? at : i), -1);
  return LESSON_QUESTS.flatMap(({ id, late }, i) => (late === true && i < last && stateIn(profile, id) === undefined ? [id] : []));
}

/** The lessons she hasn't learned yet, in their order. */
export function lessonsLeft(profile: Learning): readonly Quest[] {
  const skips = skipsOf(profile);
  return LESSON_QUESTS.filter(({ id }) => stateIn(profile, id)?.status !== 'done' && !skips.includes(id));
}

/** The lesson she is at: the one that has come forward, and else the first that is left. Null: there is none. */
export function lessonNow(profile: Learning): Quest | null {
  const left = lessonsLeft(profile);
  return left.find(({ id }) => id === profile.forward) ?? left[0] ?? null;
}

/** Has she learned all there is to learn in there, this time? */
export const isThrough = (profile: Learning): boolean => lessonsLeft(profile).length === 0;

/** Would it count if she did something like that now: in there every lesson that is left counts, whether its turn has come or not. */
export const counts = (profile: Profile, does: Goal['do']): boolean => (isIn(profile) ? lessonsLeft(profile).some((q) => q.goal.do === does) : asks(profile, does));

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

/** Does she begin in her own nest, without the tutorial anthill? Whoever was ever asked for something outside is past that, and so is she who has had the lesson about it. */
const beginsAtHome = ({ was }: Quest, { quests, school: { how } }: Pick<Profile, 'quests' | 'school'>): boolean => how === 'skipped' && !quests.some((q) => q.id === was || questOf(q.id)?.place === 'world');

/** May she be asked for this now or later: could it be done at her nest, and hasn't she been asked for as much before? */
export const isForHer = (quest: Quest, profile: Pick<Profile, 'quests' | 'school'>, nest: string): boolean => canBeDone(quest, nest) && !wasAsked(quest, profile) && (quest.place !== 'home' || beginsAtHome(quest, profile));

/** Does she know already what this would teach her, from before there was a lesson about it? */
export const knowsOf = ({ unless }: Quest, { tally }: Pick<Profile, 'tally'>): boolean => unless !== undefined && tally[unless] > 0;

/** Would it count for anything if she did this small thing now? Her phone asks before it says so. */
export function learns(profile: Profile, what: Learnt): boolean {
  const wants = ({ goal }: Quest, counted: readonly string[] = []): boolean => goal.do === 'learn' && goal.of.includes(what) && !counted.includes(what);
  if (isIn(profile)) return lessonsLeft(profile).some((q) => wants(q, stateIn(profile, q.id)?.counted));
  return profile.quests.some((q) => { const quest = q.status === 'open' ? questOf(q.id) : null; return quest !== null && wants(quest, q.counted); });
}

/** In the tutorial anthill one thing is taught at a time: has the turn of the lesson about this come, or is it behind her? Outside there is nothing to wait for. */
export function hasCome(profile: Profile, what: Learnt): boolean {
  if (!isIn(profile)) return true;
  const quest = LESSON_QUESTS.find(({ goal }) => goal.do === 'learn' && goal.of.includes(what));
  return quest === undefined || lessonNow(profile)?.id === quest.id || stateIn(profile, quest.id) !== undefined;
}

/** The same of any lesson, by its id. */
export function hasReached(profile: Profile, id: string): boolean {
  if (!isIn(profile) || !lessonsLeft(profile).some((q) => q.id === id)) return true;
  return lessonNow(profile)?.id === id || stateIn(profile, id)?.done === 1;
}

/** How many quests of the introduction are still before her: those of the world that she is at, and those that come after them. `nest`: the one she lives in. */
export function stillToLearn(profile: Pick<Profile, 'quests' | 'school'>, nest: string): number {
  const { quests } = profile, has = (id: string): boolean => quests.some((q) => q.id === id), comes = (id: string): boolean => {
    const quest = questOf(id);
    return quest !== null && isForHer(quest, profile, nest) && quest.after.every((a) => has(a) || comes(a));
  };
  // What waits for her to meet something may wait for ever, and holds nothing up.
  return quests.filter((q) => q.status === 'open' && questOf(q.id) !== null && questOf(q.id)?.meets === undefined).length + WORLD_QUESTS.filter(({ id, meets }) => meets === undefined && !has(id) && comes(id)).length;
}

/** Mouthfuls no farther apart than `apartSeconds` are one drink or one meal, once they come to this share of what she can hold. */
export const SITTING = quests.sitting;
/** She has been in a region once she was there for so long without a break, s. */
export const REGION_SECONDS = quests.regionSeconds;
/**
 * A LESSON COMES FORWARD WHEN SHE COMES NEAR WHAT IT IS ABOUT (Joshua, 2026-12-29: “it should be dynamic and know, go ahead and play it now … maybe by close proximity like 50cm or something”). So near, cm, by what that is: in the tutorial
 * anthill, where all of it is a walk from room to room, `home` in the store of her own nest, `outside` for whatever lies out there, and `worm` for one that can be hunted. It stays until it is done, or until she has been `leaves` times
 * as far from it for `after` seconds: then the one she was at before comes back. For what she meets out there: a `web` so near (as far as she can point at one), an animal that can be won over (`tameable`: aphids sit on every other plant, so it is the one her crosshair is on, or one right beside her), and she is `hurt` with no more than this share of her health. One of those lessons that she lets be for `patience` seconds makes way for the others.
 */
export const NEAR = quests.near;
/** Exploring, a place counts that is so far from every other that did and from where she set out, and from the middle of her nest, cm. */
export const EXPLORE = quests.explore;
/** So long asleep in her own nest is having slept there, s. And so long down on the ground is having rested. */
export const ASLEEP_SECONDS = quests.asleepSeconds, REST_SECONDS = quests.restSeconds;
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
