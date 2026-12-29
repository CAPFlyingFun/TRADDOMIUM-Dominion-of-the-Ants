/**
 * THE BLACK WIDOW'S BODY, worked out over the bones in `plan.ts`: a small flat front with a narrow head, and behind it a ball as big as a pea, black and polished, on long thin legs.
 *
 * THE RED is an hourglass under the ball, two triangles that meet at their points, and one spot over her end. It isn't hair but her skin itself, so it shines like the black round it and has a clean edge (`SkinLook.flecks`). On the ground it is
 * hidden, and she shows it when she warns; when she hangs it is what one sees of her from above.
 *
 * Pure but for three's geometry.
 */
import type * as THREE from 'three';
import { set, type Vec3 } from '../../vec';
import { Make, shapesOf, smooth, trunkAt, type Loft, type Paint, type Painter, type Trunk } from '../make';
import type { Rig } from '../rig';
import type { SkinLook } from '../skin';
import { ABDOMEN, BODY } from '../spider/frame';
import { FURRY } from '../spider/fur';
import { limb, type LegLook } from '../spider/limb';
import { eye, eyes, jaws, palp, spinnerets, tint, type Colour, type Eye, type JawLook, type Much, type PalpLook } from '../spider/shapes';
import type { Steps } from '../steps';
import { LEGS, LONG } from './plan';

/** Polished, and her second colour is the red. */
export const LOOK = Object.freeze<SkinLook>({ ...FURRY, second: [0.62, 0.02, 0.008], edge: 0.07, flecks: 0, dips: 0.8, deep: 0.3, shine: [0.048, 0.048, 0.05], rough: [0.52, 0.1], mirror: 0.36, velvet: 0, flesh: [0.36, 0.27, 0.2] });

/** Her front: z, half as wide, how high its edge is, its back over that, its belly under it. */
const FRONT: Trunk = {
  rows: [[0.525, 0.056, 0.215, 0.042, 0.05], [0.5, 0.082, 0.212, 0.064, 0.06], [0.44, 0.104, 0.208, 0.073, 0.07], [0.36, 0.142, 0.205, 0.074, 0.075], [0.28, 0.165, 0.202, 0.068, 0.078], [0.215, 0.148, 0.2, 0.054, 0.07], [0.168, 0.095, 0.2, 0.036, 0.05], [0.145, 0.05, 0.2, 0.022, 0.032]],
  round: [0.035, 0.03], square: [0.92, 0.9, 1], sweeps: [-0.02, 0],
};
/** The ball hangs on its lower front, and its end is low as well. */
const BACK: Trunk = {
  rows: [[0.175, 0.05, 0.262, 0.05, 0.05], [0.145, 0.15, 0.3, 0.14, 0.125], [0.075, 0.252, 0.342, 0.25, 0.225], [-0.03, 0.32, 0.368, 0.325, 0.312], [-0.16, 0.342, 0.376, 0.35, 0.334], [-0.285, 0.322, 0.37, 0.332, 0.322], [-0.395, 0.262, 0.348, 0.272, 0.266], [-0.475, 0.17, 0.312, 0.182, 0.182], [-0.525, 0.075, 0.28, 0.085, 0.085]],
  round: [0.05, 0.075], square: [1, 1, 1],
};

const BLACK: Colour = [0.0052, 0.0047, 0.0056], BROWN: Colour = [0.022, 0.0105, 0.0072];
const plainBlack: Much = () => 0;

/** Bare skin from black to a brown that shows at her joints, with so much of the red. */
const skin = (gloss: number, brown: Much = plainBlack, red: Much = plainBlack): Painter => (out, v, a, p) => {
  tint(out, BLACK, BROWN, brown(p, v, a));
  out.relief = 1;
  out.gloss = gloss;
  out.second = red(p, v, a);
};
const HAIR: Painter = (out) => {
  tint(out, BROWN, BROWN, 0);
  out.relief = 1;
  out.gloss = 0.3;
  out.second = 0;
};

/** How far inside the red a point is, cm, less than 0 outside: told so that it is half red at the very edge. */
const inside = (cm: number): number => Math.min(1, Math.max(0, 0.5 + 9 * cm));
/** The middle of the hourglass, and half as long as it is. */
const GLASS = -0.17, HALF = 0.125;
const red = (p: Readonly<Vec3>): number => {
  const x = Math.abs(p.x), along = Math.abs(p.z - GLASS);
  // Two triangles, broad at the ends and hardly touching in the middle. And the spot over her end.
  if (p.y < 0.22) return inside(Math.min(0.02 + 0.8 * Math.max(0, along - 0.012) - x, HALF - along));
  return inside(0.05 - Math.hypot(p.x, (p.y - 0.445) * 0.8, p.z + 0.478));
};

