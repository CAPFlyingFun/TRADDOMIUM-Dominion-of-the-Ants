/**
 * WHERE ON THEM WHAT IS: the places to bite and to hold on to (`fight/quarry.ts`), which part of the animal each of them is on, where its own jaws are, and what of it is solid. All of it is told on its joints (`rig.ts`), so it goes
 * wherever they go: whoever holds on to a leg goes with that leg.
 *
 * A PLACE HAS A NUMBER, and that is the same on every phone and on the server, for it follows from this file alone. They run down its left from front to end, up its back, down its right, where it matters what is under it up its belly, and
 * then round its legs from the right hind one, four to a leg: so whoever is near by number is near in truth, as `Holds` wants it (nobody holds on within four places of somebody else), and there is room for one on every leg. Number 0 and the
 * last are no places, as with a worm.
 *
 * THE WEAK SPOT is another one for each, and it takes another way round to get there:
 *   jumping spider   the soft end of her abdomen: she always turns her face to you, so you have to be past her, after a leap that missed.
 *   stag beetle      its waist, between shield and wing cases, where there is no shell: you get at that from the side, when it has charged by, and it opens as it rears.
 *   wolf spider      her breast, between her hips. It is under her and out of reach, but for the moment when she rears to frighten you.
 *   cane spider      her waist, from above: you get up there as long as she is pressed flat.
 *   ant-mimic        the stalk between her chest and her abdomen, which other spiders hide. From the side one gets at it at any time; when she shows her sign it is bare all round.
 *   black widow      the red hourglass itself, under the ball. She shows it to you when she drums, and to the sky when she hangs.
 *   orb weaver       her belly. On the ground she stands over it. In her web she turns it to the threads, and one gets at it between them from the other side.
 *   cellar spider    her end, where her silk comes from. It is behind her until she turns round to throw, and then it points at you.
 *   grass spider     the soft end of her abdomen, where her long spinnerets are. In her funnel it is behind her and nobody gets there; out on the sheet one does, when her rush has missed.
 *
 * Pure. The server runs this file.
 */
import { HOLD } from '../control/hold';
import type { Seat } from '../fight/quarry';
import type { SolidList } from '../ground/solidBox';
import { set, v3, type Vec3 } from '../vec';
import { isOwnName } from '../tame/contract';
import type { BodyKey, PartsKey, Zone } from './contract';
import { BODIES, type Jointed } from './bodies';
import { FLY_BARS } from '../insects/fly/parts';
import { KINDS } from './kinds';
import type { Egg, Moves } from './moves';

interface Place {
  /** The joint it goes with, and where its middle is: while the animal stands, or on a leg in the joint's own three ways. */
  readonly on: number;
  readonly at: readonly [number, number, number];
  readonly own: boolean;
  /** How thick it is there, cm. */
  readonly r: number;
  readonly zone: Zone;
}

/** A slice of the trunk: how far ahead it is, cm, which part that is, and which egg it is a slice of, or, where it is none, how wide and high it is there and how high its middle is. And which part its back is, where that is another one. */
type Slice = readonly [z: number, zone: Zone, egg: number | readonly [on: number, wide: number, high: number, middle: number], above?: Zone];

