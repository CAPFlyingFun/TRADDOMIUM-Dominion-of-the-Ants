/**
 * MILESTONES, which the screen calls achievements: what is worth a word of all that adds up over somebody's whole time (`profile.ts`), in groups. Nothing about them is
 * kept anywhere: one is reached when its number is, so another can be put into `data/milestones.json` at any time and is there for everybody at once. A group that is
 * not `ready` is about something the game can't do yet, and shows nowhere.
 *
 * THEY PAY NOTHING, and that is on purpose: what adds up by itself also adds up for one who leaves the game lying open or goes round in circles, and as long as it pays nothing
 * nobody has a reason to. What teaches her something are quests (`rounds.ts`) and fights (`merit/`).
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

/** What is counted: something in her tally, or how much there is in one of her lists: regions, landmarks and hidden beacons. */
type Counted = Count | 'regions' | 'lookouts' | 'beacons';

export interface Series {
  readonly id: string;
  readonly title: string;
  readonly count: Counted;
  /** cm and seconds are told in words of their own. */
  readonly unit: Unit;
  /** One of them, reached. `{n}` stands for its number. `one`: when that is 1. */
  readonly says: string;
  readonly one?: string;
  /** Rising. */
  readonly at: readonly number[];
}

export interface Group {
  readonly id: string;
  readonly title: string;
  readonly ready?: boolean;
  readonly series: readonly Series[];
}

export const GROUPS = milestones.groups as readonly Group[];
const READY = GROUPS.filter(({ ready = true }) => ready);
/** Those there are to be reached, one group after another. */
export const SERIES: readonly Series[] = READY.flatMap(({ series }) => series);

const named = (found: readonly string[], start: string): number => found.reduce((n, name) => n + (name.startsWith(start) ? 1 : 0), 0);

export function amountOf({ tally, regions, found }: Pick<Profile, 'tally' | 'regions' | 'found'>, { count }: Series): number {
  switch (count) {
    case 'regions': return regions.length;
    // A landmark goes by the name of the plant it is, and a beacon has one of its own.
    case 'lookouts': return named(found, 's:');
    case 'beacons': return named(found, 'b:');
    default: return tally[count];
  }
}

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
  return READY.flatMap(({ title: group, series }) => series.map((s) => {
    const { id, title, unit, at } = s, amount = amountOf(profile, s), reached = reachedBy(s, amount), all = reached === at.length, from = reached === 0 ? 0 : at[reached - 1];
    return { id, title, group, now: inWords(unit, amount), next: all ? '' : inWords(unit, at[reached]), share: all ? 1 : (amount - from) / (at[reached] - from), reached, of: at.length };
  }));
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
    if (n > reachedBy(s, amountOf(before, s))) out.push({ id: s.id, at: s.at[n - 1], words: (s.at[n - 1] === 1 ? s.one ?? s.says : s.says).replace('{n}', inWords(s.unit, s.at[n - 1])) });
  }
  return out;
}
