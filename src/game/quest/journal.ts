/**
 * THE JOURNAL: a profile put into words for the screen. The host's own words for it are in `profile.ts`, and what is
 * drawn of this in `controls/`.
 *
 * Pure.
 */
import type { RoomName } from '../nest/plan';
import { isIn, isVisiting, SCHOOL } from '../school/contract';
import { huskSpot, roomIn, rootFoot, soilTop } from '../school/place';
import { milestonesOf } from './milestones';
import type { Profile, QuestState } from './profile';
import { isHere, landmarkOf, QUESTS, questsOf, type Quest } from './quests';
import type { Journal, QuestRow, Seeks } from './view';

const ROOMS: Readonly<Partial<Record<RoomName, string>>> = { food: 'Food store' };
const roomOf = (name: RoomName): Seeks => {
  const { at, height, wide } = roomIn(name);
  return { sort: 'place', nest: SCHOOL, what: ROOMS[name] ?? 'Here', at, height, round: wide * 0.4 };
};
const soil = (): Seeks => {
  const { at, height, wide } = soilTop();
  return { sort: 'place', nest: SCHOOL, what: 'Raised soil', at, height, round: wide * 0.6, take: true };
};

/** What to look for, or null: she is through with it. What she carries in her crop she needn't be shown. */
function seeksOf({ goal }: Quest, { nest, status }: QuestState): Seeks | null {
  if (status === 'done') return null;
  if (goal.do === 'deliver') return { sort: 'seed', nest };
  if (goal.do === 'eat' || goal.do === 'drink') return { sort: goal.do === 'eat' ? 'food' : 'water', of: goal.of.filter((what) => what !== 'crop') };
  switch (goal.do) {
    case 'explore':
      return { sort: 'explore' };
    case 'sleep':
      return { sort: 'home', nest };
    case 'go':
      return roomOf(goal.to);
    case 'save':
      return { sort: 'food', of: ['store'] };
    case 'use':
      return { sort: 'food', of: ['store'], unlessSaved: true };
    case 'hop':
      return soil();
    case 'bite':
    case 'call':
      return { sort: 'place', nest, what: 'Old husk', ...huskSpot(), round: 0.4, take: true };
    case 'climb': {
      const top = landmarkOf(nest);
      return top === null ? null : { sort: 'climb', name: top.name, at: top.at, height: top.height, what: top.what, ...(nest === SCHOOL ? { nest, foot: rootFoot() } : {}) };
    }
    default:
      return null;
  }
}

function rowOf(quest: Quest, state: QuestState, profile: Profile): QuestRow {
  const { id, title, why, task, layer, goal } = quest, finished = state.status === 'done', xp = isVisiting(profile) ? 0 : quest.xp;
  return {
    id, title, why, task: task.replace('{what}', landmarkOf(state.nest)?.what ?? 'plant'), layer, done: finished ? goal.count : Math.min(state.done, goal.count), of: goal.count, finished, intro: isIn(profile), xp,
    seeks: seeksOf(quest, state),
  };
}

/** `home`: the nest she lives in. */
export function journalOf(profile: Profile, home: string): Journal {
  const open: QuestRow[] = [], finished: QuestRow[] = [];
  // Whatever a save knows of that is no longer among them stays in the save, and isn't shown.
  for (const quest of QUESTS) {
    const hers = questsOf(profile).filter((q) => q.id === quest.id && isHere(profile, q)), state = hers.find((q) => q.nest === home) ?? hers[0];
    if (state === undefined) continue;
    const row = rowOf(quest, state, profile);
    (row.finished ? finished : open).push(row);
  }
  return { quests: [...open, ...finished], milestones: milestonesOf(profile) };
}
