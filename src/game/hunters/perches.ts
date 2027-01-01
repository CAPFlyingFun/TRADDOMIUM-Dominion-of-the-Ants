/**
 * WHERE ON AN ANIMAL SOMEBODY IS, told by its body and not by the world (`control/Passenger.ts`): which part, and where on the skin of that. So she goes with a leg that swings, and on every phone she is at the same spot of the same leg, though the
 * legs themselves are never quite at the same place on two phones.
 *
 * THE PARTS are what of it is solid (`hardenBody` in `places.ts`), and nothing else: the eggs of its trunk by their numbers, and after them its legs, three pieces each. The jaws of a beetle are none of them: whoever wants to hold on to those
 * stands on its head.
 *
 * Everything here is in the animal's own frame, in cm of its plan (`rig.ts`), but where it says "the world".
 *
 * Pure. The server runs this file.
 */
import type { Vec3 } from '../vec';
import type { BodyKey } from './contract';
import { KINDS } from './kinds';
import type { Egg, Moves } from './moves';
import { BARS } from './places';

/** `at`: on the trunk where that spot is while the animal stands, on a leg in the piece's own three ways, cm of its plan. */
export interface Perch {
  readonly part: number;
  readonly at: readonly [number, number, number];
}

export const partsOf = (key: BodyKey): number => KINDS[key].eggs.length + KINDS[key].legs.length * 3;
/** Which leg that is, and which piece of it, or null: it is on the trunk. */
export function limbOf(key: BodyKey, part: number): { readonly leg: number; readonly piece: 0 | 1 | 2 } | null {
  const n = part - KINDS[key].eggs.length;
  return n < 0 ? null : { leg: Math.floor(n / 3), piece: (n % 3) as 0 | 1 | 2 };
}

/**
 * Which part of its body that is: `head`, `body` (where its legs are; a spider's head is one with it), `abdomen`, or `leg:0` and so on, all three pieces of a leg alike. The numbers of `Perch.part` stand for these and never change their order, so what is ever known of a
 * part of an animal can go by this name (Joshua, 2027-01-01, on parts of the body to come). Wings would be `wing:0` and so on: none of those that have parts here has any, and the wing cases of a beetle are the back of its abdomen.
 */
export type BodyPart = 'head' | 'body' | 'abdomen' | `leg:${number}`;
export function bodyPartOf(key: BodyKey, part: number): BodyPart {
  const limb = limbOf(key, part), last = KINDS[key].eggs.length - 1;
  return limb !== null ? `leg:${limb.leg}` : part === last ? 'abdomen' : part === last - 1 ? 'body' : 'head';
}

/** A spot can't be farther out than that, cm: for whoever reads one off the wire. */
const FAR = 20;
export const isPerch = (v: unknown): v is Perch => {
  const { part, at } = (v ?? {}) as Partial<Record<keyof Perch, unknown>>;
  return Number.isInteger(part) && (part as number) >= 0 && (part as number) < 64 && Array.isArray(at) && at.length === 3 && at.every((n) => typeof n === 'number' && Math.abs(n) < FAR);
};
const fine = (n: number): number => Math.round(n * 1e4) / 1e4;
export const perchAt = (part: number, x: number, y: number, z: number): Perch => ({ part, at: [fine(x), fine(y), fine(z)] });

/** The joint a part goes with. */
export function jointOf(key: BodyKey, part: number): number {
  const limb = limbOf(key, part), { eggs, legs } = KINDS[key];
  return limb === null ? eggs[part].on : legs[limb.leg].joint + limb.piece;
}

/** How far a spot is from the skin of a part, less than 0 in it, and the way out of it there (`out`). Of an egg that is not quite the nearest way, and near the skin it is as good as. */
export function eggGap({ at, r }: Pick<Egg, 'at' | 'r'>, x: number, y: number, z: number, out: Vec3): number {
  const a = (x - at[0]) / r[0], b = (y - at[1]) / r[1], c = (z - at[2]) / r[2], k = Math.hypot(a, b, c), nx = a / r[0], ny = b / r[1], nz = c / r[2], l = Math.hypot(nx, ny, nz);
  if (l < 1e-9) {
    out.x = out.z = 0;
    out.y = 1;
    return -Math.min(r[0], r[1], r[2]);
  }
  out.x = nx / l;
  out.y = ny / l;
  out.z = nz / l;
  return (k * (k - 1)) / l;
}
/** The same for a piece of a leg, in its own three ways: a round stick from 0 to `long`. */
export function barGap([ra, rb]: readonly [number, number], long: number, x: number, y: number, z: number, out: Vec3): number {
  const t = Math.min(1, Math.max(0, z / long)), dz = z - t * long, l = Math.hypot(x, y, dz);
  out.x = l < 1e-9 ? 0 : x / l;
  out.y = l < 1e-9 ? 1 : y / l;
  out.z = l < 1e-9 ? 0 : dz / l;
  return l - (ra + (rb - ra) * t);
}

