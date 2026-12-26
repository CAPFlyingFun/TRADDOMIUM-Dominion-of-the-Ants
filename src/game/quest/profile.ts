/**
 * WHAT A PLAYER HAS DONE SO FAR, in this world: her quests, and what has added up over her whole time here. It is the
 * player's and not the ant's (`life/life.ts`): it stays when an ant dies, and will when she changes to another.
 *
 * The host owns it and only the host adds to it. A phone is told of its own.
 *
 * COUNTED FROM THE START, WHETHER ANYTHING ASKS FOR IT OR NOT. What wasn't counted can't be made up for later. So what might
 * ever be wanted is counted here, and which of it is worth a word is for the milestones to say.
 *
 * Pure. The server runs this file.
 */
import { BEFORE, NEW_SCHOOLING, readSchooling, SCHOOL, type Schooling } from '../school/contract';
import { regionOf } from '../world/regions';

/** What adds up. All of them whole or broken numbers that only ever grow. */
export const COUNTS = [
  /** Points of water and food she took into her own stomach, and how many times she sat down to it (`Tally.meal`). */
  'drunk', 'drinks', 'eaten', 'meals',
  /** cm on her feet, and on her wings. Being put somewhere is neither. */
  'walked', 'flown',
  /** Seconds she has played: alive, and not in a menu. */
  'played',
  /** The longest an ant of hers has lived without dying, seconds. */
  'longest',
  'delivered', 'quests', 'deaths',
  /** Animals she has brought down. */
  'felled',
] as const;
export type Count = (typeof COUNTS)[number];
export type Tally = Record<Count, number>;

/** `open`: she is at it. `done`: finished, and paid for. */
export type QuestStatus = 'open' | 'done';

export interface QuestState {
  /** As in `data/quests.json`, and which writing of it she took on. */
  readonly id: string;
  readonly revision: number;
  /** The nest it is for: what is brought home is brought there. */
  readonly nest: string;
  /** How far she is with it, out of the quest's `count`. */
  done: number;
  status: QuestStatus;
  /** What has counted already, by name, where each thing counts once. */
  readonly counted: string[];
}

export interface Profile {
  readonly quests: QuestState[];
  readonly tally: Tally;
  /** The regions she has been in, by id, and the landmarks and travel points she has found, by name. */
  readonly regions: string[];
  readonly found: string[];
  /** Whether she is in the tutorial anthill, or how she got out of it. */
  school: Schooling;
  /** On a visit there: how far she is with its lessons this time. It is gone when she leaves. */
  visit?: QuestState[];
}

/** The most that is remembered of each. */
export const MOST_QUESTS = 64, MOST_FOUND = 400, MOST_COUNTED = 24;

export const newProfile = (): Profile =>
  ({ quests: [], tally: Object.fromEntries(COUNTS.map((c) => [c, 0])) as Tally, regions: [], found: [], school: NEW_SCHOOLING });

const NEST = /^n:\d{1,6}$/, QUEST = /^[a-z][a-z0-9-]{1,39}$/;
const text = (v: unknown, most: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= most;
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? (v as unknown[]) : []);

function readQuest(raw: unknown): QuestState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, revision, nest, done, status, counted } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || !QUEST.test(id) || typeof nest !== 'string' || !NEST.test(nest) || (status !== 'open' && status !== 'done')) return null;
  return {
    id, nest, status, revision: Number.isSafeInteger(revision) ? (revision as number) : 1, done: typeof done === 'number' && done >= 0 && Number.isFinite(done) ? done : 0,
    counted: list(counted).filter((c): c is string => text(c, 80)).slice(0, MOST_COUNTED),
  };
}

function readQuests(raw: unknown): QuestState[] {
  const out: QuestState[] = [];
  for (const q of list(raw)) {
    const quest = readQuest(q);
    if (quest !== null && out.length < MOST_QUESTS && !out.some((o) => o.id === quest.id && o.nest === quest.nest)) out.push(quest);
  }
  return out;
}

/**
 * Out of a save or off the wire. Never fails: what is missing or broken is as in somebody new, so a world from before there was
 * any of this goes on. But for the tutorial anthill: WHOEVER IS IN A SAVE FROM BEFORE IT is out in the world, and stays there.
 */
export function readProfile(raw: unknown): Profile {
  const out = newProfile();
  out.school = BEFORE;
  if (typeof raw !== 'object' || raw === null) return out;
  const { quests, tally, regions, found, school, visit } = raw as Record<string, unknown>;
  out.quests.push(...readQuests(quests));
  out.school = readSchooling(school) ?? BEFORE;
  if (Array.isArray(visit) && out.school.state === 'in' && out.school.how !== null) out.visit = readQuests(visit).filter((q) => q.nest === SCHOOL);
  for (const c of COUNTS) {
    const v = (tally as Record<string, unknown> | null | undefined)?.[c];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out.tally[c] = Math.min(Number.MAX_SAFE_INTEGER, v);
  }
  for (const id of list(regions)) if (typeof id === 'string' && regionOf(id) !== null && !out.regions.includes(id)) out.regions.push(id);
  for (const name of list(found)) if (text(name, 80) && out.found.length < MOST_FOUND && !out.found.includes(name)) out.found.push(name);
  return out;
}
