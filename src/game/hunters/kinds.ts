/**
 * ALL THERE ARE TO MOVE, by name (`moves.ts`). One more is a plan, a body and its postures in a folder of its own, a line in `data/hunters.json`, one here and one in `Workshop.ts`, and where on it what is in `places.ts`.
 *
 * HOW BIG ONE IS. A plan has the measures of one real animal, and that one needn't be as long as the mean of its kind: the wolf spider's is of a grown female of 25 mm, and the mean one has 15. Everybody else speaks of so many times the mean
 * (`Moved.size`). So the mean one is so many times as big as its plan (`SCALES`), and only who draws it has to know (`Hunters.ts`).
 *
 * Pure.
 */
import { CREATURES } from '../wild/species';
import { BEETLE } from './beetle/pose';
import { CANE } from './cane/pose';
import { CELLAR } from './cellar/pose';
import type { BodyKey } from './contract';
import { GRASS } from './grass/pose';
import { JUMPING } from './jumping/pose';
import { MIMIC } from './mimic/pose';
import type { Kind } from './moves';
import { ORB } from './orb/pose';
import { WIDOW } from './widow/pose';
import { WOLF } from './wolf/pose';

export const KINDS: Readonly<Record<BodyKey, Kind>> = Object.freeze({ 'jumping-spider': JUMPING, 'stag-beetle': BEETLE, 'wolf-spider': WOLF, 'cane-spider': CANE, 'ant-mimic': MIMIC, 'black-widow': WIDOW, 'orb-weaver': ORB, 'cellar-spider': CELLAR, 'grass-spider': GRASS });

/** cm: how long the mean one is, by the table of species. */
export const longOf = (key: BodyKey): number => (CREATURES[key].lengthMm ?? 0) / 10;
const forAll = <T>(of: (key: BodyKey) => T): Readonly<Record<BodyKey, T>> => Object.freeze(Object.fromEntries((Object.keys(KINDS) as BodyKey[]).map((key) => [key, of(key)])) as Record<BodyKey, T>);
export const SCALES: Readonly<Record<BodyKey, number>> = forAll((key) => longOf(key) / KINDS[key].long);

/** The trunk of the mean one, without its legs, cm: how high over its feet the middle of that is while it stands, how high its back, and how far it goes from its middle. For whoever points at one or writes something over it. */
export interface Trunk {
  readonly middle: number;
  readonly back: number;
  readonly round: number;
}
/** Seen from anywhere it is about so much of its length from its middle to its edge. */
const ROUND = 0.42;
export const TRUNKS: Readonly<Record<BodyKey, Trunk>> = forAll((key) => {
  const { eggs } = KINDS[key], s = SCALES[key];
  return { middle: (s * eggs.reduce((sum, { at }) => sum + at[1], 0)) / eggs.length, back: s * Math.max(...eggs.map(({ at, r }) => at[1] + r[1])), round: ROUND * longOf(key) };
});

/** Where the eyes of the mean one are while it stands, cm over its feet and ahead of its middle: at the front of its head, a little over the middle of that. Nothing of its own is before them. */
export const EYES: Readonly<Record<BodyKey, { readonly up: number; readonly ahead: number }>> = forAll((key) => {
  const [{ at: [, y, z], r: [, b, c] }] = KINDS[key].eggs, s = SCALES[key];
  return { up: s * (y + 0.5 * b), ahead: s * (z + c) };
});
