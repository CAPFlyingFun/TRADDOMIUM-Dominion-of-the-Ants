/**
 * THE GRASS SPIDER'S BODY, worked out over the bones in `plan.ts`: a front that is narrow at the head and wide behind it, a long oval abdomen, eight slender legs with spines, and at her end two long spinnerets of two pieces each, which
 * no other spider here has.
 *
 * SHE IS THE COLOUR OF DRY GRASS: tan, with two dark bands along her front from her eyes to her waist and a pale line between them and along either edge. Her abdomen is grey-brown with a paler, reddish band down the middle, cut by dark
 * chevrons like the bones of a herring, and a row of pale spots to either side of it. Her legs are tan with darker rings.
 *
 * Pure but for three's geometry.
 */
import type * as THREE from 'three';
import { valueNoise } from '../../../engine/world/random';
import { set, v3, type Vec3 } from '../../vec';
import { Make, plain, shapesOf, smooth, trunkAt, type Loft, type Paint, type Painter, type Trunk } from '../make';
import type { Rig } from '../rig';
import type { SkinLook } from '../skin';
import { ABDOMEN, BODY } from '../spider/frame';
import { FURRY } from '../spider/fur';
import { limb, type LegLook, type LegPiece } from '../spider/limb';
import { eye, eyes, furOf, hairOf, jaws, none, palp, tint, type Coat, type Eye, type JawLook, type Much, type PalpLook } from '../spider/shapes';
import type { Steps } from '../steps';
import { LEGS, LONG } from './plan';

/** Her second colour is dark: her bands, her chevrons and the rings on her legs are made of it, hair by hair. */
export const LOOK = Object.freeze<SkinLook>({ ...FURRY, second: [0.03, 0.019, 0.011], dips: 0.36, shine: [0.05, 0.043, 0.035], rough: [0.9, 0.07], mirror: 0.6, velvet: 0.26 });

/** Her front: z, half as wide, how high its edge is, its back over that, its belly under it. */
const FRONT: Trunk = {
  rows: [
    [0.8, 0.105, 0.29, 0.09, 0.064], [0.76, 0.135, 0.29, 0.12, 0.09], [0.672, 0.16, 0.285, 0.14, 0.105], [0.563, 0.195, 0.275, 0.142, 0.115], [0.435, 0.25, 0.262, 0.138, 0.12], [0.32, 0.272, 0.256, 0.13, 0.125], [0.205, 0.25, 0.253, 0.112, 0.115],
    [0.122, 0.185, 0.25, 0.085, 0.096], [0.064, 0.1, 0.246, 0.05, 0.064],
  ],
  round: [0.064, 0.045], square: [0.88, 0.84, 1], sweeps: [-0.04, 0],
};
const BACK: Trunk = {
  rows: [
    [0.09, 0.055, 0.269, 0.045, 0.045], [0.038, 0.138, 0.28, 0.115, 0.1], [-0.064, 0.205, 0.295, 0.18, 0.155], [-0.205, 0.25, 0.305, 0.215, 0.195], [-0.37, 0.26, 0.308, 0.22, 0.208], [-0.525, 0.235, 0.3, 0.198, 0.19], [-0.66, 0.178, 0.283, 0.15, 0.146],
    [-0.75, 0.11, 0.262, 0.094, 0.093], [-0.8, 0.055, 0.25, 0.05, 0.05],
  ],
  round: [0.077, 0.077], square: [0.98, 0.96, 1],
};

/** Tan, and cream where she is pale, with dark umber in both. Bare skin is brown. */
const COAT: Coat = { most: [0.175, 0.112, 0.058], shade: [0.46, 0.36, 0.22], bare: [0.03, 0.019, 0.012], second: [0.034, 0.021, 0.012], salt: 0.08, bald: (p) => p.z > 0.73 && p.y > 0.27 && p.y < 0.4 && Math.abs(p.x) < 0.1, gloss: 0.22 };
const fur = furOf(COAT), single = hairOf(COAT);
/** The hair on her jaws, and the paler red down her abdomen. */
const RUST = [0.13, 0.05, 0.016] as const;

/** Patches of about `size` cm, 0..1. */
const patches = ({ x, y, z }: Readonly<Vec3>, size: number, salt: number): number => valueNoise((x + y * 0.8) / size, (z - y * 0.35) / size, salt);