/** From front to end. */
const SLICES: Readonly<Record<BodyKey, readonly Slice[]>> = {
  'jumping-spider': [
    [0.45, 'front', 0], [0.35, 'front', 0], [0.24, 'middle', 0], [0.13, 'middle', 0], [0, 'back', 1], [-0.11, 'back', 1], [-0.215, 'back', 1], [-0.32, 'back', 1], [-0.415, 'weak', 1], [-0.485, 'weak', 1],
  ],
  'stag-beetle': [
    [0.72, 'front', 0], [0.6, 'front', 0], [0.49, 'front', 0], [0.37, 'middle', 1], [0.25, 'middle', 1], [0.14, 'middle', 1], [0.02, 'weak', [0, 0.345, 0.2, 0.26]],
    [-0.11, 'back', 2], [-0.23, 'back', 2], [-0.35, 'back', 2], [-0.47, 'back', 2], [-0.59, 'back', 2], [-0.7, 'back', 2],
  ],
  'wolf-spider': [
    [1.2, 'front', [0, 0.2, 0.21, 0.33]], [0.98, 'front', 0], [0.76, 'middle', 0], [0.54, 'middle', 0], [0.32, 'middle', 0], [0.04, 'back', 1], [-0.18, 'back', 1], [-0.4, 'back', 1], [-0.62, 'back', 1], [-0.84, 'back', 1], [-1.03, 'back', 1], [-1.17, 'back', 1],
  ],
  'cane-spider': [
    [1.2, 'front', [0, 0.24, 0.17, 0.3]], [1.0, 'front', 0], [0.8, 'middle', 0], [0.6, 'middle', 0], [0.4, 'middle', 0], [0.24, 'middle', [0, 0.3, 0.17, 0.36], 'weak'], [0.05, 'back', 1], [-0.15, 'back', 1], [-0.37, 'back', 1], [-0.59, 'back', 1],
    [-0.8, 'back', 1], [-0.99, 'back', 1], [-1.14, 'back', 1],
  ],
  'ant-mimic': [
    [0.255, 'front', 0], [0.205, 'front', 0], [0.135, 'middle', 1], [0.085, 'middle', 1], [0.03, 'weak', [0, 0.022, 0.02, 0.108]], [-0.03, 'back', 2], [-0.08, 'back', 2], [-0.135, 'back', 2], [-0.19, 'back', 2], [-0.24, 'back', 2],
  ],
  'black-widow': [
    [0.485, 'front', [0, 0.09, 0.08, 0.195]], [0.4, 'front', 0], [0.31, 'middle', 0], [0.215, 'middle', 0], [0.1, 'back', 1], [0, 'back', 1], [-0.1, 'back', 1], [-0.2, 'back', 1], [-0.3, 'back', 1], [-0.39, 'back', 1], [-0.46, 'back', 1],
  ],
  'orb-weaver': [
    [0.7, 'front', [0, 0.135, 0.085, 0.238]], [0.56, 'front', 0], [0.42, 'middle', 0], [0.28, 'middle', 0], [0.1, 'back', 1], [-0.04, 'back', 1], [-0.18, 'back', 1], [-0.32, 'back', 1], [-0.45, 'back', 1], [-0.57, 'back', 1], [-0.67, 'back', 1],
  ],
  'cellar-spider': [
    [0.255, 'front', 0], [0.2, 'front', 0], [0.145, 'middle', 0], [0.07, 'back', 1], [0.01, 'back', 1], [-0.05, 'back', 1], [-0.11, 'back', 1], [-0.17, 'back', 1], [-0.225, 'weak', 1], [-0.27, 'weak', 1],
  ],
  'grass-spider': [
    [0.77, 'front', [0, 0.12, 0.13, 0.21]], [0.63, 'front', 0], [0.49, 'middle', 0], [0.35, 'middle', 0], [0.2, 'middle', 0], [0.03, 'back', 1], [-0.12, 'back', 1], [-0.26, 'back', 1], [-0.4, 'back', 1], [-0.54, 'back', 1], [-0.66, 'weak', 1], [-0.75, 'weak', 1],
  ],
};
/** And what is under it, for those of whom that matters: from end to front. */
const UNDER: Readonly<Partial<Record<BodyKey, readonly Slice[]>>> = {
  'wolf-spider': [[-0.7, 'back', 1], [-0.35, 'back', 1], [0, 'back', 1], [0.36, 'weak', 0], [0.56, 'weak', 0], [0.76, 'weak', 0], [0.94, 'weak', 0]],
  // The red is no thicker than her skin.
  'black-widow': [[-0.4, 'back', 1], [-0.27, 'weak', [1, 0.14, 0.14, 0.187]], [-0.17, 'weak', [1, 0.14, 0.14, 0.183]], [-0.07, 'weak', [1, 0.14, 0.14, 0.19]], [0.06, 'back', 1]],
  'orb-weaver': [[-0.5, 'back', 1], [-0.34, 'weak', [1, 0.15, 0.15, 0.3]], [-0.2, 'weak', [1, 0.15, 0.15, 0.297]], [-0.06, 'weak', [1, 0.15, 0.15, 0.3]], [0.1, 'back', 1]],
};
/** Along a leg: which of its pieces, how far along that, a share of it, and how thick it is there, cm. */
const ON_LEG: Readonly<Record<BodyKey, readonly (readonly [piece: 0 | 1 | 2, along: number, r: number])[]>> = {
  'jumping-spider': [[0, 0.5, 0.045], [1, 0.25, 0.036], [1, 0.8, 0.031], [2, 0.5, 0.019]],
  'stag-beetle': [[0, 0.55, 0.05], [1, 0.25, 0.031], [1, 0.8, 0.045], [2, 0.5, 0.014]],
  'wolf-spider': [[0, 0.5, 0.105], [1, 0.25, 0.072], [1, 0.8, 0.06], [2, 0.45, 0.037]],
  'cane-spider': [[0, 0.5, 0.1], [1, 0.25, 0.068], [1, 0.8, 0.056], [2, 0.45, 0.035]],
  'ant-mimic': [[0, 0.5, 0.0105], [1, 0.25, 0.0068], [1, 0.8, 0.0055], [2, 0.5, 0.004]],
  'black-widow': [[0, 0.5, 0.032], [1, 0.25, 0.0195], [1, 0.8, 0.0165], [2, 0.5, 0.011]],
  'orb-weaver': [[0, 0.5, 0.044], [1, 0.25, 0.029], [1, 0.8, 0.0245], [2, 0.45, 0.016]],
  'cellar-spider': [[0, 0.5, 0.0085], [1, 0.25, 0.0067], [1, 0.8, 0.0061], [2, 0.45, 0.0044]],
  'grass-spider': [[0, 0.5, 0.052], [1, 0.25, 0.036], [1, 0.8, 0.03], [2, 0.45, 0.018]],
};
/** On its flank a place is so thick, against how high and how wide it is there; and on its back. */
const FLANK = [0.92, 0.62] as const, BACK = 0.8;

