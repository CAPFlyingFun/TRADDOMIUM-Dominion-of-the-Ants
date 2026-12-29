/**
 * WHERE ON THEM WHAT IS: the places to bite and to hold on to (`fight/quarry.ts`), which part of the animal each of them is on, where its own jaws are, and what of it is solid. All of it is told on its joints (`rig.ts`), so it goes
 * wherever they go: whoever holds on to a leg goes with that leg.
 *
 * A PLACE HAS A NUMBER, and that is the same on every phone and on the server, for it follows from this file alone. They run down its left from front to end, up its back, down its right, and then round its legs from the right hind
 * one, four to a leg: so whoever is near by number is near in truth, as `Holds` wants it (nobody holds on within four places of somebody else), and there is room for one on every leg. Number 0 and the last are no places, as with a worm.
 *
 * THE WEAK SPOT is another one for each, and it takes another way round to get there. The spider's is the soft end of her abdomen: she always turns her face to you, so you have to be past her, after a leap that missed. The beetle's is its
 * waist, between shield and wing cases, where there is no shell: you get at that from the side, when it has charged by, and it opens as it rears.
 *
 * Pure. The server runs this file.
 */
import type { Seat } from '../fight/quarry';
import type { SolidList } from '../ground/solidBox';
import { set, v3, type Vec3 } from '../vec';
import type { HunterKey, Zone } from './contract';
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

/** A slice of the trunk: how far ahead it is, cm, which part that is, and which egg it is a slice of, or, where it is none, how wide and high it is there and how high its middle is. */
type Slice = readonly [z: number, zone: Zone, egg: number | readonly [on: number, wide: number, high: number, middle: number]];

/** From front to end. */
const SLICES: Readonly<Record<HunterKey, readonly Slice[]>> = {
  'jumping-spider': [
    [0.45, 'front', 0], [0.35, 'front', 0], [0.24, 'middle', 0], [0.13, 'middle', 0], [0, 'back', 1], [-0.11, 'back', 1], [-0.215, 'back', 1], [-0.32, 'back', 1], [-0.415, 'weak', 1], [-0.485, 'weak', 1],
  ],
  'stag-beetle': [
    [0.72, 'front', 0], [0.6, 'front', 0], [0.49, 'front', 0], [0.37, 'middle', 1], [0.25, 'middle', 1], [0.14, 'middle', 1], [0.02, 'weak', [0, 0.345, 0.2, 0.26]],
    [-0.11, 'back', 2], [-0.23, 'back', 2], [-0.35, 'back', 2], [-0.47, 'back', 2], [-0.59, 'back', 2], [-0.7, 'back', 2],
  ],
};
/** Along a leg: which of its pieces, how far along that, a share of it, and how thick it is there, cm. */
const ON_LEG: Readonly<Record<HunterKey, readonly (readonly [piece: 0 | 1 | 2, along: number, r: number])[]>> = {
  'jumping-spider': [[0, 0.5, 0.045], [1, 0.25, 0.036], [1, 0.8, 0.031], [2, 0.5, 0.019]],
  'stag-beetle': [[0, 0.55, 0.05], [1, 0.25, 0.031], [1, 0.8, 0.045], [2, 0.5, 0.014]],
};
/** On its flank a place is so thick, against how high and how wide it is there; and on its back. */
const FLANK = [0.92, 0.62] as const, BACK = 0.8;

/** Where its jaws meet somebody: a spot on each of them, on its left, and how far they reach round the middle between the two, cm. */
const JAWS: Readonly<Record<HunterKey, { readonly on: number; readonly at: readonly [number, number, number]; readonly reach: number }>> = {
  'jumping-spider': { on: 2, at: [0.03, 0.11, 0.485], reach: 0.15 },
  'stag-beetle': { on: 3, at: [0.2, 0.21, 0.9], reach: 0.24 },
};
/** Its legs as something to walk round and to climb: how thick each piece is at its two ends, cm. */
const BARS: Readonly<Record<HunterKey, readonly (readonly [number, number])[]>> = {
  'jumping-spider': [[0.04, 0.036], [0.034, 0.026], [0.02, 0.014]],
  'stag-beetle': [[0.04, 0.04], [0.026, 0.045], [0.014, 0.011]],
};