/** The two bands along her front, 0..1: from behind her eyes to her waist, a little farther apart where she is widest, and frayed at their edges. */
const bands = (p: Readonly<Vec3>): number => {
  const x = Math.abs(p.x) + 0.012 * (patches(p, 0.05, 31) - 0.5), mid = 0.075 + 0.045 * Math.exp(-(((p.z - 0.33) / 0.2) ** 2)), wide = 0.03 + 0.022 * Math.exp(-(((p.z - 0.33) / 0.22) ** 2));
  return smooth(0.29, 0.33, p.y) * smooth(mid - wide - 0.012, mid - wide + 0.006, x) * (1 - smooth(mid + wide - 0.006, mid + wide + 0.012, x)) * smooth(0.76, 0.68, p.z) * smooth(0.06, 0.12, p.z);
};
const frontDark: Much = (p) => Math.max(0.95 * bands(p), 0.5 * smooth(0.3, 0.27, p.y) * (0.4 + 0.6 * patches(p, 0.07, 32)), 0.12);
/** Pale down the middle and along either edge. */
const frontPale: Much = (p) => (1 - bands(p)) * Math.max(0.85 * smooth(0.045, 0.02, Math.abs(p.x)) * smooth(0.3, 0.34, p.y), 0.6 * smooth(0.3, 0.33, p.y) * smooth(0.33, 0.29, p.y - 0.25 * Math.max(0, 0.2 - Math.abs(p.x))));

/** Her abdomen from above: a paler band down the middle with dark chevrons across it, dark to either side of that, and pale spots in the dark. */
function marks(p: Readonly<Vec3>): { readonly dark: number; readonly pale: number; readonly red: number } {
  const x = Math.abs(p.x), up = smooth(0.36, 0.44, p.y), t = (0.04 - p.z) / 0.82, wide = t > 0 && t < 1 ? 0.03 + 0.05 * Math.sin(Math.PI * t ** 0.8) : 0;
  const band = up * (wide > 0 ? smooth(wide * 1.2, wide * 0.8, x) : 0);
  let chevron = 0, spots = 0;
  for (let i = 0; i < 6; i += 1) {
    const at = -0.14 - 0.105 * i, off = p.z - at + x * 0.7;
    chevron = Math.max(chevron, smooth(0.03, 0.012, Math.abs(off)) * smooth(wide * 1.5, wide * 1.0, x));
    spots = Math.max(spots, Math.exp(-(((p.z - at - 0.045) / 0.026) ** 2) - (((x - wide * 1.9) / 0.03) ** 2)));
  }
  const sides = up * smooth(wide * 0.95, wide * 1.35, x) * (1 - smooth(0.2, 0.26, x));
  return { dark: Math.max(band * chevron, sides * (1 - 0.9 * spots)), pale: Math.max(0.55 * band * (1 - chevron), 0.9 * up * spots * smooth(wide, wide * 1.3, x)), red: band * (1 - chevron) };
}
const backPale: Much = (p) => marks(p).pale;
const backDark: Much = (p) => {
  const { dark, pale } = marks(p);
  return Math.max(dark, (1 - pale) * (0.18 + 0.45 * smooth(0.45, 0.7, patches(p, 0.07, 41))));
};
/** The band down her abdomen is a little red. */
const backPaint: Painter = (out, v, a, p, n) => {
  fur(backDark, 0, backPale)(out, v, a, p, n);
  const red = 0.55 * marks(p).red;
  if (red > 0) tint(out, [out.r, out.g, out.b], RUST, red);
};

/** Darker rings round her legs, at the middle and the end of every piece, and a pale knee. */
const legDark = (pair: number, piece: number): Much => (_p, v, a) => 0.1 + 0.7 * Math.max(smooth(0.36, 0.44, v) * smooth(0.62, 0.54, v), smooth(0.8, 0.88, v) * smooth(1.0, 0.96, v)) * (piece === 2 ? 0.6 : 1) * (0.75 + 0.25 * valueNoise(v * 7 + pair * 3.1, a, 51 + piece));
const legPale = (_pair: number, piece: number): Much => (_p, v) => (piece === 0 ? 0.3 * smooth(0.9, 0.97, v) : piece === 1 ? 0.4 * smooth(0.14, 0.04, v) : 0.2 * smooth(0.12, 0.03, v));
/** Stiff, dark and long: she has more of them than a wolf spider, and they stand off her legs. */
const SPINE = plain(0.02, 0.014, 0.01, 0.4, 1), CLAWS = plain(0.016, 0.012, 0.009, 0.15, 1);