/** Where its jaws meet somebody: a spot on each of them, on its left, and how far they reach round the middle between the two, cm. */
const JAWS: Readonly<Record<BodyKey, { readonly on: number; readonly at: readonly [number, number, number]; readonly reach: number }>> = {
  'jumping-spider': { on: 2, at: [0.03, 0.11, 0.485], reach: 0.15 },
  'stag-beetle': { on: 3, at: [0.2, 0.21, 0.9], reach: 0.24 },
  'wolf-spider': { on: 2, at: [0.07, 0.12, 1.24], reach: 0.34 },
  'cane-spider': { on: 2, at: [0.07, 0.1, 1.25], reach: 0.34 },
  'ant-mimic': { on: 2, at: [0.012, 0.056, 0.272], reach: 0.085 },
  'black-widow': { on: 2, at: [0.018, 0.095, 0.515], reach: 0.14 },
  'orb-weaver': { on: 2, at: [0.038, 0.075, 0.752], reach: 0.2 },
  'cellar-spider': { on: 2, at: [0.012, 0.39, 0.294], reach: 0.105 },
  'grass-spider': { on: 2, at: [0.045, 0.08, 0.79], reach: 0.22 },
};
/** Its legs as something to walk round and to climb: how thick each piece is at its two ends, cm. */
export const BARS: Readonly<Record<PartsKey, readonly (readonly [number, number])[]>> = {
  'jumping-spider': [[0.04, 0.036], [0.034, 0.026], [0.02, 0.014]],
  'stag-beetle': [[0.04, 0.04], [0.026, 0.045], [0.014, 0.011]],
  'wolf-spider': [[0.095, 0.082], [0.074, 0.052], [0.043, 0.026]],
  'cane-spider': [[0.095, 0.076], [0.07, 0.048], [0.04, 0.026]],
  'ant-mimic': [[0.0095, 0.0072], [0.0066, 0.0048], [0.0042, 0.0028]],
  'black-widow': [[0.03, 0.021], [0.02, 0.0145], [0.0125, 0.0075]],
  'orb-weaver': [[0.043, 0.033], [0.031, 0.0215], [0.019, 0.0105]],
  'cellar-spider': [[0.0092, 0.0077], [0.0077, 0.006], [0.0055, 0.0029]],
  'grass-spider': [[0.048, 0.041], [0.037, 0.026], [0.021, 0.013]],
  housefly: FLY_BARS,
};

