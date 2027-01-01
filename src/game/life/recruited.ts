/**
 * AN ANIMAL SOMEBODY HAS WON OVER: a spider, a beetle, a fly or an aphid that belongs to a player (`tame/contract.ts` says how it comes to that).
 *
 * NOT A CHARACTER. Those are made in the menu and are the `people` of a save. An animal is kept in a list of its own (`recruited`) and counted on its own (`app/limits.ts`), so it never takes a character's place.
 *
 * WHAT IT KEEPS FOR GOOD: who it is (`id`, `name`, `species`, `born`, `size`), whose it is, and its progress: three sets of points that are never added to one another (`PointPools`), its level and what it has learned since. Its level is one
 * for each point and one, so a level above that is one it has gained with her and hasn't put anywhere yet.
 *
 * ONE RECORD FOR EVERYTHING ALIVE (`life.ts`): how grown it is and how it is with it are the same numbers as a player's, so nothing is made anew when a player goes over to steering it one day, or leaves it to itself again. `steered` says who does.
 *
 * WHOSE IT IS (`owner`) and what others may do with it (`shares`) nobody works out here: that is one question, and `own/rights.ts` answers it.
 *
 * WHAT IT DOESN'T KNOW IT KEEPS. A species or an ability from a newer version of the game is kept as the word it is, and so is anything else a newer version has written beside (`KNOWN`): an older game doesn't show it, but doesn't lose it either.
 * Games up to v3.0.87 did: they knew one set of points, inside `life`, and kept nothing they didn't know. For them all points together stand there still (`keptRecruited`), and what they lose the phone has kept apart (`app/savedGame.ts`).
 *
 * Pure. The server runs this file.
 */
import { NAME_LONG } from '../app/limits';
import { readTold, type Told } from '../orders/contract';
import { isOwnerId, isSomebody, readShares, readTeam, type Shares } from '../own/contract';
import { isOwnName } from '../tame/contract';
import { BONUS } from '../tame/trust';
import type { Vec3 } from '../vec';
import { readBag, type Item } from '../bag/bag';
import type { Life } from './life';
import { insectParts } from './names';
import { countOf, readPoints, sumOf, type PointPools } from './points';

/** `player`: her owner is steering it. `itself`: it goes about by itself. `away`: it is put by, and is neither drawn nor thought about. */
export type Steered = 'player' | 'itself' | 'away';
const STEERED: readonly Steered[] = ['player', 'itself', 'away'];

export interface Recruited {
  /** `o:<number>`, given by the host and never used again. */
  readonly id: string;
  /** Her player's id, the one that never changes. One day it may be a colony's (`own/contract.ts`). */
  owner: string;
  /** What others may do with it. Left out: only its owner may do anything. */
  shares?: Shares;
  /** Those who helped to win it over, by the ids everybody may know, without its owner (`own/contract.ts`). Left out: nobody did. */
  team?: readonly string[];
  /** Said to a phone and never saved: it goes along with this player just now, and her phone walks it (`own/Lender.ts`). */
  led?: string;
  /** What it is, as in the species table. */
  readonly species: string;
  name: string;
  /** The nest it lives in, or null. */
  home: string | null;
  steered: Steered;
  /** The world's age when it was won over, ms. */
  readonly since: number;
  /** Who it was in the wild: its seat, and which of those who ever sat there. Left out: nobody knows any more. */
  readonly born?: { readonly seat: string; readonly generation: number };
  /** How many times as long as the mean of its species. */
  readonly size: number;
  points: PointPools;
  /** Levels on top it was given when it was won over, for how well that went, which its player puts where she wants (Joshua, 2026-12-30). Left out: none, or, up to v3.0.100, dealt by chance (`points.bonus`). */
  given?: number;
  /** What it was told last (`orders/contract.ts`). Left out: nothing yet. */
  told?: Told;
  /** Where it was last, x = wx, y = height, z = wz. Left out: at home. */
  at?: Vec3;
  /** Which way it faced there, radians, of one that waits far from its player (`own/Waiting.ts`). */
  faces?: number;
  /** It has no health left and lies there. When the world is so old, ms, it is back in its nest. */
  until?: number;
  /** When it gave her something last, ms of the world: an aphid its honeydew. */
  gave?: number;
  /** What it carries for her (`bag/`), and eats of when it is hungry. Left out: nothing. */
  bag?: readonly Item[];
  /** As in `Life`. */
  readonly life: Pick<Life, 'growth' | 'level' | 'xp' | 'health' | 'stamina' | 'food' | 'water' | 'lived'>;
  readonly abilities: readonly string[];
}

const WORD = /^[a-z][a-z0-9-]{1,31}$/, NEST = /^n:\d{1,6}$/;
const MOST_ABILITIES = 32;
/** The most points anything has in the wild, one for each level above the first, and letters a newer version may have written beside what is known here. */
const MOST_WILD = 149, MOST_BESIDE = 4000;
/** Levels at the most, whatever a world lets (`tameBonus`, `tameLevels`): on top of twice its wild level, and gained with her. */
const MOST_GIVEN = 300, MOST_GAINED = 150;
const KNOWN: ReadonlySet<string> = new Set<keyof Recruited>(['id', 'owner', 'shares', 'team', 'led', 'species', 'name', 'home', 'steered', 'since', 'born', 'size', 'points', 'told', 'at', 'faces', 'until', 'gave', 'bag', 'given', 'life', 'abilities']);

