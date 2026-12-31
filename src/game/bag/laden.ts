/**
 * WHAT A LOAD DOES TO ONE OF THE ANIMALS THAT ARE HERS (Joshua, 2026-12-30: “Combined load affects movement speed and stamina consumption”). By the numbers an ant goes by (`CARRY`, `ants/stamina.ts`), and with nothing in its
 * inventory it goes about exactly as it did before there were any.
 *
 *   PACE     what it has is held against what it LIFTS, and not against what it has room for. As much as it has room for before any points leaves it as much of its speed as a full inventory leaves an ant (`packed`). So points in its
 *            inventory let it take more, and slow it when it does, and points in its carrying make the same load lighter. No load leaves it less than `slowest`
 *   BREATH   on its feet and half full (`tires` in `data/bag.json`) it gets its breath back, or loses it, as an ant does (`breathAt`), and faster by its burden. With less it is on the way from how it is without a load to that. Out of breath it goes no
 *            faster than an ant's easy pace until it has got its second wind. In the air a load takes breath as flying does an ant's, and out of it a fly sits down
 *
 * Pure. The server could run this file.
 */
import { breathAt } from '../ants/stamina';
import { CLIMB_COST, EASY, FLY_SECONDS } from '../ants/feel';
import { sumOf } from '../life/points';
import type { Recruited } from '../life/recruited';
import { numberOf, quicker, STAMINA } from '../life/stats';
import { CARRY, type WorldSettings } from '../settings';
import { BAG, bearsOf, liftsOf, mgOf } from './bag';

export interface Laden {
  /** The share of its speed that is left to it. */
  readonly slows: number;
  /** How full it is against what it lifts, 0..1. */
  readonly felt: number;
  /** Of all it could have on it so much it has, 0..1, as an ant's (`burdenOf`). */
  readonly burden: number;
}
export const UNLADEN: Laden = Object.freeze({ slows: 1, felt: 0, burden: 0 });

/** `mg`: what it has. `lifts`, `bears`: what it lifts and what it has room for (`bag.ts`), mg. */
export function ladenBy(mg: number, lifts: number, bears: number, { packTimes }: Pick<WorldSettings, 'packTimes'>): Laden {
  if (!(mg > 0)) return UNLADEN;
  const full = lifts * BAG.pack * packTimes, felt = full > 0 ? mg / full : Infinity;
  return { slows: Math.max(CARRY.slowest, 1 - (1 - CARRY.packed) * felt), felt: Math.min(1, felt), burden: Math.min(1, mg / Math.max(1e-6, lifts + bears)) };
}

/** `rider`: whoever sits on it, and all she has on her, mg. */
export function ladenOf(it: Pick<Recruited, 'species' | 'size' | 'points' | 'bag'>, settings: WorldSettings, rider = 0): Laden {
  const mg = mgOf(it.bag) + rider;
  if (mg <= 0) return UNLADEN;
  const points = sumOf(it.points.wild, it.points.bonus, it.points.earned);
  return ladenBy(mg, liftsOf(it, points, settings), bearsOf(it, points, settings), settings);
}

/** Points of breath a second, on its feet. `effort`: the share of its top speed with that load it goes at. `rate`: what it would get back without a load, going so; `recovers`: and standing. */
export function breathWith({ felt, burden }: Laden, effort: number, rate: number, recovers: number, { staminaNeutral, staminaDrain }: WorldSettings): number {
  if (felt <= 0) return rate;
  const breath = breathAt(effort, staminaNeutral / 100), as = breath > 0 ? Math.min(rate, breath * recovers) : breath * numberOf('worker', 'rush', 1) * staminaDrain * (1 + CARRY.tires * burden);
  return rate + (as - rate) * Math.min(1, felt / BAG.tires);
}

/** The share of its breath a fly loses in a second in the air, going level or climbing. */
export const fliesWith = ({ felt, burden }: Laden, climbs: boolean, { staminaDrain }: WorldSettings): number => (felt * (1 + CARRY.tires * burden) * (climbs ? CLIMB_COST : 1) * staminaDrain) / FLY_SECONDS;
/** And what comes back to it in a second as it sits: as to a Flyer who lies down. */
export const sitsBack = ({ staminaRecovery }: WorldSettings): number => (numberOf('flyer', 'recovers', 1) * quicker('rest', 'recovers') * staminaRecovery) / STAMINA;
/** Out of breath: the share of its top speed it goes at (`easyPace`). */
export const easyShare = ({ staminaNeutral }: WorldSettings): number => (EASY * staminaNeutral) / 100;
