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
import { readUnequipped } from '../abilities/loadout';
import type { AbilityId } from '../abilities/table';
import growth from '../data/growth.json';
import { isAntKindId, type AntKindId } from '../ants/kinds';
import { FIRST_SPECIES, isSpeciesId, timesOf, type SpeciesId } from '../ants/species';
import { readCrop, type InCrop } from './crop';
import { shareAt } from './growth';
import { readRested, type Rested } from '../school/contract';
import { sortOf } from './names';
import { mostOf, STAMINA, trained } from './stats';

export { sizeAt, stageOf, STAGES, startOf, type Stage, type StageId } from './growth';

/** What points can be spent on. */
export const STAT_IDS = ['health', 'stamina', 'food', 'water', 'carry', 'bite'] as const;
export type StatId = (typeof STAT_IDS)[number];

export interface Life {
  readonly name: string;
  /** Worker, Soldier or Flyer. */
  readonly caste: AntKindId;
  /** What species of ant she is of (`ants/species.ts`). */
  readonly speciesId: SpeciesId;
  /** The player she belongs to, by the id that never changes, or null: wild. */
  owner: string | null;
  /** The nest she comes back to, or null. */
  home: string | null;
  /** 0 just hatched .. 1 adult. */
  growth: number;
  level: number;
  /** Toward the next level. Not always a whole number: dying costs a tenth of it. */
  xp: number;
  /** What she has done for the first time already, and learned from: `eat:nectar`, `stage:juvenile`. */
  readonly firsts: string[];
  /** How many points went into what. */
  readonly points: Partial<Record<StatId, number>>;
  /** These four are shares, 0..1, of the most she can have (`stats.ts`), so what she has grows with her. */
  health: number;
  stamina: number;
  food: number;
  water: number;
  /** What she carries inside her for later, in her second stomach (`crop.ts`). */
  readonly crop: InCrop[];
  /** Seconds she has lived since she hatched or last died. */
  lived: number;
  /** What she can do and has put away (`abilities/loadout.ts`). Left out: nothing. */
  unequipped?: readonly AbilityId[];
  /** For later: how well she has slept in a resting burrow. Nothing writes it or goes by it yet. */
  rested?: Rested;
}

/** The most first times that are remembered, and what one is called. */
export const MOST_FIRSTS = 64;
const FIRST = /^[a-z]{2,12}:[a-z-]{2,24}$/;

/** Newly hatched, and well. */
export const newLife = (name: string, caste: AntKindId, owner: string | null = null, home: string | null = null, speciesId: SpeciesId = FIRST_SPECIES): Life =>
  ({ name, caste, speciesId, owner, home, growth: 0, level: 1, xp: 0, firsts: [], points: {}, health: 1, stamina: 1, food: 1, water: 1, crop: [], lived: 0 });

/** Grown, and well. */
export const grownLife = (name: string, caste: AntKindId, owner: string | null = null, home: string | null = null, speciesId: SpeciesId = FIRST_SPECIES): Life =>
  ({ ...newLife(name, caste, owner, home, speciesId), growth: 1 });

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

/** The most she can have, in points, and what she can carry and how hard she bites, as multiples of a grown Worker who has spent nothing. Her caste, her stage, her species and her points are all in it. */
export type Stats = Readonly<Record<StatId, number>>;

/** `kind`: what her kind is good at (`data/ants.json`). */
export function statsOf(life: Life, kind: { readonly carry: number; readonly bite: number }): Stats {
  const strength = shareAt(life.growth, 'strength');
  return {
    health: mostOf(life, 'health'), food: mostOf(life, 'food'), water: mostOf(life, 'water'), stamina: STAMINA * timesOf(life.speciesId, 'stamina') * trained(life, 'stamina'),
    carry: kind.carry * strength * timesOf(life.speciesId, 'carry') * trained(life, 'carry'), bite: kind.bite * strength * timesOf(life.speciesId, 'bite') * trained(life, 'bite'),
  };
}

// ---- Off the wire, or out of a save ------------------------------------------------

const share = (v: unknown, otherwise: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : otherwise);
const whole = (v: unknown, least: number, otherwise: number): number => (typeof v === 'number' && Number.isSafeInteger(v) && v >= least ? v : otherwise);

/**
 * As it is written into a save. Up to v3.0.71 the caste was called `species` there, and that word stays beside the new one: a phone can have an older version of the game lying
 * about, and one that found a life it couldn't read would give her a new one, grown and with nothing learned.
 */
export const keptLife = (life: Life): Life & { readonly species: AntKindId } => ({ ...life, species: life.caste });

/** Which caste a life in a save or off the wire is of, or null when it is none. */
export const casteIn = ({ caste, species }: Record<string, unknown>): AntKindId | null => (isAntKindId(caste) ? caste : isAntKindId(species) ? species : null);

/** A life rebuilt from checked parts, or null when it is nobody's. What an older save didn't have yet is as in one newly hatched. */
export function readLife(raw: unknown): Life | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, speciesId, owner, home, points, ...r } = raw as Record<string, unknown>, sort = sortOf(name), caste = casteIn(r);
  if (sort === null || sort === 'thing' || sort === 'nest' || sort === 'burrow' || sort === 'beacon' || sort === 'food' || sort === 'source' || caste === null) return null;
  const life = newLife(name as string, caste, typeof owner === 'string' ? owner : null, sortOf(home) === 'nest' ? (home as string) : null, isSpeciesId(speciesId) ? speciesId : FIRST_SPECIES);
  life.growth = share(r.growth, 0);
  life.level = whole(r.level, 1, 1);
  const xp = typeof r.xp === 'number' && r.xp >= 0 ? r.xp : 0;
  life.xp = xp < xpFor(life.level) ? xp : xpFor(life.level) - 1;
  for (const what of Array.isArray(r.firsts) ? (r.firsts as unknown[]) : []) {
    if (typeof what === 'string' && FIRST.test(what) && !life.firsts.includes(what) && life.firsts.length < MOST_FIRSTS) life.firsts.push(what);
  }
  for (const id of ['health', 'stamina', 'food', 'water'] as const) life[id] = share(r[id], 1);
  life.lived = typeof r.lived === 'number' && r.lived > 0 && Number.isFinite(r.lived) ? r.lived : 0;
  for (const id of STAT_IDS) {
    // Never more than she has earned, whatever it says.
    const spent = Math.min(whole((points as Record<string, unknown> | null | undefined)?.[id], 1, 0), pointsLeft(life));
    if (spent > 0) life.points[id] = spent;
  }
  life.crop.push(...readCrop(r.crop, life));
  const unequipped = readUnequipped(r.unequipped);
  if (unequipped !== undefined) life.unequipped = unequipped;
  const rested = readRested(r.rested);
  if (rested !== null) life.rested = rested;
  return life;
}
