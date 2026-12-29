/**
 * WHAT SPIDERS ARE PUT TOGETHER FROM, beside the four things there are for everybody (`make.ts`): a coat of hair in two colours, wet eyes, palps, and what a leg is made of.
 *
 * Pure but for three's geometry.
 */
import { stableHash } from '../../../engine/world/random';
import { set, v3, type Vec3 } from '../../vec';
import { plain, smooth, type Loft, type Make, type Paint, type Painter } from '../make';
import { BODY, JAW, PALP, PALP_END } from './frame';
import { FUR } from './fur';

/** Linear, as all colours here. */
export type Colour = readonly [number, number, number];
type Spot = readonly [number, number, number];
/** How much of something there is somewhere, 0..1: `p` where that is while she stands, `v` along the shape, `a` round it. */
export type Much = (p: Readonly<Vec3>, v: number, a: number) => number;
export const none: Much = () => 0;

export const tint = (out: Paint, from: readonly number[], to: readonly number[], t: number): void => {
  out.r = from[0] + (to[0] - from[0]) * t;
  out.g = from[1] + (to[1] - from[1]) * t;
  out.b = from[2] + (to[2] - from[2]) * t;
};
/** A soft round spot: 1 in it, 0 outside. */
export const spot = (x: number, z: number, cx: number, cz: number, rx: number, rz: number, slant = 0): number => {
  const dx = x - cx, dz = z - cz, u = dx * Math.cos(slant) + dz * Math.sin(slant), w = dz * Math.cos(slant) - dx * Math.sin(slant);
  return 1 - smooth(0.78, 1.22, Math.hypot(u / rx, w / rz));
};
/** A ring round a leg, from one share of a piece of it to another. */
export const ring = (from: number, to: number, much: number): Much => (_p, v) => much * smooth(from - 0.05, from + 0.03, v) * (1 - smooth(to - 0.03, to + 0.05, v));

/** What she wears. */
export interface Coat {
  /** Most of her hair, and where there are two shades of it the other one. They run into each other softly. */
  readonly most: Colour;
  readonly shade?: Colour;
  /** What shows where there is little hair: under her. */
  readonly bare: Colour;
  /** A single hair of the second colour (`SkinLook.second`). A hair has that or it hasn't, so its spots fray out. White on the jumping spider, dark on the wolf spider. */
  readonly second: Colour;
  /** So much of her hair has the second colour all over, but for where she has none (`bald`). */
  readonly salt: number;
  readonly bald?: (p: Readonly<Vec3>) => boolean;
  readonly gloss?: number;
}

/** Fur of that coat with so much of the second colour in it. `thin`: how much of what is bare shows anyway. `other`: how much it has of its other shade. */
export const furOf = ({ most, shade, bare, salt, bald, gloss = 0.22 }: Coat) => (second: Much, thin = 0, other: Much | null = null): Painter => (out, v, a, p, n) => {
  if (other === null || shade === undefined) tint(out, most, bare, thin + 0.35 * smooth(0.2, 1, -n.y));
  else {
    tint(out, most, shade, other(p, v, a));
    tint(out, [out.r, out.g, out.b], bare, Math.min(1, thin + 0.35 * smooth(0.2, 1, -n.y)));
  }
  out.relief = 0;
  out.gloss = gloss;
  out.second = Math.min(1, Math.max(bald?.(p) === true ? 0 : salt, second(p, v, a)));
};
/** The same for a single hair: it has the second colour or it hasn't. */
export const hairOf = ({ most, shade, second: its, salt }: Coat) => (second: Much, other: Much | null = null): Painter => (out, v, a, p) => {
  const hasIt = stableHash(Math.round(v * 9973), Math.round(a * 9973), 77) < Math.max(salt * 1.6, second(p, v, a));
  if (other === null || shade === undefined) tint(out, most, its, hasIt ? 1 : 0);
  else if (hasIt) tint(out, its, its, 0);
  else tint(out, most, shade, other(p, v, a));
  out.relief = 1;
  out.gloss = 0.12;
  out.second = 0;
};

/** Her eyes are wet and black, with a little of a colour in them. */
export const eye = (r: number, g: number, b: number): Painter => plain(r, g, b, 1, 1);
/** One of her eyes on her left: where its middle is and how big it is, cm; and of so many points close by. Those of fewer than eight are seen only close by. */
export type Eye = readonly [x: number, y: number, z: number, r: number, sides: number];
export function eyes(m: Make, all: readonly Eye[], paint: Painter, near: boolean, small: boolean): void {
  for (const [x, y, z, r, sides] of all) if (near || (small && sides >= 8)) for (const s of [1, -1]) m.ball(BODY, [x * s, y, z], [r, r, r], near ? sides : 5, paint, { trunk: true, until: near ? 0.8 : 1 });
}

