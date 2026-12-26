/**
 * EVERY PLACE TO TRAVEL TO, by a name that never changes, as the nests are (`nest/catalog.ts`), and found by the same
 * script. `.0` is the middle of a region, close to its nests; the others lie farther out and have to be found.
 *
 * Pure. The server runs this file.
 */
import beacons from '../data/beacons.json';
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Beacon } from './contract';

export const BEACONS: readonly Beacon[] = Object.freeze(beacons.beacons.map(({ name, region, wx, wz }) => Object.freeze({ name, region, at: world(wx, wz), main: name.endsWith('.0') })));

const BY_NAME = new Map(BEACONS.map((b) => [b.name, b]));

export const beaconOf = (name: string): Beacon | null => BY_NAME.get(name) ?? null;

/** The nearest one within so many cm, or null. */
export function beaconNear(at: WorldPoint, within: number): Beacon | null {
  let best: Beacon | null = null, least = within;
  for (const b of BEACONS) {
    const far = Math.hypot(b.at.wx - at.wx, b.at.wz - at.wz);
    if (far < least) {
      least = far;
      best = b;
    }
  }
  return best;
}
