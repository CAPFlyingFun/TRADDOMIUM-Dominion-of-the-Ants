/**
 * A CREATURE SOMEBODY HAS WON OVER: a spider, a beetle, a fly or another ant that belongs to a player. ONLY THE RECORD, FOR
 * LATER: nothing in the game makes one yet (Joshua, 2026-12-26: "architectural preparation only"). It is settled now so that
 * a save can hold them from the day there are any.
 *
 * NOT A CHARACTER. Those are made in the menu and are the `people` of a save. A creature is kept in a list of its own (`recruited`)
 * and counted on its own (`app/limits.ts`), so it never takes a character's place.
 *
 * ONE RECORD FOR EVERYTHING ALIVE (`life.ts`): what she can do, how grown she is and how it is with her are the same numbers as a
 * player's, so nothing is made anew when a player goes over to steering her, or leaves her to herself again. `steered` says who
 * does; only one player at a time does, and she one creature at a time.
 *
 * WHAT IT DOESN'T KNOW IT KEEPS OUT. A species or an ability from a newer version of the game is kept as the word it is: an
 * older phone doesn't show such a creature, but doesn't lose it either.
 *
 * Pure. The server runs this file.
 */
import { NAME_LONG } from '../app/limits';
import type { Life, StatId } from './life';
import { STAT_IDS } from './life';

/** `player`: her owner is steering her. `itself`: she goes about by herself. `away`: she is put by, and is neither drawn nor thought about. */
export type Steered = 'player' | 'itself' | 'away';
const STEERED: readonly Steered[] = ['player', 'itself', 'away'];

export interface Recruited {
  /** `o:<number>`, given by the host and never used again. */
  readonly id: string;
  /** Her player's id, the one that never changes. */
  owner: string;
  /** What she is, as in the species table. */
  readonly species: string;
  name: string;
  /** The nest she lives in, or null. */
  home: string | null;
  steered: Steered;
  /** The world's age when she was won over, ms. */
  readonly since: number;
  /** As in `Life`. */
  readonly life: Pick<Life, 'growth' | 'level' | 'xp' | 'points' | 'health' | 'stamina' | 'food' | 'water' | 'lived'>;
  readonly abilities: readonly string[];
}

const ID = /^o:[1-9]\d{0,11}$/, WORD = /^[a-z][a-z0-9-]{1,31}$/, PLAYER = /^p-[a-z0-9]{4,20}$/, NEST = /^n:\d{1,6}$/;
const MOST_ABILITIES = 32;
const share = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1);
const count = (v: unknown, least: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(least, v) : least);

/** Out of a save, or null: that is no creature. */
export function readRecruited(raw: unknown): Recruited | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, owner, species, name, home, steered, since, life, abilities } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || !ID.test(id) || typeof owner !== 'string' || !PLAYER.test(owner) || typeof species !== 'string' || !WORD.test(species)) return null;
  const l = (typeof life === 'object' && life !== null ? life : {}) as Record<string, unknown>, spent = (typeof l.points === 'object' && l.points !== null ? l.points : {}) as Record<string, unknown>;
  const points: Partial<Record<StatId, number>> = {};
  for (const stat of STAT_IDS) if (count(spent[stat], 0) > 0) points[stat] = Math.floor(count(spent[stat], 0));
  return {
    id, owner, species, name: typeof name === 'string' && name.trim() !== '' ? name.trim().slice(0, NAME_LONG) : species, home: typeof home === 'string' && NEST.test(home) ? home : null,
    // Whoever steered her isn't there when a world is opened.
    steered: steered === 'player' || !STEERED.includes(steered as Steered) ? 'itself' : (steered as Steered), since: count(since, 0),
    life: { growth: share(l.growth), level: Math.floor(count(l.level, 1)), xp: count(l.xp, 0), points, health: share(l.health), stamina: share(l.stamina), food: share(l.food), water: share(l.water), lived: count(l.lived, 0) },
    abilities: (Array.isArray(abilities) ? abilities : []).filter((a): a is string => typeof a === 'string' && WORD.test(a)).slice(0, MOST_ABILITIES),
  };
}

/** All of them in a save, each once. */
export function readAllRecruited(raw: unknown): Recruited[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((one) => {
    const her = readRecruited(one);
    if (her === null || seen.has(her.id)) return [];
    seen.add(her.id);
    return [her];
  });
}

/** May this player have one more? */
export const hasRoom = (all: readonly Recruited[], owner: string, most: number): boolean => all.filter((r) => r.owner === owner).length < most;