/** Reddish black, and as smooth as horn. */
const FANG = plain(0.03, 0.01, 0.006, 0.45, 1);
/** Her two jaws: each hangs down before her face, and its fang is folded in at its end. */
export interface JawLook {
  /** On her left: where its upper end is, where its lower one, and half as wide and as thick as it is. How much it swells ahead in its middle, cm. */
  readonly from: Spot;
  readonly to: Spot;
  readonly thick: readonly [number, number];
  readonly swells: number;
  readonly paint: Painter;
  /** Its fang: how long and how thick it is. */
  readonly fang: readonly [number, number];
  readonly hairs: readonly (readonly [many: number, long: number, wide: number, lies: number, seed: number, paint: Painter, where?: (v: number, a: number) => number])[];
  readonly tile?: number;
}
export function jaws(m: Make, { from: [ax, ay, az], to: [bx, by, bz], thick: [wide, deep], swells, paint, fang: [long, thin], hairs, tile = FUR }: JawLook, near: boolean, small: boolean): void {
  for (const s of [1, -1]) {
    const jaw: Loft = {
      on: s > 0 ? JAW : JAW + 1, rows: near ? 8 : 4, sides: near ? 9 : 5, tile, paint,
      at: (out, v, a) => {
        const r = Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 3.6)) * (1.08 - 0.3 * v);
        set(out, (ax + (bx - ax) * v + wide * r * Math.cos(a)) * s, ay + (by - ay) * v, az + (bz - az) * v + swells * Math.sin(v * 2.5) + deep * r * Math.sin(a));
      },
    };
    m.loft(jaw);
    if (small) m.thorn(jaw.on, v3((bx + wide * 0.1) * s, by + long * 0.35, bz + deep * 0.2), v3((bx - wide * 0.75) * s, by - long * 0.45, bz - deep * 0.5), thin, FANG, { bend: v3(wide * 0.2 * s, -long * 0.3, deep * 0.15) });
    if (near) for (const [many, len, w, lies, seed, looks, where] of hairs) m.hairs(jaw, { many, long: len, wide: w, lies, seed: seed + s, paint: looks, ...(where === undefined ? {} : { where }) });
  }
}

/** A palp: she drums with them, wipes her eyes, and feels what she holds. */
export interface PalpLook {
  /** On her left: where it begins, its elbow, and its tip. */
  readonly line: readonly [Spot, Spot, Spot];
  /** How thick each of its two pieces is at its beginning, in the middle and at its end. */
  readonly thick: readonly [Spot, Spot];
  readonly paint: readonly [Painter, Painter];
  /** So much lower and farther back than its elbow the second piece begins, cm. */
  readonly laps: number;
  /** For each piece, close by: how many hairs, how long, how flat they lie, and what they look like. */
  readonly hairs: readonly (readonly [many: number, long: number, wide: number, lies: number, seed: number, paint: Painter])[];
  /** How big a picture of the cloth is on it, cm. */
  readonly tile?: number;
}
export function palp(m: Make, s: number, near: boolean, { line: [a, b, c], thick, paint, laps, hairs, tile = FUR }: PalpLook): void {
  const root = s > 0 ? PALP : PALP + 1, end = s > 0 ? PALP_END : PALP_END + 1, sides = near ? 8 : 5;
  const piece = (on: number, from: readonly number[], to: readonly number[], wide: Spot, looks: Painter): Loft => ({
    on, rows: near ? 7 : 3, sides, tile, paint: looks,
    at: (out, v, q) => {
      const x = to[0] - from[0], y = to[1] - from[1], z = to[2] - from[2], l = Math.hypot(y, z), r = (wide[0] * (1 - v) ** 2 + 2 * wide[1] * v * (1 - v) + wide[2] * v * v) * Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 7));
      set(out, (from[0] + x * v + r * Math.cos(q)) * s, from[1] + y * v + (r * Math.sin(q) * z) / l, from[2] + z * v - (r * Math.sin(q) * y) / l);
    },
  });
  const pieces = [piece(root, a, b, thick[0], paint[0]), piece(end, [b[0], b[1] + laps, b[2] - laps], c, thick[1], paint[1])];
  for (const p of pieces) m.loft(p);
  if (near) hairs.forEach(([many, long, wide, lies, seed, looks], i) => m.hairs(pieces[i], { many, long, wide, lies, seed: seed + s, paint: looks }));
}

/** Three small tubes at her end, where her thread comes from: above to each side, and below in the middle. */
export function spinnerets(m: Make, on: number, [[x, y], low]: readonly [readonly [number, number], number], from: number, to: number, wide: number, spreads: number, paint: Painter): void {
  for (const [a, b] of [[x, y], [-x, y], [0, low]]) m.thorn(on, v3(a, b, from), v3(a * spreads, b - 0.006, to), wide, paint, { trunk: true });
}
