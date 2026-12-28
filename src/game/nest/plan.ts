/**
 * HOW A NEST IS LAID OUT: three designs, each with its own way down.
 *
 *   1 Winding  one gallery that winds down round the middle, rooms off to the side
 *   2 Branches a short way in to a hall, and from there a tunnel to every room
 *   3 Ring     a round gallery with the rooms outside it, two mouths, two ways to everything
 *
 * And one that is nobody's home, the tutorial anthill (`school/`): closed all round, one walk past a room for each lesson.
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
/** The tutorial anthill's. No world can be set to it. */
export const SCHOOL_DESIGN = 4;

/** The last four are in the tutorial anthill alone. */
export type RoomName = 'hall' | 'food' | 'nursery' | 'queen' | 'spring' | 'seeds' | 'climb' | 'practice';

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
  /** None: it is closed. */
  readonly mouths: readonly Mouth[];
  readonly tunnels: readonly Tunnel[];
  readonly rooms: readonly Room[];
  /** How widely the rim of its mouths is rounded, cm (`LIP` in `Nest.ts` when it is left out), and how lumpy its walls are, 1 being a nest's. For a worm's tunnel, which is much narrower. */
  readonly lip?: number;
  readonly rough?: number;
  /** A shallow basin in the floor of the store, for water. The tutorial anthill has a spring instead. */
  readonly pool?: Basin;
  /** What the tutorial anthill has besides. */
  readonly school?: SchoolPlan;
}

/** Dug into a floor: its middle, as high as the floor is, how far round it goes and how deep, cm. */
export interface Basin {
  readonly at: Vec3;
  readonly wide: number;
  readonly deep: number;
}

/** Somewhere on a floor: from the middle of the nest, and which way something there looks, radians, ahead being (sin, cos). */
export interface Stand {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}

/** What there is to learn on. How high the floor is just there is found out as it is set up (`school/things.ts`). */
export interface SchoolPlan {
  /** A root that comes out of the floor, rises and goes into the wall: points along its middle, and how thick it is at each, half. */
  readonly root: Tunnel;
  /** Its highest place, to stand on. */
  readonly top: Vec3;
  /** Raised soil, half as wide and as high as it is: low enough to be hopped onto. The first is the one she is sent to. */
  readonly soil: readonly { readonly x: number; readonly z: number; readonly wide: number; readonly high: number }[];
  /** Husks to bite that hang from a root of their own. */
  readonly husks: readonly Stand[];
  /** Where water comes out of the wall: the way there from the middle of its room, radians. */
  readonly spring: number;
  /** Where loose seeds lie. */
  readonly seeds: readonly Stand[];
  /** Fungus that glows on walls: the room, the way from its middle, radians, and how high over that, against how far. */
  readonly lamps: readonly { readonly from: Vec3; readonly way: number; readonly rise: number; readonly strong: number }[];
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
/** The basin for water: how far round and how deep, cm, and how far from the middle of its room, a share of how wide that is. */
const POOL = Object.freeze({ wide: 1.2, deep: 0.42, out: 0.5 });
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

/** A soft line through a few points, cut in pieces so long, cm. */
export function through(points: readonly Vec3[], closed: boolean, piece = PIECE): Vec3[] {
  const out: Vec3[] = [], n = points.length;
  const get = (i: number): Vec3 => points[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2);
    const pieces = Math.max(1, Math.round(Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) / piece));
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
  if (design === SCHOOL_DESIGN) return planSchool();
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
  return { design: kind, mound: MOUND, mouths, tunnels, rooms, pool: basinIn(rooms.find((r) => r.name === 'food') as Room, tunnels) };
}

/** Where it is farthest from every way through the room, out of everybody's way. */
function basinIn({ at, floor, wide }: Room, tunnels: readonly Tunnel[]): Basin {
  const ways = tunnels.flatMap(({ points }) => points.filter((p) => Math.abs(p.y - at.y) < 4 && Math.hypot(p.x - at.x, p.z - at.z) < wide * 1.5));
  let best = v3(at.x, floor, at.z), most = -1;
  for (let i = 0; i < 24; i += 1) {
    const turn = (i / 24) * Math.PI * 2, x = at.x + Math.cos(turn) * wide * POOL.out, z = at.z + Math.sin(turn) * wide * POOL.out, clear = Math.min(...ways.map((p) => Math.hypot(p.x - x, p.z - z)));
    if (clear > most) [best, most] = [v3(x, floor, z), clear];
  }
  return { at: best, wide: POOL.wide, deep: POOL.deep };
}

/** Half as wide as a tunnel of the tutorial anthill: there are several about at once, each with a camera behind her. */
const ROOMY = 2;
/** All of it lies within this of its middle, cm. It is no higher ground for that. */
const SCHOOL_WIDE = 40;

