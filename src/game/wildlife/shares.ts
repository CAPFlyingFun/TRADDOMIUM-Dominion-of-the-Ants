/**
 * WHICH REGIONS A PLACE BELONGS TO, AND HOW MUCH TO EACH. For a name and for a quest it belongs to one, the one whose middle is nearest (`regionAt` in `world/regions.ts`), and the border between two is a straight line. For who lives there
 * no line would do: with one step to the side there would be twice as many of somebody, or none. So on either side of a border there is a belt (`borders.belt` in `data/wildlife-ours.json`) in which the one region goes over
 * evenly into the other. On the border itself it is half of each, where three meet a third, and farther in than the belt one region is alone.
 *
 * HOW: a region has a border with each of the others, and a place lies so far inside or outside of every one of them. What counts is the one it is least inside of, or farthest outside.
 *
 * PLAIN ARITHMETIC, for how many live somewhere has to come out the same on every phone. The middles come over a cosine (`engine/world/geo.ts`), which may differ in its last digit, and so they are taken to the whole centimetre.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { REGIONS, type Region } from '../world/regions';
import { BORDERS } from './kinds';

export interface RegionShare {
  readonly region: Region;
  /** 0..1. All that a place has come to 1. */
  readonly share: number;
}

const BELT = BORDERS.belt * 100, MANY = REGIONS.length;
const X = REGIONS.map((r) => Math.round(r.at.wx)), Z = REGIONS.map((r) => Math.round(r.at.wz));
/** One over twice the way between each two middles. */
const PER = REGIONS.flatMap((_, i) => REGIONS.map((__, j) => (i === j ? 0 : 0.5 / Math.sqrt((X[i] - X[j]) * (X[i] - X[j]) + (Z[i] - Z[j]) * (Z[i] - Z[j])))));
const ALONE: readonly (readonly RegionShare[])[] = REGIONS.map((region) => Object.freeze([Object.freeze({ region, share: 1 })]));

/** How far it is to each middle, squared. Written anew with every question. */
const far = new Float64Array(MANY);

/** cm from the border region `i` has with whichever of the others it has most to fear from: inside is more than 0. As soon as it is under `least` it says so. */
function inside(i: number, least: number): number {
  let most = Infinity;
  for (let j = 0; j < MANY; j += 1) {
    if (j === i) continue;
    const by = (far[j] - far[i]) * PER[i * MANY + j];
    if (by < most) {
      most = by;
      if (most <= least) return most;
    }
  }
  return most;
}

/** The regions a place belongs to, the one it has most of first. Mostly that is one alone. */
export function regionShares({ wx, wz }: WorldPoint): readonly RegionShare[] {
  let nearest = 0;
  for (let i = 0; i < MANY; i += 1) {
    const x = X[i] - wx, z = Z[i] - wz;
    far[i] = x * x + z * z;
    if (far[i] < far[nearest]) nearest = i;
  }
  if (inside(nearest, BELT) >= BELT) return ALONE[nearest];
  const some: { region: Region; share: number }[] = [];
  let all = 0;
  for (let i = 0; i < MANY; i += 1) {
    const by = inside(i, -BELT);
    if (by <= -BELT) continue;
    const t = Math.min(1, (by + BELT) / (2 * BELT)), share = t * t * (3 - 2 * t);
    some.push({ region: REGIONS[i], share });
    all += share;
  }
  for (const s of some) s.share /= all;
  return some.sort((a, b) => b.share - a.share);
}

/** What a number that is another in each region comes to there. Where it is the same in all of them it is that number, to the last digit. */
export function blended(shares: readonly RegionShare[], of: (region: Region) => number): number {
  const first = of(shares[0].region);
  let v = first;
  for (let i = 1; i < shares.length; i += 1) v += shares[i].share * (of(shares[i].region) - first);
  return v;
}
