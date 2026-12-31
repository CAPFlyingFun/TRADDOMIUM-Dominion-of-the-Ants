/**
 * WHAT THE BIG BUTTON DOES, for there is one for everything that is right before her (Joshua, 2026-12-27), and what the small pill beside it says where
 * a second thing is really possible at once.
 *
 *   ON AN ANIMAL, or going about as one (`control/`), it is that one's bite, and the pill gets her off, or back into her own ant.
 *   CAUGHT IN A SPIDER'S WEB she struggles with it, and the pill is her bite, which goes through one thread after another. With something in her jaws that has to go first, and the pill drops it.
 *   LYING DOWN OR ASLEEP it gets her up. Lying there she can go on to sleep.
 *   WITH ONE SHE IS WINNING OVER before her (`tame/Tending.ts`) she feeds it or strokes it, and if it is one she could fight as well, the pill is her bite. As long as it wants to be left in peace that is dimmed, and gives way to food and to what lies about, but never to her attack.
 *   WITH AN ANIMAL before her it is her attack, whatever else lies about: no seed ever comes between her and that. Food stays on the pill, and while she hangs on to one, letting go.
 *   UP IN THE AIR it lands her.
 *   WITH SOMETHING IN HER JAWS it puts that down, in the food store it hands it in.
 *   COLLECT stands beside Carry and beside Drop: into her bag with it instead (`bag/`), where there is nothing better for the pill.
 *   ELSE food and water come first, for those are held, and what she could pick up or cut off comes second.
 *   WITH NOTHING THERE it is her attack.
 * What would come to nothing gives way to what wouldn't, and stands there only alone, dimmed: a tap on it then says why.
 *
 * What is in her second stomach isn't on it. That has a place of its own, in the hotbar and in the little menu. And Bite and Grip have theirs there, which
 * never do anything else.
 *
 * Pure.
 */
import type { Repose } from '../ants/repose';
import type { How } from '../control/ride';

/** `strike`: her main attack, whichever she chose for it. `bite`: that and nothing else. */
export type Verb = 'struggle' | 'feed' | 'stroke' | 'bite' | 'strike' | 'release' | 'land' | 'eat' | 'drink' | 'grab' | 'harvest' | 'drop' | 'collect' | 'deposit' | 'wake' | 'sleep' | 'attack' | 'dismount' | 'leave';

export interface Chance {
  readonly verb: Verb;
  /** It would come to nothing. */
  readonly dim: boolean;
  /** It would go into her second stomach. */
  readonly store: boolean;
}

export const WORDS: Readonly<Record<Verb, string>> = Object.freeze({ struggle: 'Struggle', feed: 'Feed', stroke: 'Stroke', bite: 'Bite', strike: 'Bite', release: 'Release', land: 'Land', eat: 'Eat', drink: 'Drink', grab: 'Carry', collect: 'Collect', harvest: 'Harvest', drop: 'Drop', deposit: 'Deposit', wake: 'Get up', sleep: 'Sleep', attack: 'Bite', dismount: 'Dismount', leave: 'Back to ant' });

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
  readonly flying: boolean;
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
  /** The player moves an animal: she sits on it, or goes about as it. `near`: something is before it that it could bite. */
  readonly steers?: { readonly how: How; readonly near: boolean } | null;
}

export interface Lead {
  readonly main: Chance;
  readonly other: Chance | null;
}

const plain = (verb: Verb, dim = false): Chance => ({ verb, dim, store: false });
const STRIKE = plain('strike'), SLEEP = plain('sleep'), RELEASE = plain('release'), STRUGGLE = plain('struggle'), BITE = plain('bite'), DROP = plain('drop'), COLLECT = plain('collect'), DISMOUNT = plain('dismount'), LEAVE = plain('leave');
export const NOTHING: Lead = Object.freeze({ main: STRIKE, other: null });

export function leadOf({ repose, caught, tends, foe, holds, flying, eat, eatDim, eatStore, grab, cuts, stores, collects = false, steers = null }: Before): Lead {
  if (steers !== null) return { main: plain('attack', !steers.near), other: steers.how === 'ride' ? DISMOUNT : LEAVE };
  if (caught) return { main: STRUGGLE, other: grab === 'full' ? DROP : BITE };
  if (repose !== 'up') return { main: plain('wake'), other: repose === 'rest' ? SLEEP : null };
  const food: Chance | null = eat === null ? null : { verb: eat, dim: eatDim, store: eatStore }, load = grab === 'none' ? null : grab === 'full' ? plain(stores ? 'deposit' : 'drop') : plain(cuts ? 'harvest' : 'grab', grab === 'heavy');
  const real = (grab === 'full' ? [load, food] : [food, load]).filter((c): c is Chance => c !== null && !c.dim);
  if (tends !== null && !holds && (foe || !tends.dim || real.length === 0)) return { main: plain(tends.verb, tends.dim), other: foe ? BITE : real[0] ?? null };
  if (foe || holds) return { main: STRIKE, other: holds ? RELEASE : grab === 'full' ? load : food !== null && !food.dim ? food : null };
  if (flying) return { main: plain('land'), other: real[0] ?? null };
  return { main: real[0] ?? food ?? load ?? STRIKE, other: real[1] ?? (collects && real.length === 1 && real[0] === load ? COLLECT : null) };
}

/** ms something to pick up has to have been there while she walks, or the button would flicker with every seed she passes. */
const STAYS = 140;
/** cm/s: slower than this she has come for it. */
const WALKS = 1;
const PICKS: readonly Verb[] = ['grab', 'harvest'];

/** The same, from frame to frame: as long as a finger or a key is on one of them, they stay what they are. */
export class Leading {
  now: Lead = NOTHING;
  private since = 0;

  /** `held`: one of them is being pressed. `at`: ms, by any clock. */
  step(before: Before, { held, speed, at }: { readonly held: boolean; readonly speed: number; readonly at: number }): Lead {
    if (held) return this.now;
    const next = leadOf(before);
    if (!PICKS.includes(next.main.verb) || next.main.verb === this.now.main.verb || speed < WALKS) {
      this.since = 0;
      return (this.now = next);
    }
    this.since ||= at;
    // Until then it is what it would be without that.
    if (at - this.since < STAYS) return (this.now = leadOf({ ...before, grab: 'none' }));
    this.since = 0;
    return (this.now = next);
  }
}