const share = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1);
const count = (v: unknown, least: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(least, v) : least);
const rowOf = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** One for each point, and one. */
export const levelBy = (points: PointPools): number => 1 + countOf(points.wild) + countOf(points.bonus) + countOf(points.earned);
/** The level it had in the wild. */
export const wildLevelOf = ({ points: { wild } }: Pick<Recruited, 'points'>): number => 1 + countOf(wild);
/** Levels it has gained with her by what it has learned (`tameLevels` at the most). */
export const gainedBy = ({ points: { wild, bonus }, given = 0, life: { level } }: Pick<Recruited, 'points' | 'given' | 'life'>): number => Math.max(0, level - 1 - countOf(wild) - countOf(bonus) - given);
/** Points her player hasn't put anywhere yet: one for each level that isn't in any of the three sets. So none can ever be spent twice. */
export const spareOf = ({ points, life: { level } }: Pick<Recruited, 'points' | 'life'>): number => Math.max(0, level - levelBy(points));

/** The three sets of points, none with more in it than there can be. In the old form there was one, and nobody can say any more where its points came from: they count as those from the wild. */
function readPools(raw: unknown, old: unknown, given: number): PointPools {
  if (raw === undefined) return { wild: readPoints(old, MOST_WILD), bonus: {}, earned: {} };
  const { wild: a, bonus: b, earned: c } = rowOf(raw), wild = readPoints(a, MOST_WILD);
  return { wild, bonus: readPoints(b, Math.floor((1 + countOf(wild)) * BONUS.most)), earned: readPoints(c, given + MOST_GAINED) };
}

function readBeside(raw: Record<string, unknown>): Record<string, unknown> {
  const beside = Object.fromEntries(Object.entries(raw).filter(([key]) => !KNOWN.has(key)));
  return JSON.stringify(beside).length > MOST_BESIDE ? {} : beside;
}

/** Out of a save or off the wire, or null: that is no animal. */
export function readRecruited(raw: unknown): Recruited | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const all = raw as Record<string, unknown>, { id, owner, shares: others, team: crew, led, species, name, home, steered, since, born, size, points: three, told: said, at, faces, until, gave, bag: carries, given: extra, life, abilities } = all, bag = readBag(carries), shares = readShares(others), team = readTeam(crew), given = Math.min(MOST_GIVEN, Math.floor(count(extra, 0)));
  if (!isOwnName(id) || !isOwnerId(owner) || typeof species !== 'string' || !WORD.test(species)) return null;
  const l = rowOf(life), { seat, generation } = rowOf(born), { x, y, z } = rowOf(at), told = said === undefined ? null : readTold(said), points = readPools(three, l.points, given), least = levelBy(points), most = 1 + countOf(points.wild) + countOf(points.bonus) + given + MOST_GAINED;
  return {
    ...readBeside(all),
    id, owner, ...(shares === undefined ? {} : { shares }), ...(team.length === 0 ? {} : { team }), ...(isSomebody(led) ? { led } : {}), species, name: typeof name === 'string' && name.trim() !== '' ? name.trim().slice(0, NAME_LONG) : species, home: typeof home === 'string' && NEST.test(home) ? home : null,
    // Whoever steered it isn't there when a world is opened.
    steered: steered === 'player' || !STEERED.includes(steered as Steered) ? 'itself' : (steered as Steered), since: count(since, 0),
    ...(typeof seat === 'string' && insectParts(seat) !== null && Number.isSafeInteger(generation) && (generation as number) >= 0 ? { born: { seat, generation: generation as number } } : {}),
    size: typeof size === 'number' && size > 0.1 && size < 10 ? size : 1, points,
    ...(told === null ? {} : { told }), ...([x, y, z].every((v) => typeof v === 'number' && Number.isFinite(v)) ? { at: { x: x as number, y: y as number, z: z as number } } : {}), ...(typeof faces === 'number' && Number.isFinite(faces) ? { faces } : {}),
    ...(isTime(until) ? { until } : {}), ...(isTime(gave) ? { gave } : {}), ...(bag.length > 0 ? { bag } : {}), ...(given > 0 ? { given } : {}),
    life: { growth: share(l.growth), level: Math.floor(Math.min(most, count(l.level, least))), xp: count(l.xp, 0), health: share(l.health), stamina: share(l.stamina), food: share(l.food), water: share(l.water), lived: count(l.lived, 0) },
    abilities: (Array.isArray(abilities) ? abilities : []).filter((a): a is string => typeof a === 'string' && WORD.test(a)).slice(0, MOST_ABILITIES),
  };
}

/** As it is written into a save: with all of its points together where games up to v3.0.87 look for them. */
export const keptRecruited = (one: Recruited): Omit<Recruited, 'life'> & { readonly life: Recruited['life'] & Pick<Life, 'points'> } =>
  ({ ...one, life: { ...one.life, points: sumOf(one.points.wild, one.points.bonus, one.points.earned) } });

/** All of them in a save, each once. */
export function readAllRecruited(raw: unknown): Recruited[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((one) => {
    const it = readRecruited(one);
    if (it === null || seen.has(it.id)) return [];
    seen.add(it.id);
    return [it];
  });
}

/** May this player have one more? */
export const hasRoom = (all: readonly Recruited[], owner: string, most: number): boolean => all.filter((r) => r.owner === owner).length < most;
