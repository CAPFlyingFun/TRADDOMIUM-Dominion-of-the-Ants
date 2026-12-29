/**
 * THE CANE SPIDER'S BODY, worked out over the bones in `plan.ts`: a flat round shield of a front, a flat oval abdomen, and long legs that lie rather than stand.
 *
 * SHE IS BROWN, with a cream band under her eyes that is seen from afar when she looks at you, a pale rim round the shield, dark blocks two by two down her abdomen with bars behind them, and on her legs black flecks, each with a long bristle.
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
import { eye, eyes, furOf, hairOf, jaws, palp, spinnerets, tint, type Coat, type Eye, type JawLook, type Much, type PalpLook } from '../spider/shapes';
import type { Steps } from '../steps';
import { LEGS, LONG } from './plan';

/** Her second colour is dark, as the wolf spider's is. */
export const LOOK = Object.freeze<SkinLook>({ ...FURRY, second: [0.027, 0.0165, 0.0105], dips: 0.45, deep: 0.6, shine: [0.045, 0.04, 0.034], rough: [0.84, 0.06], mirror: 0.7, velvet: 0.3 });

/** Her front: z, half as wide, how high its edge is, its back over that, its belly under it. */
const FRONT: Trunk = {
  rows: [
    [1.25, 0.21, 0.37, 0.11, 0.1], [1.18, 0.29, 0.365, 0.145, 0.12], [1.04, 0.39, 0.36, 0.172, 0.14], [0.86, 0.46, 0.355, 0.186, 0.15], [0.66, 0.478, 0.35, 0.19, 0.155], [0.48, 0.43, 0.348, 0.175, 0.15], [0.36, 0.33, 0.345, 0.135, 0.125],
    [0.25, 0.18, 0.342, 0.08, 0.085],
  ],
  round: [0.08, 0.07], square: [0.94, 0.8, 0.9], sweeps: [-0.05, 0],
};
const BACK: Trunk = {
  rows: [
    [0.31, 0.1, 0.36, 0.07, 0.07], [0.23, 0.27, 0.37, 0.17, 0.14], [0.06, 0.41, 0.385, 0.25, 0.21], [-0.18, 0.485, 0.395, 0.295, 0.255], [-0.44, 0.5, 0.395, 0.305, 0.27], [-0.7, 0.455, 0.388, 0.285, 0.255], [-0.94, 0.35, 0.375, 0.225, 0.205],
    [-1.13, 0.215, 0.36, 0.145, 0.14], [-1.25, 0.1, 0.35, 0.075, 0.07],
  ],
  round: [0.12, 0.12], square: [0.95, 0.9, 1],
};

/** Warm brown, cream where she is pale, and nearly black flecks. Out there the sky takes some of the red away: these are redder than she looks. */
const COAT: Coat = { most: [0.147, 0.069, 0.0305], shade: [0.53, 0.355, 0.187], bare: [0.065, 0.029, 0.0135], second: [0.03, 0.0185, 0.0115], salt: 0.07, bald: (p) => p.z > 1.14 && p.y > 0.3 && Math.abs(p.x) < 0.24, gloss: 0.24 };
const fur = furOf(COAT), single = hairOf(COAT);

const patches = ({ x, y, z }: Readonly<Vec3>, size: number, salt: number): number => valueNoise((x + y * 0.7) / size, (z - y * 0.3) / size, salt);

/** The band under her eyes, and the rim of her shield. */
const frontPale: Much = (p) => {
  const face = smooth(1.13, 1.19, p.z) * smooth(0.425, 0.4, p.y) * smooth(0.27, 0.3, p.y), wide = 0.478 * Math.sqrt(Math.max(0.05, 1 - ((p.z - 0.72) / 0.6) ** 2)), rim = smooth(0.74, 0.88, Math.abs(p.x) / wide) * smooth(0.3, 0.35, p.y) * smooth(0.28, 0.4, p.z);
  return Math.max(face, 0.7 * rim * (0.75 + 0.5 * patches(p, 0.09, 61)));
};
const frontDark: Much = (p) => {
  const pale = frontPale(p, 0, 0), a = Math.atan2(Math.abs(p.x), p.z - 0.56), rays = 0.5 + 0.5 * Math.cos(a * 9), away = Math.hypot(p.x, p.z - 0.56), pit = smooth(0.035, 0.015, Math.abs(p.x)) * smooth(0.68, 0.62, p.z) * smooth(0.42, 0.48, p.z);
  // A dark pit in the middle, and dark rays out from there to the rim.
  return Math.min(1, Math.max(pit * smooth(0.45, 0.5, p.y), (1 - pale) * (0.1 + 0.62 * rays * smooth(0.05, 0.12, away) * smooth(0.42, 0.26, away) + 0.4 * smooth(0.5, 0.75, patches(p, 0.1, 62)))));
};
/** Down her abdomen two rows of blocks, a pale line between them, and bars that go round her behind. */
const BLOCKS = [[0.0, 0.1], [-0.21, 0.125], [-0.42, 0.12], [-0.61, 0.1]] as const, BARS = [-0.79, -0.92, -1.04, -1.14] as const;
const backDark: Much = (p) => {
  const x = Math.abs(p.x), up = smooth(0.46, 0.56, p.y);
  let dark = 0;
  for (const [at, half] of BLOCKS) dark = Math.max(dark, up * smooth(0.082, 0.056, Math.abs(p.z - at + 0.12 * x)) * smooth(0.016, 0.036, x) * smooth(half * 1.3, half, x));
  // The bars bend forward at her sides.
  for (const at of BARS) dark = Math.max(dark, 0.95 * smooth(0.045, 0.02, Math.abs(p.z - at - 0.28 * x)) * smooth(0.22, 0.3, p.y));
  return Math.max(dark, 0.06 + 0.6 * smooth(0.54, 0.7, patches(p, 0.1, 63) * 0.7 + patches(p, 0.045, 64) * 0.3) * (1 - 0.6 * up));
};
const backPale: Much = (p) => {
  const x = Math.abs(p.x), up = smooth(0.48, 0.56, p.y) * smooth(-0.85, -0.7, p.z);
  return Math.max(0.6 * up * smooth(0.24, 0.17, x), 0.3 * smooth(0.55, 0.75, patches(p, 0.14, 65)));
};

