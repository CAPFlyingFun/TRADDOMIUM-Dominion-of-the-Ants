/**
 * WHAT THE PILL SAYS: the one thing she would do with what is before her, and beside it, smaller, another only where two are really possible at once.
 *
 *   LYING DOWN OR ASLEEP she gets up. Lying there she can go on to sleep.
 *   WITH SOMETHING IN HER JAWS she puts it down, in the food store she hands it in. Food or water before her comes second.
 *   ELSE food and water come first, for those are held, and what she could pick up or cut off comes second.
 * What would come to nothing gives way to what wouldn't, and stands there only alone, dimmed: a tap on it then says why.
 *
 * What is in her second stomach isn't on it. That has a place of its own, in the hotbar and in the little menu.
 *
 * Pure.
 */
import type { Repose } from '../ants/repose';
import type { ActionId } from '../keys/contract';

export type Verb = 'eat' | 'drink' | 'grab' | 'harvest' | 'drop' | 'deposit' | 'wake' | 'sleep';

export interface Chance {
  readonly verb: Verb;
  /** It would come to nothing. */
  readonly dim: boolean;
  /** It would go into her second stomach. */
  readonly store: boolean;
}

/** What each of them is pressed as (`Controls.press`), and the key that does the same, if one does. */
export const PRESSES: Readonly<Record<Verb, 'act' | 'other' | 'wake' | 'rest'>> = Object.freeze({ eat: 'act', drink: 'act', grab: 'other', harvest: 'other', drop: 'other', deposit: 'other', wake: 'wake', sleep: 'rest' });
export const KEYS: Readonly<Record<Verb, ActionId | null>> = Object.freeze({ eat: 'act', drink: 'act', grab: 'other', harvest: 'other', drop: 'other', deposit: 'other', wake: null, sleep: 'rest' });
export const WORDS: Readonly<Record<Verb, string>> = Object.freeze({ eat: 'Eat', drink: 'Drink', grab: 'Grab', harvest: 'Harvest', drop: 'Drop', deposit: 'Deposit', wake: 'Get up', sleep: 'Sleep' });

export interface Before {
  readonly repose: Repose;
  readonly eat: 'eat' | 'drink' | null;
  readonly eatDim: boolean;
  readonly eatStore: boolean;
  readonly grab: 'none' | 'ready' | 'heavy' | 'full';
  /** What there is to grab has to be cut off first. */
  readonly cuts: boolean;
  /** She stands where what she carries belongs. */
  readonly stores: boolean;
}

const NONE: readonly Chance[] = Object.freeze([]);
const plain = (verb: Verb, dim = false): Chance => ({ verb, dim, store: false });

/** None, one or two. */
export function chancesOf({ repose, eat, eatDim, eatStore, grab, cuts, stores }: Before): readonly Chance[] {
  if (repose !== 'up') return repose === 'rest' ? [plain('wake'), plain('sleep')] : [plain('wake')];
  const food = eat === null ? NONE : [{ verb: eat, dim: eatDim, store: eatStore }], load = grab === 'none' ? NONE : [grab === 'full' ? plain(stores ? 'deposit' : 'drop') : plain(cuts ? 'harvest' : 'grab', grab === 'heavy')];
  const all = grab === 'full' ? [...load, ...food] : [...food, ...load], real = all.filter((c) => !c.dim);
  return real.length > 0 ? real : all.slice(0, 1);
}
