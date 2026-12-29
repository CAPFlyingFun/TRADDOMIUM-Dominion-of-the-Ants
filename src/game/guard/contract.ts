/**
 * HER GUARDIANS: grown ants of her nest who go with her for a while (Joshua, 2026-12-26: "temporary AI escorts for young players
 * graduating from the tutorial anthill"), two workers and a soldier as a rule, from when she is a Juvenile until she is
 * Sub-Adult. They are no pets and not hers: they belong to the nest and go back to it.
 *
 * WHO KEEPS WHAT. The HOST keeps who goes with whom, how it is with each of them (`Life`), whom they may defend her against
 * (`rules.ts`) and where each was last: it is saved with the character, in her world, and nobody gets a second set. HER OWN PHONE walks them
 * (`Guards.ts`), as it walks her: they are always near her, and it knows the ground there. Everybody else's phone draws them.
 *
 * A NAME NEVER CHANGES AND IS NEVER GIVEN TWICE: `g:<player>:<number>`, such as `g:a3:2`, the second who ever went with player a3. One
 * who comes in place of one who was lost has a number of her own.
 *
 * FOR LATER COMPANIONS: how they follow (`follow.ts`) knows nothing of guardians. It takes anybody to follow, and anybody who does.
 *
 * Pure. The server runs this file.
 */
import type { AntKindId } from '../ants/kinds';
import type { Activity } from '../colony/contract';
import numbers from '../data/guards.json';
import { STAGES, startOf, type StageId } from '../life/growth';
import type { Life } from '../life/life';
import type { WirePose } from '../net/pose';
import type { Told } from '../orders/contract';
import type { WorldSettings } from '../settings';

export const GUARD_NUMBERS = numbers;

/** How many there may be at the most, whatever the world's settings say (`guardWorkers` and `guardMajors`). */
export const MOST_GUARDS = 7;

const NAME = /^g:(a\d{1,9}):([1-9]\d{0,4})$/;
export const guardName = (owner: string, n: number): string => `g:${owner}:${n}`;
/** Null: that is nobody's name. */
export function guardPartsOf(name: unknown): { readonly owner: string; readonly n: number } | null {
  const m = typeof name === 'string' ? NAME.exec(name) : null;
  return m === null ? null : { owner: m[1], n: Number(m[2]) };
}
export const isGuard = (name: unknown): boolean => guardPartsOf(name) !== null;

/** What she is called on the screen. No two who go with the same player at the same time are called alike. */
export const calledBy = (owner: string, n: number): string => numbers.names[(Number(owner.slice(1)) * 7 + n * 5) % numbers.names.length];

/** Who goes with her, by the world's settings. */
export const wantedBy = ({ guardWorkers, guardMajors }: Pick<WorldSettings, 'guardWorkers' | 'guardMajors'>): readonly AntKindId[] =>
  [...Array<AntKindId>(Math.round(guardWorkers)).fill('worker'), ...Array<AntKindId>(Math.round(guardMajors)).fill('soldier')].slice(0, MOST_GUARDS);

/** From when on, and until when, by how grown she is, 0..1. */
export const FROM = startOf(numbers.from as StageId);
export const untilBy = ({ guardUntil }: Pick<WorldSettings, 'guardUntil'>): number => STAGES[Math.min(STAGES.length - 1, Math.max(1, Math.round(guardUntil)))].from;

/** `beside`: she has been with her all along, and is somewhere round her as the world opens or as she comes from a journey. `home`: she sets out from the nest. */
export type Comes = 'beside' | 'home';

/** How it is with one of them, as the host tells it to her player's phone, and as it is written down. */
export interface GuardState {
  readonly n: number;
  readonly ant: AntKindId;
  readonly life: Life;
  readonly doing: Activity;
  /** Where she was last. Left out: her player's phone finds a place for her, by `comes`. */
  readonly at?: WirePose;
  readonly comes?: Comes;
  /** She is to go home, as soon as it is safe. */
  readonly leaves?: true;
  /** Whom she may go for, by name (`rules.ts`): players and whoever goes with them. */
  readonly foes?: readonly string[];
  /** Whom she keeps off her player: she stands in their way, and that is all. Some of them have stopped long enough ago that she may no longer go for them. */
  readonly wards?: readonly string[];
  /** What her player has told her (`orders/`). Left out: nothing yet, and she goes along as she always has. */
  readonly told?: Told;
}

/** And what that phone says of her. `stamina` is the body's (`ants/stamina.ts`), 0..1. */
export interface GuardReport {
  readonly n: number;
  readonly doing: Activity;
  readonly stamina: number;
  readonly pose: WirePose;
}

/** One of somebody else's, for drawing her. */
export interface GuardSeen extends GuardReport {
  readonly ant: AntKindId;
}

/** For the performance reports. */
export interface GuardCost {
  /** This player's own, those of the others that are there, and how many of all of them are drawn. */
  readonly mine: number;
  readonly others: number;
  readonly drawn: number;
  /** Of her own: those who take every step, and those who fight. */
  readonly close: number;
  readonly fighting: number;
  readonly doing: Readonly<Partial<Record<Activity, number>>>;
  /** ms of the last frame: thinking and finding the way, and walking and moving limbs, everybody's. */
  readonly thinks: number;
  readonly moves: number;
}
