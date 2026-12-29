/**
 * THE WOLF SPIDER'S BODY, worked out over the bones in `plan.ts`: a long oval front that is high and narrow where her eyes are, strong jaws with reddish hair, a big egg of an abdomen, and eight stout legs with spines.
 *
 * SHE IS THE COLOUR OF THE GROUND: grey-brown, a pale band from her eyes to the end of her front with dark to both sides of it and rays running out from the middle, a dark mark along the front of her abdomen, dark chevrons behind that, and
 * patches everywhere, on her legs too. From above one hardly sees her as long as she keeps still. Below she is black, but for her breast between the legs. That is orange, and is seen when she rears.
 *
 * Pure but for three's geometry.
 */
import type * as THREE from 'three';
import { valueNoise } from '../../../engine/world/random';
import { set, type Vec3 } from '../../vec';
import { Make, plain, shapesOf, smooth, trunkAt, type Loft, type Paint, type Painter, type Trunk } from '../make';
import type { Rig } from '../rig';
import type { SkinLook } from '../skin';
import { ABDOMEN, BODY } from '../spider/frame';
import { FURRY } from '../spider/fur';
import { limb, type LegLook, type LegPiece } from '../spider/limb';
import { eye, eyes, furOf, hairOf, jaws, none, palp, spinnerets, tint, type Coat, type Eye, type JawLook, type Much, type PalpLook } from '../spider/shapes';
import type { Steps } from '../steps';
import { LEGS, LONG } from './plan';

/** Her second colour is dark: that is what her patches are made of, hair by hair. */
export const LOOK = Object.freeze<SkinLook>({ ...FURRY, second: [0.026, 0.0165, 0.0102], dips: 0.4, shine: [0.04, 0.036, 0.032], rough: [0.92, 0.06], mirror: 0.6, velvet: 0.3 });

/** Her front: z, half as wide, how high its edge is, its back over that, its belly under it. */
const FRONT: Trunk = {
  rows: [
    [1.25, 0.19, 0.46, 0.15, 0.1], [1.19, 0.232, 0.455, 0.2, 0.14], [1.05, 0.275, 0.445, 0.232, 0.165], [0.88, 0.33, 0.43, 0.235, 0.18], [0.68, 0.41, 0.41, 0.23, 0.19], [0.5, 0.435, 0.4, 0.222, 0.195], [0.32, 0.4, 0.395, 0.19, 0.18],
    [0.19, 0.29, 0.39, 0.135, 0.15], [0.1, 0.16, 0.385, 0.08, 0.1],
  ],
  round: [0.1, 0.07], square: [0.88, 0.84, 1], sweeps: [-0.06, 0],
};
const BACK: Trunk = {
  rows: [
    [0.14, 0.09, 0.42, 0.07, 0.07], [0.06, 0.25, 0.44, 0.19, 0.16], [-0.1, 0.375, 0.465, 0.3, 0.25], [-0.32, 0.455, 0.485, 0.365, 0.315], [-0.58, 0.475, 0.49, 0.375, 0.335], [-0.82, 0.43, 0.475, 0.335, 0.305], [-1.03, 0.325, 0.445, 0.25, 0.235],
    [-1.17, 0.2, 0.41, 0.155, 0.15], [-1.25, 0.1, 0.39, 0.08, 0.08],
  ],
  round: [0.12, 0.12], square: [0.98, 0.96, 1],
};

/** Grey-brown, and cream where she is pale, with dark umber in both. Bare skin is nearly black. */
const COAT: Coat = { most: [0.118, 0.073, 0.042], shade: [0.4, 0.305, 0.2], bare: [0.017, 0.011, 0.008], second: [0.03, 0.0185, 0.0112], salt: 0.14, bald: (p) => p.z > 1.13 && p.y > 0.42 && p.y < 0.63 && Math.abs(p.x) < 0.15, gloss: 0.2 };
const fur = furOf(COAT), single = hairOf(COAT);
/** The hair on her jaws, and the skin of her breast. */
const RUST = [0.17, 0.052, 0.014] as const, BREAST = [0.21, 0.072, 0.018] as const;

