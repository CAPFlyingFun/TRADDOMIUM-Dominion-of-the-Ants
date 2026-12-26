/**
 * MILESTONES: what is worth a word of all that adds up (`profile.ts`). Nothing about them is kept anywhere: one is reached
 * when its number is, so another can be put into `data/milestones.json` at any time and is there for everybody at once.
 *
 * A life is counted in real time and not in the island's days: how long those are is a setting of the world, and a
 * milestone would be reached or lost by moving it.
 *
 * Pure. The server runs this file.
 */
import milestones from '../data/milestones.json';
import type { Count, Profile } from './profile';
import type { MilestoneRow } from './view';
import { inWords, type Unit } from './words';

export interface Series {
  readonly id: string;
  readonly title: string;
  /** What is counted, and in what: cm and seconds are told in words of their own. */
  readonly count: Count | 'regions';
  readonly unit: Unit;
  /** One of them, reached. `{n}` stands for its number. */
  readonly says: string;
  readonly xp: number;
  /** Rising. */
  readonly at: readonly number[];
}

export const SERIES = milestones.series as readonly Series[];

export const amountOf = ({ tally, regions }: Pick<Profile, 'tally' | 'regions'>, { count }: Series): number => (count === 'regions' ? regions.length : tally[count]);

/** How many of a series an amount comes to. */
function reachedBy({ at }: Series, amount: number): number {
  let n = 0;
  while (n < at.length && amount >= at[n]) n += 1;
  return n;
}

/** The next number of this count that is a milestone, or Infinity. */
export function nextAfter(count: Series['count'], amount: number): number {
  let next = Infinity;
  for (const s of SERIES) if (s.count === count) next = Math.min(next, s.at[reachedBy(s, amount)] ?? Infinity);
  return next;
}

export function milestonesOf(profile: Profile): MilestoneRow[] {
  return SERIES.map((s) => {
    const { id, title, unit, at } = s, amount = amountOf(profile, s), reached = reachedBy(s, amount), all = reached === at.length, from = reached === 0 ? 0 : at[reached - 1];
    return { id, title, now: inWords(unit, amount), next: all ? '' : inWords(unit, at[reached]), share: all ? 1 : (amount - from) / (at[reached] - from), reached };
  });
}

export interface Reached {
  /** The series, and which of its numbers. */
  readonly id: string;
  readonly at: number;
  /** For the screen: `25 drinks`. */
  readonly words: string;
}

/** What has been reached between two states of a profile: of each series the last, however many were passed at once. */
export function newlyReached(before: Profile, after: Profile): Reached[] {
  const out: Reached[] = [];
  for (const s of SERIES) {
    const n = reachedBy(s, amountOf(after, s));
    if (n > reachedBy(s, amountOf(before, s))) out.push({ id: s.id, at: s.at[n - 1], words: s.says.replace('{n}', inWords(s.unit, s.at[n - 1])) });
  }
  return out;
}
