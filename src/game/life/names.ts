/**
 * EVERYTHING IN THE WORLD HAS ONE NAME, the same on every phone and in every save. What a name stands for can be
 * worked out from the name and the world's seed, so nothing is spoken of until something about it has changed.
 *
 *   1.2999.-1066.17      a pebble, a twig, a seed (`ground/thingName.ts`)
 *   i:aphid:12.-7.3      a wild insect: its kind, the cell it hatched in and which one there
 *   n:0                  a nest
 *   f:41                 food that came to be in play: the 41st of this world
 *   h:7                  an ant raised in a nest, or an insect that was won over
 *   a3                   a player
 *
 * Pure. The server runs this file.
 */
import { addressOf } from '../ground/thingName';

export type NameSort = 'thing' | 'insect' | 'nest' | 'food' | 'ally' | 'player';

const SORTS: readonly (readonly [NameSort, RegExp])[] = [
  ['insect', /^i:[a-z-]{2,24}:-?\d{1,6}\.-?\d{1,6}\.\d{1,4}$/],
  ['nest', /^n:\d{1,6}$/],
  ['food', /^f:\d{1,9}$/],
  ['ally', /^h:\d{1,9}$/],
  ['player', /^a\d{1,9}$/],
];

/** What sort of thing is called that, or null when nothing can be. */
export function sortOf(name: unknown): NameSort | null {
  if (typeof name !== 'string') return null;
  return SORTS.find(([, is]) => is.test(name))?.[0] ?? (addressOf(name) === null ? null : 'thing');
}

export const insectName = (species: string, cx: number, cz: number, i: number): string => `i:${species}:${cx}.${cz}.${i}`;
export const nestName = (n: number): string => `n:${n}`;
export const foodName = (n: number): string => `f:${n}`;
export const allyName = (n: number): string => `h:${n}`;