/** Patches of about `size` cm, 0..1, going on over her edge and down her side. */
const patches = ({ x, y, z }: Readonly<Vec3>, size: number, salt: number): number => valueNoise((x + y * 0.8) / size, (z - y * 0.35) / size, salt);
/** Dark in patches: so much of her, and never quite all of it nor nothing. */
const mottled = (p: Readonly<Vec3>, size: number, salt: number, much: number): number => 0.12 + 0.76 * smooth(1.02 - much, 0.84 - much, 1 - (patches(p, size, salt) * 0.68 + patches(p, size * 0.45, salt + 1) * 0.32));

/** Her front is dark but for a pale band down the middle, one along either edge, and rays between them that run out from a dark pit. */
const band = (p: Readonly<Vec3>): number => {
  const x = Math.abs(p.x), wide = 0.055 + 0.075 * Math.exp(-(((p.z - 0.86) / 0.24) ** 2)) + 0.02 * smooth(0.45, 0.2, p.z);
  return smooth(0.5, 0.56, p.y) * (1 - smooth(wide * 0.75, wide * 1.35, x + 0.02 * (patches(p, 0.07, 32) - 0.5))) * (1 - 0.8 * smooth(0.03, 0.012, x) * smooth(0.54, 0.48, p.z) * smooth(0.34, 0.4, p.z));
};
const frontPale: Much = (p) => Math.max(0.9 * band(p), 0.5 * smooth(0.34, 0.38, p.y) * smooth(0.47, 0.43, p.y) * smooth(0.18, 0.26, Math.abs(p.x)));
const frontDark: Much = (p) => {
  const rays = 0.5 + 0.5 * Math.cos(Math.atan2(Math.abs(p.x), p.z - 0.42) * 9 + 0.6), away = smooth(0.05, 0.2, Math.hypot(p.x, p.z - 0.42)), down = smooth(0.52, 0.42, p.y);
  return (1 - 0.95 * band(p)) * (down * mottled(p, 0.12, 31, 0.5) + (1 - down) * (0.86 - 0.5 * rays * away * smooth(1.12, 0.95, p.z))) * smooth(1.2, 1.1, p.z + 0.4 * smooth(0.6, 0.5, p.y) - 0.4);
};
/** Her abdomen: a dark mark along its front half with a pale edge, dark chevrons behind that, each with a pale spot at either end, and patches everywhere. */
function marks(p: Readonly<Vec3>): { readonly dark: number; readonly pale: number } {
  const x = Math.abs(p.x), up = smooth(0.6, 0.72, p.y), t = (0.06 - p.z) / 0.52, wide = t > 0 && t < 1 ? 0.1 * Math.sin(Math.PI * t ** 0.75) + 0.012 : 0;
  let dark = up * smooth(wide * 1.12, wide * 0.8, x) * (wide > 0 ? 1 : 0), pale = up * (wide > 0 ? 1 : 0) * Math.exp(-(((x - wide * 1.35) / 0.034) ** 2));
  for (let i = 0; i < 4; i += 1) {
    const at = -0.52 - 0.155 * i, half = 0.27 - 0.045 * i, off = p.z - at + x * 0.42;
    dark = Math.max(dark, up * smooth(0.046, 0.02, Math.abs(off)) * smooth(half * 1.1, half * 0.85, x));
    pale = Math.max(pale, up * Math.exp(-(((off + 0.062) / 0.028) ** 2) - (((x - half * 0.62) / (half * 0.42)) ** 2)));
  }
  return { dark, pale };
}
const backPale: Much = (p) => 0.85 * marks(p).pale;
const backDark: Much = (p) => {
  const { dark, pale } = marks(p);
  return Math.max(dark, (1 - pale) * mottled(p, 0.105, 41, 0.53 - 0.1 * smooth(0.7, 0.8, p.y)));
};

/** Her front from below: her breast is a shield between her hips. */
const frontPaint: Painter = (out, v, a, p, n) => {
  fur(frontDark, 0, frontPale)(out, v, a, p, n);
  const breast = smooth(0.02, 0.1, -n.y) * smooth(0.27, 0.2, Math.abs(p.x)) * smooth(0.3, 0.38, p.z) * smooth(1.0, 0.9, p.z) * smooth(0.36, 0.3, p.y);
  if (breast <= 0) return;
  tint(out, [out.r, out.g, out.b], BREAST, breast);
  out.second *= 1 - breast;
};

