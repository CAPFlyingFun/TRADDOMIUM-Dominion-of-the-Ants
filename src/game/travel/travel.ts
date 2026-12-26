/**
 * THE RULES OF TRAVELLING FAR. An ant finds her way along scent: from a marked place, or from her own nest, to any marked
 * place she knows of, or home. Which those are and when she may go is worked out here, for the host that decides and for
 * the screen that shows them. Nobody has to walk to a region first to know of it: she has heard of those next to where she
 * has been, so the island opens up from there.
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { siteOf } from '../nest/catalog';
import { homeOf } from '../nest/site';
import type { Profile } from '../quest/profile';
import { REGIONS } from '../world/regions';
import { BEACONS, beaconNear, beaconOf } from './beacons';
import type { Beacon, NoTravel } from './contract';

/** Within so many cm of the middle of a marked place, or of her own nest, she is at it. All of a nest lies within that. */
export const HERE = 60;
/** ms she has to have stood still before she goes, and ms from one arrival, or from waking, until she can go again. */
export const STILL_MS = 1_000, AGAIN_MS = 20_000;
/** ms after a bite until she can go: nobody gets out of a fight by travelling (Joshua). */
export const FOUGHT_MS = 30_000;
/** Of how many regions next to one she knows she has heard. With fewer than six some of the island could never be reached from Keālia. */
const NEIGHBOURS = 6;

const near = (a: WorldPoint, b: WorldPoint): boolean => Math.hypot(a.wx - b.wx, a.wz - b.wz) < HERE;

const next = new Map<string, readonly string[]>();

/** The regions nearest to one, by their middles. */
export function neighboursOf(id: string): readonly string[] {
  let known = next.get(id);
  if (known === undefined) {
    const from = REGIONS.find((r) => r.id === id);
    known = from === undefined ? [] : REGIONS.filter((r) => r !== from).map((r) => ({ id: r.id, far: Math.hypot(r.at.wx - from.at.wx, r.at.wz - from.at.wz) }))
      .sort((a, b) => a.far - b.far).slice(0, NEIGHBOURS).map((r) => r.id);
    next.set(id, known);
  }
  return known;
}

/** Every marked place she can find her way to: the main one of each region she has been in or lives in, of those next to them, and the hidden ones she has found. `home`: her nest. */
export function knownTo({ regions, found }: Pick<Profile, 'regions' | 'found'>, home: string | null): readonly Beacon[] {
  const heard = new Set<string>();
  for (const id of [homeOf(home).region, ...regions]) {
    heard.add(id);
    for (const other of neighboursOf(id)) heard.add(other);
  }
  return BEACONS.filter((b) => (b.main ? heard.has(b.region) : found.includes(b.name)));
}

/** Where a marked place or a nest is, or null when nothing is called that. */
export const whereIs = (name: string): WorldPoint | null => beaconOf(name)?.at ?? siteOf(name)?.at ?? null;

/** The name of the place she can leave from: the marked place she is at, or her own nest. Null: she is at neither. */
export function placeHere(at: WorldPoint, home: string | null): string | null {
  const own = homeOf(home);
  return beaconNear(at, HERE)?.name ?? (near(at, own.at) ? own.name : null);
}

/** What the host knows of somebody who asks. */
export interface Traveller {
  readonly dead: boolean;
  readonly profile: Pick<Profile, 'regions' | 'found'>;
  readonly home: string | null;
  readonly at: WorldPoint;
  /** She has something in her jaws, by herself or with others. */
  readonly holds: boolean;
  /** ms she has stood still on her feet; 0 in the air or in the water. */
  readonly still: number;
  /** ms since she last came from a journey, woke, or was hurt. */
  readonly since: number;
  /**
   * ms since she last bit something. Left out, nobody knows of a fight. There are fights only in a world of one's own so far, and the host
   * hears of none until something has been brought down, so it is the phone that says so (`World.noTravel`). Once players can fight
   * one another the host has to know by itself.
   */
  readonly fought?: number;
}

/** Why she can't go there, or null: she can. */
export function whyNot(her: Traveller, to: string): NoTravel | null {
  if (her.dead) return 'dead';
  const place = whereIs(to), own = to === homeOf(her.home).name;
  if (place === null || !(own || knownTo(her.profile, her.home).some((b) => b.name === to))) return 'unknown';
  if (placeHere(her.at, her.home) === null || near(her.at, place)) return 'notHere';
  if (her.holds) return 'carrying';
  if ((her.fought ?? Infinity) < FOUGHT_MS) return 'fought';
  if (her.still < STILL_MS) return 'moving';
  return her.since < AGAIN_MS ? 'soon' : null;
}

/** Those who arrive stand round the place, so near and so far from its middle, cm, and there is room for so many. */
const NEAREST = 8, FARTHEST = 25;
export const ARRIVALS = 256;

/** Where the first of them stands, the second and so on: nobody nearer than 2.4 cm to another. */
export function arrivalSpot({ at }: Beacon, index: number): WorldPoint {
  const out = Math.sqrt(NEAREST ** 2 + ((FARTHEST ** 2 - NEAREST ** 2) * index) / (ARRIVALS - 1)), a = index * 2.399963;
  return world(at.wx + Math.cos(a) * out, at.wz + Math.sin(a) * out);
}
