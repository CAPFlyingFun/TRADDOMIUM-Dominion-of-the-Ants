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
  // Counted since v3.0.79. In an older save they begin at 0.
  /** Of what she brought home: seeds, and pieces of meat. And pieces she has cut off dead animals, wherever those went. */
  'seeds', 'meat', 'cut',
  /** Seconds she has slept, and journeys along a trail of scent. */
  'slept', 'journeys',
  /** Bites that landed, and animals she brought down side by side with others. */
  'bites', 'together',
  /** Quests that come again, for her nest and for a region (`rounds.ts`). They are in `quests` too. */
  'local', 'regional',
  /** Creatures she has won over. Nothing adds to it yet. */
  'tamed',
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

/** One of the quests that come again (`rounds.ts`), once she has begun it or said that she is at it. What it asks for and pays follows from the first four. */
export interface RoundState {
  readonly id: string;
  readonly revision: number;
  /** The nest or the region it is for, and in which round it was asked. */
  readonly place: string;
  readonly round: number;
  done: number;
  status: QuestStatus;
  /** What has counted already: things by name, and places as `x_z`, cm. */
  readonly counted: string[];
  /** She has said that she is at it, and hasn't only begun it by the way. */
  took?: true;
  /** Once it is done: the XP it paid, and in which round that was. */
  paid?: number;
  at?: number;
}

export interface Profile {
  readonly quests: QuestState[];
  /** Those that come again, in the order she came to them last. One that is done is kept until it can't be asked again. */
  readonly rounds: RoundState[];
  readonly tally: Tally;
  /** The regions she has been in, by id, and the landmarks and travel points she has found, by name. */
  readonly regions: string[];
  readonly found: string[];
  /** Whether she is in the tutorial anthill, or how she got out of it. */
  school: Schooling;
  /** On a visit there: how far she is with its lessons this time. It is gone when she leaves. */
  visit?: QuestState[];
  /** The lesson that has come forward because she came near what it is about, by its id: it goes before the one whose turn it is (`QuestKeeper.ts`). */
  forward?: string;
  /** Lessons that were put in when she was past their place already: she is never asked for them. Left out: nobody has looked yet. */
  skips?: string[];
}

/** The most that is remembered of each. */
export const MOST_QUESTS = 64, MOST_ROUNDS = 24, MOST_FOUND = 400, MOST_COUNTED = 24;

export const newProfile = (): Profile =>
  ({ quests: [], rounds: [], tally: Object.fromEntries(COUNTS.map((c) => [c, 0])) as Tally, regions: [], found: [], school: NEW_SCHOOLING });

const NEST = /^n:\d{1,6}$/, QUEST = /^[a-z][a-z0-9-]{1,39}$/;
/** Can one that comes again be of a place of this name? */
export const isRoundPlace = (place: string): boolean => NEST.test(place) || regionOf(place) !== null;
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

const whole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

function readRound(raw: unknown): RoundState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, revision, place, round, done, status, counted, took, paid, at } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || !QUEST.test(id) || typeof place !== 'string' || !isRoundPlace(place) || !whole(round) || (status !== 'open' && status !== 'done')) return null;
  return {
    id, place, round, status, revision: whole(revision) ? revision : 1, done: whole(done) ? done : 0, counted: list(counted).filter((c): c is string => text(c, 80)).slice(0, MOST_COUNTED), ...(took === true ? { took } : {}),
    // Without a word on when it was, one that is done was done in its own round. It is done all the same, and pays nothing more.
    ...(status === 'done' ? { paid: typeof paid === 'number' && Number.isFinite(paid) && paid > 0 ? paid : 0, at: whole(at) ? at : round } : {}),
  };
}

function readRounds(raw: unknown): RoundState[] {
  const out: RoundState[] = [];
  for (const r of list(raw)) {
    const state = readRound(r);
    if (state !== null && out.length < MOST_ROUNDS && !out.some((o) => o.id === state.id && o.place === state.place && o.round === state.round)) out.push(state);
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
  const { quests, rounds, tally, regions, found, school, visit, forward, skips } = raw as Record<string, unknown>;
  out.quests.push(...readQuests(quests));
  out.rounds.push(...readRounds(rounds));
  out.school = readSchooling(school) ?? BEFORE;
  if (Array.isArray(visit) && out.school.state === 'in' && out.school.how !== null) out.visit = readQuests(visit).filter((q) => q.nest === SCHOOL);
  if (typeof forward === 'string' && QUEST.test(forward) && out.school.state === 'in') out.forward = forward;
  if (Array.isArray(skips) && out.school.state === 'in') out.skips = skips.filter((id): id is string => typeof id === 'string' && QUEST.test(id)).slice(0, MOST_QUESTS);
  for (const c of COUNTS) {
    const v = (tally as Record<string, unknown> | null | undefined)?.[c];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out.tally[c] = Math.min(Number.MAX_SAFE_INTEGER, v);
  }
  for (const id of list(regions)) if (typeof id === 'string' && regionOf(id) !== null && !out.regions.includes(id)) out.regions.push(id);
  for (const name of list(found)) if (text(name, 80) && out.found.length < MOST_FOUND && !out.found.includes(name)) out.found.push(name);
  return out;
}
