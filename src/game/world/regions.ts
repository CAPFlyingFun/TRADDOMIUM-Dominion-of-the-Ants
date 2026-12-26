/**
 * THE THIRTY REGIONS: which part of the island a place belongs to, by its real name. They come from TRADDOMIUM v0
 * (`engine/world/spawn.ts`), each with the middle it has on the real Kauaʻi, and a place belongs to the nearest one.
 *
 * A region is a name and nothing else. It loads nothing, stops nobody and hides nobody: what is streamed goes by squares,
 * what is awake by territories (`grid.ts`), and who is seen by how far off she is (`net/Host.ts`).
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { geoToWorld } from '../../engine/world/geo';
import { REGIONS as REGISTRY, type Environment } from '../../engine/world/spawn';

export interface Region {
  /** Never changes, and is what saves and quests know it by: `kealia`. */
  readonly id: string;
  /** For the screen: `Keālia Strand`. */
  readonly name: string;
  readonly environment: Environment;
  readonly description: string;
  /** 1 easy .. 3 hard. */
  readonly difficulty: number;
  /** Its middle. */
  readonly at: WorldPoint;
}

/** In the registry's order, which never changes: a nest's number is counted from it (`nest/catalog.ts`). */
export const REGIONS: readonly Region[] = Object.freeze(REGISTRY.map(({ around, ...r }) => Object.freeze({ ...r, at: geoToWorld(around) })));

/**
 * Where somebody new is sent, best first: easy, gentle ground with a great deal to eat close by, each on another side of the
 * island. Keālia is where the game began.
 */
export const RECOMMENDED: readonly string[] = Object.freeze(['kealia', 'hanalei-bay', 'koloa', 'mana']);

const BY_ID = new Map(REGIONS.map((r) => [r.id, r]));

export const regionOf = (id: string): Region | null => BY_ID.get(id) ?? null;

/** The region a place belongs to. Every place has one, the open sea too. */
export function regionAt(at: WorldPoint): Region {
  let best = REGIONS[0], least = Infinity;
  for (const r of REGIONS) {
    const far = (r.at.wx - at.wx) ** 2 + (r.at.wz - at.wz) ** 2;
    if (far < least) {
      least = far;
      best = r;
    }
  }
  return best;
}
