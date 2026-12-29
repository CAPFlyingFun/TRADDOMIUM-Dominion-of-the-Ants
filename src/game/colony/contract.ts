/**
 * HER NESTMATES: twelve ants who live in her nest and go about their own business (Joshua, 2026-12-26: "actual persistent
 * members of the colony, rather than temporary helpers"). What everybody who builds on them agrees on.
 *
 * WHO KEEPS WHAT. The HOST keeps who there is, how it is with each of them (`Life`), what she is at and where she was last: it
 * is in the save, and nobody can make a second dozen. The host doesn't know the ground, so one phone WALKS them, as it walks
 * its own ant: in a world of her own that is hers, and in a room the one the host has picked, until that one leaves. Whatever
 * they take, eat, bite or bring home goes through the host by the same asks as a player's, so nothing is there twice.
 *
 * A NAME NEVER CHANGES: `c:<nest>:<number>`, such as `c:n:0:7`. The number says what she is (`COLONY`), so it is the same for all.
 *
 * Pure. The server runs this file.
 */
import type { AntKindId } from '../ants/kinds';
import numbers from '../data/colony.json';
import type { Life } from '../life/life';
import type { WirePose } from '../net/pose';
import type { Told } from '../orders/contract';
import type { WorldSettings } from '../settings';
import type { Vec3 } from '../vec';

/** Who lives in a nest, by number from 1: eight workers and four soldiers, all of them grown. Some nests have others (`folkOf`). */
export const COLONY: readonly AntKindId[] = Object.freeze(['worker', 'worker', 'soldier', 'worker', 'worker', 'soldier', 'worker', 'worker', 'soldier', 'worker', 'worker', 'soldier']);

/** What one of them can set out for. `seed`, `sweet`, `dew` and `meat` are looked for, taken home and put where they belong; `tends`: she goes from room to room in the nest. */
export const WISHES = ['tends', 'explores', 'seed', 'sweet', 'dew', 'meat', 'guards', 'patrols', 'escorts', 'rests'] as const;
export type Wish = (typeof WISHES)[number];

/** Who lives in one nest and what they may set out for. */
export interface Folk {
  readonly kinds: readonly AntKindId[];
  readonly may: ReadonlySet<Wish>;
}
const DOZEN: Folk = Object.freeze({ kinds: COLONY, may: new Set(WISHES) });
/** The nests that have not the twelve but others, or whose ants may not do everything (`data/colony.json`, `nests`): the tutorial anthill has a few who never leave it. */
const OTHERS: ReadonlyMap<string, Folk> = new Map(Object.entries(numbers.nests).map(([nest, { kinds, may }]) => [nest, Object.freeze({ kinds: kinds as AntKindId[], may: new Set(may as Wish[]) })]));
export const folkOf = (nest: string): Folk => OTHERS.get(nest) ?? DOZEN;

/** Those of them who go about their business, by number: in a colony like any other as many workers and majors as the world has it (`colonyWorkers`, `colonyMajors`), the first of each. The rest are kept as they are. */
export function aboutIn(nest: string, { colonyWorkers, colonyMajors }: Pick<WorldSettings, 'colonyWorkers' | 'colonyMajors'>): readonly number[] {
  const { kinds } = folkOf(nest), left = OTHERS.has(nest) ? { worker: Infinity, soldier: Infinity, flyer: Infinity } : { worker: Math.round(colonyWorkers), soldier: Math.round(colonyMajors), flyer: 0 };
  return kinds.flatMap((kind, i) => ((left[kind] -= 1) >= 0 ? [i + 1] : []));
}

/**
 * What one of them is at. `tends`: she sees to the brood and the store, in the nest. `hauls`: something is in her jaws or her crop, on its way home. `fills`: she eats or drinks into her crop, to share.
 * `answers`: somebody has called and she is on her way. `fights`: she is at it. `returns`: on her way back to what she was doing. `wards`: she stands in the way of somebody who is after the one she goes
 * with, and he can't walk through her (`fight/inTheWay.ts`).
 */
export type Activity = 'tends' | 'explores' | 'seeks' | 'hauls' | 'fills' | 'stores' | 'rests' | 'patrols' | 'guards' | 'escorts' | 'answers' | 'fights' | 'returns' | 'wards';
export const ACTIVITIES: readonly Activity[] = Object.freeze(['tends', 'explores', 'seeks', 'hauls', 'fills', 'stores', 'rests', 'patrols', 'guards', 'escorts', 'answers', 'fights', 'returns', 'wards']);

export const mateName = (nest: string, n: number): string => `c:${nest}:${n}`;
const NAME = /^c:(n:\d{1,4}):(\d{1,2})$/;
/** Null: that is nobody's name. */
export function matePartsOf(name: unknown): { readonly nest: string; readonly n: number; readonly kind: AntKindId } | null {
  const m = typeof name === 'string' ? NAME.exec(name) : null, n = Number(m?.[2]), kind = m === null ? undefined : folkOf(m[1]).kinds[n - 1];
  return m === null || kind === undefined ? null : { nest: m[1], n, kind };
}
export const isMate = (name: unknown): boolean => matePartsOf(name) !== null;

/** How it is with one of them, as the host tells it to the phone that walks them. */
export interface MateState {
  readonly n: number;
  readonly life: Life;
  readonly doing: Activity;
  /** Where she was last. Left out: nobody has walked her yet. */
  readonly at?: WirePose;
  /** What a player has told her to do (`orders/`). Left out: nothing, she goes about her own day. */
  readonly told?: Told;
}

/** And what that phone says of her: where she is, and what she is at. */
export interface MateReport {
  readonly n: number;
  readonly doing: Activity;
  readonly pose: WirePose;
}

/** A call for help, by whoever made it: where, and what is there. */
export interface Call {
  readonly by: string;
  readonly at: Vec3;
  /** The name of the animal (`i:earthworm:…`), or '' when there is none yet: she calls before she goes near it. */
  readonly about: string;
}

/** What the screen can say about a call, in numbers. All 0 with `state` 'none': nobody could come. */
export interface CallNow {
  readonly state: 'quiet' | 'none' | 'coming' | 'there';
  readonly coming: number;
  readonly there: number;
  /** Seconds until the first of those who are on their way is there, as good as that can be told. */
  readonly seconds: number;
}
export const QUIET: CallNow = Object.freeze({ state: 'quiet', coming: 0, there: 0, seconds: 0 });

/** For the performance reports. */
export interface ColonyCost {
  readonly population: number;
  /** Those who are walked at all, those who are walked in full, step by step, and those who are drawn. */
  readonly awake: number;
  readonly close: number;
  readonly drawn: number;
  readonly answering: number;
  readonly doing: Readonly<Partial<Record<Activity, number>>>;
  /** ms of the last frame: thinking and finding the way, and walking and moving limbs. */
  readonly thinks: number;
  readonly moves: number;
}