/** The mandibles of those who have any long enough to stand on, as they are drawn (`beetle/body.ts`): the left one, by the joint it goes with, from its root to its tip while the animal stands, and how thick it is at each of these places, cm. */
export const JAW_BARS: Readonly<Partial<Record<PartsKey, readonly { readonly on: number; readonly line: readonly (readonly [number, number, number])[]; readonly r: readonly number[] }[]>>> = {
  'stag-beetle': [{ on: 3, line: [[0.19, 0.19, 0.725], [0.232, 0.193, 0.79], [0.258, 0.2, 0.882], [0.198, 0.221, 0.982]], r: [0.054, 0.046, 0.032, 0.009] }],
};

/** How wide and high an egg is so far ahead, as a share of what it is at its thickest. */
const roundAt = ({ at, r }: Egg, z: number): number => Math.sqrt(Math.max(0, 1 - ((z - at[2]) / r[2]) ** 2));

function placesOn(key: BodyKey): readonly Place[] {
  const { eggs, legs } = KINDS[key], cut = ([z, zone, of, above = zone]: Slice) => {
    if (typeof of !== 'number') return { z, zone, above, on: of[0], wide: of[1], high: of[2], middle: of[3] };
    const egg = eggs[of], s = roundAt(egg, z);
    return { z, zone, above, on: egg.on, wide: egg.r[0] * s, high: egg.r[1] * s, middle: egg.at[1] };
  }, slices = SLICES[key].map(cut);
  const flank = (side: number): Place[] => slices.map(({ z, zone, on, wide, high, middle }) => {
    const r = Math.min(high * FLANK[0], wide * FLANK[1]);
    return { on, at: [side * (wide - r), middle, z], own: false, r, zone };
  });
  const back = slices.map(({ z, above: zone, on, wide, high, middle }): Place => {
    const r = Math.min(high, wide) * BACK;
    return { on, at: [0, middle + high - r, z], own: false, r, zone };
  }).reverse();
  const under = (UNDER[key] ?? []).map(cut).map(({ z, zone, on, wide, high, middle }): Place => {
    const r = Math.min(high, wide) * BACK;
    return { on, at: [0, middle - high + r, z], own: false, r, zone };
  });
  // Right hind, right front, left front, left hind: `legs` has them by pairs, the left one first.
  const pairs = legs.length / 2, round = [...Array.from({ length: pairs }, (_, p) => (pairs - 1 - p) * 2 + 1), ...Array.from({ length: pairs }, (_, p) => p * 2)];
  const limbs = round.flatMap((i) => ON_LEG[key].map(([piece, along, r]): Place => ({ on: legs[i].joint + piece, at: [0, 0, along * legs[i].long[piece]], own: true, r, zone: 'legs' })));
  return Object.freeze([...flank(1), ...back, ...flank(-1), ...under, ...limbs]);
}

const forAll = <T>(of: (key: BodyKey) => T): Readonly<Record<BodyKey, T>> => Object.freeze(Object.fromEntries((Object.keys(KINDS) as BodyKey[]).map((key) => [key, of(key)])) as Record<BodyKey, T>);
const ALL = forAll(placesOn);

/** How many places there are on one of them, the two at the ends that are none among them: for `PLACES` in `fight/prey.ts`, by which the host checks a bite. */
export const PLACES_ON = forAll((key) => ALL[key].length + 2);

export const isPlace = (key: BodyKey, place: number): boolean => Number.isInteger(place) && place >= 1 && place <= ALL[key].length;

/** Which part of it that place is on. What is no place counts as the one next to it. */
export const zoneOf = (key: BodyKey, place: number): Zone => ALL[key][Math.min(ALL[key].length, Math.max(1, Math.round(place) || 1)) - 1].zone;

/** The place nearest to a spot in the world of those that go with the same joint, by where they all are (`layPlaces`), or 0: there is none on that. */
export function placeBy(key: BodyKey, laid: Float64Array, joint: number, { x, y, z }: Vec3): number {
  let best = 0, least = Infinity;
  ALL[key].forEach(({ on }, i) => {
    const far = on === joint ? Math.hypot(laid[i * 4] - x, laid[i * 4 + 1] - y, laid[i * 4 + 2] - z) : Infinity;
    if (far < least) [best, least] = [i + 1, far];
  });
  return best;
}