const legDark = (pair: number, piece: number): Much => (_p, v, a) => 0.08 + 0.62 * smooth(0.5, 0.68, valueNoise(v * 7 + pair * 9.1 + piece * 4.7, Math.cos(a) * 0.9 + piece * 6.1, 71)) + (piece === 2 ? 0.4 * smooth(0.72, 0.9, v) : 0);
const legPale = (piece: number): Much => (_p, v) => (piece === 0 ? 0.25 * smooth(0.4, 0.1, v) : piece === 1 ? 0.3 * smooth(0.3, 0.2, v) * smooth(0.04, 0.1, v) : 0.25 * smooth(0.2, 0.05, v));
/** Her bristles, the black flecks they stand in, and the brushes on her feet with which she runs up a wall. */
const BRISTLE = plain(0.014, 0.01, 0.008, 0.4, 1), FLECK = plain(0.024, 0.015, 0.01, 0.2, 1), BRUSH = plain(0.02, 0.014, 0.011, 0.12, 1);
const above = (_v: number, a: number): number => (Math.sin(a) > -0.35 ? 1 : 0);

const legOf = (pair: number): LegLook => {
  const paint = (piece: number): Pick<LegPiece, 'paint'> => ({ paint: fur(legDark(pair, piece), piece === 2 ? 0.1 : 0, legPale(piece)) }), hair = (piece: number): Painter => single(legDark(pair, piece), legPale(piece));
  return {
    tile: 0.34, pipes: true, thick: [1, 1.05, 0.96, 1], hip: { thick: 0.115, from: 0.14, up: -0.01, ahead: 0.05 - 0.05 * pair, paint: fur(() => 0.25, 0.2) },
    pieces: [
      { ...paint(0), thick: [[-0.03, 0.09, 0.09], [0.16, 0.118, 0.118], [0.5, 0.112, 0.112], [0.9, 0.084, 0.086], [1.03, 0.076, 0.076]], round: [0.1, 0.1], bow: 0.03, tufts: [
        { many: 66, long: 0.07, wide: 0.0056, lies: 0.8, paint: hair(0) }, { many: 7, long: 0.22, wide: 0.0095, lies: 0.4, paint: BRISTLE, where: above }, { many: 26, long: 0.05, wide: 0.034, lies: 0.97, paint: FLECK, where: above },
      ] },
      { ...paint(1), thick: [[-0.04, 0.078, 0.082], [0.1, 0.088, 0.09], [0.22, 0.07, 0.072], [0.42, 0.074, 0.077], [0.88, 0.055, 0.057], [1.01, 0.048, 0.05]], round: [0.09, 0.07], tufts: [
        { many: 78, long: 0.066, wide: 0.0054, lies: 0.78, paint: hair(1) }, { many: 9, long: 0.24, wide: 0.0095, lies: 0.36, paint: BRISTLE, where: (v) => (v > 0.26 ? 1 : 0) }, { many: 22, long: 0.045, wide: 0.03, lies: 0.97, paint: FLECK, where: above },
      ] },
      { ...paint(2), thick: [[-0.02, 0.042, 0.045], [0.2, 0.041, 0.044], [0.62, 0.034, 0.036], [0.72, 0.042, 0.041], [0.95, 0.037, 0.034], [1, 0.02, 0.017]], round: [0.05, 0.035], bow: 0.015, tufts: [
        { many: 50, long: 0.052, wide: 0.005, lies: 0.74, paint: hair(2) }, { many: 5, long: 0.18, wide: 0.0085, lies: 0.36, paint: BRISTLE, where: (v) => (v < 0.6 ? 1 : 0) },
        { many: 46, long: 0.05, wide: 0.0068, lies: 0.45, paint: BRUSH, where: (v, a) => (v > 0.7 && Math.sin(a) < 0.45 ? 1 : 0) },
      ] },
    ],
  };
};
const LEG = [legOf(0), legOf(1), legOf(2), legOf(3)] as const;

