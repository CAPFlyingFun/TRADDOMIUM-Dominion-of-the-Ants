/**
 * HOW THE LEVELS ARE SPREAD, and how high they go at a place.
 *
 * BY LOT. Everybody is born with one number from 0 to 1, its rank among all there are (`being.ts`), and that rank is turned into a level: the way from the lowest to the highest is cut into equal parts, and each part has so many of them
 * against the others (`spreads` in `data/creatures.json`). `balanced` cuts it in six, and each part has half as many as the one below it, so of 63 there are 32 from 1 to 25 and a single one over 125. `equal` is one part, and in `high`
 * it is the low ones that are rare. Within a part all levels are alike. The numbers can be any, and any many. That a rank stays what it is means that the strongest worm of the island is the strongest with any setting.
 *
 * BY PLACE. The first steps of a new ant are to be as easy as they ever were, and any nest may be somebody's first (`nest/catalog.ts`). So within `calm` metres of a nest nobody is over the level the world says (`wildHome`), and from there the highest
 * goes up evenly until, `wild` metres from the nearest nest, it is the world's own. With the numbers as they are that is one level for each metre: whoever wants a strong one walks out for it, and sees on the way that they get stronger.
 * It goes by the middle of the square an animal is from and not by where it has got to, so a level is a level for good.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import creatures from '../data/creatures.json';
import { nestAround } from '../nest/catalog';
import type { LevelSettings } from './contract';

export const SPREADS = creatures.spreads as readonly { readonly id: string; readonly of: readonly number[] }[];
export const HOME = creatures.home;

const within = (v: number, least: number, most: number): number => Math.min(most, Math.max(least, v));

/** The weights the world's settings mean, by their number from 1. */
export const spreadOf = ({ wildSpread }: Pick<LevelSettings, 'wildSpread'>): readonly number[] => SPREADS[within(Math.round(wildSpread), 1, SPREADS.length) - 1].of;

/** Which level this rank is, 0..1, when so many of them are in each part of the way from the lowest to the highest. */
export function levelAt(rank: number, lowest: number, highest: number, weights: readonly number[]): number {
  const all = weights.reduce((sum, w) => sum + w, 0), many = highest - lowest + 1;
  let left = within(rank, 0, 1) * all, i = 0;
  while (i < weights.length - 1 && left >= weights[i]) left -= weights[i++];
  const along = (i + (weights[i] > 0 ? Math.min(1, left / weights[i]) : 0)) / weights.length;
  return lowest + Math.min(many - 1, Math.floor(along * many));
}

/** How far it is from there to the middle of the nearest nest, m, or Infinity: farther than it matters. */
export function metresFromNest({ wx, wz }: WorldPoint): number {
  const nest = nestAround(wx, wz, HOME.wild * 100);
  if (nest === null) return Infinity;
  // Not `Math.hypot`: that may differ in its last digit from one phone to the next, and a level must not.
  const x = nest.at.wx - wx, z = nest.at.wz - wz;
  return Math.sqrt(x * x + z * z) / 100;
}

/** The lowest and the highest level there are so far from a nest. */
export function rangeAt(metres: number, { wildLowest, wildHighest, wildHome }: Omit<LevelSettings, 'wildSpread'>): { readonly lowest: number; readonly highest: number } {
  const lowest = Math.round(Math.min(wildLowest, wildHighest)), top = Math.round(Math.max(wildLowest, wildHighest)), home = within(Math.round(wildHome), lowest, top);
  return { lowest, highest: Math.round(home + (top - home) * within((metres - HOME.calm) / (HOME.wild - HOME.calm), 0, 1)) };
}