const legOf = (pair: number): LegLook => {
  const paint = (piece: number): Pick<LegPiece, 'paint'> => ({ paint: fur(legDark(pair, piece), piece === 2 ? 0.12 : 0.04, legPale(pair, piece)) }), hair = (piece: number): Painter => single(legDark(pair, piece), legPale(pair, piece));
  return {
    tile: 0.2, pipes: true, thick: [1, 0.96, 0.92, 1.06], hip: { thick: 0.066, from: 0.07, up: 0.006, ahead: 0.03 - 0.03 * pair, paint: fur(() => 0.3, 0.25) },
    pieces: [
      { ...paint(0), thick: [[-0.05, 0.046, 0.052], [0.2, 0.058, 0.07], [0.55, 0.055, 0.066], [0.88, 0.045, 0.052], [1.05, 0.041, 0.045]], round: [0.05, 0.05], bow: 0.014, tufts: [
        { many: 60, long: 0.05, wide: 0.0038, lies: 0.74, paint: hair(0) }, { many: 6, long: 0.13, wide: 0.006, lies: 0.4, paint: SPINE, where: (v, a) => (v > 0.25 && Math.sin(a) > -0.1 ? 1 : 0) },
      ] },
      { ...paint(1), thick: [[-0.06, 0.043, 0.048], [0.12, 0.048, 0.053], [0.27, 0.04, 0.044], [0.45, 0.043, 0.049], [0.86, 0.035, 0.039], [1.02, 0.03, 0.032]], round: [0.045, 0.035], tufts: [
        { many: 70, long: 0.046, wide: 0.0036, lies: 0.72, paint: hair(1) }, { many: 10, long: 0.14, wide: 0.006, lies: 0.36, paint: SPINE, where: (v) => (v > 0.3 ? 1 : 0) },
      ] },
      { ...paint(2), thick: [[-0.03, 0.027, 0.03], [0.2, 0.028, 0.031], [0.58, 0.023, 0.025], [0.68, 0.023, 0.024], [0.93, 0.018, 0.018], [1.0, 0.009, 0.008]], round: [0.027, 0.017], bow: 0.008, tufts: [
        { many: 56, long: 0.036, wide: 0.0034, lies: 0.7, paint: hair(2) }, { many: 8, long: 0.11, wide: 0.0055, lies: 0.4, paint: SPINE, where: (v) => (v > 0.05 && v < 0.6 ? 1 : 0) },
        { many: 12, long: 0.028, wide: 0.004, lies: 0.5, paint: CLAWS, where: (v, a) => (v > 0.88 && Math.sin(a) < 0.5 ? 1 : 0) },
      ] },
    ],
  };
};
const LEG = [legOf(0), legOf(1), legOf(2), legOf(3)] as const;

/** Eight small ones, all about alike, in two rows that bend forward so far that they look like three: two, four, two. */
const EYES: readonly Eye[] = [[0.021, 0.318, 0.803, 0.014, 6], [0.058, 0.33, 0.79, 0.014, 6], [0.03, 0.352, 0.783, 0.015, 8], [0.074, 0.358, 0.755, 0.015, 8]];

const jawHair = (v: number): number => smooth(0.62, 0.35, v);
const jawPaint = (out: Paint, v: number): void => {
  tint(out, [0.03, 0.016, 0.01], RUST, 0.6 * jawHair(v));
  out.relief = smooth(0.35, 0.6, v);
  out.gloss = 0.25 + 0.35 * smooth(0.4, 0.8, v);
  out.second = 0;
};
const JAWS: JawLook = {
  from: [0.06, 0.285, 0.76], to: [0.066, 0.09, 0.785], thick: [0.052, 0.05], swells: 0.04, paint: jawPaint, fang: [0.12, 0.02], tile: 0.2,
  hairs: [[50, 0.055, 0.004, 0.7, 20, plain(0.2, 0.08, 0.03, 0.15, 1), jawHair], [12, 0.05, 0.004, 0.35, 23, plain(0.17, 0.065, 0.024, 0.15, 1), (v) => smooth(0.75, 0.95, v)]],
};

