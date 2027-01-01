/**
 * WHAT IS BEFORE HER, and which of it is on what. Her five big buttons never do anything else (Joshua and ChatGPT, 2026-12-31). Whatever has none of them, and can be done just now, comes up on THE PILL over her slots and goes again, and there is a second one
 * beside it where two things are really possible at once. So nothing that is there needs more than one tap.
 *
 *   ON AN ANIMAL, or going about as one (`control/`), the pill gets her off, or back into her own ant. With that ant right before one that can carry her it takes her up, and with her in its jaws it puts her down. The way back is beside it then.
 *   CAUGHT IN A SPIDER'S WEB she struggles with it. Bite goes through one thread after another, and what she has in her jaws Carry drops.
 *   LYING DOWN OR ASLEEP it gets her up. Lying there she can go on to sleep.
 *   WITH ONE SHE IS WINNING OVER before her (`tame/Tending.ts`) she feeds it or strokes it. As long as it wants to be left in peace that is dimmed, and gives way to food, but never where she could fight it as well: then her thumb would be on something else than a moment ago.
 *   ELSE food and water, which are held.
 *   COLLECT, into her bag with what lies there or is in her jaws (`bag/`), or, if that is what her Carry button is set to, Carry.
 * What would come to nothing stands there only alone, dimmed: a tap on it then says why.
 *
 * CARRY (`carryOf`) is one button for all that has to do with her jaws: it picks up, cuts off, puts down, and in the food store hands in. Set to Collect it puts things into her bag where that goes, and does all the rest as before.
 *
 * Of an animal the player goes about as it is what its jaws do with her own ant.
 *
 * What is in her second stomach isn't on any of it. That has a place of its own, in the hotbar or in the little menu.
 *
 * Pure.
 */
import type { Repose } from '../ants/repose';
import type { How } from '../control/ride';
import type { Hold } from '../control/Saddle';

export type Verb = 'struggle' | 'feed' | 'stroke' | 'eat' | 'drink' | 'grab' | 'harvest' | 'drop' | 'collect' | 'deposit' | 'wake' | 'sleep' | 'dismount' | 'leave' | 'lift' | 'lower';

export interface Chance {
  readonly verb: Verb;
  /** It would come to nothing. */
  readonly dim: boolean;
  /** It would go into her second stomach. */
  readonly store: boolean;
}

export const WORDS: Readonly<Record<Verb, string>> = Object.freeze({ struggle: 'Struggle', feed: 'Feed', stroke: 'Stroke', eat: 'Eat', drink: 'Drink', grab: 'Carry', collect: 'Collect', harvest: 'Harvest', drop: 'Drop', deposit: 'Deposit', wake: 'Get up', sleep: 'Sleep', dismount: 'Dismount', leave: 'Back to ant', lift: 'Pick up', lower: 'Put down' });

export interface Before {
  readonly repose: Repose;
  /** A web holds her fast. */
  readonly caught: boolean;
  /** What she could do for an animal before her that can be won over. */
  readonly tends: { readonly verb: 'feed' | 'stroke'; readonly dim: boolean } | null;
  /** An animal she could go for is before her, or she is in the middle of a fight. */
  readonly foe: boolean;
  /** She hangs on to it by her jaws. */
  readonly holds: boolean;
  readonly eat: 'eat' | 'drink' | null;
  readonly eatDim: boolean;
  readonly eatStore: boolean;
  readonly grab: 'none' | 'ready' | 'heavy' | 'full';
  /** What there is to grab has to be cut off first. */
  readonly cuts: boolean;
  /** It could go into her bag, whether it lies there or is in her jaws. */
  readonly collects?: boolean;
  /** She stands where what she carries belongs. */
  readonly stores: boolean;
  /** The player moves an animal: she sits on it, or goes about as it. `near`: something is before it that it could bite. `takes`: how it stands between its jaws and her own ant. */
  readonly steers?: { readonly how: How; readonly near: boolean; readonly takes?: Hold } | null;
}

/** What is on the pill, and on the second one. Null: there is none. */
export interface Lead {
  readonly main: Chance | null;
  readonly other: Chance | null;
}

