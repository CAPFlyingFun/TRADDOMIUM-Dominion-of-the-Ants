/**
 * WHERE ON AN ANIMAL SOMEBODY IS, told by its body and not by the world (`control/Passenger.ts`): which part, and where on the skin of that. So she goes with a leg that swings, and on every phone she is at the same spot of the same leg, though the
 * legs themselves are never quite at the same place on two phones.
 *
 * THE PARTS are what of it is solid (`hardenBody` in `places.ts`), and nothing else: the eggs of its trunk by their numbers, after them its legs, three pieces each, after those the two mandibles of a beetle, three pieces each as well (Joshua, 2027-01-01: “clinging to a beetle’s
 * jaws”), and last the wings of one that has any. Of what follows the trunk each is a LIMB, with its root at the trunk: of six legs the first mandible is the seventh.
 *
 * Everything here is in the animal's own frame, in cm of its plan (`rig.ts`), but where it says "the world".
 *
 * Pure. The server runs this file.
 */
import { cross, normalize, v3, type Vec3 } from '../vec';
import type { PartsKey } from './contract';
import type { Egg } from './moves';
import { BODIES, type Jointed, type Pad } from './bodies';
import { BARS, JAW_BARS } from './places';

/** `at`: on the trunk where that spot is while the animal stands, on a leg in the piece's own three ways, cm of its plan. */
export interface Perch {
  readonly part: number;
  readonly at: readonly [number, number, number];
}

/** A piece of a limb: a round stick, `r` thick at its two ends, cm. Of a leg each piece has a joint of its own, and lies along it. Those of a mandible all go with the one joint, and `lies` says how: where each begins while the animal stands, and its three ways. */
export interface Stick {
  readonly joint: number;
  readonly long: number;
  readonly r: readonly [number, number];
  readonly lies: { readonly o: readonly number[]; readonly ways: readonly (readonly number[])[] } | null;
}
/** The root, and so on to the tip. */
type Limb = readonly [Stick, Stick, Stick];
const limbs = new Map<PartsKey, readonly Limb[]>();
export function limbsOf(key: PartsKey): readonly Limb[] {
  const known = limbs.get(key);
  if (known !== undefined) return known;
  const made: Limb[] = BODIES[key].legs.map(({ joint, long }) => [0, 1, 2].map((q) => ({ joint: joint + q, long: long[q], r: BARS[key][q], lies: null })) as unknown as Limb);
  for (const { on, line, r } of JAW_BARS[key] ?? []) for (const side of [1, -1]) made.push([0, 1, 2].map((q): Stick => {
    const [a, b] = [line[q], line[q + 1]].map(([x, y, z]) => [x * side, y, z]), way = v3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), long = Math.hypot(way.x, way.y, way.z), z = normalize(way), x = normalize(cross(v3(), v3(0, 1, 0), z)), y = cross(v3(), z, x);
    return { joint: on + (side === 1 ? 0 : 1), long, r: [r[q], r[q + 1]], lies: { o: a, ways: [x, y, z].map((w) => [w.x, w.y, w.z]) } };
  }) as unknown as Limb);
  limbs.set(key, made);
  return made;
}
/** A spot of a limb's piece while the animal stands, if that piece has no joint of its own. */
const lying = ({ o, ways: [a, b, c] }: NonNullable<Stick['lies']>, x: number, y: number, z: number): readonly [number, number, number] => [0, 1, 2].map((i) => o[i] + a[i] * x + b[i] * y + c[i] * z) as unknown as [number, number, number];

export const partsOf = (key: PartsKey): number => BODIES[key].eggs.length + limbsOf(key).length * 3 + BODIES[key].pads.length;
/** Which wing that is, by its number, or null: it is something else. */
export function wingOf(key: PartsKey, part: number): number | null {
  const n = part - BODIES[key].eggs.length - limbsOf(key).length * 3;
  return n < 0 ? null : n;
}
/** Which limb that is, by its number, and which piece of it, or null: it is on the trunk. */
export function limbOf(key: PartsKey, part: number): { readonly leg: number; readonly piece: 0 | 1 | 2 } | null {
  const n = part - BODIES[key].eggs.length;
  return n < 0 || n >= limbsOf(key).length * 3 ? null : { leg: Math.floor(n / 3), piece: (n % 3) as 0 | 1 | 2 };
}

/**
 * Which part of its body that is: `head`, `body` (where its legs are; a spider's head is one with it), `abdomen`, or `leg:0` and so on, all three pieces of a leg alike. The numbers of `Perch.part` stand for these and never change their order, so what is ever known of a
 * part of an animal can go by this name (Joshua, 2027-01-01, on parts of the body to come). `jaw:0` and `jaw:1` are a beetle's mandibles. `wing:0` and `wing:1` are the left and the right wing of a housefly. The wing cases of a beetle are the back of its abdomen.
 */
