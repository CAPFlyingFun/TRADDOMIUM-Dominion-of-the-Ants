/**
 * EVERYTHING IN THE WORLD HAS ONE NAME, the same on every phone and in every save. What a name stands for can be
 * worked out from the name and the world's seed, so nothing is spoken of until something about it has changed.
 *
 *   1.2999.-1066.17      a pebble, a twig, a seed (`ground/thingName.ts`)
 *   i:aphid:12.-7.3      a wild insect: its kind, the cell it hatched in and which one there
 *   n:0                  a nest (`nest/catalog.ts`), or the tutorial anthill, n:1 (`school/contract.ts`)
 *   r:3                  a resting burrow. Only the name is settled so far (`school/contract.ts`)
 *   b:kealia.0           a place to travel to and from (`travel/contract.ts`)
 *   f:41                 food that came to be in play: the 41st of this world
 *   s:flower:12.-7.31    where food or water comes up again: a plant, or a drop of dew, by its place (`forage/foods.ts`)
 *   m:12                 a piece cut off a dead animal: the 12th of this world (`harvest/contract.ts`)
 *   h:7                  an ant raised in a nest
 *   o:3                  an animal somebody has won over: the 3rd of this world (`tame/contract.ts`)
 *   c:n:0:7              one of the twelve who live in a nest: the 7th of the first home (`colony/contract.ts`)
 *   g:a3:2               one of the guardians who go with a young player: the 2nd who ever went with a3 (`guard/contract.ts`)
 *   a3                   a player
 *   k:3                  a colony that players have founded. Only the name is settled so far (`own/contract.ts`)
 *
 * Pure. The server runs this file.
 */
import { addressOf } from '../ground/thingName';
import { isPiece } from '../harvest/contract';
import { isBurrow } from '../school/contract';
import { isOwnName } from '../tame/contract';

export type NameSort = 'thing' | 'insect' | 'nest' | 'burrow' | 'beacon' | 'food' | 'source' | 'piece' | 'ally' | 'own' | 'mate' | 'guard' | 'player';

const SORTS: readonly (readonly [NameSort, RegExp])[] = [
  ['insect', /^i:[a-z-]{2,24}:-?\d{1,6}\.-?\d{1,6}\.\d{1,4}$/],
  ['nest', /^n:\d{1,6}$/],
  ['beacon', /^b:[a-z-]{2,24}\.\d$/],
  ['food', /^f:\d{1,9}$/],
  ['source', /^s:[a-z]{2,12}:-?\d{1,6}\.-?\d{1,6}\.\d{1,5}$/],
  ['ally', /^h:\d{1,9}$/],
  ['mate', /^c:n:\d{1,4}:\d{1,2}$/],
  ['guard', /^g:a\d{1,9}:\d{1,5}$/],
  ['player', /^a\d{1,9}$/],
];

/** What sort of thing is called that, or null when nothing can be. */
export function sortOf(name: unknown): NameSort | null {
  if (typeof name !== 'string') return null;
  if (isBurrow(name)) return 'burrow';
  if (isOwnName(name)) return 'own';
  return SORTS.find(([, is]) => is.test(name))?.[0] ?? (isPiece(name) ? 'piece' : addressOf(name) === null ? null : 'thing');
}

export const insectName = (species: string, cx: number, cz: number, i: number): string => `i:${species}:${cx}.${cz}.${i}`;
export const nestName = (n: number): string => `n:${n}`;
export const beaconName = (region: string, i: number): string => `b:${region}.${i}`;
export const foodName = (n: number): string => `f:${n}`;
export const allyName = (n: number): string => `h:${n}`;

export const sourceName = (of: string, x: number, z: number, i = 0): string => `s:${of}:${x}.${z}.${i}`;

/** The kind of a wild insect and the square it hatched in, or null when it is no insect's name. */
export function insectParts(name: string): { readonly species: string; readonly cx: number; readonly cz: number; readonly n: number } | null {
  if (sortOf(name) !== 'insect') return null;
  const [, species, place] = name.split(':'), [cx, cz, n] = place.split('.').map(Number);
  return { species, cx, cz, n };
}

/** What such a one is called among the insects on this phone (`insects/`), or null: that is no name of an insect. */
export function insectIdOf(name: string): string | null {
  const p = insectParts(name);
  return p === null ? null : `${p.species}:${p.cx},${p.cz}:${p.n}`;
}

/** One of those who ever sat in a seat (`wild/`), for whatever is remembered of that one and not of whoever comes after it. Nobody goes by such a name, and no phone ever says one: it is only compared. */
export const oneOf = (name: string, generation: number): string => `${name}~${generation}`;

/** What a source's name says, or null when it is no source's. */
export function sourceParts(name: string): { readonly of: string; readonly x: number; readonly z: number; readonly i: number } | null {
  if (sortOf(name) !== 'source') return null;
  const [, of, place] = name.split(':'), [x, z, i] = place.split('.').map(Number);
  return { of, x, z, i };
}

/** A number for a name, for whatever goes by chance and has to come out alike on every phone. IT STANDS FOR GOOD. */
export function seedOf(name: string): number {
  let h = 0x811c_9dc5;
  for (let i = 0; i < name.length; i += 1) h = Math.imul(h ^ name.charCodeAt(i), 0x0100_0193);
  return h | 0;
}
