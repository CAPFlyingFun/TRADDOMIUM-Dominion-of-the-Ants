/**
 * WHAT IS SAID ABOUT SHARED ANIMALS between a phone and its host (`docs/CREATURES.md`).
 *
 *   phone → host   `shares`   this right of this animal is for these from now on
 *                  `asks`     may I do that with it?
 *                  `answers`  yes, for so long and only this of it, or no
 *                  `recalls`  what was lent to this player is over. The owner says so, or that player gives it back
 *   host → owner   `asked`    all the questions that wait for her
 *   host → others  `lent`     an animal of somebody else's with which she may do something, or which goes along with her: what its page needs, and what she may. Never who else may
 *
 * Nothing but the ids everybody may know is in any of it.
 *
 * Pure. The server runs this file.
 */
import { readRecruited, type Recruited } from '../life/recruited';
import { isOwnName } from '../tame/contract';
import { isRight, isSomebody, isWhom, OWNING, TAKEN_BACK, type Right, type Spell, type Until, type Whom } from './contract';

export type OwnAsk =
  | { readonly ask: 'shares'; readonly who: string; readonly what: Right; readonly whom: readonly Whom[] }
  | { readonly ask: 'asks'; readonly who: string; readonly what: readonly Right[] }
  | { readonly ask: 'answers'; readonly who: string; readonly no: number; readonly yes: boolean; readonly minutes?: Spell; readonly what?: readonly Right[] }
  | { readonly ask: 'recalls'; readonly who: string; readonly from: string };

const isSpell = (v: unknown): v is Spell => v === null || v === TAKEN_BACK || (typeof v === 'number' && Number.isFinite(v) && v > 0);
const rightsIn = (v: unknown): readonly Right[] => (Array.isArray(v) ? [...new Set(v.filter(isRight))] : []);

/** Off the wire, or null: it makes no sense. */
export function readOwnAsk(raw: Record<string, unknown>): OwnAsk | null {
  const { ask, who, what, whom, minutes, no, yes, from } = raw;
  if (!isOwnName(who)) return null;
  switch (ask) {
    case 'shares': return isRight(what) && Array.isArray(whom) && whom.every(isWhom) ? { ask, who, what, whom: whom.slice(0, OWNING.most.whom) } : null;
    case 'asks': {
      const all = rightsIn(what);
      return all.length > 0 ? { ask, who, what: all } : null;
    }
    case 'answers': return typeof no === 'number' && Number.isSafeInteger(no) && typeof yes === 'boolean' && (minutes === undefined || isSpell(minutes)) ? { ask, who, no, yes, ...(minutes === undefined ? {} : { minutes }), ...(what === undefined ? {} : { what: rightsIn(what) }) } : null;
    case 'recalls': return isSomebody(from) ? { ask, who, from } : null;
    default: return null;
  }
}

/** Whose it is nobody else is told by that player's own id. */
export const SOMEBODYS = 'p-somebody';

/** An animal of somebody else's, for whoever may do something with it. */
export interface Lent {
  /** As its owner's phone knows it, without who else may do what. */
  readonly it: Recruited;
  /** Whose it is, by the id everybody may know. */
  readonly by: string;
  readonly may: readonly Right[];
  /** Of what is only lent. Left out: nothing is. */
  readonly until?: Until;
  /** It goes along with her, and her phone walks it. */
  readonly leads?: true;
}

export function readLent(raw: unknown): Lent | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { it, by, may, until, leads } = raw as Record<string, unknown>, one = readRecruited(it);
  if (one === null || !isSomebody(by) || !Array.isArray(may)) return null;
  return { it: one, by, may: may.filter(isRight), ...(until === null || until === TAKEN_BACK || (typeof until === 'number' && until >= 0) ? { until } : {}), ...(leads === true ? { leads } : {}) };
}

/** A question that waits for the owner. */
export interface Asked {
  readonly no: number;
  /** Who asks, and about which of hers. */
  readonly by: string;
  readonly it: string;
  readonly what: readonly Right[];
  /** When the world is so old, ms, nobody waits for an answer any more. */
  readonly until: number;
}

export function readAsked(raw: unknown): Asked | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { no, by, it, what, until } = raw as Record<string, unknown>;
  return typeof no === 'number' && isSomebody(by) && isOwnName(it) && Array.isArray(what) && typeof until === 'number' ? { no, by, it, what: what.filter(isRight), until } : null;
}
