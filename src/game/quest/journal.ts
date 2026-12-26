/**
 * THE JOURNAL: a profile put into words for the screen. The host's own words for it are in `profile.ts`, and what is
 * drawn of this in `controls/`.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import { placeOf } from '../forage/foods';
import { DEFAULT_SETTINGS } from '../settings';
import { milestonesOf } from './milestones';
import type { Profile, QuestState } from './profile';
import { landmarkOf, QUESTS, type Quest } from './quests';
import type { Journal, QuestRow } from './view';

/** Where to go for it, or null: she is through with it, or it can be done anywhere. */
function whereTo({ goal }: Quest, { nest, status }: QuestState, design: number): QuestRow['to'] {
  if (status === 'done') return null;
  if (goal.do === 'climb') {
    const top = landmarkOf(nest);
    return top === null ? null : { at: top.at, what: top.what };
  }
  const store = goal.do === 'deliver' ? placeOf(nest, design) : null;
  return store === null ? null : { at: world(store.wx, store.wz), what: 'food store' };
}

function rowOf(quest: Quest, state: QuestState, design: number): QuestRow {
  const { id, title, why, task, layer, xp, goal } = quest, finished = state.status === 'done';
  return {
    id, title, why, task: task.replace('{what}', landmarkOf(state.nest)?.what ?? 'plant'), layer, done: finished ? goal.count : Math.min(state.done, goal.count), of: goal.count, finished, xp,
    to: whereTo(quest, state, design),
  };
}

/** `home`: the nest she lives in. `design`: what the world's settings say of the first home's shape (`nestDesign`): its store is somewhere else in each. */
export function journalOf(profile: Profile, home: string, design: number = DEFAULT_SETTINGS.nestDesign): Journal {
  const open: QuestRow[] = [], finished: QuestRow[] = [];
  // Whatever a save knows of that is no longer among them stays in the save, and isn't shown.
  for (const quest of QUESTS) {
    const hers = profile.quests.filter((q) => q.id === quest.id), state = hers.find((q) => q.nest === home) ?? hers[0];
    if (state === undefined) continue;
    const row = rowOf(quest, state, design);
    (row.finished ? finished : open).push(row);
  }
  return { quests: [...open, ...finished], milestones: milestonesOf(profile) };
}