/** Patches along a leg that go most of the way round it, and a pale end to every piece. */
const legDark = (pair: number, piece: number): Much => (_p, v, a) => 0.1 + 0.82 * smooth(0.4, 0.58, 0.74 * valueNoise(v * 5.1 + pair * 11.3 + piece * 4.1, Math.cos(a) * 0.7 + piece * 7.1, 51) + 0.26 * valueNoise(v * 8 + pair * 5.7, Math.sin(a) * 1.2 + piece * 3.3, 52));
const legPale = (_pair: number, piece: number): Much => (_p, v) => (piece === 0 ? 0.35 * smooth(0.86, 0.95, v) : piece === 1 ? 0.45 * smooth(0.3, 0.26, v) * smooth(0.16, 0.22, v) : 0.3 * smooth(0.12, 0.03, v));
/** Stiff, black and long. */
const SPINE = plain(0.012, 0.009, 0.007, 0.4, 1), CLAWS = plain(0.014, 0.011, 0.009, 0.15, 1);

const legOf = (pair: number): LegLook => {
  const paint = (piece: number): Pick<LegPiece, 'paint'> => ({ paint: fur(legDark(pair, piece), piece === 2 ? 0.12 : 0, legPale(pair, piece)) }), hair = (piece: number): Painter => single(legDark(pair, piece), legPale(pair, piece));
  return {
    tile: 0.32, pipes: true, thick: [1.04, 1, 0.94, 1.08], hip: { thick: 0.125, from: 0.12, up: 0.01, ahead: 0.05 - 0.05 * pair, paint: fur(() => 0.5, 0.25) },
    pieces: [
      { ...paint(0), thick: [[-0.05, 0.088, 0.1], [0.2, 0.116, 0.142], [0.55, 0.112, 0.138], [0.88, 0.09, 0.106], [1.05, 0.082, 0.09]], round: [0.1, 0.1], bow: 0.025, tufts: [
        { many: 92, long: 0.082, wide: 0.0058, lies: 0.74, paint: hair(0) }, { many: 5, long: 0.17, wide: 0.0095, lies: 0.45, paint: SPINE, where: (v, a) => (v > 0.25 && Math.sin(a) > -0.1 ? 1 : 0) },
      ] },
      { ...paint(1), thick: [[-0.06, 0.088, 0.098], [0.12, 0.098, 0.108], [0.27, 0.08, 0.088], [0.45, 0.09, 0.103], [0.86, 0.072, 0.08], [1.02, 0.061, 0.066]], round: [0.09, 0.07], tufts: [
        { many: 106, long: 0.076, wide: 0.0056, lies: 0.72, paint: hair(1) }, { many: 9, long: 0.19, wide: 0.0095, lies: 0.4, paint: SPINE, where: (v) => (v > 0.32 ? 1 : 0) },
      ] },
      { ...paint(2), thick: [[-0.03, 0.055, 0.06], [0.2, 0.058, 0.063], [0.58, 0.047, 0.05], [0.68, 0.048, 0.05], [0.93, 0.038, 0.037], [1.0, 0.019, 0.017]], round: [0.055, 0.035], bow: 0.012, tufts: [
        { many: 84, long: 0.06, wide: 0.0052, lies: 0.7, paint: hair(2) }, { many: 7, long: 0.15, wide: 0.0085, lies: 0.42, paint: SPINE, where: (v) => (v > 0.05 && v < 0.6 ? 1 : 0) },
        { many: 16, long: 0.045, wide: 0.0062, lies: 0.5, paint: CLAWS, where: (v, a) => (v > 0.88 && Math.sin(a) < 0.5 ? 1 : 0) },
      ] },
    ],
  };
};
const LEG = [legOf(0), legOf(1), legOf(2), legOf(3)] as const;

/** Four small ones in a row, two like headlights over them, and two that look up from the back of her head. */
const EYES: readonly Eye[] = [[0.029, 0.468, 1.232, 0.021, 6], [0.078, 0.466, 1.212, 0.018, 6], [0.078, 0.549, 1.193, 0.056, 14], [0.142, 0.628, 1.035, 0.046, 12]];

