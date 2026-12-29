/**
 * HOW MANY OF A KIND LIVE ON A HECTARE OF A PLACE:
 *
 *   as many as the workbook has for that kind of land
 *   × what the region makes of it, blended where regions meet (`shares.ts`)
 *   × for one that hunts, half as many where a region is easy and twice as many where it is hard, blended as well: that is how a region is
 *   × `times`, which is 1 for all but aphids, earthworms and flies (`kinds.ts`)
 *   × what this world is set to: how much wildlife there is at all, how much of it hunts, and how many of this very kind
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Habitat, HabitatKind } from '../../engine/world/habitat';
import type { Region } from '../world/regions';
import { DANGER, manyOf, type HowMany, type Kind } from './kinds';
import { blended, regionShares, type RegionShare } from './shares';

const HARDER = ({ difficulty }: Region): number => DANGER.byDifficulty[difficulty - 1];

/** So many times as many as in the workbook live there, before the world has its say. */
export const timesIn = (kind: Kind, shares: readonly RegionShare[]): number =>
  kind.times * blended(shares, ({ id }) => kind.regions[id] ?? 1) * (kind.hunts ? blended(shares, HARDER) : 1);

/** How many of a kind a hectare of this land has there. `settings`: the world's. Left out: as they are to begin with. */
export const perHectareAt = (kind: Kind, at: WorldPoint, land: Habitat | HabitatKind, settings?: HowMany): number =>
  kind.perHectare[typeof land === 'string' ? land : land.kind] * timesIn(kind, regionShares(at)) * (settings === undefined ? 1 : manyOf(kind, settings));