/** Both rows curve back. */
const EYES: readonly Eye[] = [[0.0385, 0.432, 1.226, 0.021, 6], [0.108, 0.437, 1.205, 0.033, 9], [0.052, 0.487, 1.178, 0.026, 8], [0.196, 0.482, 1.125, 0.034, 9]];

const jawPaint = (out: Paint, v: number): void => {
  tint(out, [0.075, 0.032, 0.016], [0.02, 0.009, 0.007], smooth(0.25, 0.75, v));
  out.relief = 1;
  out.gloss = 0.45;
  out.second = 0;
};
const JAWS: JawLook = {
  from: [0.105, 0.38, 1.2], to: [0.112, 0.1, 1.235], thick: [0.098, 0.088], swells: 0.07, paint: jawPaint, fang: [0.17, 0.03], tile: 0.3,
  hairs: [[44, 0.07, 0.0055, 0.72, 20, plain(0.24, 0.16, 0.09, 0.15, 1)], [18, 0.075, 0.006, 0.3, 23, plain(0.2, 0.075, 0.03, 0.15, 1), (v) => smooth(0.75, 0.95, v)]],
};

const palpDark: Much = (_p, v, a) => 0.08 + 0.45 * smooth(0.5, 0.7, valueNoise(v * 4, a, 74)), palpEnd: Much = (_p, v) => 0.15 + 0.7 * smooth(0.6, 0.85, v), palpPale: Much = (_p, v) => 0.4 * smooth(0.6, 0.9, v);
const PALPS: PalpLook = {
  line: [[0.22, 0.33, 1.1], [0.32, 0.4, 1.48], [0.26, 0.08, 1.72]], thick: [[0.048, 0.056, 0.044], [0.042, 0.044, 0.038]], laps: 0.008, tile: 0.3,
  paint: [fur(palpDark, 0, palpPale), fur(palpEnd, 0.1)], hairs: [[44, 0.07, 0.0054, 0.66, 30, single(palpDark, palpPale)], [70, 0.07, 0.0054, 0.6, 33, single(palpEnd)]],
};

/** One shape of her. `fine`: 1 for close by. */
function shape(rest: Rig, fine: number): Make {
  const m = new Make(rest, fine, LONG / 2, -LONG / 2), near = fine > 0.4, small = fine > 0.2, tile = 0.34;
  const front: Loft = { on: BODY, trunk: true, rows: 16, sides: 26, tile, at: trunkAt(FRONT), paint: fur(frontDark, 0, frontPale) }, back: Loft = { on: ABDOMEN, trunk: true, keeps: small ? 1.8 : 1.2, rows: 31, sides: 26, tile, at: trunkAt(BACK), paint: fur(backDark, 0, backPale) };
  m.loft(front);
  m.loft(back);
  // Her waist.
  m.loft({ on: BODY, trunk: true, rows: 3, sides: 8, tile, paint: plain(...COAT.bare, 0.4, 1), at: (out, v, a) => set(out, 0.08 * Math.cos(a), 0.35 + 0.07 * Math.sin(a), 0.36 - 0.16 * v) });
  if (small) spinnerets(m, ABDOMEN, [[0.036, 0.36], 0.315], -1.2, -1.31, 0.032, 1.35, fur(() => 0.3, 0.4));
  eyes(m, EYES, eye(0.004, 0.0045, 0.0045), near, small);
  jaws(m, JAWS, near, small);
  if (near) {
    m.hairs(front, { many: 330, long: 0.07, wide: 0.006, lies: 0.82, seed: 1, paint: single(frontDark, frontPale), where: (_v, _a, p) => (p.y > 0.33 && COAT.bald?.(p) !== true ? 1 : 0) });
    // The fringe under her eyes, over her jaws.
    m.hairs(front, { many: 260, long: 0.09, wide: 0.0062, lies: -0.55, seed: 2, paint: single(() => 0, () => 1), where: (v, _a, p) => (v < 0.12 && p.y > 0.3 && p.y < 0.41 ? 1 : 0) });
    m.hairs(back, { many: 700, long: 0.075, wide: 0.0062, lies: 0.82, seed: 3, paint: single(backDark, backPale), where: (_v, _a, p) => (p.y > 0.3 ? 1 : 0.3) });
  }
  for (const s of [1, -1]) palp(m, s, near, PALPS);
  LEGS.forEach((leg, i) => limb(m, leg, i >> 1, LEG[i >> 1], near, small));
  return m;
}

/** How fine her shapes are: close by, and lighter and lighter. And the one that throws her shadow. */
const FINE = [1, 0.5, 0.26, 0.11, 0.05] as const, SHADE = 0.11;

/** All of them, the finest first. */
export const caneShapes = (rest: Rig): Steps<THREE.BufferGeometry[]> => shapesOf((fine) => shape(rest, fine), FINE, SHADE);
