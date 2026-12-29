/**
 * THE ANT-MIMIC'S BODY, worked out over the bones in `plan.ts`: a head, a waist, a chest, a stalk and an abdomen with a notch, one behind the other as on an ant, and not two parts as on a spider.
 *
 * SHE HAS THE COLOURS OF THE ANTS ROUND HER: red-brown before and dark behind, with a pale band at the notch of her abdomen and two thin ones after it, where their rings are. She is smooth, with a few short hairs. What gives her away is her face: two big eyes that look at you.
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
import { limb, type LegLook, type LegPiece } from '../spider/limb';
import { eye, eyes, jaws, palp, spinnerets, tint, type Colour, type Eye, type JawLook, type Much, type PalpLook } from '../spider/shapes';
import type { Steps } from '../steps';
import { LEGS, LONG } from './plan';

/** Bare and smooth as an ant, and her second colour is the pale hair of the band. */
export const LOOK = Object.freeze<SkinLook>({ ...FURRY, second: [0.5, 0.41, 0.28], edge: 0.16, dips: 0.72, deep: 0.45, shine: [0.05, 0.045, 0.04], rough: [0.62, 0.06], mirror: 1, velvet: 0.1 });

/** Her front: z, half as wide, how high its edge is, its back over that, its belly under it. A head, a notch, and a chest. */
const FRONT: Trunk = {
  rows: [
    [0.275, 0.044, 0.131, 0.024, 0.03], [0.262, 0.0515, 0.131, 0.034, 0.036], [0.222, 0.0535, 0.131, 0.0375, 0.037], [0.182, 0.0505, 0.129, 0.0335, 0.035], [0.153, 0.0375, 0.122, 0.0185, 0.03], [0.125, 0.0415, 0.118, 0.0255, 0.032],
    [0.09, 0.0395, 0.114, 0.025, 0.029], [0.058, 0.026, 0.11, 0.0165, 0.02], [0.038, 0.013, 0.108, 0.0095, 0.0105],
  ],
  round: [0.02, 0.01], square: [0.8, 0.78, 1], sweeps: [-0.012, 0],
};
const BACK: Trunk = {
  rows: [
    [0.016, 0.012, 0.108, 0.011, 0.011], [-0.004, 0.036, 0.113, 0.032, 0.029], [-0.04, 0.0565, 0.119, 0.051, 0.044], [-0.078, 0.0535, 0.12, 0.048, 0.043], [-0.115, 0.063, 0.122, 0.0565, 0.05], [-0.158, 0.0715, 0.123, 0.0635, 0.056],
    [-0.205, 0.065, 0.121, 0.057, 0.051], [-0.247, 0.042, 0.115, 0.0365, 0.034], [-0.275, 0.017, 0.109, 0.0155, 0.0145],
  ],
  round: [0.012, 0.022], square: [1, 1, 1],
};

const RED: Colour = [0.24, 0.058, 0.0165], HEAD: Colour = [0.15, 0.034, 0.0115], DARK: Colour = [0.03, 0.0125, 0.0085], WARM: Colour = [0.095, 0.03, 0.0125], PALE: Colour = [0.5, 0.41, 0.28];

/** Smooth skin from one colour to another, with so much pale hair on it. */
const skin = (from: Colour, to: Colour, how: Much, pale: Much = () => 0, gloss = 0.5): Painter => (out, v, a, p) => {
  tint(out, from, to, how(p, v, a));
  out.relief = 1;
  out.gloss = gloss;
  out.second = pale(p, v, a);
};
/** A short pale hair, whatever it stands on. */
const HAIR: Painter = (out) => {
  tint(out, PALE, PALE, 0);
  out.relief = 1;
  out.gloss = 0.2;
  out.second = 0;
};

const grain: Much = (p) => valueNoise((p.x + p.y) / 0.03, p.z / 0.035, 81);
/** Her head is darker, and darkest round her eyes. */
const frontPaint = skin(HEAD, RED, (p, v, a) => smooth(0.235, 0.15, p.z) * (0.8 + 0.3 * grain(p, v, a)), (p) => 0.45 * Math.exp(-(((p.z - 0.153) / 0.007) ** 2)) * smooth(0.115, 0.13, p.y));
/** The band lies in the notch, broadest at her sides, as the ring on an ant's. */
const backPaint = skin(DARK, WARM, (p, v, a) => 0.75 * smooth(-0.06, 0.0, p.z) + 0.25 * grain(p, v, a) * smooth(-0.1, -0.05, p.z), (p) => {
  const x = Math.abs(p.x) / 0.0535;
  return Math.max(0.95 * Math.exp(-(((p.z + 0.078) / (0.006 + 0.008 * x)) ** 2)), 0.62 * Math.exp(-(((p.z + 0.148) / 0.0075) ** 2)), 0.62 * Math.exp(-(((p.z + 0.205) / 0.0075) ** 2))) * smooth(0.07, 0.09, p.y);
}, 0.62);

