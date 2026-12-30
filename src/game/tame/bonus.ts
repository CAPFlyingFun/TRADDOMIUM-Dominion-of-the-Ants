/**
 * WHAT IT IS WORTH HOW WELL IT WENT: once one of them is hers it gets levels on top of those it had in the wild, half as many as its level at the best (`tameBonus`), by the share of its meals that went well. What it was dealt in the wild it keeps.
 * What comes on top isn't dealt by chance any more, but is there for its player to put where she wants (Joshua, 2026-12-30), and so is a point for each level it gains with her.
 *
 * THREE SETS OF POINTS ARE KEPT APART FOR GOOD (`PointPools` in `life/points.ts`): what it was dealt in the wild, what was dealt by lot as it was won over (`bonus`, only up to v3.0.100, and those keep it), and what its player has spent on it.
 * What it can do goes by all three together (`ownStats`). How many are left to spend is never written down: it is its level less all that is in the three (`spareOf`), so none is ever given twice.
 *
 * ITS LEVEL is one for each point, and one. A stat its species has but the game had no use for in the wild (the health of an aphid or a fly) got no points there. Hers have use for it, so those points are dealt now, by the very lots they
 * would have been dealt by then.
 *
 * Pure. The server runs this file.
 */
import { countOf, STAT_IDS, sumOf, type PointPools, type StatId } from '../life/points';
import { deal, LOT, lotsOf } from '../wild/being';
import type { Being, BeingStats } from '../wild/contract';
import { statsOf } from '../wild/numbers';
import { CREATURES, type CreatureKey } from '../wild/species';
import data from '../data/tame.json';
import { BAG } from '../bag/bag';
import { BONUS } from './trust';

/** All the stats its species has, whether the game had any use for them in the wild or not. */
const statsIn = (species: CreatureKey): readonly StatId[] => STAT_IDS.filter((id) => CREATURES[species].stats[id] !== undefined);

/** So many points on top. `well`: the share of its meals that went well, or how well it went while it slept, 0..1. `most`: the world's own word on it (`tameBonus`), as a share of its level. */
export const bonusFor = (level: number, well: number, most = BONUS.most): number => Math.floor(level * most * Math.min(1, Math.max(0, well)) + 1e-9);

/** The three sets of points one has at the moment it is won over: only what it was dealt in the wild. What comes on top (`bonusFor`) is for its player to put somewhere. */
export function poolsFor(seed: number, { name, generation, species, level, wild }: Being): PointPools {
  const among = statsIn(species), dealt = (points: number, question: number) => deal(points, among, lotsOf(seed, name, generation, question) ?? (() => 0));
  return { wild: countOf(wild) > 0 ? { ...wild } : dealt(level - 1, LOT.deal), bonus: {}, earned: {} };
}

/** What it can do: all three sets of points together. */
export const ownStats = (species: CreatureKey, level: number, size: number, { wild, bonus, earned }: PointPools): BeingStats => statsOf({ species, level, size, wild: sumOf(wild, bonus, earned) }, statsIn(species));

/** What its player can put points into: what its species has, and if it bears anything what it lifts and what it has room for (`bag/bag.ts`), each by itself. */
export const spendable = (species: CreatureKey): readonly StatId[] => [...statsIn(species), ...((BAG.creatures[species] ?? 0) > 0 ? (['carry', 'pack'] as const) : [])];

const NAMES = data.names as unknown as Readonly<Record<string, readonly string[] | string | undefined>>;
/** What it could be called: the first of its own lot that none of hers is called yet, or, when all of those are, one with a number behind it. */
export function nameFor(seed: number, { name, generation, species }: Pick<Being, 'name' | 'generation' | 'species'>, taken: ReadonlySet<string>): string {
  const list = NAMES[species], names = Array.isArray(list) ? (list as readonly string[]) : [CREATURES[species].name], from = Math.floor((lotsOf(seed, name, generation, LOT.name) ?? (() => 0))() * names.length);
  for (let again = 1; ; again += 1) for (let i = 0; i < names.length; i += 1) {
    const one = `${names[(from + i) % names.length]}${again === 1 ? '' : ` ${again}`}`;
    if (!taken.has(one)) return one;
  }
}