const spot = new Float64Array(3), a = v3(), b = v3();

/** Where all of its places are now, x, y, z in the world and how thick each is, from number 1 on. */
export function layPlaces(moves: Moves, into: Float64Array): void {
  const { rig, kind: { key }, frame: { size } } = moves, all = ALL[key];
  for (let i = 0, o = 0; i < all.length; i += 1, o += 4) {
    const { on, at: [x, y, z], own, r } = all[i];
    if (own) rig.spot(on, x, y, z, spot);
    else rig.carry(on, x, y, z, spot);
    moves.world(spot, 0, a);
    into[o] = a.x;
    into[o + 1] = a.y;
    into[o + 2] = a.z;
    into[o + 3] = r * size;
  }
}
/** As many numbers as that takes. */
export const roomFor = (key: BodyKey): Float64Array => new Float64Array(ALL[key].length * 4);

/** How a place is now, with where they all are (`layPlaces`). */
export function seatAt(moves: Moves, laid: Float64Array, place: number, out: Seat): boolean {
  const { rig, kind: { key } } = moves;
  if (!isPlace(key, place)) return false;
  const o = (place - 1) * 4, j = ALL[key][place - 1].on * 9;
  set(out.at, laid[o], laid[o + 1], laid[o + 2]);
  out.r = laid[o + 3];
  moves.way(rig.r, j, out.x);
  moves.way(rig.r, j + 3, out.y);
  moves.way(rig.r, j + 6, out.z);
  return true;
}

