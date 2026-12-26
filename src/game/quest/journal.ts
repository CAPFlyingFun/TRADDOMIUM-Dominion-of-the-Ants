/**
 * THE JOURNAL: a profile put into words for the screen. The host's own words for it are in `profile.ts`, and what is
 * drawn of this in `controls/`.
 *
 * Pure.
 */
import { milestonesOf } from './milestones';
import type { Profile, QuestState } from './profile';
import { landmarkOf, QUESTS, type Quest } from './quests';
import type { Journal, QuestRow, Seeks } from './view';

/** What to look for, or null: she is through with it. What she carries in her crop she needn't be shown. */
function seeksOf({ goal }: Quest, { nest, status }: QuestState): Seeks | null {
  if (status === 'done') return null;
  if (goal.do === 'deliver') return { sort: 'seed', nest };
  if (goal.do === 'eat' || goal.do === 'drink') return { sort: goal.do === 'eat' ? 'food' : 'water', of: goal.of.filter((what) => what !== 'crop') };
  if (goal.do === 'explore') return { sort: 'explore' };
  if (goal.do === 'sleep') return { sort: 'home', nest };
  const top = landmarkOf(nest);
  return top === null ? null : { sort: 'climb', name: top.name, at: top.at, height: top.height, what: top.what };
}

function rowOf(quest: Quest, state: QuestState): QuestRow {
  const { id, title, why, task, layer, xp, goal } = quest, finished = state.status === 'done';
  return {
    id, title, why, task: task.replace('{what}', landmarkOf(state.nest)?.what ?? 'plant'), layer, done: finished ? goal.count : Math.min(state.done, goal.count), of: goal.count, finished, intro: quest.intro === true, xp,
    seeks: seeksOf(quest, state),
  };
}

/** `home`: the nest she lives in. */
export function journalOf(profile: Profile, home: string): Journal {
  const open: QuestRow[] = [], finished: QuestRow[] = [];
  // Whatever a save knows of that is no longer among them stays in the save, and isn't shown.
  for (const quest of QUESTS) {
    const hers = profile.quests.filter((q) => q.id === quest.id), state = hers.find((q) => q.nest === home) ?? hers[0];
    if (state === undefined) continue;
    const row = rowOf(quest, state);
    (row.finished ? finished : open).push(row);
  }
  return { quests: [...open, ...finished], milestones: milestonesOf(profile) };
}
