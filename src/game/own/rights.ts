/**
 * MAY SHE DO THAT WITH THIS ANIMAL? One question for everything there is (`may`), and nobody anywhere else ever compares an owner: not the orders, the inventories, the food, the points, and one day not the saddle (`docs/CREATURES.md`). The host
 * asks it before it does anything. A phone may ask it to dim a button, and is told no more than what counts for its own player.
 *
 * WHOSE PHONE WALKS IT is another question: whoever it goes along with (`Tamer.walkerOf`), and that is its owner as long as nobody else has told it to.
 *
 * What is shared and lent is never changed in place: whoever changes it gets another record, or the very same one when nothing is different.
 *
 * Pure. The server runs this file.
 */
import { COLONY, isAllyId, isRight, isSomebody, isWhom, NO_TIES, OWNING, RIGHTS, TAKEN_BACK, TEAM, trimmed, type Asker, type Loan, type Owned, type Right, type Shares, type Ties, type Whom } from './contract';

/** Is it hers, or does she speak for the colony whose it is? */
export const isOwner = (who: Asker, { owner }: Owned, ties: Ties = NO_TIES): boolean => who.player === owner || ties.speaksFor(who, owner);

const isMeant = (whom: Whom, who: Asker, { owner, team }: Owned, ties: Ties): boolean =>
  whom === who.id || (whom === TEAM && team?.includes(who.id) === true) || (whom === COLONY && ties.isOfColony(who, owner)) || (isAllyId(whom) && ties.isOfAlly(who, owner, whom));
/** ms of the world. One that is over the moment it is reached is over. */
const isOn = ({ until }: Loan, worldMs: number): boolean => until === null || until === TAKEN_BACK || until > worldMs;

/** May she? `worldMs`: how old the world is, for what is only lent. */
export function may(who: Asker, what: Right, it: Owned, worldMs: number, ties: Ties = NO_TIES): boolean {
  if (isOwner(who, it, ties)) return true;
  const { shares } = it;
  // Whatever a save says: there are rights nobody can be given.
  if (shares === undefined || !OWNING.rights[what]) return false;
  return shares.may?.[what]?.some((whom) => isMeant(whom, who, it, ties)) === true || shares.lent?.some((loan) => loan.to === who.id && loan.what.includes(what) && isOn(loan, worldMs)) === true;
}

/** All she may do with it. */
export const rightsOf = (who: Asker, it: Owned, worldMs: number, ties: Ties = NO_TIES): readonly Right[] => RIGHTS.filter((what) => may(who, what, it, worldMs, ties));

// ---- What the owner changes ------------------------------------------------------------------------------

const allOf = ({ may: all = {}, lent = [] }: Shares = {}): { readonly all: Readonly<Record<string, readonly Whom[]>>; readonly lent: readonly Loan[] } => ({ all, lent });

/** From now on this right is for these, and for nobody else. No names: for the owner alone. One that can't be shared stays hers. */
export function shared(was: Shares | undefined, what: Right, whom: readonly Whom[]): Shares | undefined {
  if (!OWNING.rights[what]) return was;
  const { all, lent } = allOf(was), good = [...new Set(whom.filter(isWhom))];
  return trimmed({ ...all, [what]: good.slice(0, OWNING.most.whom) }, lent);
}

/** One more is lent, for so long. What she was lent of the same before is over with it. Null: there are too many already, or nothing of it can be lent. */
export function lends(was: Shares | undefined, { to, what, until }: Loan): Shares | null {
  const rights = [...new Set(what)].filter((w) => isRight(w) && OWNING.rights[w]), { all, lent } = allOf(was);
  const others = lent.flatMap((loan) => {
    const stays = loan.to === to ? loan.what.filter((w) => !rights.includes(w as Right)) : loan.what;
    return stays.length === 0 ? [] : stays.length === loan.what.length ? [loan] : [{ ...loan, what: stays }];
  });
  return !isSomebody(to) || rights.length === 0 || others.length >= OWNING.most.loans ? null : trimmed(all, [...others, { to, what: rights, until }]) ?? null;
}

/** Only those loans are left of which this is so. */
function keeps(was: Shares | undefined, stays: (loan: Loan) => boolean): Shares | undefined {
  const { all, lent } = allOf(was), left = lent.filter(stays);
  return left.length === lent.length ? was : trimmed(all, left);
}
/** Nothing is lent to her any more. */
export const recalled = (was: Shares | undefined, to: string): Shares | undefined => keeps(was, (loan) => loan.to !== to);
/** She has left, or (null) nobody is here: what was lent until then is over. */
export const afterLeaving = (was: Shares | undefined, who: string | null): Shares | undefined => keeps(was, ({ to, until }) => until !== null || (who !== null && to !== who));
/** Whatever was lent until now is over. */
export const byNow = (was: Shares | undefined, worldMs: number): Shares | undefined => keeps(was, (loan) => isOn(loan, worldMs));
