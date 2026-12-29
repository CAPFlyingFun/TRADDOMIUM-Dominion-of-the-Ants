/**
 * THE CELLAR SPIDER'S BODY, worked out over the bones in `plan.ts`: a round flat front no bigger than a seed, a long narrow abdomen, and eight legs as thin as hairs.
 *
 * SHE IS PALE, as if there were little in her: the colour of old paper, with a grey smudge down the middle of her front, faint grey patches along her back, and dark rings with a white edge at her knees. So she is hard to see until she moves.
 *
 * HER LEGS ARE THE MOST OF HER and thinner than anything else in the game. The lighter a shape is the thicker they are drawn on it, or from two hands' breadths on there would be a row of dots instead of each, and then nothing left of her but her body (`WIDER`).
 *
 * Pure but for three's geometry.
 */
import type * as THREE from 'three';
import { valueNoise } from '../../../engine/world/random';
import { set } from '../../vec';
import { Make, shapesOf, smooth, trunkAt, type Loft, type Paint, type Painter, type Trunk } from '../make';
import type { Rig } from '../rig';
import type { SkinLook } from '../skin';
import { ABDOMEN, BODY } from '../spider/frame';
import { FURRY } from '../spider/fur';
import { limb, type LegLook } from '../spider/limb';
import { eye, eyes, jaws, palp, spinnerets, tint, type Colour, type Eye, type JawLook, type Much, type PalpLook } from '../spider/shapes';
import type { Steps } from '../steps';
import { LEGS, LONG } from './plan';

/** Bare and dull, and her second colour is the grey of her marks. */
export const LOOK = Object.freeze<SkinLook>({ ...FURRY, second: [0.105, 0.086, 0.066], edge: 0.3, flecks: 0, dips: 0.82, deep: 0.35, shine: [0.045, 0.043, 0.04], rough: [0.62, 0.08], mirror: 0.8, velvet: 0.55, flesh: [0.44, 0.36, 0.24] });

/** Her front: z, half as wide, how high its edge is, its back over that, its belly under it. Her eyes stand on a little hill at the front of it. */
const FRONT: Trunk = {
  rows: [[0.3, 0.025, 0.452, 0.026, 0.02], [0.288, 0.038, 0.452, 0.04, 0.024], [0.265, 0.056, 0.45, 0.041, 0.028], [0.235, 0.079, 0.448, 0.034, 0.031], [0.2, 0.089, 0.447, 0.031, 0.033], [0.165, 0.085, 0.447, 0.028, 0.031], [0.135, 0.062, 0.449, 0.022, 0.025], [0.115, 0.03, 0.452, 0.014, 0.017]],
  round: [0.018, 0.02], square: [0.95, 0.95, 1],
};
const BACK: Trunk = {
  rows: [[0.13, 0.018, 0.463, 0.017, 0.016], [0.108, 0.043, 0.467, 0.043, 0.039], [0.06, 0.063, 0.471, 0.066, 0.059], [-0.01, 0.068, 0.471, 0.071, 0.064], [-0.09, 0.0635, 0.469, 0.066, 0.06], [-0.17, 0.058, 0.468, 0.061, 0.055], [-0.24, 0.047, 0.467, 0.05, 0.045], [-0.282, 0.029, 0.465, 0.032, 0.028], [-0.3, 0.013, 0.463, 0.014, 0.013]],
  round: [0.016, 0.022], square: [1, 1, 1],
};

const PAPER: Colour = [0.42, 0.345, 0.24], PALE: Colour = [0.55, 0.49, 0.375], STRAW: Colour = [0.27, 0.2, 0.115], WHITE: Colour = [0.56, 0.52, 0.42], KNEE: Colour = [0.05, 0.034, 0.02];
const skin = (from: Colour, to: Colour, how: Much, grey: Much, gloss = 0.35): Painter => (out, v, a, p) => {
  tint(out, from, to, how(p, v, a));
  out.relief = 1;
  out.gloss = gloss;
  out.second = grey(p, v, a);
};
const no: Much = () => 0;
const HAIR: Painter = (out) => {
  tint(out, STRAW, STRAW, 0);
  out.relief = 1;
  out.gloss = 0.2;
  out.second = 0;
};

