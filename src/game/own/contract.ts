/**
 * WHOSE AN ANIMAL IS, AND WHAT OTHERS MAY DO WITH IT (Joshua, 2026-12-31: "Keep future colony ownership, shared creature permissions, cooperative claiming and temporary access requests in mind"): what is written down of it, beside the animal
 * (`life/recruited.ts`). The plan is `docs/CREATURES.md`, and the question itself is `may` in `rights.ts`.
 *
 *   ONE OWNER       a player's own id. One day it may be a colony's
 *   RIGHTS          each apart from the others. The owner has all of them, and gives the most of them to others if she likes
 *   WHOM            certain players, by the id everybody may know. The taming team: those who helped to win it over. Her colony. Or a colony that is allied with hers and that she has named for this animal: to be an ally alone gives nobody anything
 *   LOANS           a right for a while: until then, until that player leaves, or until the owner takes it back
 *
 * NOTHING IS WRITTEN as long as nobody but the owner may do anything, so every animal from before this is as it was. A right or a word for somebody that only a newer version of the game knows is kept, and means nobody.
 *
 * NOBODY'S OWN ID IS IN IT: the owner's phone is told all of this, and whoever knows somebody's own id could take her seat (`net/protocol.ts`).
 *
 * Pure. The server runs this file.
 */
import data from '../data/own.json';
import { plain } from '../told';

export const RIGHTS = ['command', 'feed', 'heal', 'deposit', 'withdraw', 'ride', 'steer', 'train', 'name', 'free', 'share'] as const;
export type Right = (typeof RIGHTS)[number];

/** What somebody can do towards winning one over that sleeps: put it to sleep, feed it, keep it asleep, and keep others off it. */
export const DEEDS = ['torpor', 'food', 'calm', 'guard'] as const;
export type Deed = (typeof DEEDS)[number];

interface Numbers {
  /** Can its owner share it? */
  readonly rights: Readonly<Record<Right, boolean>>;
  readonly most: { readonly whom: number; readonly loans: number; readonly team: number };
  readonly begins: { readonly nestIsColony: boolean };
  readonly borrows: Readonly<Partial<Record<Right, boolean>>>;
  readonly asks: { readonly lengths: readonly number[]; readonly waits: number; readonly again: number; readonly byOne: number; readonly toOne: number };
  readonly claims: { readonly near: number };
  readonly helps: Readonly<Record<Deed, number>> & { readonly least: number; readonly xp: number; readonly plain: number; readonly beside: number; readonly for: number };
}
/** All of it is told in `data/own.json`, a line to each number. */
export const OWNING = plain(data) as Numbers;
/** What somebody asks for who wants to borrow one. */
export const BORROWS: readonly Right[] = RIGHTS.filter((what) => OWNING.borrows[what] === true && OWNING.rights[what]);

/** Those who helped to win it over (`Owned.team`) · those of the owner's colony. */
export const TEAM = 'team', COLONY = 'colony';
/** One of those two, a player, `a7`, or a colony that is allied with the owner's, `k:3`. */
export type Whom = string;
/** Of a loan, instead of a time: until the owner takes it back. */
export const TAKEN_BACK = 'back';
/** ms of the world. Null: until that player leaves. */
export type Until = number | null | typeof TAKEN_BACK;
/** As the owner says it: minutes, or one of the other two. */
export type Spell = number | null | typeof TAKEN_BACK;

export interface Loan {
  /** `a7` */
  readonly to: string;
  readonly what: readonly string[];
  readonly until: Until;
}

export interface Shares {
  /** For whom each right is, besides the owner. Left out: for nobody. */
  readonly may?: Readonly<Record<string, readonly Whom[]>>;
  readonly lent?: readonly Loan[];
}

/** An animal, as far as it matters here. */
export interface Owned {
  readonly owner: string;
  /** Left out: only its owner may do anything with it. */
  readonly shares?: Shares;
  /** Those who helped to win it over, by the ids everybody may know. That alone gives them nothing: only what its owner shares with the team. */
  readonly team?: readonly string[];
}