const plain = (verb: Verb, dim = false): Chance => ({ verb, dim, store: false });
const GRAB = plain('grab'), HARVEST = plain('harvest'), HEAVY = plain('grab', true), DROP = plain('drop'), DEPOSIT = plain('deposit'), COLLECT = plain('collect'), CUT = plain('harvest', true);
export const NOTHING: Lead = Object.freeze({ main: null, other: null });
const LIFT = plain('lift'), FAR = plain('lift', true), LOWER = plain('lower');
const ALONE = { struggle: { main: plain('struggle'), other: null }, dismount: { main: plain('dismount'), other: null }, leave: { main: plain('leave'), other: null }, wake: { main: plain('wake'), other: null }, lying: { main: plain('wake'), other: plain('sleep') }, near: { main: plain('lift'), other: plain('leave') }, has: { main: plain('lower'), other: plain('leave') } } as const satisfies Record<string, Lead>;

/** What her Carry button does just now. `collect`: that is what she has set it to. Dimmed where there is nothing, or nothing she could lift. */
export function carryOf({ grab, cuts, stores, collects = false, repose, steers = null }: Before, collect: boolean): Chance {
  if (steers !== null) return steers.takes === 'has' ? LOWER : steers.takes === 'near' ? LIFT : FAR;
  if (grab === 'full' && stores) return DEPOSIT;
  if (collect && collects && repose === 'up') return COLLECT;
  if (grab === 'full') return DROP;
  return grab === 'ready' ? (cuts ? HARVEST : GRAB) : cuts && grab === 'heavy' ? CUT : HEAVY;
}

export function leadOf(before: Before, collect = false): Lead {
  const { repose, caught, tends, foe, holds, eat, eatDim, eatStore, grab, cuts, collects = false, steers = null } = before;
  if (steers !== null) return ALONE[steers.how === 'ride' ? 'dismount' : steers.takes === 'near' || steers.takes === 'has' ? steers.takes : 'leave'];
  if (caught) return ALONE.struggle;
  if (repose !== 'up') return repose === 'rest' ? ALONE.lying : ALONE.wake;
  const food: Chance | null = eat === null ? null : { verb: eat, dim: eatDim, store: eatStore }, real = food !== null && !food.dim ? food : null, fights = foe || holds;
  // Whatever Carry isn't set to. With an animal before her nothing that lies about comes up by itself.
  const bag = !collects || fights ? null : !collect ? COLLECT : grab === 'full' ? DROP : cuts ? HARVEST : GRAB;
  const all = tends !== null && !holds && (foe || !tends.dim || (real ?? bag) === null) ? [plain(tends.verb, tends.dim), real ?? bag] : [real, bag];
  const [main = null, other = null] = all.filter((c) => c !== null);
  return main === null && !fights && food !== null && grab !== 'ready' ? { main: food, other: null } : { main, other };
}

/** ms something she could put into her bag has to have been there while she walks, or the pill would flicker with every seed she passes. */
const STAYS = 140;
/** cm/s: slower than this she has come for it. */
const WALKS = 1;
const LIES: readonly (Verb | undefined)[] = ['collect', 'grab', 'harvest'];

/** The same, from frame to frame: as long as a finger or a key is on one of them, they stay what they are. */
export class Leading {
  now: Lead = NOTHING;
  private since = 0;

  /** `held`: one of them is being pressed. `at`: ms, by any clock. `collect`: that is what Carry is set to. */
  step(before: Before, { held, speed, at, collect = false }: { readonly held: boolean; readonly speed: number; readonly at: number; readonly collect?: boolean }): Lead {
    if (held) return this.now;
    const next = leadOf(before, collect), comes = [next.main?.verb, next.other?.verb].find((verb) => LIES.includes(verb));
    if (comes === undefined || comes === this.now.main?.verb || comes === this.now.other?.verb || speed < WALKS) {
      this.since = 0;
      return (this.now = next);
    }
    this.since ||= at;
    // Until then it is what it would be without that.
    if (at - this.since < STAYS) return (this.now = leadOf({ ...before, collects: false }, collect));
    this.since = 0;
    return (this.now = next);
  }
}