/** The smudge down the middle of her front, broad behind and forked before. */
const frontPaint = skin(PAPER, PALE, (p) => smooth(0.03, 0.075, Math.abs(p.x)), (p) => 0.92 * smooth(0.045, 0.024, Math.abs(p.x) + 0.02 * smooth(0.2, 0.26, p.z)) * smooth(0.455, 0.47, p.y) + 0.6 * smooth(0.425, 0.418, p.y) * smooth(0.05, 0.03, Math.abs(p.x)));
/** Pairs of grey patches along her back, one behind the other, and the vessel between them. */
const backPaint = skin(PAPER, PALE, (p) => 0.35 + 0.5 * valueNoise(p.x / 0.05 + 3, p.z / 0.06, 91), (p) => {
  const x = Math.abs(p.x), over = smooth(0.478, 0.5, p.y), row = 0.5 + 0.5 * Math.cos((p.z - 0.03) * 78), patch = row * smooth(0.058, 0.03, Math.abs(x - 0.03) + 0.012);
  return Math.max(over * (0.85 * patch * smooth(-0.29, -0.2, p.z) * smooth(0.1, 0.06, p.z)), over * 0.55 * smooth(0.0085, 0.003, x) * smooth(-0.15, -0.05, p.z), 0.5 * smooth(0.425, 0.41, p.y) * smooth(0.022, 0.012, x));
}, 0.42);

/** How fine her shapes are: close by, and lighter and lighter. And the one that throws her shadow. */
const FINE = [1, 0.5, 0.26, 0.11, 0.05] as const, SHADE = 0.1;
/** So many times as thick her legs are on each of them, and in her shadow, and her feet, which are the thinnest of all, so many times more. */
const WIDER: Readonly<Record<number, readonly [leg: number, foot: number]>> = { 1: [1, 1], 0.5: [1.45, 1.15], 0.26: [2, 1.5], 0.11: [3, 1.8], 0.05: [4.2, 2], [SHADE]: [1.45, 1] };
const legOf = (pair: number, [wider, foot]: readonly [number, number]): LegLook => {
  // Dark at the knee and at the ankle, and white right before that.
  const joints = (at: number, way: 1 | -1): Much => (_p, v) => smooth(at - 0.035 * way, at, v), white = (from: number, to: number): Much => (_p, v) => smooth(from - 0.02, from, v) * (1 - smooth(to, to + 0.02, v));
  const straw = (dark: Much, light: Much): Painter => (out, v, a, p) => {
    tint(out, STRAW, WHITE, 0.75 * light(p, v, a));
    tint(out, [out.r, out.g, out.b], KNEE, 0.85 * dark(p, v, a));
    out.relief = 1;
    out.gloss = 0.36;
    out.second = 0;
  };
  const k = [1.06, 1, 0.96, 1][pair] * wider;
  return {
    tile: 0.1, pipes: true, thick: [k, k, k, k], sides: [6, 5, 5], hip: { thick: 0.0155 / Math.sqrt(wider), from: 0.02, up: -0.006, ahead: 0.008 - 0.006 * pair, paint: skin(PAPER, PALE, () => 0.3, no) },
    pieces: [
      { paint: straw(joints(0.965, 1), white(0.9, 0.945)), thick: [[-0.01, 0.0088, 0.0092], [0.1, 0.0094, 0.0098], [0.5, 0.008, 0.0083], [0.95, 0.0074, 0.0076], [1.005, 0.0082, 0.0084]], round: [0.012, 0.01], bow: 0.03, tufts: [{ many: 26, long: 0.017, wide: 0.0012, lies: 0.45, paint: HAIR }] },
      { paint: straw((p, v, a) => Math.max(1 - smooth(0.03, 0.055, v), joints(0.985, 1)(p, v, a)), white(0.925, 0.965)), thick: [[-0.008, 0.0082, 0.0086], [0.045, 0.0084, 0.0088], [0.08, 0.0068, 0.007], [0.5, 0.0061, 0.0063], [1.004, 0.0058, 0.0059]], round: [0.01, 0.008], tufts: [{ many: 26, long: 0.016, wide: 0.0012, lies: 0.45, paint: HAIR }] },
      { paint: straw((_p, v) => 0.5 * (1 - smooth(0.0, 0.025, v)), no), thick: ([[-0.003, 0.0055, 0.0056], [0.3, 0.0046, 0.0047], [0.8, 0.0034, 0.0034], [0.98, 0.0028, 0.0028], [1, 0.0018, 0.0018]] as const).map(([along, wide, high]) => [along, wide * foot, high * foot] as const), round: [0.007, 0.006], bow: -0.045, tufts: [{ many: 30, long: 0.012, wide: 0.0011, lies: 0.5, paint: HAIR }] },
    ],
  };
};
const LEG = new Map([...FINE, SHADE].map((fine) => [fine as number, [0, 1, 2, 3].map((pair) => legOf(pair, WIDER[fine]))]));