/** How wide and high an egg is so far ahead, as a share of what it is at its thickest. */
const roundAt = ({ at, r }: Egg, z: number): number => Math.sqrt(Math.max(0, 1 - ((z - at[2]) / r[2]) ** 2));

function placesOn(key: HunterKey): readonly Place[] {
  const { eggs, legs } = KINDS[key], slices = SLICES[key].map(([z, zone, of]) => {
    if (typeof of !== 'number') return { z, zone, on: of[0], wide: of[1], high: of[2], middle: of[3] };
    const egg = eggs[of], s = roundAt(egg, z);
    return { z, zone, on: egg.on, wide: egg.r[0] * s, high: egg.r[1] * s, middle: egg.at[1] };
  });
  const flank = (side: number): Place[] => slices.map(({ z, zone, on, wide, high, middle }) => {
    const r = Math.min(high * FLANK[0], wide * FLANK[1]);
    return { on, at: [side * (wide - r), middle, z], own: false, r, zone };
  });
  const back = slices.map(({ z, zone, on, wide, high, middle }): Place => {
    const r = Math.min(high, wide) * BACK;
    return { on, at: [0, middle + high - r, z], own: false, r, zone };
  }).reverse();
  // Right hind, right front, left front, left hind: `legs` has them by pairs, the left one first.
  const pairs = legs.length / 2, round = [...Array.from({ length: pairs }, (_, p) => (pairs - 1 - p) * 2 + 1), ...Array.from({ length: pairs }, (_, p) => p * 2)];
  const limbs = round.flatMap((i) => ON_LEG[key].map(([piece, along, r]): Place => ({ on: legs[i].joint + piece, at: [0, 0, along * legs[i].long[piece]], own: true, r, zone: 'legs' })));
  return Object.freeze([...flank(1), ...back, ...flank(-1), ...limbs]);
}

const ALL: Readonly<Record<HunterKey, readonly Place[]>> = { 'jumping-spider': placesOn('jumping-spider'), 'stag-beetle': placesOn('stag-beetle') };

/** How many places there are on one of them, the two at the ends that are none among them: for `PLACES` in `fight/prey.ts`, by which the host checks a bite. */
export const PLACES_ON: Readonly<Record<HunterKey, number>> = Object.freeze({ 'jumping-spider': ALL['jumping-spider'].length + 2, 'stag-beetle': ALL['stag-beetle'].length + 2 });

export const isPlace = (key: HunterKey, place: number): boolean => Number.isInteger(place) && place >= 1 && place <= ALL[key].length;

/** Which part of it that place is on. What is no place counts as the one next to it. */
export const zoneOf = (key: HunterKey, place: number): Zone => ALL[key][Math.min(ALL[key].length, Math.max(1, Math.round(place) || 1)) - 1].zone;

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
export const roomFor = (key: HunterKey): Float64Array => new Float64Array(ALL[key].length * 4);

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

/** How high each piece of its trunk still is, a share of what it was, and how far it has sunk, cm, by its number among the eggs; and whether a leg is still there. A living one is whole. */
export interface Whole {
  readonly eggs: ArrayLike<number>;
  readonly down: ArrayLike<number>;
  readonly legs: ArrayLike<number>;
}
/** What is flatter than this, a share of what it was, nobody stands on any more. */
const HOLDS = 0.1;

/** What of it is solid within `near` of there, cm. How many that were. */
export function hardenBody(moves: Moves, x: number, y: number, z: number, near: number, into: SolidList, whole: Whole | null = null): number {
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
  return laid;
}