const own = new Float64Array(3), way = { x: 0, y: 0, z: 0 };

/** A spot of the frame as a part has it, by its joint as it is just now. The other way round from `Rig.carry` and `Rig.spot`. */
function within({ rig, kind }: Moves, part: number, x: number, y: number, z: number): { readonly j: number; readonly gap: number } {
  const limb = limbOf(kind.key, part), j = jointOf(kind.key, part), { p, r, s, joints } = rig, k = j * 3, o = j * 9, dx = x - p[k], dy = y - p[k + 1], dz = z - p[k + 2];
  for (let i = 0; i < 3; i += 1) own[i] = (r[o + i * 3] * dx + r[o + i * 3 + 1] * dy + r[o + i * 3 + 2] * dz) / (s[k + i] || 1);
  if (limb !== null) return { j, gap: barGap(BARS[kind.key][limb.piece], kind.legs[limb.leg].long[limb.piece], own[0], own[1], own[2], way) };
  const { at } = joints[j];
  for (let i = 0; i < 3; i += 1) own[i] += at[i];
  return { j, gap: eggGap(kind.eggs[part], own[0], own[1], own[2], way) };
}

/** How far a spot of the frame is from its skin just now, cm of its plan, and the way out of it. `leg`: its trunk and this leg alone. Left out: all of it. */
export function skinGap(moves: Moves, { x, y, z }: Vec3, out: Vec3, leg?: number): number {
  const { rig: { r }, kind: { eggs, legs } } = moves;
  let least = Infinity;
  const looks = (part: number): void => {
    const { j, gap } = within(moves, part, x, y, z), o = j * 9;
    if (gap >= least) return;
    least = gap;
    const { x: a, y: b, z: c } = way;
    out.x = r[o] * a + r[o + 3] * b + r[o + 6] * c;
    out.y = r[o + 1] * a + r[o + 4] * b + r[o + 7] * c;
    out.z = r[o + 2] * a + r[o + 5] * b + r[o + 8] * c;
  };
  for (let i = 0; i < eggs.length; i += 1) looks(i);
  const many = legs.length * 3, [from, to] = leg === undefined ? [0, many] : leg < 0 ? [0, 0] : [leg * 3, leg * 3 + 3];
  for (let i = from; i < to; i += 1) looks(eggs.length + i);
  return least;
}

/** Where a place in the world is in its frame: x = wx, y = height, z = wz. */
export function intoFrame({ frame: { at, x, y, z, size } }: Moves, p: Vec3, out: Vec3): Vec3 {
  const dx = p.x - at.x, dy = p.y - at.y, dz = p.z - at.z;
  out.x = (dx * x.x + dy * x.y + dz * x.z) / size;
  out.y = (dx * y.x + dy * y.y + dz * y.z) / size;
  out.z = (dx * z.x + dy * z.y + dz * z.z) / size;
  return out;
}

const here = { x: 0, y: 0, z: 0 };

/** The spot of its skin that a place in the world is at, or null: that is farther from it than `most`, cm. */
export function perchOn(moves: Moves, p: Vec3, most: number): Perch | null {
  const { kind: { key }, frame: { size } } = moves, { x, y, z } = intoFrame(moves, p, here);
  let best = -1, least = most / size;
  for (let i = 0; i < partsOf(key); i += 1) {
    const { gap } = within(moves, i, x, y, z);
    if (gap >= least) continue;
    least = gap;
    best = i;
  }
  if (best < 0) return null;
  within(moves, best, x, y, z);
  const limb = limbOf(key, best), at = { x: own[0], y: own[1], z: own[2] };
  // Onto the skin itself.
  for (let i = 0; i < 4; i += 1) {
    const gap = limb === null ? eggGap(KINDS[key].eggs[best], at.x, at.y, at.z, way) : barGap(BARS[key][limb.piece], KINDS[key].legs[limb.leg].long[limb.piece], at.x, at.y, at.z, way);
    at.x -= way.x * gap;
    at.y -= way.y * gap;
    at.z -= way.z * gap;
  }
  return perchAt(best, at.x, at.y, at.z);
}

/** And back: where that spot of it is in the world now: x = wx, y = height, z = wz. */
export function perchIn(moves: Moves, { part, at: [x, y, z] }: Perch, out: Vec3): Vec3 {
  const { rig, kind: { key, eggs, legs } } = moves, limb = limbOf(key, part);
  if (limb === null) rig.carry(eggs[part].on, x, y, z, own);
  else rig.spot(legs[limb.leg].joint + limb.piece, x, y, z, own);
  return moves.world(own, 0, out);
}
