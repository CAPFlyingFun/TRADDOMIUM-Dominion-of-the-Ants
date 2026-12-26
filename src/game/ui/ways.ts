/**
 * WHERE SHE COULD GO FROM HERE, for the screen: the place she stands at, and the ones she knows the way to. The host
 * decides again when she sets out; this only says whether there is anything to offer her.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { homeOf } from '../nest/site';
import type { Profile } from '../quest/profile';
import { knownTo, placeHere } from '../travel/travel';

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

export class WayFinder {
  private now: Ways | null = null;
  private from: string | null = null;
  private home = '';
  private profile: Profile | null = null;
  private players: Ways['players'];
  private everybody: number | undefined;

  /** Which places she knows the way to. Another one is for tests. */
  constructor(private readonly names: (profile: Profile, home: string) => readonly string[] = (profile, home) => knownTo(profile, home).map((b) => b.name)) {}

  /** Once a frame. Another object only when something in it has changed; null while there is nowhere to go from here. */
  look(here: WorldPoint, home: string | null, profile: Profile, players?: Ways['players'], everybody?: number): Ways | null {
    const nest = homeOf(home).name, from = placeHere(here, nest);
    if (from === this.from && profile === this.profile && players === this.players && everybody === this.everybody && nest === this.home) return this.now;
    Object.assign(this, { from, profile, players, everybody, home: nest });
    if (from === null) return (this.now = null);
    const known = this.names(profile, nest);
    if (from === nest && known.length === 0) return (this.now = null);
    return (this.now = { from, here: { ...here }, home: nest, known, ...(players === undefined ? {} : { players }), ...(everybody === undefined ? {} : { everybody }) });
  }
}