const palpPale: Much = (_p, v) => 0.5 * smooth(0.6, 0.9, v), palpDark: Much = (_p, v, a) => 0.1 + 0.6 * smooth(0.42, 0.62, valueNoise(v * 4, a, 54));
const PALPS: PalpLook = {
  line: [[0.125, 0.235, 0.705], [0.17, 0.3, 0.95], [0.13, 0.08, 1.06]], thick: [[0.03, 0.036, 0.028], [0.027, 0.03, 0.021]], laps: 0.005, tile: 0.2,
  paint: [fur(palpDark, 0, palpPale), fur(palpDark, 0.1)], hairs: [[36, 0.046, 0.0036, 0.66, 30, single(palpDark, palpPale)], [48, 0.046, 0.0036, 0.62, 33, single(palpDark)]],
};

/** Her hind spinnerets, on her left: where the first piece begins and ends, where the second ends, and how thick each is. They stand a little apart and point up behind her. */
const SPINNERET = { from: [0.03, 0.272, -0.76], knee: [0.058, 0.29, -0.9], to: [0.082, 0.3, -1.05], thick: [0.03, 0.02] } as const;

/** One shape of her. `fine`: 1 for close by. */
function shape(rest: Rig, fine: number): Make {
  const m = new Make(rest, fine, LONG / 2, -LONG / 2), near = fine > 0.4, small = fine > 0.2, tile = 0.22;
  const front: Loft = { on: BODY, trunk: true, rows: 17, sides: 24, tile, at: trunkAt(FRONT), paint: fur(frontDark, 0, frontPale) }, back: Loft = { on: ABDOMEN, trunk: true, keeps: small ? 1.8 : 1.2, rows: 23, sides: 28, tile, at: trunkAt(BACK), paint: backPaint };
  m.loft(front);
  m.loft(back);
  // Her waist.
  m.loft({ on: BODY, trunk: true, rows: 3, sides: 8, tile, paint: plain(...COAT.bare, 0.4, 1), at: (out, v, a) => set(out, 0.046 * Math.cos(a), 0.262 + 0.046 * Math.sin(a), 0.128 - 0.096 * v) });
  // Her long spinnerets are seen from far off: that is how one knows her. The short ones under them only close by.
  const silk = fur(none, 0.3), { from, knee, to, thick } = SPINNERET;
  for (const s of [1, -1]) {
    m.thorn(ABDOMEN, v3(from[0] * s, from[1], from[2]), v3(knee[0] * s, knee[1], knee[2] - 0.03), thick[0], silk);
    m.thorn(ABDOMEN, v3(knee[0] * s, knee[1], knee[2] + 0.02), v3(to[0] * s, to[1], to[2]), thick[1], silk);
    if (small) m.thorn(ABDOMEN, v3(0.02 * s, 0.235, -0.77), v3(0.03 * s, 0.225, -0.85), 0.022, silk, { trunk: true });
  }
  eyes(m, EYES, eye(0.004, 0.0045, 0.004), near, small);
  jaws(m, JAWS, near, small);
  if (near) {
    m.hairs(front, { many: 300, long: 0.05, wide: 0.004, lies: 0.8, seed: 1, paint: single(frontDark, frontPale), where: (_v, _a, p) => (p.y > 0.23 && COAT.bald?.(p) !== true ? 1 : 0) });
    m.hairs(back, { many: 620, long: 0.06, wide: 0.0042, lies: 0.78, seed: 3, paint: single(backDark, backPale), where: (_v, _a, p) => (p.y > 0.2 ? 1 : 0.25) });
  }
  for (const s of [1, -1]) palp(m, s, near, PALPS);
  LEGS.forEach((leg, i) => limb(m, leg, i >> 1, LEG[i >> 1], near, small));
  return m;
}

/** How fine her shapes are: close by, and lighter and lighter. And the one that throws her shadow. */
const FINE = [1, 0.5, 0.26, 0.11, 0.05] as const, SHADE = 0.11;

/** All of them, the finest first. */
export const grassShapes = (rest: Rig): Steps<THREE.BufferGeometry[]> => shapesOf((fine) => shape(rest, fine), FINE, SHADE);