/** Three close together on each side of the little hill, and a small pair between them. */
const EYES: readonly Eye[] = [[0.0205, 0.479, 0.289, 0.0088, 9], [0.0285, 0.484, 0.276, 0.0085, 8], [0.0185, 0.4895, 0.2765, 0.0085, 8], [0.0045, 0.4805, 0.2945, 0.0045, 6]];

const jawPaint = (out: Paint, v: number): void => {
  tint(out, STRAW, KNEE, 0.6 * smooth(0.4, 1, v));
  out.relief = 1;
  out.gloss = 0.4;
  out.second = 0;
};
const JAWS: JawLook = { from: [0.0145, 0.437, 0.287], to: [0.0155, 0.393, 0.294], thick: [0.0125, 0.0115], swells: 0.004, paint: jawPaint, fang: [0.017, 0.0036], tile: 0.1, hairs: [[8, 0.01, 0.001, 0.6, 20, HAIR]] };
const PALPS: PalpLook = {
  line: [[0.031, 0.43, 0.27], [0.04, 0.437, 0.328], [0.031, 0.405, 0.352]], thick: [[0.0058, 0.0066, 0.0055], [0.0052, 0.0054, 0.0038]], laps: 0.001, tile: 0.1,
  paint: [skin(STRAW, PAPER, () => 0.5, no), skin(STRAW, PAPER, () => 0.3, no)], hairs: [[8, 0.012, 0.0011, 0.5, 30, HAIR], [14, 0.013, 0.0011, 0.5, 33, HAIR]],
};

/** One shape of her. `fine`: 1 for close by. */
function shape(rest: Rig, fine: number): Make {
  const m = new Make(rest, fine, LONG / 2, -LONG / 2), near = fine > 0.4, small = fine > 0.2, tile = 0.1;
  const front: Loft = { on: BODY, trunk: true, rows: 14, sides: 20, tile, at: trunkAt(FRONT), paint: frontPaint }, back: Loft = { on: ABDOMEN, trunk: true, keeps: small ? 1.3 : 1, rows: 32, sides: 20, spaced: (t) => t, tile, at: trunkAt(BACK), paint: backPaint };
  m.loft(front);
  m.loft(back);
  // Her waist.
  m.loft({ on: BODY, trunk: true, rows: 3, sides: 6, tile, paint: skin(PAPER, PALE, no, no), at: (out, v, a) => set(out, 0.011 * Math.cos(a), 0.456 + 0.005 * v + 0.011 * Math.sin(a), 0.128 - 0.018 * v) });
  if (small) spinnerets(m, ABDOMEN, [[0.0075, 0.447], 0.441], -0.283, -0.303, 0.0062, 1.25, skin(STRAW, KNEE, () => 0.3, no));
  eyes(m, EYES, eye(0.006, 0.0055, 0.005), near, small);
  jaws(m, JAWS, near, small);
  if (near) m.hairs(back, { many: 150, long: 0.013, wide: 0.0011, lies: 0.6, seed: 3, paint: HAIR, where: (_v, _a, p) => (p.y > 0.45 ? 1 : 0.5) });
  for (const s of [1, -1]) palp(m, s, near, PALPS);
  const legs = LEG.get(fine) as readonly LegLook[];
  LEGS.forEach((leg, i) => limb(m, leg, i >> 1, legs[i >> 1], near, small));
  return m;
}

/** All of them, the finest first. */
export const cellarShapes = (rest: Rig): Steps<THREE.BufferGeometry[]> => shapesOf((fine) => shape(rest, fine), FINE, SHADE);
