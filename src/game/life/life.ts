/**
 * WHAT A LIVING THING IS, apart from where it is: one record for a player, a wild insect and an ally alike. That
 * they are the same is what lets an insect be won over, and a player change from one of her ants to another, without
 * anything being made anew: only `owner` changes, or who steers.
 *
 * The host owns these. A phone is told of its own and of what it can see, and asks for changes (`happenings.ts`).
 * Where it is and which way up is a pose (`ants/body.ts`), and is not in here.
 *
 * Pure. The server runs this file.
 */
import growth from '../data/growth.json';
import { isAntKindId, type AntKindId } from '../ants/kinds';
import { sortOf } from './names';

export type StageId = 'hatchling' | 'juvenile' | 'adolescent' | 'subadult' | 'adult';

export interface Stage {
  readonly id: StageId;
  readonly name: string;
  /** How grown she is when it begins, 0..1. */
  readonly from: number;
  /** How long she is then, and what she can do, as shares of an adult's. */
  readonly size: number;
  readonly strength: number;
}

export const STAGES = growth.stages as readonly Stage[];

/** What points can be spent on. */
export const STAT_IDS = ['health', 'stamina', 'food', 'water', 'carry', 'bite'] as const;
export type StatId = (typeof STAT_IDS)[number];

export interface Life {
  readonly name: string;
  readonly species: AntKindId;
  /** The player she belongs to, by the id that never changes, or null: wild. */
  owner: string | null;
  /** The nest she comes back to, or null. */
  home: string | null;
  /** 0 just hatched .. 1 adult. */
  growth: number;
  level: number;
  /** Toward the next level. */
  xp: number;
  /** How many points went into what. */
  readonly points: Partial<Record<StatId, number>>;
  /** These four are shares, 0..1, of the most she can have (`statsOf`). */
  health: number;
  stamina: number;
  food: number;
  water: number;
}

/** Newly hatched, and well. */
export const newLife = (name: string, species: AntKindId, owner: string | null = null, home: string | null = null): Life =>
  ({ name, species, owner, home, growth: 0, level: 1, xp: 0, points: {}, health: 1, stamina: 1, food: 1, water: 1 });

/** The stage she is in. */
export function stageOf(grown: number): Stage {
  let now = STAGES[0];
  for (const s of STAGES) if (grown >= s.from) now = s;
  return now;
}

/** Between two stages she is between them: nobody grows by a jump. */
function between(grown: number, of: 'size' | 'strength'): number {
  const now = stageOf(grown), next = STAGES[STAGES.indexOf(now) + 1];
  return next === undefined ? now[of] : now[of] + ((next[of] - now[of]) * Math.max(0, grown - now.from)) / (next.from - now.from);
}

/** How long she is, as a share of an adult of her kind. */
export const sizeAt = (grown: number): number => between(grown, 'size');

// ---- Levels -------------------------------------------------------------------

export const HIGHEST_LEVEL = growth.levels.highest;

/** What it takes to get from this level to the next. */
export const xpFor = (level: number): number => Math.round(growth.levels.first * level ** growth.levels.steeper);

/** She has learned something. Returns how many levels that came to. A private world may let her go higher than usual. */
export function learn(life: Life, xp: number, highest = HIGHEST_LEVEL): number {
  const from = life.level;
  life.xp += Math.max(0, xp);
  while (life.level < highest && life.xp >= xpFor(life.level)) {
    life.xp -= xpFor(life.level);
    life.level += 1;
  }
  if (life.level >= highest) life.xp = 0;
  return life.level - from;
}

/** Points she has and hasn't spent. */
export const pointsLeft = (life: Life): number =>
  (life.level - 1) * growth.points.perLevel - STAT_IDS.reduce((sum, id) => sum + (life.points[id] ?? 0), 0);

// ---- What it comes to -----------------------------------------------------------

/** The most she can have or do, as multiples of a grown Worker who has spent nothing. */
export type Stats = Readonly<Record<StatId, number>>;

/** `kind`: what her kind is good at (`data/ants.json`). A point is worth less than the one before, and no stat goes past its `most`. */
export function statsOf(life: Life, kind: { readonly health: number; readonly stamina: number; readonly carry: number; readonly bite: number }): Stats {
  const strength = between(life.growth, 'strength'), base: Stats = { ...kind, food: 1, water: 1 };
  return Object.fromEntries(STAT_IDS.map((id) => {
    const { each, most } = growth.points[id], room = most - 1;
    return [id, base[id] * strength * (1 + room * (1 - Math.exp((-each * (life.points[id] ?? 0)) / room)))];
  })) as Stats;
}

// ---- Off the wire, or out of a save ------------------------------------------------

const share = (v: unknown, otherwise: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : otherwise);
const whole = (v: unknown, least: number, otherwise: number): number => (typeof v === 'number' && Number.isSafeInteger(v) && v >= least ? v : otherwise);

/** A life rebuilt from checked parts, or null when it is nobody's. What an older save didn't have yet is as in one newly hatched. */
export function readLife(raw: unknown): Life | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, species, owner, home, points, ...r } = raw as Record<string, unknown>, sort = sortOf(name);
  if (sort === null || sort === 'thing' || sort === 'nest' || sort === 'food' || !isAntKindId(species)) return null;
  const life = newLife(name as string, species, typeof owner === 'string' ? owner : null, sortOf(home) === 'nest' ? (home as string) : null);
  life.growth = share(r.growth, 0);
  life.level = whole(r.level, 1, 1);
  life.xp = Math.min(whole(r.xp, 0, 0), xpFor(life.level) - 1);
  for (const id of ['health', 'stamina', 'food', 'water'] as const) life[id] = share(r[id], 1);
  for (const id of STAT_IDS) {
    // Never more than she has earned, whatever it says.
    const spent = Math.min(whole((points as Record<string, unknown> | null | undefined)?.[id], 1, 0), pointsLeft(life));
    if (spent > 0) life.points[id] = spent;
  }
  return life;
}