const jawHair = (v: number): number => smooth(0.62, 0.35, v);
const jawPaint = (out: Paint, v: number): void => {
  tint(out, [0.012, 0.008, 0.007], RUST, 0.75 * jawHair(v));
  out.relief = smooth(0.35, 0.6, v);
  out.gloss = 0.25 + 0.35 * smooth(0.4, 0.8, v);
  out.second = 0;
};
const JAWS: JawLook = {
  from: [0.1, 0.45, 1.185], to: [0.108, 0.13, 1.23], thick: [0.094, 0.092], swells: 0.075, paint: jawPaint, fang: [0.2, 0.034], tile: 0.3,
  hairs: [[90, 0.09, 0.0062, 0.7, 20, plain(0.24, 0.078, 0.022, 0.15, 1), jawHair], [18, 0.08, 0.006, 0.35, 23, plain(0.2, 0.06, 0.018, 0.15, 1), (v) => smooth(0.75, 0.95, v)]],
};

const palpPale: Much = (_p, v) => 0.6 * smooth(0.6, 0.9, v), palpDark: Much = (_p, v, a) => 0.1 + 0.7 * smooth(0.42, 0.62, valueNoise(v * 4, a, 54));
const PALPS: PalpLook = {
  line: [[0.2, 0.37, 1.1], [0.27, 0.47, 1.5], [0.2, 0.11, 1.68]], thick: [[0.05, 0.062, 0.048], [0.046, 0.05, 0.036]], laps: 0.008, tile: 0.3,
  paint: [fur(palpDark, 0, palpPale), fur(palpDark, 0.1)], hairs: [[60, 0.075, 0.0056, 0.66, 30, single(palpDark, palpPale)], [80, 0.075, 0.0056, 0.62, 33, single(palpDark)]],
};

/** One shape of her. `fine`: 1 for close by. */
function shape(rest: Rig, fine: number): Make {
  const m = new Make(rest, fine, LONG / 2, -LONG / 2), near = fine > 0.4, small = fine > 0.2, tile = 0.34;
  const front: Loft = { on: BODY, trunk: true, rows: 17, sides: 24, tile, at: trunkAt(FRONT), paint: frontPaint }, back: Loft = { on: ABDOMEN, trunk: true, keeps: small ? 1.8 : 1.2, rows: 23, sides: 28, tile, at: trunkAt(BACK), paint: fur(backDark, 0, backPale) };
  m.loft(front);
  m.loft(back);
  // Her waist.
  m.loft({ on: BODY, trunk: true, rows: 3, sides: 8, tile, paint: plain(...COAT.bare, 0.4, 1), at: (out, v, a) => set(out, 0.075 * Math.cos(a), 0.41 + 0.075 * Math.sin(a), 0.2 - 0.15 * v) });
  if (small) spinnerets(m, ABDOMEN, [[0.04, 0.4], 0.35], -1.2, -1.31, 0.034, 1.35, fur(none, 0.4));
  eyes(m, EYES, eye(0.004, 0.0045, 0.004), near, small);
  jaws(m, JAWS, near, small);
  if (near) {
    m.hairs(front, { many: 430, long: 0.085, wide: 0.0062, lies: 0.78, seed: 1, paint: single(frontDark, frontPale), where: (_v, _a, p) => (p.y > 0.36 && COAT.bald?.(p) !== true ? 1 : 0) });
    // What stands up between her eyes and along the edge of her head.
    m.hairs(front, { many: 210, long: 0.1, wide: 0.006, lies: -0.1, seed: 2, paint: single(frontDark, frontPale), where: (_v, _a, p) => (p.z > 0.95 && p.z < 1.16 && p.y > 0.56 ? 0.9 : 0) });
    m.hairs(back, { many: 860, long: 0.095, wide: 0.0064, lies: 0.8, seed: 3, paint: single(backDark, backPale), where: (_v, _a, p) => (p.y > 0.3 ? 1 : 0.25) });
  }
  for (const s of [1, -1]) palp(m, s, near, PALPS);
  LEGS.forEach((leg, i) => limb(m, leg, i >> 1, LEG[i >> 1], near, small));
  return m;
}

/** How fine her shapes are: close by, and lighter and lighter. And the one that throws her shadow. */
const FINE = [1, 0.5, 0.26, 0.11, 0.05] as const, SHADE = 0.11;

/** All of them, the finest first. */
export const wolfShapes = (rest: Rig): Steps<THREE.BufferGeometry[]> => shapesOf((fine) => shape(rest, fine), FINE, SHADE);
