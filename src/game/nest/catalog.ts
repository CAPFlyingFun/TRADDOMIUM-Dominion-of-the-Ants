/**
 * EVERY NEST THERE IS TO BEGIN IN, by a name that never changes. A name is what a save, a quest and a store know it by, so
 * a nest that is in here is never moved, renamed or taken out, and a new one gets a number nobody had.
 *
 *   n:0          the first home, at Keālia. Everybody who began before there were others lives there.
 *   n:11..n:305  the region's place in the registry (from 1) times ten, plus which of its nests, 1 to 5
 *   n:1000...    founded by players, later. Not in here.
 *
 * WHY A LIST AND NOT A SEARCH. The host doesn't know the ground, and a phone knows only what has been loaded round her. So
 * the places were looked for once, on the finest survey there is, by a script (`scripts/nests.ts`), and are written down.
 *
 * Pure. The server runs this file.
 */
import nests from '../data/nests.json';
import { world, type WorldPoint } from '../../engine/world/coords';

/** Something close by to climb to the top of. Worked out with the nest, for the host can't see how high a blade of grass is. */
export interface Landmark {
  /** Its own name, as a plant's (`forage/foods.ts`): `s:grass:1594.-572.2900`. */
  readonly name: string;
  /** In a word, for the screen: `blade of grass`. */
  readonly what: string;
  /** Its top, and how high that is above the sea, cm. */
  readonly at: WorldPoint;
  readonly height: number;
  /** How tall it stands, cm. */
  readonly tall: number;
}

export interface NestSite {
  /** `n:0` */
  readonly name: string;
  /** The region it is in, by its id (`world/regions.ts`). */
  readonly region: string;
  /** The middle of its mound. */
  readonly at: WorldPoint;
  /** What its shape is thrown from, and which way its mouth looks, radians round from +x toward +z. */
  readonly seed: number;
  readonly faces: number;
  /** Which of the designs (`plan.ts`), or null: whichever the world's settings say. Only the first home does. */
  readonly design: number | null;
  readonly landmark: Landmark | null;
}

/** The home of everybody who began before there were others, and of whoever picks none. */
export const FIRST_HOME = 'n:0';

interface Written {
  readonly name: string; readonly region: string; readonly wx: number; readonly wz: number; readonly seed: number; readonly faces: number; readonly design: number | null;
  readonly landmark: { readonly name: string; readonly what: string; readonly wx: number; readonly wz: number; readonly height: number; readonly tall: number } | null;
}

export const NESTS: readonly NestSite[] = Object.freeze((nests.nests as readonly Written[]).map(({ wx, wz, landmark: l, ...n }) => Object.freeze({
  ...n, at: world(wx, wz), landmark: l === null ? null : Object.freeze({ name: l.name, what: l.what, at: world(l.wx, l.wz), height: l.height, tall: l.tall }),
})));

const BY_NAME = new Map(NESTS.map((n) => [n.name, n]));

/** The nest of this name, or null: there is none. */
export const siteOf = (name: string): NestSite | null => BY_NAME.get(name) ?? null;

export const nestsIn = (region: string): readonly NestSite[] => NESTS.filter((n) => n.region === region);

/** The side of the squares they are kept by, cm. There are few to a square, and nearly all squares have none. */
const SQUARE = 2_000;
const squareOf = (x: number, z: number): number => (x + 2_048) * 4_096 + z + 2_048;

const BY_SQUARE = new Map<number, NestSite[]>();
for (const n of NESTS) {
  const key = squareOf(Math.floor(n.at.wx / SQUARE), Math.floor(n.at.wz / SQUARE)), list = BY_SQUARE.get(key);
  if (list === undefined) BY_SQUARE.set(key, [n]);
  else list.push(n);
}

/** The last square that was asked for: the next question is mostly about the same one. */
let lastKey = NaN, last: readonly NestSite[] | undefined;
function inSquare(x: number, z: number): readonly NestSite[] | undefined {
  const key = squareOf(x, z);
  if (key !== lastKey) {
    last = BY_SQUARE.get(key);
    lastKey = key;
  }
  return last;
}

/**
 * The nearest one within so many cm, or null. Asked for every blade of grass and every corner of the ground, so it looks only
 * into the squares that are near enough, which is mostly one.
 */
export function nestAround(wx: number, wz: number, within: number): NestSite | null {
  const x0 = Math.floor((wx - within) / SQUARE), x1 = Math.floor((wx + within) / SQUARE), z0 = Math.floor((wz - within) / SQUARE), z1 = Math.floor((wz + within) / SQUARE);
  if (x0 === x1 && z0 === z1) {
    const there = inSquare(x0, z0);
    return there === undefined ? null : nearest(there, wx, wz, within);
  }
  if (!((x1 - x0 + 1) * (z1 - z0 + 1) <= NESTS.length)) return nearest(NESTS, wx, wz, within);
  let best: NestSite | null = null, least = within;
  for (let z = z0; z <= z1; z += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const there = inSquare(x, z), one = there === undefined ? null : nearest(there, wx, wz, least);
      if (one === null) continue;
      best = one;
      least = Math.hypot(one.at.wx - wx, one.at.wz - wz);
    }
  }
  return best;
}

function nearest(of: readonly NestSite[], wx: number, wz: number, within: number): NestSite | null {
  let best: NestSite | null = null, least = within * within;
  for (let i = 0; i < of.length; i += 1) {
    const { at } = of[i], far = (at.wx - wx) ** 2 + (at.wz - wz) ** 2;
    if (far < least) {
      least = far;
      best = of[i];
    }
  }
  return best;
}

export const nestNear = (at: WorldPoint, within: number): NestSite | null => nestAround(at.wx, at.wz, within);
