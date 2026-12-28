/**
 * WHERE NESTMATES GO: where one rests, where guards stand, and what is worth a look outside. It follows from the nest, her
 * number and what piece of her day it is (`mind.ts`), so every phone would send her to the same place.
 *
 * In the nest it is measured from its middle, as in its plan. The ways through a room are left clear, and so is the floor
 * before the queen, where lives begin, and the middle of the nursery, where the dead wake.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { NestSite } from '../nest/catalog';
import { birthPlace, queenPlace, roomOf, wakePlace, type FloorPlace, type NestPlan, type Room, type RoomName } from '../nest/plan';
import { v3, type Vec3 } from '../vec';
import { COLONY_NUMBERS, dice } from './mind';

const { ranges } = COLONY_NUMBERS, TURN = Math.PI * 2, GOLDEN = 2.399963;
/** cm: how far from the middle of a tunnel somebody who stays has to be, from the queen, from where a life begins, and from where one goes on. */
const CLEAR = 1.15, FROM_QUEEN = 2.6, FROM_BIRTH = 2.4, FROM_WAKING = 1.2;
/** How many places are looked at for one who wants to rest. */
const TRIES = 16;

const away = (a: { readonly x: number; readonly z: number }, b: { readonly x: number; readonly z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Is that in the water of the pool, or right at its edge? */
const isWet = ({ pool }: NestPlan, room: Room, p: { readonly x: number; readonly z: number }): boolean => pool !== undefined && room.name === 'food' && away(p, pool.at) < pool.wide + 0.5;

/** Would somebody who stays there be in anybody's way? */
export function isClear(plan: NestPlan, room: Room, p: { readonly x: number; readonly z: number }): boolean {
  if (isWet(plan, room, p)) return false;
  if (plan.tunnels.some(({ points }) => points.some((q) => Math.abs(q.y - room.at.y) < 4 && away(p, q) < CLEAR))) return false;
  if (room.name === 'queen' && (away(p, queenPlace(plan)) < FROM_QUEEN || [0, 1, 2].some((i) => away(p, birthPlace(plan, i)) < FROM_BIRTH))) return false;
  return room.name !== 'nursery' || away(p, wakePlace(plan, 0)) >= FROM_WAKING;
}

const onFloor = ({ at, wide, floor }: Room, turn: number, out: number): FloorPlace => ({ x: at.x + Math.cos(turn) * wide * out, z: at.z + Math.sin(turn) * wide * out, floor });

/** Where she could lie down, the likeliest first. Whether something lies there already is for the phone to see. */
export function restPlaces(plan: NestPlan, seed: number, n: number, piece: number): FloorPlace[] {
  const rooms = (['nursery', 'hall', 'food', 'queen'] as const).flatMap((name) => plan.rooms.find((r) => r.name === name) ?? []), first = n + piece, out: FloorPlace[] = [];
  for (let i = 0; i < TRIES; i += 1) {
    const room = rooms[(first + (i >> 2)) % rooms.length], p = onFloor(room, dice(seed, n, 500 + piece) * TURN + i * GOLDEN, 0.42 + 0.3 * dice(seed, n, 520 + piece + i));
    if (isClear(plan, room, p)) out.push(p);
  }
  return out;
}

/** Somewhere in the middle of a room to lay something down or give something. */
export function roomPlace(plan: NestPlan, name: RoomName, seed: number, n: number, piece: number): FloorPlace {
  const room = roomOf(plan, name), turn = dice(seed, n, 540 + piece) * TURN, out = 0.12 + 0.3 * dice(seed, n, 560 + piece), place = onFloor(room, turn, out);
  // On the other side of the room it is dry.
  return isWet(plan, room, place) ? onFloor(room, turn + Math.PI, out) : place;
}

/** Where a guard stands and which way she looks, from the middle of the nest. */
export interface Post {
  readonly inside: boolean;
  readonly at: Vec3;
  readonly looks: Vec3;
}

/** The posts of a nest, the most important first: the nursery, the store, the first mouth, the queen, and any other mouth. */
export function guardPosts(plan: NestPlan): readonly Post[] {
  const by = (name: RoomName, side: number): Post => {
    const room = roomOf(plan, name), { at, floor } = room;
    // The way in is the tunnel that ends in this room.
    const door = plan.tunnels.flatMap(({ points: p }) => (away(p[p.length - 1], at) < 0.5 ? [p[Math.max(0, p.length - 5)]] : []))[0] ?? v3(at.x + 1, at.y, at.z), turn = Math.atan2(door.z - at.z, door.x - at.x);
    for (let k = 0; k < 14; k += 1) {
      const p = onFloor(room, turn + side * (0.75 + 0.1 * k), 0.66 - 0.02 * k);
      if (isClear(plan, room, p)) return { inside: true, at: v3(p.x, floor, p.z), looks: v3(door.x - p.x, 0, door.z - p.z) };
    }
    return { inside: true, at: v3(at.x, floor, at.z), looks: v3(door.x - at.x, 0, door.z - at.z) };
  };
  const mouths = plan.mouths.map(({ at, out, radius }, i): Post => {
    const l = Math.hypot(out.x, out.z) || 1, x = out.x / l, z = out.z / l, side = (radius + 1.7) * (i % 2 === 0 ? 1 : -1);
    return { inside: false, at: v3(at.x + x * 1.2 - z * side, at.y, at.z + z * 1.2 + x * side), looks: v3(x, 0, z) };
  });
  // A nest that is closed has no mouth to guard.
  return [by('nursery', 1), by('food', -1), ...mouths.slice(0, 1), by('queen', 1), ...mouths.slice(1)];
}

const from = ({ at }: NestSite, turn: number, far: number): WorldPoint => world(at.wx + Math.cos(turn) * far, at.wz + Math.sin(turn) * far);

/** Somewhere outside, the `i`th place on her round. One after another they lie not too far apart, for she goes on from each to the next. */
export function wanderTo(site: NestSite, n: number, piece: number, i: number): WorldPoint {
  const roll = (q: number): number => dice(site.seed, n, 700 + piece * 16 + q), way = roll(0) < 0.5 ? -1 : 1;
  const turn = roll(1) * TURN + way * i * (0.35 + 0.5 * roll(2 + (i % 4))), out = roll(6 + (i % 5));
  // As many to a piece of ground far off as near by.
  return from(site, turn, Math.sqrt(ranges.near ** 2 + (ranges.far ** 2 - ranges.near ** 2) * out));
}

/** The `i`th place on a soldier's round of the nest. */
export function patrolTo(site: NestSite, n: number, piece: number, i: number): WorldPoint {
  const roll = (q: number): number => dice(site.seed, n, 900 + piece * 16 + q), way = roll(0) < 0.5 ? -1 : 1, [near, far] = ranges.patrol;
  return from(site, roll(1) * TURN + way * i * 0.85, near + (far - near) * roll(2 + (i % 6)));
}
