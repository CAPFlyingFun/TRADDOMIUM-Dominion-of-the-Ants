/**
 * HOW A NEST IS LAID OUT: three designs, each with its own way down.
 *
 *   1 Winding  one gallery that winds down round the middle, rooms off to the side
 *   2 Branches a short way in to a hall, and from there a tunnel to every room
 *   3 Ring     a round gallery with the rooms outside it, two mouths, two ways to everything
 *
 * No two nests of a design are quite alike: the seed turns the rooms a little,
 * makes them bigger or smaller, and may lay the whole out mirrored. The same seed
 * is the same nest on every phone.
 *
 * Centimetres, measured from the middle of the nest at the height of the ground
 * before there was one. y is up.
 *
 * Pure. The server runs this file.
 */
import { stableHash } from '../../engine/world/random';
import { v3, type Vec3 } from '../vec';

export const DESIGNS = ['Winding', 'Branches', 'Ring'] as const;

export type RoomName = 'hall' | 'food' | 'nursery' | 'queen';

/** A round hollow, flatter than it is wide, with a level floor. */
export interface Room {
  readonly name: RoomName;
  readonly at: Vec3;
  /** Half as wide, and half as high. */
  readonly wide: number;
  readonly high: number;
  /** The height of its floor. */
  readonly floor: number;
}

/** A tunnel: points along its middle, a couple of cm apart, and how wide it is at each, half. */
export interface Tunnel {
  readonly points: readonly Vec3[];
  readonly radii: readonly number[];
}

export interface Mouth {
  /** The middle of the hole, about where the mound's surface was. */
  readonly at: Vec3;
  /** Out of it. */
  readonly out: Vec3;
  readonly radius: number;
}

export interface NestPlan {
  readonly design: number;
  readonly mound: { readonly radius: number; readonly height: number };
  readonly mouths: readonly Mouth[];
  readonly tunnels: readonly Tunnel[];
  readonly rooms: readonly Room[];
  /** How widely the rim of its mouths is rounded, cm (`LIP` in `Nest.ts` when it is left out), and how lumpy its walls are, 1 being a nest's. For a worm's tunnel, which is much narrower. */
  readonly lip?: number;
  readonly rough?: number;
}

/** Half the width of a tunnel: eight workers long from wall to wall. The camera has to fit in behind her. */
const WIDE = 1.75;
/** At the mouth, and how far the hole goes on into the air, so that it is open whatever the ground does there. */
const MOUTH = 2.2, BEYOND = 5;
/** How far in a mouth goes on straight and as wide, cm. */
const STRAIGHT = 3;
/** How far apart the points of a tunnel are. */
const PIECE = 2;
/** A room's floor lies this share of its half height under its middle. */
const FLOOR = 0.55;
/** Every nest has the same mound, whatever is under it. */
export const MOUND = Object.freeze({ radius: 30, height: 13 });
/** Its lumps, cm. */
const LUMPS = 0.55;
const SALT = 0x4e57;

/** 0..1, the same for the same seed and question. */
const chance = (seed: number, question: number): number => stableHash(seed, question, SALT);

/** How high the mound is so far from its middle, cm, without its lumps. */
export function moundHeight({ radius, height }: NestPlan['mound'], away: number): number {
  return away >= radius ? 0 : height * 0.5 * (1 + Math.cos((Math.PI * away) / radius));
}

/** How much higher the ground is because of a mound, lumps and all, so far along x and z from its middle, cm. */
export function moundOver(mound: NestPlan['mound'], x: number, z: number): number {
  const away2 = x * x + z * z;
  if (away2 >= mound.radius * mound.radius) return 0;
  const h = moundHeight(mound, Math.sqrt(away2)), share = Math.min(1, h / 4);
  return h + share * LUMPS * (Math.sin(x * 0.61 + 0.8 * Math.sin(z * 0.37)) * Math.sin(z * 0.53 + 1.3) + 0.5 * Math.sin(x * 1.37 + z * 0.9) * Math.sin(z * 1.21 - x * 0.7));
}

const along = (p: Vec3, way: Vec3, far: number): Vec3 => v3(p.x + way.x * far, p.y + way.y * far, p.z + way.z * far);

/** The two ends of the straight bar a mouth is cut with, for whoever draws the ground round it. */
export const mouthBar = ({ at, out }: Mouth): readonly [Vec3, Vec3] => [along(at, out, BEYOND), along(at, out, -STRAIGHT)];