/** Where its jaws are now, into `out`, and how far they reach from there, cm. */
export function mouthAt(moves: Moves, out: Vec3): number {
  const { rig, kind: { key }, frame: { size } } = moves, { on, at: [x, y, z], reach } = JAWS[key];
  rig.carry(on, x, y, z, spot);
  moves.world(spot, 0, a);
  rig.carry(on + 1, -x, y, z, spot);
  moves.world(spot, 0, b);
  set(out, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return reach * size;
}

/** Somebody so long, cm, in its jaws: held by the middle, across the way it looks, her back as its own, and a little lower than its jaws. `long` 0: the jaws themselves. */
export function jawsAt(moves: Moves, long: number, out: Seat): void {
  out.r = mouthAt(moves, a);
  const { x, y, z } = a;
  moves.way(ACROSS, 0, out.z);
  moves.way(ACROSS, 3, out.y);
  moves.way(ACROSS, 6, out.x);
  const low = HOLD.hangs[0] * long, on = HOLD.hangs[1] * long;
  // Across it is her length, and ahead of it her side.
  set(out.at, x - out.y.x * low + out.x.x * on, y - out.y.y * low + out.x.y * on, z - out.y.z * low + out.x.z * on);
}
const ACROSS = [1, 0, 0, 0, 1, 0, 0, 0, 1] as const;

/** Where the silk of those who live in webs comes from, on their abdomen: in the middle between the tips of the tubes there (the `body.ts` of each). */
export const SPINS: Readonly<Partial<Record<BodyKey, readonly [number, number, number]>>> = { 'black-widow': [0, 0.209, -0.548], 'orb-weaver': [0, 0.128, -0.522], 'cellar-spider': [0, 0.439, -0.303], 'grass-spider': [0, 0.3, -1.05] };

/** That, as she holds herself now, into `out`. False: she lives in no web. */
export function spinsAt(moves: Moves, out: Vec3): boolean {
  const { rig, kind: { key, eggs: [, { on }] } } = moves, at = SPINS[key];
  if (at === undefined) return false;
  rig.carry(on, ...at, spot);
  moves.world(spot, 0, out);
  return true;
}

/** How high each piece of its trunk still is, a share of what it was, and how far it has sunk, cm, by its number among the eggs; and whether a leg is still there. A living one is whole. */
export interface Whole {
  readonly eggs: ArrayLike<number>;
  readonly down: ArrayLike<number>;
  readonly legs: ArrayLike<number>;
}
/** What is flatter than this, a share of what it was, nobody stands on any more. */
const HOLDS = 0.1;

/** What of it is solid within `near` of there, cm. How many that were. */
export function hardenBody(moves: Jointed, x: number, y: number, z: number, near: number, into: SolidList, whole: Whole | null = null): number {
  const { rig, kind: { key, eggs, legs }, frame: { size } } = moves, bars = BARS[key];
  let laid = 0;
  for (let i = 0; i < eggs.length; i += 1) {
    if (whole !== null && whole.eggs[i] < HOLDS) continue;
    const { on, at, r } = eggs[i], k = on * 3, o = on * 9, keeps = whole === null ? 1 : whole.eggs[i], rx = r[0] * rig.s[k] * size, ry = r[1] * rig.s[k + 1] * size * keeps, rz = r[2] * rig.s[k + 2] * size;
    rig.carry(on, at[0], at[1], at[2], spot);
    // Of one that is eaten from above the lower part is left, on the ground where it was.
    if (whole !== null && keeps < 1) spot[1] += -whole.down[i] + (Math.hypot(rx * rig.r[o + 1], ry * rig.r[o + 4], rz * rig.r[o + 7]) - Math.hypot(rx * rig.r[o + 1], (ry / keeps) * rig.r[o + 4], rz * rig.r[o + 7])) / size;
    moves.world(spot, 0, a);
    if (Math.hypot(a.x - x, a.y - y, a.z - z) - Math.max(rx, rz) > near) continue;
    const side = moves.way(rig.r, o, v3()), up = moves.way(rig.r, o + 3, v3());
    into.add({ shape: 'ellipsoid', kind: 'plant', x: a.x, y: a.y, z: a.z, rx, ry, rz, up, side });
    laid += 1;
  }
  for (let i = 0; i < legs.length; i += 1) {
    if (whole !== null && whole.legs[i] <= 0) continue;
    const { joint, long } = legs[i];
    for (let q = 0; q < 3; q += 1) {
      moves.world(rig.p, (joint + q) * 3, a);
      if (q < 2) moves.world(rig.p, (joint + q + 1) * 3, b);
      else {
        rig.spot(joint + 2, 0, 0, long[2], spot);
        moves.world(spot, 0, b);
      }
      const [ra, rb] = bars[q];
      if (Math.hypot((a.x + b.x) / 2 - x, (a.y + b.y) / 2 - y, (a.z + b.z) / 2 - z) - (long[q] / 2 + ra) * size > near) continue;
      into.add({ shape: 'capsule', kind: 'plant', ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, ra: ra * size, rb: rb * size });
      laid += 1;
    }
  }
  // The mandibles of one that is somebody's own: whoever it goes along with may climb those as well. In a fight with a wild one nobody stands on them.
  if (whole === null && isOwnName(moves.name)) for (const { on, line, r } of JAW_BARS[key] ?? []) for (const side of [1, -1]) for (let q = 0; q < 3; q += 1) {
    for (const [n, to] of [[q, a], [q + 1, b]] as const) {
      rig.carry(on + (side === 1 ? 0 : 1), line[n][0] * side, line[n][1], line[n][2], spot);
      moves.world(spot, 0, to);
    }
    if (Math.hypot((a.x + b.x) / 2 - x, (a.y + b.y) / 2 - y, (a.z + b.z) / 2 - z) - (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / 2 + r[q] * size) > near) continue;
    into.add({ shape: 'capsule', kind: 'plant', ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, ra: r[q] * size, rb: r[q + 1] * size });
    laid += 1;
  }
  // A wing, as long as it doesn't beat.
  for (const { joint, at: [px, py, pz], r } of moves.isUp === true ? [] : BODIES[key].pads) {
    rig.spot(joint, px, py, pz, spot);
    moves.world(spot, 0, a);
    if (Math.hypot(a.x - x, a.y - y, a.z - z) - r[2] * size > near) continue;
    into.add({ shape: 'ellipsoid', kind: 'plant', x: a.x, y: a.y, z: a.z, rx: r[0] * size, ry: r[1] * size, rz: r[2] * size, up: moves.way(rig.r, joint * 9 + 3, v3()), side: moves.way(rig.r, joint * 9, v3()) });
    laid += 1;
  }
  return laid;
}
