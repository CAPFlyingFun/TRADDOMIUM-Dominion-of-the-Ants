/**
 * WHO SITS IN A SEAT: worked out from the world's seed, the seat's name and the generation, and the same wherever and whenever it is asked. Every question has a number of its own, so that how high a level is says nothing about how
 * the points fall or how long the animal is, and one more question one day changes nobody's answers to the old ones.
 *
 * It is the island's own hash (`engine/world/random.ts`): whole numbers of 32 bits, the same on every machine and easy to write again elsewhere.
 *
 * Pure. The server runs this file.
 */
import { drawLengthMm, lengthMmAt } from '../../engine/creatures/population';
import { CREATURE_SPECIES, isCreatureId } from '../../engine/creatures/species';
import { cellCentre } from '../../engine/world/objects/cells';
import { mulberry32, stableHash, stableSeed } from '../../engine/world/random';
import { stageOf } from '../life/growth';
import { insectName, insectParts } from '../life/names';
import type { Points, StatId } from '../life/points';
import { regionAt } from '../world/regions';
import type { Being, LevelSettings } from './contract';
import { levelAt, rangeOf, spreadOf } from './levels';
import { CREATURES, eligible, isCreature, type CreatureKey } from './species';

/** The questions. THEY STAND FOR GOOD: with another number everybody on the island would be somebody else. The last two are asked only of whoever is won over (`tame/bonus.ts`). */
const LEVEL = 1, GROWTH = 3, LENGTH = 4, SALT = 0x6b17;
export const LOT = Object.freeze({ deal: 2, bonus: 5, name: 6 });

/** A number for a word, so that a beetle and a spider of one square aren't dealt alike. */
function wordOf(word: string): number {
  let h = 0x811c_9dc5;
  for (let i = 0; i < word.length; i += 1) h = Math.imul(h ^ word.charCodeAt(i), 0x0100_0193);
  return h | 0;
}

/** Whoever sits there, as a number that all the lots about that one go by. */
const ownOf = (seed: number, species: string, cx: number, cz: number, n: number, generation: number): number => stableSeed(stableSeed(cx, cz, seed ^ wordOf(species)), n, generation);

/** The lots of one of them for one question, one after the other and always the same: 0..1. Null: that is no seat. */
export function lotsOf(seed: number, name: string, generation: number, question: number): (() => number) | null {
  const parts = insectParts(name);
  return parts === null ? null : mulberry32(stableSeed(ownOf(seed, parts.species, parts.cx, parts.cz, parts.n, generation), question, SALT));
}

/** So many points, one at a time, each into one of these stats by lot. With none to put them in none are dealt. */
export function deal(points: number, among: readonly StatId[], roll: () => number): Points {
  const out: Points = {};
  if (among.length === 0) return out;
  for (let i = 0; i < points; i += 1) {
    const id = among[Math.floor(roll() * among.length)];
    out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

/** How many times as long as the mean of its species. Of those the engine knows it is the very length they are drawn and move with. */
function sizeOf(species: CreatureKey, seed: number, cx: number, cz: number, n: number, generation: number, rank: number): number {
  if (isCreatureId(species)) return lengthMmAt(CREATURE_SPECIES[species], seed, { cx, cz }, n, generation) / CREATURE_SPECIES[species].lengthMm;
  const { lengthMm = 1, lengthRangeMm = [1, 1] } = CREATURES[species];
  return drawLengthMm({ lengthMm, lengthRangeMm: lengthRangeMm as unknown as readonly [number, number] }, rank) / lengthMm;
}

/** The one of this generation in this seat, or null: no such animal is known here. */
export function beingOf(seed: number, name: string, generation: number, settings: LevelSettings): Being | null {
  const parts = insectParts(name);
  // One seat has one name, however else its numbers could be written.
  if (parts === null || !isCreature(parts.species) || insectName(parts.species, parts.cx, parts.cz, parts.n) !== name) return null;
  const { species, cx, cz, n } = parts, own = ownOf(seed, species, cx, cz, n, generation), ask = (what: number): number => stableHash(own, what, SALT);
  const from = cellCentre({ cx, cz }), { lowest, highest } = rangeOf(settings), level = levelAt(ask(LEVEL), lowest, highest, spreadOf(settings, regionAt(from).difficulty));
  const [young, old] = CREATURES[species].growth, growth = young + (old - young) * ask(GROWTH);
  return {
    name, generation, species, caste: null, level, wild: deal(level - 1, eligible(species), mulberry32(stableSeed(own, LOT.deal, SALT))),
    size: sizeOf(species, seed, cx, cz, n, generation, ask(LENGTH)), growth, stage: stageOf(growth).id, from,
  };
}
