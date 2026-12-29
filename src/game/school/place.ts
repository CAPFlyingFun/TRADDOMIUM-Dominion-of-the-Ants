/**
 * WHERE EVERYTHING IS in the tutorial anthill, on the island: for the host, which has to know when she is in a room or on top of
 * something, and for the phone. It is dug here from its plan alone, and how high the ground over it is was written down
 * (`data/school.json`), so the host knows its floors, as it knows those of no other nest.
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import school from '../data/school.json';
import { spotOf, type WireSpot } from '../net/things';
import { SCHOOL_BASE } from '../nest/catalog';
import { Nest } from '../nest/Nest';
import { roomOf, SCHOOL_DESIGN, type Room, type RoomName, type SchoolPlan } from '../nest/plan';
import { SCHOOL_SITE } from '../nest/site';

/** Nothing of it is higher than this under the ground, cm, and nobody who isn't in it is ever so deep there. */
const DEEP = 12;
/** Let go of from so high over the floor a seed comes to lie right there, cm. */
const HAND = 0.25;

let dug: Nest | null = null;
/** It, dug the first time somebody asks. */
export function schoolNest(): Nest {
  if (dug === null) {
    dug = new Nest(SCHOOL_SITE.at, SCHOOL_DESIGN, 0, 0);
    dug.base = SCHOOL_BASE;
  }
  return dug;
}
export const schoolPlan = (): SchoolPlan => schoolNest().plan.school as SchoolPlan;

/** Is this in it? By the height too: over it people walk about in the grass. */
export function isInSchool(at: WorldPoint, height: number): boolean {
  const { plan } = schoolNest();
  return height < SCHOOL_BASE - DEEP && Math.hypot(at.wx - SCHOOL_SITE.at.wx, at.wz - SCHOOL_SITE.at.wz) < plan.mound.radius;
}

/** The floor of a room at a place measured from the middle of it all, cm above the sea. */
export function floorIn(room: Room, x: number, z: number): number {
  const { at: { wx, wz } } = SCHOOL_SITE;
  return schoolNest().floorUnder(wx + x, SCHOOL_BASE + room.at.y, wz + z, SCHOOL_BASE) ?? SCHOOL_BASE + room.floor;
}

/** A room as a place to go to: its middle, its floor, and how far round it goes. */
export function roomIn(name: RoomName): { readonly at: WorldPoint; readonly height: number; readonly wide: number } {
  const room = roomOf(schoolNest().plan, name), { x, z } = room.at;
  return { at: world(SCHOOL_SITE.at.wx + x, SCHOOL_SITE.at.wz + z), height: floorIn(room, x, z), wide: room.wide };
}

/** Where the root comes out of the floor. */
export function rootFoot(): { readonly at: WorldPoint; readonly height: number } {
  const { root: { points } } = schoolPlan(), room = roomOf(schoolNest().plan, 'climb'), foot = points.find((p) => p.y >= room.floor) ?? points[0];
  return { at: world(SCHOOL_SITE.at.wx + foot.x, SCHOOL_SITE.at.wz + foot.z), height: floorIn(room, foot.x, foot.z) };
}

/** The raised soil she is to hop onto: the middle of its top. */
export function soilTop(): { readonly at: WorldPoint; readonly height: number; readonly wide: number } {
  const [{ x, z, wide, high }] = schoolPlan().soil;
  return { at: world(SCHOOL_SITE.at.wx + x, SCHOOL_SITE.at.wz + z), height: floorIn(roomOf(schoolNest().plan, 'climb'), x, z) + high, wide };
}

/** Where the first of the husks hangs. */
export function huskSpot(): { readonly at: WorldPoint; readonly height: number } {
  const [{ x, z }] = schoolPlan().husks;
  return { at: world(SCHOOL_SITE.at.wx + x, SCHOOL_SITE.at.wz + z), height: floorIn(roomOf(schoolNest().plan, 'practice'), x, z) + 0.3 };
}

/** What a lesson can be about, and where that is. */
export type Thing = 'spring' | 'store' | 'seeds' | 'root' | 'soil' | 'husk' | 'nursery';
type Place = { readonly at: WorldPoint; readonly height: number };
/** Where each is. The loose seeds lie about their room, and it is the nearest of them she comes near to. */
const THINGS: Readonly<Record<Thing, () => readonly Place[]>> = {
  spring: () => [roomIn('spring')], store: () => [roomIn('food')], root: () => [rootFoot()], soil: () => [soilTop()], husk: () => [huskSpot()], nursery: () => [roomIn('nursery')],
  seeds: () => {
    const room = roomOf(schoolNest().plan, 'seeds');
    return [roomIn('seeds'), ...schoolPlan().seeds.slice(0, school.seeds.length).map(({ x, z }) => ({ at: world(SCHOOL_SITE.at.wx + x, SCHOOL_SITE.at.wz + z), height: floorIn(room, x, z) }))];
  },
};
const places = new Map<Thing, readonly Place[]>();
const placeOf = (thing: Thing, at: WorldPoint, height: number): Place => {
  let all = places.get(thing);
  if (all === undefined) places.set(thing, all = THINGS[thing]());
  let best = all[0], least = Infinity;
  for (const one of all) {
    const far = Math.hypot(one.at.wx - at.wx, one.height - height, one.at.wz - at.wz);
    if (far < least) [best, least] = [one, far];
  }
  return best;
};

/** How far she is from it, cm. */
export function farFrom(thing: Thing, at: WorldPoint, height: number): number {
  const { at: to, height: high } = placeOf(thing, at, height);
  return Math.hypot(to.wx - at.wx, high - height, to.wz - at.wz);
}

/** So high over the floor she looks from, and to, cm; so long is a step along the way there; and so far in a wall she sees all the same. */
const EYES = 0.4, STEP = 0.4, SKIN = 0.1;

/** Can she see it from there, with no wall between? */
export function isSeen(thing: Thing, at: WorldPoint, height: number): boolean {
  const { at: to, height: high } = placeOf(thing, at, height), nest = schoolNest(), steps = Math.ceil(farFrom(thing, at, height) / STEP);
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    if (nest.outside(at.wx + (to.wx - at.wx) * t, height + EYES + (high - height) * t, at.wz + (to.wz - at.wz) * t) > SKIN) return false;
  }
  return true;
}

/** The loose seeds, by name, and where each of them is let go of to lie in its place. Real ones, from the grass overhead. */
export const looseSeeds = (): readonly { readonly name: string; readonly at: WireSpot }[] => (seeds ??= schoolPlan().seeds.slice(0, school.seeds.length).map(({ x, z, turn }, i) => ({
  name: school.seeds[i],
  at: spotOf(SCHOOL_SITE.at.wx + x, floorIn(roomOf(schoolNest().plan, 'seeds'), x, z) + HAND, SCHOOL_SITE.at.wz + z, { x: 0, y: 1, z: 0 }, { x: Math.sin(turn), y: 0, z: Math.cos(turn) }),
})));
let seeds: readonly { readonly name: string; readonly at: WireSpot }[] | null = null;