/**
 * THE TUTORIAL ANTHILL, the same for everybody. A ring to walk round once: from the Queen to the store with its honeydew, to
 * the spring, to the loose seeds, which are next door to the store again, to the high chamber, to the husks, to the nursery
 * and back to the Queen. It is so deep that nothing that lives or lies on the ground ever comes near it.
 */
function planSchool(): NestPlan {
  const rooms: Room[] = [], tunnels: Tunnel[] = [];
  const room = (name: RoomName, x: number, y: number, z: number, wide: number, high: number): Room => {
    const made = { name, at: v3(x, y, z), wide, high, floor: y - high * FLOOR };
    rooms.push(made);
    return made;
  };
  const queen = room('queen', -22, -27, 5, 6.6, 3.4), food = room('food', -14, -24, -14, 5.8, 2.9), spring = room('spring', 3, -25.6, -25, 5, 2.7), seeds = room('seeds', 5, -24.4, -6, 6, 2.8);
  const climb = room('climb', 23, -22, 1, 6.8, 5), practice = room('practice', 18, -24.8, 21, 5.6, 3), nursery = room('nursery', -3, -27.2, 20, 5.8, 2.9);
  /** From the middle of one room to the middle of another, with a bend `aside`. */
  const tunnel = (a: Room, b: Room, aside: number): void => {
    const from = v3(a.at.x, a.floor + ROOMY, a.at.z), to = v3(b.at.x, b.floor + ROOMY, b.at.z), long = Math.hypot(to.x - from.x, to.z - from.z), ux = (to.x - from.x) / long, uz = (to.z - from.z) / long;
    const at = (t: number, off: number): Vec3 => v3(from.x + ux * long * t - uz * off, from.y + (to.y - from.y) * (t * t * (3 - 2 * t)), from.z + uz * long * t + ux * off);
    const points = through([from, at(0.33, aside * 0.8), at(0.67, aside), to], false);
    tunnels.push({ points, radii: points.map(() => ROOMY) });
  };
  // Whoever is in the Queen's chamber looks at the way that goes on: that one ends there.
  tunnel(food, queen, 1.6);
  tunnel(food, spring, -1.6);
  tunnel(spring, seeds, 1.4);
  tunnel(seeds, food, 1.4);
  tunnel(seeds, climb, -1.5);
  tunnel(climb, practice, 1.5);
  tunnel(practice, nursery, 1.4);
  tunnel(nursery, queen, -1.6);

  const on = (r: Room, x: number, z: number, turn = 0): Stand => ({ x: r.at.x + x, z: r.at.z + z, turn });
  // Out of the floor right before whoever comes from the seeds, and away from her: she walks at it, and up its back. Then into the wall across.
  const foot = v3(climb.at.x + 1.3, climb.floor, climb.at.z - 0.5), LEAN = v3(0.86, 0, 0.51), up = (along: number, high: number): Vec3 => v3(foot.x + LEAN.x * along, foot.y + high, foot.z + LEAN.z * along);
  const top = up(3, 4.4), root = through([up(-0.7, -1.7), foot, up(0.75, 1.6), up(1.7, 3.3), top, up(4.6, 4.7), up(6.6, 4.4), up(8.4, 4)], false, 0.4);
  const lamp = (from: Room, way: number, rise = 0.55, strong = 1): SchoolPlan['lamps'][number] => ({ from: from.at, way, rise, strong });
  return {
    design: SCHOOL_DESIGN, mound: { radius: SCHOOL_WIDE, height: 0 }, mouths: [], tunnels, rooms,
    school: {
      root: { points: root, radii: root.map((_, i) => 0.78 - (0.38 * i) / (root.length - 1)) }, top,
      soil: [{ x: climb.at.x + 0.6, z: climb.at.z - 4.3, wide: 1.5, high: 0.31 }, { x: climb.at.x + 2.5, z: climb.at.z - 4.1, wide: 0.9, high: 0.55 }],
      husks: [on(practice, 2.6, 1.4), on(practice, -0.6, 3.6)],
      spring: -1.9,
      seeds: [[2.2, -2.8], [1.2, 3], [3.2, -2.4], [0, 3.6], [2.9, -3.7], [2.2, 3.4], [4.1, -1.6], [-0.9, 2.8], [1.6, -3.9], [1, 4.3], [3.9, -2.9], [-0.6, 4.4], [3.3, -1.2], [2.9, 2.6]].map(([x, z], i) => on(seeds, x, z, i * 2.4)),
      lamps: [
        lamp(queen, 2.9, 0.6), lamp(queen, -1.3, 0.75, 0.8), lamp(food, 3, 0.6), lamp(food, 1.35, 0.8, 0.7), lamp(spring, -0.6, 0.55), lamp(seeds, -0.9, 0.55), lamp(seeds, 1.2, 0.7, 0.8),
        lamp(climb, 0.3, 0.75, 1.3), lamp(climb, -2.5, 0.5), lamp(practice, 0.9, 0.55), lamp(practice, -0.4, 0.75, 0.7), lamp(nursery, 1.6, 0.6, 0.75),
      ],
    },
  };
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