const legOf = (pair: number): LegLook => {
  // The first are the strongest. At every joint a little brown shows.
  const ends: Much = (_p, v) => 0.7 * smooth(0.12, 0.0, v) + 0.6 * smooth(0.9, 1, v);
  return {
    tile: 0.14, pipes: true, thick: [1.08, 0.96, 0.84, 1.02], sides: [7, 6, 6], hip: { thick: 0.034, from: 0.03, up: 0, ahead: 0.012 - 0.012 * pair, paint: skin(0.5, () => 0.35) },
    pieces: [
      { paint: skin(0.62, ends), thick: [[-0.03, 0.022, 0.024], [0.12, 0.033, 0.036], [0.45, 0.0315, 0.034], [0.88, 0.0225, 0.0235], [1.03, 0.0205, 0.021]], round: [0.026, 0.026], bow: 0.022, tufts: [{ many: 26, long: 0.036, wide: 0.0024, lies: 0.55, paint: HAIR }] },
      { paint: skin(0.6, ends), thick: [[-0.035, 0.0205, 0.0215], [0.09, 0.0235, 0.025], [0.24, 0.019, 0.0198], [0.5, 0.0195, 0.0205], [0.9, 0.0155, 0.016], [1.015, 0.014, 0.0143]], round: [0.024, 0.018], tufts: [{ many: 34, long: 0.036, wide: 0.0024, lies: 0.5, paint: HAIR }] },
      { paint: skin(0.52, ends), thick: [[-0.012, 0.0125, 0.0132], [0.3, 0.0118, 0.0125], [0.66, 0.0098, 0.0102], [0.74, 0.0103, 0.0104], [0.96, 0.0082, 0.0078], [1, 0.0045, 0.004]], round: [0.014, 0.012], bow: 0.012, tufts: [{ many: pair === 3 ? 44 : 34, long: 0.028, wide: 0.0022, lies: 0.55, paint: HAIR }] },
    ],
  };
};
const LEG = [legOf(0), legOf(1), legOf(2), legOf(3)] as const;

/** Eight small ones in two rows. Those at the sides touch each other, and stand apart from the rest. */
const EYES: readonly Eye[] = [[0.0185, 0.247, 0.5165, 0.0108, 8], [0.0525, 0.238, 0.504, 0.0102, 8], [0.02, 0.272, 0.501, 0.0108, 8], [0.0575, 0.256, 0.488, 0.0102, 8]];

const jawPaint = (out: Paint, v: number): void => {
  tint(out, BROWN, BLACK, smooth(0.2, 0.8, v));
  out.relief = 1;
  out.gloss = 0.55;
  out.second = 0;
};
const JAWS: JawLook = { from: [0.0275, 0.205, 0.505], to: [0.029, 0.105, 0.515], thick: [0.0245, 0.0235], swells: 0.012, paint: jawPaint, fang: [0.05, 0.0085], tile: 0.14, hairs: [[14, 0.024, 0.0022, 0.6, 20, HAIR]] };
const PALPS: PalpLook = {
  line: [[0.058, 0.19, 0.465], [0.084, 0.207, 0.58], [0.064, 0.1, 0.635]], thick: [[0.0125, 0.0145, 0.012], [0.0115, 0.0125, 0.0095]], laps: 0.0025, tile: 0.14,
  paint: [skin(0.52, () => 0.35), skin(0.52, () => 0.5)], hairs: [[16, 0.026, 0.0022, 0.55, 30, HAIR], [30, 0.026, 0.0022, 0.5, 33, HAIR]],
};

/** One shape of her. `fine`: 1 for close by. */
function shape(rest: Rig, fine: number): Make {
  const m = new Make(rest, fine, LONG / 2, -LONG / 2), near = fine > 0.4, small = fine > 0.2, tile = 0.14;
  const front: Loft = { on: BODY, trunk: true, rows: 15, sides: 20, tile, at: trunkAt(FRONT), paint: skin(0.62, (p) => 0.45 * smooth(0.045, 0.015, Math.hypot(p.x, (p.z - 0.27) * 0.6)) * smooth(0.24, 0.26, p.y)) };
  // The ball: most of its points are where the hourglass is.
  const back: Loft = { on: ABDOMEN, trunk: true, keeps: near ? 1 : small ? 1.15 : 0.85, crowds: 0.5, rows: 34, sides: 44, tile, at: trunkAt(BACK), paint: skin(0.8, plainBlack, red) };
  m.loft(front);
  m.loft(back);
  // Her waist.
  m.loft({ on: BODY, trunk: true, rows: 3, sides: 7, tile, paint: skin(0.4, () => 0.6), at: (out, v, a) => set(out, 0.026 * Math.cos(a), 0.205 + 0.045 * v + 0.026 * Math.sin(a), 0.175 - 0.035 * v) });
  if (small) spinnerets(m, ABDOMEN, [[0.02, 0.222], 0.2], -0.492, -0.548, 0.016, 1.25, skin(0.4, () => 0.8));
  eyes(m, EYES, eye(0.004, 0.0045, 0.005), near, small);
  jaws(m, JAWS, near, small);
  if (near) {
    m.hairs(front, { many: 90, long: 0.026, wide: 0.0022, lies: 0.6, seed: 1, paint: HAIR, where: (_v, _a, p) => (p.y > 0.2 && p.z < 0.48 ? 1 : 0) });
    // So few and so short that she shines all the same.
    m.hairs(back, { many: 420, long: 0.026, wide: 0.0021, lies: 0.62, seed: 3, paint: HAIR, where: (_v, _a, p) => (p.y > 0.14 ? 1 : 0.15) });
  }
  for (const s of [1, -1]) palp(m, s, near, PALPS);
  LEGS.forEach((leg, i) => limb(m, leg, i >> 1, LEG[i >> 1], near, small));
  return m;
}

/** How fine her shapes are: close by, and lighter and lighter. And the one that throws her shadow. */
const FINE = [1, 0.5, 0.26, 0.11, 0.05] as const, SHADE = 0.11;

/** All of them, the finest first. */
export const widowShapes = (rest: Rig): Steps<THREE.BufferGeometry[]> => shapesOf((fine) => shape(rest, fine), FINE, SHADE);