/** Her legs are thin and red-brown, and the first pair is dark at the end as feelers are. */
const legOf = (pair: number): LegLook => {
  const paint = (piece: number): Pick<LegPiece, 'paint'> => ({ paint: skin(pair === 0 && piece === 2 ? DARK : WARM, pair === 3 && piece === 0 ? DARK : RED, (_p, v) => (piece === 0 ? 0.35 + 0.4 * v : piece === 1 ? 0.85 - 0.3 * smooth(0.8, 1, v) : pair === 0 ? 0.5 * (1 - v) : 0.7)) });
  return {
    tile: 0.12, pipes: true, thick: [1.02, 0.94, 0.96, 1.06], sides: [6, 6, 5], hip: { thick: 0.0125, from: 0.012, up: 0.002, ahead: 0.004 - 0.003 * pair, paint: skin(WARM, RED, () => 0.4) },
    pieces: [
      { ...paint(0), thick: [[-0.05, 0.0075, 0.0085], [0.2, 0.0108, 0.0142], [0.55, 0.0095, 0.012], [0.9, 0.0072, 0.0082], [1.04, 0.0066, 0.0072]], round: [0.01, 0.01], bow: 0.003, tufts: [{ many: 12, long: 0.017, wide: 0.0014, lies: 0.6, paint: HAIR }] },
      { ...paint(1), thick: [[-0.06, 0.0068, 0.0076], [0.12, 0.0078, 0.0086], [0.28, 0.0062, 0.0068], [0.5, 0.0067, 0.0076], [0.88, 0.0052, 0.0056], [1.02, 0.0044, 0.0047]], round: [0.009, 0.007], tufts: [{ many: 15, long: 0.018, wide: 0.0014, lies: 0.55, paint: HAIR }] },
      { ...paint(2), thick: [[-0.03, 0.0042, 0.0045], [0.3, 0.0041, 0.0044], [0.62, 0.0036, 0.0038], [0.94, 0.0032, 0.0031], [1, 0.0021, 0.0019]], round: [0.005, 0.0035], bow: 0.001, tufts: [{ many: 14, long: 0.013, wide: 0.0013, lies: 0.6, paint: HAIR }] },
    ],
  };
};
const LEG = [legOf(0), legOf(1), legOf(2), legOf(3)] as const;

/** Two like headlights, two small ones beside them, and two that stand out at the back corners of her head. */
const EYES: readonly Eye[] = [[0.0215, 0.137, 0.2655, 0.0185, 16], [0.0465, 0.1425, 0.2475, 0.0098, 10], [0.0505, 0.156, 0.212, 0.0042, 5], [0.0485, 0.1535, 0.1785, 0.0125, 10]];

const jawPaint = (out: Paint, v: number): void => {
  tint(out, HEAD, DARK, smooth(0.3, 0.9, v));
  out.relief = 1;
  out.gloss = 0.6;
  out.second = 0;
};
const JAWS: JawLook = { from: [0.018, 0.116, 0.262], to: [0.0185, 0.06, 0.272], thick: [0.0165, 0.0165], swells: 0.013, paint: jawPaint, fang: [0.032, 0.0055], tile: 0.12, hairs: [[12, 0.015, 0.0014, 0.6, 20, HAIR]] };
/** Her palps are broad at the end and held together before her, as an ant holds her jaws. */
const PALPS: PalpLook = {
  line: [[0.034, 0.1, 0.25], [0.037, 0.113, 0.296], [0.024, 0.074, 0.318]], thick: [[0.0085, 0.01, 0.0095], [0.0105, 0.0135, 0.0095]], laps: 0.0016, tile: 0.12,
  paint: [skin(HEAD, RED, () => 0.3), skin(DARK, HEAD, (_p, v) => 1 - v)], hairs: [[10, 0.014, 0.0013, 0.6, 30, HAIR], [26, 0.016, 0.0013, 0.55, 33, HAIR]],
};

/** One shape of her. `fine`: 1 for close by. */
function shape(rest: Rig, fine: number): Make {
  const m = new Make(rest, fine, LONG / 2, -LONG / 2), near = fine > 0.4, small = fine > 0.2, tile = 0.12;
  const front: Loft = { on: BODY, trunk: true, keeps: small ? 1.6 : 1.1, rows: 20, sides: 22, tile, at: trunkAt(FRONT), paint: frontPaint }, back: Loft = { on: ABDOMEN, trunk: true, keeps: small ? 1.6 : 1.1, rows: 30, sides: 24, tile, at: trunkAt(BACK), paint: backPaint };
  m.loft(front);
  m.loft(back);
  // The stalk between her chest and her abdomen: an ant has one, and other spiders hide theirs.
  m.loft({ on: BODY, trunk: true, rows: 4, sides: 7, tile, paint: skin(WARM, RED, () => 0.5), at: (out, v, a) => set(out, (0.0092 + 0.0022 * Math.cos(v * 9)) * Math.cos(a), 0.108 + (0.0092 + 0.0022 * Math.cos(v * 9)) * Math.sin(a), 0.05 - 0.044 * v) });
  if (small) spinnerets(m, ABDOMEN, [[0.0065, 0.11], 0.1], -0.268, -0.289, 0.006, 1.3, skin(DARK, WARM, () => 0.5));
  eyes(m, EYES, eye(0.0035, 0.0045, 0.0035), near, small);
  jaws(m, JAWS, near, small);
  if (near) {
    m.hairs(front, { many: 150, long: 0.016, wide: 0.0014, lies: 0.6, seed: 1, paint: HAIR, where: (_v, _a, p) => (p.y > 0.11 && p.z < 0.25 ? 1 : 0) });
    m.hairs(back, { many: 300, long: 0.018, wide: 0.0014, lies: 0.75, seed: 3, paint: HAIR, where: (_v, _a, p) => (p.y > 0.1 ? 1 : 0.3) });
  }
  for (const s of [1, -1]) palp(m, s, near, PALPS);
  LEGS.forEach((leg, i) => limb(m, leg, i >> 1, LEG[i >> 1], near, small));
  return m;
}

/** How fine her shapes are: close by, and lighter and lighter. And the one that throws her shadow. */
const FINE = [1, 0.5, 0.26, 0.11, 0.05] as const, SHADE = 0.11;

/** All of them, the finest first. */
export const mimicShapes = (rest: Rig): Steps<THREE.BufferGeometry[]> => shapesOf((fine) => shape(rest, fine), FINE, SHADE);