/** A soft line through a few points, cut in short pieces. */
function through(points: readonly Vec3[], closed: boolean): Vec3[] {
  const out: Vec3[] = [], n = points.length;
  const get = (i: number): Vec3 => points[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2);
    const pieces = Math.max(1, Math.round(Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) / PIECE));
    for (let k = 0; k < pieces; k += 1) {
      const t = k / pieces, on = (p: number, q: number, r: number, s: number): number => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
      out.push(v3(on(a.x, b.x, c.x, d.x), on(a.y, b.y, c.y, d.y), on(a.z, b.z, c.z, d.z)));
    }
  }
  const last = closed ? points[0] : points[n - 1];
  out.push(v3(last.x, last.y, last.z));
  return out;
}

export function planNest(design: number, seed: number, faces: number): NestPlan {
  const kind = Math.min(DESIGNS.length, Math.max(1, Math.round(design)));
  let asked = kind * 100;
  /** Up to `much` either way. */
  const vary = (much: number): number => (chance(seed, asked++) * 2 - 1) * much;
  const way = chance(seed, 7) < 0.5 ? -1 : 1;
  /** So many turns round from the mouth, so far out, so high. */
  const at = (turns: number, out: number, y: number): Vec3 => {
    const a = faces + way * turns * Math.PI * 2;
    return v3(Math.cos(a) * out, y, Math.sin(a) * out);
  };
  const tunnels: Tunnel[] = [], rooms: Room[] = [], mouths: Mouth[] = [];

  const room = (name: RoomName, where: Vec3, wide: number, high: number): Room => {
    const share = 1 + vary(0.07), made = { name, at: where, wide: wide * share, high: high * share, floor: where.y - high * share * FLOOR };
    rooms.push(made);
    return made;
  };
  /** Where a tunnel ends in a room so that the two floors meet. */
  const into = (r: Room): Vec3 => v3(r.at.x, r.floor + WIDE, r.at.z);
  const tunnel = (points: readonly Vec3[], closed = false): void => {
    const line = through(points, closed);
    // A little wider here and narrower there, but never where two of them meet.
    const swell = chance(seed, asked++) * 6;
    tunnels.push({ points: line, radii: line.map((_, i) => WIDE + 0.16 * Math.sin(swell + i * 0.8) * Math.min(1, i / 3, (line.length - 1 - i) / 3)) });
  };
  /** A tunnel that comes from outside: its first point is on the mound. */
  const entrance = (points: readonly Vec3[]): void => {
    const [a, b] = points, long = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), out = v3((a.x - b.x) / long, (a.y - b.y) / long, (a.z - b.z) / long);
    // Straight through the mouth itself: the hole in the drawn ground is cut by that (`mouthBar`).
    const line = [along(a, out, BEYOND), a, ...through([along(a, out, -STRAIGHT), ...points.slice(1)], false)];
    mouths.push({ at: a, out, radius: MOUTH });
    tunnels.push({ points: line, radii: line.map((_, i) => (i < 3 ? MOUTH : WIDE + (MOUTH - WIDE) * Math.max(0, 1 - (i - 2) / 3))) });
  };
  /** On the mound, so far from its middle. */
  const top = (turns: number, out: number): Vec3 => at(turns, out, moundHeight(MOUND, out) - 0.6);

  if (kind === 1) {
    const deep = vary(1), queen = room('queen', v3(vary(1.5), -27 + deep, vary(1.5)), 5.8, 3);
    entrance([
      top(0, 13.5), at(0.03, 7.5, 4.2), at(0.2, 4.8, 1), at(0.42, 8.2, -1.8), at(0.6, 12, -4.2), at(0.8, 13.2, -7), at(1, 13.4, -10), at(1.2, 13.4, -13.4), at(1.4, 13, -17),
      at(1.6, 11.5, -20.6 + deep * 0.5), at(1.8, 8.5, -24.5 + deep), into(queen),
    ]);
    const food = 0.84 + vary(0.04), nursery = 1.27 + vary(0.04);
    tunnel([at(food - 0.02, 13.2, -7.4), into(room('food', at(food, 21, -8.4 + vary(0.5)), 4.8, 2.6))]);
    tunnel([at(nursery - 0.02, 13.4, -14.4), into(room('nursery', at(nursery, 21.6, -15.4 + vary(0.8)), 5.5, 2.8))]);
  } else if (kind === 2) {
    const hall = room('hall', v3(vary(1), -6.6, vary(1)), 5.2, 2.6);
    entrance([top(0, 13.5), at(0.05, 9, 4.4), at(0.15, 8.4, 0.6), at(0.25, 9.6, -3.2), at(0.36, 7.4, -6), into(hall)]);
    const food = 0.6 + vary(0.03), nursery = 0.84 + vary(0.03);
    tunnel([into(hall), at(food, 9, -8.6), at(food + 0.03, 15, -10.6), into(room('food', at(food + 0.02, 21, -11.6 + vary(0.7)), 4.8, 2.6))]);
    tunnel([into(hall), at(nursery, 8.5, -9.2), at(nursery - 0.03, 15, -13), into(room('nursery', at(nursery - 0.01, 21.6, -15.4 + vary(0.8)), 5.5, 2.8))]);
    const queen = room('queen', at(0.45, 3 + vary(1), -28.4 + vary(1.2)), 5.8, 3);
    tunnel([into(hall), at(0.1, 8.6, -9.6), at(0.13, 14.6, -13.6), at(0.24, 16.4, -18.4), at(0.37, 13.6, -23), into(queen)]);
  } else {
    // Four times round what is nearly a circle.
    const RING = 14.2, LOW = -8.4, ring = Array.from({ length: 8 }, (_, i) => at(i / 8, RING + vary(0.7), LOW + vary(0.7)));
    tunnel(ring, true);
    entrance([top(0, 13.5), at(0.035, 10.4, 4.6), at(0.12, 11, 0.4), at(0.2, 13, -4.6), at(0.25, RING, LOW + 0.4)]);
    entrance([top(0.5, 14.5), at(0.535, 11.4, 4), at(0.62, 11.6, 0), at(0.7, 13.2, -4.8), at(0.75, RING, LOW + 0.4)]);
    const food = 0.02 + vary(0.03), nursery = 0.5 + vary(0.03);
    tunnel([at(food, RING, LOW), into(room('food', at(food, 22, -9.6 + vary(0.5)), 4.8, 2.6))]);
    tunnel([at(nursery, RING, LOW), into(room('nursery', at(nursery, 22.6, -9.8 + vary(0.5)), 5.5, 2.8))]);
    const queen = room('queen', v3(vary(1), -25.6 + vary(1), vary(1)), 5.8, 3);
    tunnel([at(0.375, RING, LOW), at(0.42, 9.2, -11.4), at(0.62, 7.6, -15), at(0.88, 8.4, -19), at(1.12, 7.2, -23), into(queen)]);
  }
  return { design: kind, mound: MOUND, mouths, tunnels, rooms };
}