export type BodyPart = 'head' | 'body' | 'abdomen' | `leg:${number}` | `jaw:${number}` | `wing:${number}`;
export function bodyPartOf(key: PartsKey, part: number): BodyPart {
  const limb = limbOf(key, part), last = BODIES[key].eggs.length - 1, wing = wingOf(key, part);
  if (wing !== null) return `wing:${wing}`;
  return limb !== null ? (limb.leg < BODIES[key].legs.length ? `leg:${limb.leg}` : `jaw:${limb.leg - BODIES[key].legs.length}`) : part === last ? 'abdomen' : part === last - 1 ? 'body' : 'head';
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
export function jointOf(key: PartsKey, part: number): number {
  return partsIn(key)[part].joint;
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

/** All there is to know of a part, for what is asked often. */
interface Part {
  readonly joint: number;
  readonly egg: Egg | null;
  readonly stick: Stick | null;
  readonly pad: Pad | null;
}
const tables = new Map<PartsKey, readonly Part[]>();
export function partsIn(key: PartsKey): readonly Part[] {
  let all = tables.get(key);
  if (all === undefined) tables.set(key, all = [...BODIES[key].eggs.map((egg): Part => ({ joint: egg.on, egg, stick: null, pad: null })), ...limbsOf(key).flatMap((limb) => limb.map((stick): Part => ({ joint: stick.joint, egg: null, stick, pad: null }))), ...BODIES[key].pads.map((pad): Part => ({ joint: pad.joint, egg: null, stick: null, pad }))]);
  return all;
}

const own = new Float64Array(3), way = { x: 0, y: 0, z: 0 };

/** A spot of the frame as a part has it, by its joint as it is just now, into `own`: the other way round from `Rig.carry` and `Rig.spot`. Returns how far it is from the skin of that part, and the way out of it as the joint has it, into `way`. */
function within({ rig: { p, r, s, joints } }: Pick<Jointed, 'rig'>, { joint: j, egg, stick, pad }: Part, x: number, y: number, z: number): number {
  const k = j * 3, o = j * 9, dx = x - p[k], dy = y - p[k + 1], dz = z - p[k + 2];
  for (let i = 0; i < 3; i += 1) own[i] = (r[o + i * 3] * dx + r[o + i * 3 + 1] * dy + r[o + i * 3 + 2] * dz) / (s[k + i] || 1);
  if (stick !== null && stick.lies === null) return barGap(stick.r, stick.long, own[0], own[1], own[2], way);
  if (pad !== null) return eggGap(pad, own[0], own[1], own[2], way);
  const { at } = joints[j];
  own[0] += at[0];
  own[1] += at[1];
  own[2] += at[2];
  if (egg !== null) return eggGap(egg, own[0], own[1], own[2], way);
  const { lies, long, r: thick } = stick as Stick, { o: [a, b, c], ways: [u, v, w] } = lies as NonNullable<Stick['lies']>, ex = own[0] - a, ey = own[1] - b, ez = own[2] - c;
  own[0] = ex * u[0] + ey * u[1] + ez * u[2];
  own[1] = ex * v[0] + ey * v[1] + ez * v[2];
  own[2] = ex * w[0] + ey * w[1] + ez * w[2];
  const gap = barGap(thick, long, own[0], own[1], own[2], way), { x: nx, y: ny, z: nz } = way;
  way.x = u[0] * nx + v[0] * ny + w[0] * nz;
  way.y = u[1] * nx + v[1] * ny + w[1] * nz;
  way.z = u[2] * nx + v[2] * ny + w[2] * nz;
  return gap;
}

/** How far a spot of the frame is from its skin just now, cm of its plan, and the way out of it. `leg`: its trunk and this limb alone. Left out: all of it. */
export function skinGap(moves: Jointed, { x, y, z }: Vec3, out: Vec3, leg?: number): number {
  const { rig: { r }, kind: { key, eggs } } = moves, all = partsIn(key), from = eggs.length + Math.max(0, leg ?? 0) * 3, to = leg === undefined ? all.length : leg < 0 ? 0 : from + 3, wings = all.length - BODIES[key].pads.length;
  let least = Infinity;
  for (let i = 0; i < all.length; i += 1) {
    if (i >= wings ? moves.isUp === true : i >= eggs.length && (i < from || i >= to)) continue;
    const gap = within(moves, all[i], x, y, z), o = all[i].joint * 9;
    if (gap >= least) continue;
    least = gap;
    const { x: a, y: b, z: c } = way;
    out.x = r[o] * a + r[o + 3] * b + r[o + 6] * c;
    out.y = r[o + 1] * a + r[o + 4] * b + r[o + 7] * c;
    out.z = r[o + 2] * a + r[o + 5] * b + r[o + 8] * c;
  }
  return least;
}

/** Where a place in the world is in its frame: x = wx, y = height, z = wz. */
export function intoFrame({ frame: { at, x, y, z, size } }: Jointed, p: Vec3, out: Vec3): Vec3 {
  const dx = p.x - at.x, dy = p.y - at.y, dz = p.z - at.z;
  out.x = (dx * x.x + dy * x.y + dz * x.z) / size;
  out.y = (dx * y.x + dy * y.y + dz * y.z) / size;
  out.z = (dx * z.x + dy * z.y + dz * z.z) / size;
  return out;
}

const here = { x: 0, y: 0, z: 0 };

/** The spot of its skin that a place in the world is at, or null: that is farther from it than `most`, cm. */
export function perchOn(moves: Jointed, p: Vec3, most: number): Perch | null {
  const { kind: { key }, frame: { size } } = moves, all = partsIn(key), { x, y, z } = intoFrame(moves, p, here);
  let best = -1, least = most / size;
  for (let i = 0; i < all.length; i += 1) {
    // Nobody gets hold of a wing that beats.
    if (all[i].pad !== null && moves.isUp === true) continue;
    const gap = within(moves, all[i], x, y, z);
    if (gap >= least) continue;
    least = gap;
    best = i;
  }
  if (best < 0) return null;
  within(moves, all[best], x, y, z);
  const { egg, stick, pad } = all[best], at = { x: own[0], y: own[1], z: own[2] };
  // Onto the skin itself.
  for (let i = 0; i < 4; i += 1) {
    const round = egg ?? pad, gap = round !== null ? eggGap(round, at.x, at.y, at.z, way) : barGap((stick as Stick).r, (stick as Stick).long, at.x, at.y, at.z, way);
    at.x -= way.x * gap;
    at.y -= way.y * gap;
    at.z -= way.z * gap;
  }
  return perchAt(best, at.x, at.y, at.z);
}

/** Where a spot of a part is in the animal's frame just now, cm of its plan. */
export function carried({ rig, kind: { key } }: Pick<Jointed, 'rig' | 'kind'>, part: number, x: number, y: number, z: number, out: Float64Array): void {
  const { joint, stick, pad } = partsIn(key)[part];
  if (pad !== null) rig.spot(joint, x, y, z, out);
  else if (stick === null) rig.carry(joint, x, y, z, out);
  else if (stick.lies === null) rig.spot(joint, x, y, z, out);
  else rig.carry(joint, ...lying(stick.lies, x, y, z), out);
}
/** And a way told as the part has it: `x`, `y`, `z` of a limb's piece or of the standing animal. */
export function pointed({ rig: { r }, kind: { key } }: Pick<Jointed, 'rig' | 'kind'>, part: number, x: number, y: number, z: number, out: Vec3): Vec3 {
  const { joint, stick } = partsIn(key)[part], o = joint * 9;
  let a = x, b = y, c = z;
  if (stick !== null && stick.lies !== null) {
    const { ways: [u, v, w] } = stick.lies;
    a = u[0] * x + v[0] * y + w[0] * z;
    b = u[1] * x + v[1] * y + w[1] * z;
    c = u[2] * x + v[2] * y + w[2] * z;
  }
  out.x = r[o] * a + r[o + 3] * b + r[o + 6] * c;
  out.y = r[o + 1] * a + r[o + 4] * b + r[o + 7] * c;
  out.z = r[o + 2] * a + r[o + 5] * b + r[o + 8] * c;
  return out;
}
/** And the other way round: a way of the world as the part has it. */
export function intoPart({ frame: { x, y, z }, rig: { r }, kind: { key } }: Pick<Jointed, 'frame' | 'rig' | 'kind'>, part: number, way: Vec3, out: Vec3): Vec3 {
  const { joint, stick } = partsIn(key)[part], o = joint * 9, a = way.x * x.x + way.y * x.y + way.z * x.z, b = way.x * y.x + way.y * y.y + way.z * y.z, c = way.x * z.x + way.y * z.y + way.z * z.z;
  const u = r[o] * a + r[o + 1] * b + r[o + 2] * c, v = r[o + 3] * a + r[o + 4] * b + r[o + 5] * c, w = r[o + 6] * a + r[o + 7] * b + r[o + 8] * c, ways = stick?.lies?.ways;
  out.x = ways === undefined ? u : ways[0][0] * u + ways[0][1] * v + ways[0][2] * w;
  out.y = ways === undefined ? v : ways[1][0] * u + ways[1][1] * v + ways[1][2] * w;
  out.z = ways === undefined ? w : ways[2][0] * u + ways[2][1] * v + ways[2][2] * w;
  return out;
}
/** The way out of the skin at a perch, as the part has it. */
export function outOf(key: PartsKey, { part, at: [x, y, z] }: Perch, out: Vec3): Vec3 {
  const { egg, stick, pad } = partsIn(key)[part], round = egg ?? pad;
  if (round !== null) eggGap(round, x, y, z, out);
  else barGap((stick as Stick).r, (stick as Stick).long, x, y, z, out);
  return out;
}

/** And back: where that spot of it is in the world now: x = wx, y = height, z = wz. */
export function perchIn(moves: Jointed, { part, at: [x, y, z] }: Perch, out: Vec3): Vec3 {
  carried(moves, part, x, y, z, own);
  return moves.world(own, 0, out);
}
