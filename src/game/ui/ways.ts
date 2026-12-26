/**
 * WHERE SHE COULD GO FROM HERE, for the screen: the place she stands at, and the ones she knows the way to. The host
 * decides again when she sets out; this only says whether there is anything to offer her.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { homeOf } from '../nest/site';
import type { Profile } from '../quest/profile';
import { BEACONS, beaconOf } from '../travel/beacons';

/** How near to a beacon, or to the middle of her own nest, is at it, cm. */
export const AT_PLACE = 60;

export interface Ways {
  /** The beacon she stands at, or her own nest, by name. */
  readonly from: string;
  readonly here: WorldPoint;
  /** Her own nest. */
  readonly home: string;
  /** The beacons she knows. */
  readonly known: readonly string[];
  /** How many players are in each region, by id, and in the world, where that is known. */
  readonly players?: Readonly<Record<string, number>>;
  readonly everybody?: number;
}

/** What she knows, out of what she has done (`travel/travel.ts`). */
export type KnownTo = (profile: Profile, home: string) => readonly string[];

const near = (a: WorldPoint, b: WorldPoint): boolean => (a.wx - b.wx) ** 2 + (a.wz - b.wz) ** 2 <= AT_PLACE * AT_PLACE;

/** The place she stands at, by name, or null. */
export function placeAt(here: WorldPoint, home: string): string | null {
  for (const b of BEACONS) if (near(b.at, here)) return b.name;
  return near(homeOf(home).at, here) ? home : null;
}

export class WayFinder {
  private now: Ways | null = null;
  private from: string | null = null;
  private home = '';
  private profile: Profile | null = null;
  private players: Ways['players'];
  private everybody: number | undefined;

  constructor(private readonly knownTo: KnownTo) {}

  /** Once a frame. Another object only when something in it has changed; null while there is nowhere to go from here. */
  look(here: WorldPoint, home: string | null, profile: Profile, players?: Ways['players'], everybody?: number): Ways | null {
    const nest = homeOf(home).name, from = placeAt(here, nest);
    if (from === this.from && profile === this.profile && players === this.players && everybody === this.everybody && nest === this.home) return this.now;
    Object.assign(this, { from, profile, players, everybody, home: nest });
    if (from === null) return (this.now = null);
    const known = this.knownTo(profile, nest).filter((name) => beaconOf(name) !== null);
    if (from === nest && known.length === 0) return (this.now = null);
    return (this.now = { from, here: { ...here }, home: nest, known, ...(players === undefined ? {} : { players }), ...(everybody === undefined ? {} : { everybody }) });
  }
}
