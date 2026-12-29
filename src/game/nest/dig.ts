/**
 * DIGGING A NEST: from its place and its design to walls and rooms that only have to be put into the scene. It takes a phone
 * a third of a second, so it is done bit by bit while she is on her way there (`HomeNest.ts`).
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { CombinedSurface, type SurfaceWorld } from '../ground/surface';
import type { NestSite } from './catalog';
import { Footways } from './footways';
import { Nest } from './Nest';
import { equip, type Equipped } from '../school/things';
import { furnish, type Furnished } from './rooms';
import { skinning, type Skin } from './skin';

export interface Dug {
  readonly site: NestSite;
  readonly nest: Nest;
  /** Its bare floors and walls, for whoever is set down on them. */
  readonly bare: SurfaceWorld;
  readonly skin: Skin;
  readonly rooms: Furnished;
  /** What there is in the tutorial anthill besides. */
  readonly school: Equipped | null;
}

export interface Soil {
  /** The survey's own height. */
  readonly baseHeight: (at: WorldPoint) => number;
  /** The ground she walks on, bumps and mound and all. */
  readonly heightAt: (at: WorldPoint) => number;
}

/** `queenLong`: how long its queen is, cm. */
export function* dig(site: NestSite, design: number, { baseHeight, heightAt }: Soil, queenLong: number): Generator<undefined, Dug> {
  const nest = new Nest(site.at, design, site.seed, site.faces), { wx, wz } = site.at;
  nest.base = baseHeight(site.at);
  yield;
  const spot = { wx, wz } as WorldPoint & { wx: number; wz: number };
  const skin = yield* skinning(nest.hollow, (x, z) => {
    spot.wx = wx + x;
    spot.wz = wz + z;
    return heightAt(spot) - nest.base;
  });
  yield;
  // Where one can walk in it: nobody has to wait for that when the first nestmate sets out.
  const ways = yield* new Footways(nest, heightAt).make();
  yield;
  const bare = new CombinedSurface({ heightAt, nest }, null), rooms = furnish(nest, bare, queenLong), { school } = nest.plan, equipped = school === undefined ? null : equip(nest, school, rooms.solids);
  yield;
  ways.covers(equipped === null ? [rooms.solids] : [rooms.solids, equipped.solids]);
  nest.footways = ways;
  return { site, nest, bare, skin, rooms, school: equipped };
}