/** Somebody who wants to do something. */
export interface Asker {
  /** The id everybody may know, `a7`, and her own, which never changes. */
  readonly id: string;
  readonly player: string;
}

/** Who belongs with whom. There are no colonies and no allies yet (`NO_TIES`). */
export interface Ties {
  /** Does she speak for the colony that owns it? A player speaks for herself, and nobody asks. */
  readonly speaksFor: (who: Asker, owner: string) => boolean;
  readonly isOfColony: (who: Asker, owner: string) => boolean;
  /** Is she of that colony, `k:3`, and is that one allied with the owner's just now? */
  readonly isOfAlly: (who: Asker, owner: string, colony: string) => boolean;
}
const nobody = (): boolean => false;
export const NO_TIES: Ties = Object.freeze({ speaksFor: nobody, isOfColony: nobody, isOfAlly: nobody });

/** `WORD`: a right or a word for somebody, of this version or a newer one, and never a player's own id. */
const OWNER = /^(p-[a-z0-9]{4,20}|k:\d{1,9})$/, SOMEBODY = /^a\d{1,9}$/, ALLY = /^k:\d{1,9}$/, WORD = /^(?!p-)[a-z][a-z0-9:-]{0,31}$/;
/** So many rights there may be one day. */
const MOST_RIGHTS = 32;

/** Whose an animal can be: a player's (`p-…`), or a colony's (`k:3`). Nobody founds one yet, but what belongs to one isn't lost by a game that doesn't know them. */
export const isOwnerId = (v: unknown): v is string => typeof v === 'string' && OWNER.test(v);
export const isSomebody = (v: unknown): v is string => typeof v === 'string' && SOMEBODY.test(v);
export const isWhom = (v: unknown): v is Whom => isSomebody(v) || v === TEAM || v === COLONY || (typeof v === 'string' && ALLY.test(v));
export const isAllyId = (v: Whom): boolean => ALLY.test(v);
export const isRight = (v: unknown): v is Right => (RIGHTS as readonly unknown[]).includes(v);
const isWord = (v: unknown): v is string => typeof v === 'string' && WORD.test(v);

const rowOf = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const wordsIn = (v: unknown, most: number): string[] => [...new Set((Array.isArray(v) ? v : []).filter(isWord))].slice(0, most);

/** Without what is empty. Undefined: nothing is left. */
export function trimmed(may: Readonly<Record<string, readonly Whom[]>>, lent: readonly Loan[]): Shares | undefined {
  const some = Object.entries(may).filter(([, whom]) => whom.length > 0);
  return some.length === 0 && lent.length === 0 ? undefined : { ...(some.length === 0 ? {} : { may: Object.fromEntries(some) }), ...(lent.length === 0 ? {} : { lent }) };
}

/** Out of a save or off the wire. Undefined: nobody but the owner may do anything. Whatever makes no sense gives nobody a right. */
export function readShares(raw: unknown): Shares | undefined {
  const { may, lent } = rowOf(raw), { whom, loans } = OWNING.most;
  return trimmed(
    Object.fromEntries(Object.entries(rowOf(may)).filter(([what]) => isWord(what)).slice(0, MOST_RIGHTS).map(([what, all]) => [what, wordsIn(all, whom)])),
    (Array.isArray(lent) ? lent : []).slice(0, loans).flatMap((one): Loan[] => {
      const { to, what, until } = rowOf(one), rights = wordsIn(what, MOST_RIGHTS);
      return isSomebody(to) && rights.length > 0 && (until === null || until === TAKEN_BACK || (typeof until === 'number' && Number.isFinite(until) && until >= 0)) ? [{ to, what: rights, until }] : [];
    }),
  );
}
/** Those who helped, out of a save or off the wire. */
export const readTeam = (raw: unknown): readonly string[] => [...new Set((Array.isArray(raw) ? raw : []).filter(isSomebody))].slice(0, OWNING.most.team);