export const roomOf = (plan: NestPlan, name: RoomName): Room => plan.rooms.find((r) => r.name === name) as Room;

export interface FloorPlace {
  readonly x: number;
  readonly z: number;
  /** How high the floor of that room is. */
  readonly floor: number;
}

/** Where the queen is, from the middle of the nest, and which way she faces: whoever comes in, the last of the tunnel before her room. */
export function queenPlace(plan: NestPlan): FloorPlace & { readonly wayX: number; readonly wayZ: number } {
  const { at: { x, z }, wide, floor } = roomOf(plan, 'queen');
  const door = plan.tunnels.flatMap(({ points: p }) => (Math.hypot(p[p.length - 1].x - x, p[p.length - 1].z - z) < 0.5 ? [p[Math.max(0, p.length - 5)]] : []))[0];
  const long = Math.hypot(door.x - x, door.z - z), wayX = long > 0 ? (door.x - x) / long : 1, wayZ = long > 0 ? (door.z - z) / long : 0, back = wide * 0.3;
  return { x: x - wayX * back, z: z - wayZ * back, floor, wayX, wayZ };
}

/** How far before the queen the first of the newly hatched are, cm, how far behind those the next, and how far apart. */
const BEFORE_HER = 1.6, NEXT_ROW = 1.42, IN_A_ROW = 5;

/**
 * Where a new life begins, from the middle of the nest: before the queen, where she is the first thing there is to see (Joshua,
 * 2026-12-25: she must not be gone when he hatches). In rows round her, the first straight before her, none on top of another.
 */
export function birthPlace(plan: NestPlan, index: number): FloorPlace {
  const { x, z, floor, wayX, wayZ } = queenPlace(plan);
  let row = 0, k = index, many = IN_A_ROW;
  for (; k >= many && row < 2; k -= many, many += 2, row += 1);
  const out = BEFORE_HER + row * NEXT_ROW, side = Math.ceil((k % many) / 2) * (k % 2 === 0 ? 1 : -1), a = side * 2 * Math.asin(NEXT_ROW / 2 / out);
  return { x: x + (wayX * Math.cos(a) - wayZ * Math.sin(a)) * out, z: z + (wayZ * Math.cos(a) + wayX * Math.sin(a)) * out, floor };
}

/** Where one who has died wakes: in the nursery, nearer to the way out, among the larvae, none on top of another. */
export function wakePlace(plan: NestPlan, index: number): FloorPlace {
  const nursery = roomOf(plan, 'nursery'), a = index * 2.399963, out = Math.min(nursery.wide * 0.75, Math.sqrt(index));
  return { x: nursery.at.x + Math.cos(a) * out, z: nursery.at.z + Math.sin(a) * out, floor: nursery.floor };
}
