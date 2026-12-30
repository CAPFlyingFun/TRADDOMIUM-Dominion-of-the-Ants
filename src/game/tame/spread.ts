/**
 * WHERE THE POINTS OF ONE THAT IS HERS GO WHEN ITS PLAYER LEAVES THAT TO THE GAME (Joshua, 2026-12-30: “Auto-allocate: distribute bonus points according to the species’ natural strengths”).
 *
 *   NATURAL        what its species is better at than the others there are gets more of them. That is read out of the numbers of all species, so a new one needs nothing written down for it
 *   THE OTHER WAYS balanced, combat, tank, scout, transport (`presets` in `data/tame.json`). The host knows them already, no button offers them yet
 *
 * No chance in any of it: the same points of the same animal always go to the same places.
 *
 * Pure. The server runs this file.
 */
import { BAG } from '../bag/bag';
import data from '../data/tame.json';
import type { Points, StatId } from '../life/points';
import { plain } from '../told';
import { CREATURES, CREATURE_KEYS, type CreatureKey } from '../wild/species';
import { spendable } from './bonus';
import type { Spread } from './contract';

const presets = plain(data.presets) as unknown as Readonly<Record<string, Readonly<Partial<Record<StatId, number>>>>>;

/** How good it is at something by nature. What it lifts and what it has room for go by the same number (`creatures` in `data/bag.json`). */
const goodAt = (species: CreatureKey, stat: StatId): number => CREATURES[species].stats[stat]?.base ?? BAG.creatures[species] ?? 0;
const MEAN = new Map<StatId, number>();
function meanOf(stat: StatId): number {
  let mean = MEAN.get(stat);
  if (mean === undefined) {
    const all = CREATURE_KEYS.filter((key) => spendable(key).includes(stat)).map((key) => goodAt(key, stat));
    MEAN.set(stat, mean = all.reduce((sum, n) => sum + n, 0) / Math.max(1, all.length));
  }
  return mean;
}

/** What part of its points goes into each stat it has. All together 1. */
export function sharesOf(species: CreatureKey, way: Spread): Readonly<Partial<Record<StatId, number>>> {
  const among = spendable(species), given = way === 'natural' ? null : presets[way];
  // Squared, so that one can see what it is good at; and nothing goes without altogether.
  const weights = among.map((stat) => (given === null ? Math.max(data.natural.least[0] as number, (goodAt(species, stat) / meanOf(stat)) ** 2 * (stat === 'pack' || stat === 'carry' ? (data.natural.load[0] as number) : 1)) : given[stat] ?? 0)), all = weights.reduce((sum, n) => sum + n, 0);
  return Object.fromEntries(among.map((stat, i) => [stat, all > 0 ? weights[i] / all : 1 / among.length]));
}

/** So many points, put where they go. What doesn't divide evenly goes to whoever has lost most by it, the first one first. */
export function spread(points: number, species: CreatureKey, way: Spread): Points {
  const shares = Object.entries(sharesOf(species, way)) as [StatId, number][], out = shares.map(([stat, share]) => ({ stat, many: Math.floor(share * points + 1e-9), rest: share * points - Math.floor(share * points + 1e-9) }));
  let left = points - out.reduce((sum, { many }) => sum + many, 0);
  for (const one of [...out].sort((a, b) => b.rest - a.rest)) if (left > 0) [one.many, left] = [one.many + 1, left - 1];
  return Object.fromEntries(out.filter(({ many }) => many > 0).map(({ stat, many }) => [stat, many]));
}
