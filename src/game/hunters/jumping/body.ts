/**
 * THE JUMPING SPIDER'S BODY, worked out over the bones of Joshua's model (`plan.ts`): a high square front with a steep face, in it the two big eyes that look at you and six smaller ones, green shining jaws, a pair of palps that
 * are never still, an egg of an abdomen behind a thin waist, and eight thick furry legs.
 *
 * *Phidippus audax* is black. White are three spots on her back, the largest in the middle and a pair behind it, with a white band along the front of the abdomen and slanting bars on its flanks, rings on her legs, and a little
 * hair everywhere. All that is how much of the second colour there is (`Paint.second`): in the fur it comes out as so many white hairs (`skin.ts`).
 *
 * Pure but for three's geometry.
 */
import type * as THREE from 'three';
import { set, v3, type Vec3 } from '../../vec';
import { Make, plain, shapesOf, smooth, trunkAt, type Loft, type Trunk } from '../make';
import type { Rig } from '../rig';
import { ABDOMEN, BODY, JAW } from '../spider/frame';
import { FUR } from '../spider/fur';
import { pieceAt } from '../spider/limb';
import { eye, furOf, hairOf, none, palp, ring, spinnerets, spot, tint, type Coat, type Much, type PalpLook } from '../spider/shapes';
import type { Steps } from '../steps';
import { LEGS, LONG } from './plan';

/** Her front, with legs, eyes and jaws: z, half as wide, how high its edge is, its back over that, its belly under it. */
const FRONT: Trunk = {
  rows: [[0.503, 0.148, 0.3, 0.096, 0.11], [0.47, 0.17, 0.3, 0.121, 0.132], [0.4, 0.187, 0.297, 0.149, 0.14], [0.31, 0.197, 0.292, 0.166, 0.142], [0.22, 0.19, 0.285, 0.158, 0.134], [0.14, 0.158, 0.272, 0.124, 0.118], [0.08, 0.108, 0.255, 0.078, 0.092], [0.045, 0.07, 0.245, 0.05, 0.065]],
  round: [0.045, 0.04], square: [0.82, 0.78, 1], sweeps: [-0.03, 0],
};
const BACK: Trunk = {
  rows: [[0.072, 0.06, 0.262, 0.05, 0.05], [0.03, 0.128, 0.276, 0.105, 0.1], [-0.04, 0.175, 0.286, 0.155, 0.142], [-0.14, 0.198, 0.29, 0.177, 0.158], [-0.26, 0.195, 0.282, 0.17, 0.156], [-0.37, 0.165, 0.265, 0.143, 0.132], [-0.46, 0.113, 0.243, 0.098, 0.092], [-0.512, 0.065, 0.227, 0.06, 0.055]],
  round: [0.05, 0.05], square: [0.96, 0.96, 1],
};

/** The green of her jaws, and the blue to their sides. */
const GREEN = [0.01, 0.085, 0.046] as const, BLUE = [0.007, 0.036, 0.062] as const;
/** There is no fur where her eyes are. */
const onFace = (p: Readonly<Vec3>): boolean => p.z > 0.45 && Math.abs(p.x) < 0.16;
/** Black, brown where she is bare, and one hair in twenty-five is white all over. */
const COAT: Coat = { most: [0.0135, 0.0118, 0.0112], bare: [0.035, 0.018, 0.011], second: [0.27, 0.25, 0.21], salt: 0.04, bald: onFace };
const fur = furOf(COAT), single = hairOf(COAT);

/** How white it is on her abdomen there. */
function marks(p: Readonly<Vec3>): number {
  const x = Math.abs(p.x), up = smooth(0.3, 0.34, p.y);
  // Along its front edge, the three-lobed one in the middle, a pair behind that, and a smaller one.
  const band = smooth(0.012, 0.024, p.z + x * 0.22) * (1 - smooth(0.036, 0.05, p.z + x * 0.22)) * smooth(0.28, 0.31, p.y);
  const middle = Math.max(spot(x, p.z, 0, -0.165, 0.034, 0.036), spot(x, p.z, 0.031, -0.213, 0.033, 0.032));
  const pair = Math.max(spot(x, p.z, 0.062, -0.318, 0.028, 0.016, -0.5), spot(x, p.z, 0.05, -0.39, 0.018, 0.0105, -0.5));
  // Two slanting bars on either flank.
  const flank = smooth(0.12, 0.15, x) * Math.max(spot(p.y, p.z, 0.29, -0.115, 0.055, 0.013, 0.45), spot(p.y, p.z, 0.275, -0.235, 0.055, 0.012, 0.45));
  return Math.max(band, middle * up, pair * up, flank * 0.85);
}

/** One shape of her. `fine`: 1 for close by. */
function shape(rest: Rig, fine: number): Make {
  const m = new Make(rest, fine, LONG / 2, -LONG / 2), near = fine > 0.4, small = fine > 0.2;
  // White hair along the lower edge of her front, and a little over her eyes.
  const edge: Much = (p) => 0.45 * Math.exp(-(((p.y - 0.262) / 0.02) ** 2)) * smooth(0.1, 0.14, Math.abs(p.x)) + 0.3 * smooth(0.46, 0.49, p.z) * smooth(0.29, 0.26, p.y);
  const front: Loft = { on: BODY, trunk: true, rows: 15, sides: 26, tile: FUR, at: trunkAt(FRONT), paint: fur(edge) }, back: Loft = { on: ABDOMEN, trunk: true, keeps: 2.6, rows: 18, sides: 26, tile: FUR, at: trunkAt(BACK), paint: fur(marks) };
  m.loft(front);
  m.loft(back);
  m.loft({ on: BODY, trunk: true, rows: 3, sides: 8, tile: FUR, paint: plain(...COAT.bare, 0.4, 1), at: (out, v, a) => set(out, 0.034 * Math.cos(a), 0.242 + 0.034 * Math.sin(a), 0.085 - 0.06 * v) });
  if (small) spinnerets(m, ABDOMEN, [[0.018, 0.232], 0.212], -0.495, -0.536, 0.017, 1.4, fur(none, 0.4));
  if (near) {
    m.hairs(front, { many: 900, long: 0.036, wide: 0.0029, lies: 0.78, seed: 1, paint: single(edge), where: (_v, _a, p) => (p.y > 0.22 && !onFace(p) ? 0.9 : 0) });
    // The tufts over her eyes, and the pale fringe under them that hangs over her jaws.
    m.hairs(front, { many: 620, long: 0.055, wide: 0.0029, lies: -0.2, seed: 2, paint: single(none), where: (_v, _a, p) => (p.z > 0.34 && p.z < 0.46 && p.y > 0.4 && Math.abs(p.x) > 0.06 ? 0.9 : 0) });
    m.hairs({ ...front, at: (out, v, a) => set(out, 0.128 * Math.cos(a), 0.277 - 0.02 * v + 0.006 * Math.sin(a), 0.5 - 0.35 * Math.cos(a) ** 2 * 0.128) }, { many: 90, long: 0.03, wide: 0.003, lies: 0.86, seed: 4, paint: single(() => 0.75), where: (_v, a) => (Math.sin(a) > -0.2 ? 1 : 0) });
    m.hairs(back, { many: 1080, long: 0.04, wide: 0.0029, lies: 0.8, seed: 3, paint: single(marks), where: (_v, _a, p) => (p.y > 0.17 ? 1 : 0.3) });
  }
  for (const s of [1, -1]) {
    face(m, s, near, small);
    palp(m, s, near, PALPS);
  }
  LEGS.forEach((leg, i) => limb(m, leg.joint, leg.long, leg.hip, leg.side, i >> 1, near, small));
  return m;
}

/** Half of her face: four eyes, and one of her jaws with its fang. */
function face(m: Make, s: number, near: boolean, small: boolean): void {
  // In the big ones there is a little green.
  m.ball(BODY, [0.0485 * s, 0.327, 0.478], [0.0475, 0.0475, 0.047], near ? 18 : small ? 8 : 5, eye(0.0025, 0.006, 0.0045), { trunk: true, until: 0.66 });
  if (small) {
    m.ball(BODY, [0.127 * s, 0.337, 0.452], [0.0265, 0.0265, 0.0265], near ? 16 : 6, eye(0.003, 0.005, 0.004), { trunk: true, until: 0.75 });
    m.ball(BODY, [0.157 * s, 0.393, 0.318], [0.021, 0.022, 0.023], near ? 9 : 5, eye(0.003, 0.004, 0.004), { trunk: true });
  }
  if (near) m.ball(BODY, [0.16 * s, 0.373, 0.39], [0.009, 0.009, 0.009], 6, eye(0.003, 0.004, 0.004), { trunk: true });
  const jaw: Loft = {
    on: s > 0 ? JAW : JAW + 1, rows: near ? 9 : 5, sides: near ? 10 : 6, tile: FUR,
    // Green in the middle, bluer and then black to the sides, and it shines like metal.
    paint: (out, v, a) => {
      const aside = 1 - Math.abs(Math.sin(a)) * (Math.sin(a) > 0 ? 1 : 0.4), dim = (0.12 + 0.88 * smooth(0.12, 0.4, v) * (1 - smooth(0.8, 1, v))) * (1 - 0.75 * smooth(0.5, 1, aside));
      tint(out, GREEN, BLUE, smooth(0.15, 0.75, aside));
      out.r = 0.006 + (out.r - 0.006) * dim;
      out.g = 0.006 + (out.g - 0.006) * dim;
      out.b = 0.006 + (out.b - 0.006) * dim;
      out.relief = 1;
      out.gloss = 0.7;
      out.second = 0;
    },
    at: (out, v, a) => {
      const r = 0.046 * Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 3.6)) * (1.08 - 0.3 * v);
      set(out, (0.047 + 0.006 * v + r * Math.cos(a)) * s, 0.298 - 0.182 * v, 0.452 + 0.036 * Math.sin(v * 2.5) + r * 0.95 * Math.sin(a));
    },
  };
  m.loft(jaw);
  if (small) m.thorn(jaw.on, v3(0.052 * s, 0.136, 0.49), v3(0.018 * s, 0.098, 0.468), 0.012, plain(0.03, 0.01, 0.006, 0.45, 1), { bend: v3(0.008 * s, -0.022, 0.006) });
  if (near) m.hairs(jaw, { many: 70, long: 0.03, wide: 0.0028, lies: 0.75, seed: 20 + s, paint: single(() => 0.35), where: (v) => (v > 0.62 ? 0.9 : 0.05) });
}

/** Her palps, pale at the elbow. */
const pale: Much = (_p, v) => 0.08 + 0.5 * smooth(0.45, 0.9, v), tip: Much = (_p, v) => 0.55 * smooth(0.4, 0.05, v);
const PALPS: PalpLook = {
  line: [[0.098, 0.17, 0.455], [0.112, 0.187, 0.575], [0.088, 0.088, 0.602]], thick: [[0.022, 0.03, 0.022], [0.022, 0.026, 0.024]], laps: 0.004, paint: [fur(pale), fur(tip)],
  hairs: [[110, 0.036, 0.0028, 0.62, 30, single(pale)], [150, 0.038, 0.0028, 0.66, 33, single(tip)]],
};

/** One leg. The first pair is the thickest, with a dark fringe under it. */
function limb(m: Make, j: number, [a, b, c]: readonly [number, number, number], hip: readonly [number, number, number], side: number, pair: number, near: boolean, small: boolean): void {
  // As soon as no hair is seen on them any more her pieces are pipes, or her legs would be strings of leaves (`pieceAt`).
  const thick = [1.2, 1.02, 0.98, 1.06][pair], sides = near ? 7 : small ? 6 : 4, pipe = !near;
  // The short piece between her body and the hip stays where it is.
  if (small) m.loft({
    on: BODY, trunk: true, rows: near ? 4 : 3, sides, tile: FUR, paint: fur(none, 0.25),
    at: (out, v, q) => {
      const r = 0.049 * thick * Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 5)), x = (0.05 + (Math.abs(hip[0]) - 0.03) * v) * side;
      set(out, x, hip[1] + 0.02 * (1 - v) + r * Math.sin(q), hip[2] * (0.82 + 0.18 * v) + 0.045 * (1 - v) + r * Math.cos(q));
    },
  });
  const knee = ring(0.86, 1, 0.3), shinRing = ring(0.02, 0.22, 0.42), toe = ring(0, 0.16, 0.55), instep = ring(0.52, 0.64, 0.4), footRing: Much = (p, v, a) => Math.max(toe(p, v, a), instep(p, v, a));
  const thigh: Loft = { on: j, own: true, rows: near ? 7 : 3, sides, tile: FUR, paint: fur(knee), pipe, at: pieceAt([[-0.012, 0.03 * thick, 0.034 * thick], [a * 0.22, 0.04 * thick, 0.05 * thick], [a * 0.58, 0.039 * thick, 0.05 * thick], [a * 0.9, 0.034 * thick, 0.039 * thick], [a + 0.016, 0.03 * thick, 0.034 * thick]], [0.03, 0.035], 0.008, a, pipe) };
  // Her knee is a short round piece of its own, and then comes the shin.
  const shin: Loft = { on: j + 1, own: true, rows: near ? 8 : 3, sides, tile: FUR, paint: fur(shinRing), pipe, at: pieceAt([[-0.018, 0.031 * thick, 0.034 * thick], [b * 0.16, 0.034 * thick, 0.037 * thick], [b * 0.31, 0.029 * thick, 0.031 * thick], [b * 0.55, 0.033 * thick, 0.038 * thick], [b * 0.88, 0.027 * thick, 0.03 * thick], [b + 0.01, 0.022 * thick, 0.024 * thick]], [0.025, 0.02], 0, b, pipe) };
  const foot: Loft = { on: j + 2, own: true, rows: near ? 8 : 3, sides: near ? 6 : 4, tile: FUR, paint: fur(footRing, 0.1), pipe, at: pieceAt([[-0.01, 0.019 * thick, 0.021 * thick], [c * 0.2, 0.0205 * thick, 0.0225 * thick], [c * 0.52, 0.0165 * thick, 0.018 * thick], [c * 0.64, 0.0185, 0.0195], [c * 0.92, 0.0165, 0.0155], [c + 0.004, 0.0135, 0.0125]], [0.02, 0.012], 0.006, c, pipe) };
  for (const l of [thigh, shin, foot]) m.loft(l);
  if (!near) return;
  const seed = 40 + j, long = 0.034 * Math.sqrt(thick), under = (_v: number, q: number): number => (pair === 0 && Math.sin(q) < 0 ? 1 : 0.7);
  m.hairs(thigh, { many: 82, long: long * 1.05, wide: 0.0029, lies: 0.75, seed, paint: single(knee), where: under });
  m.hairs(shin, { many: 100, long: pair === 0 ? long * 1.5 : long, wide: 0.0029, lies: pair === 0 ? 0.6 : 0.72, seed: seed + 1, paint: single(shinRing), where: under });
  m.hairs(foot, { many: 84, long: long * 0.8, wide: 0.0027, lies: 0.72, seed: seed + 2, paint: single(footRing) });
  // A few long stiff ones, and the brush she holds on with at the end of her foot.
  m.hairs(shin, { many: 7, long: 0.066, wide: 0.0045, lies: 0.42, seed: seed + 4, paint: plain(0.006, 0.005, 0.005, 0.4, 1), where: (v) => (v > 0.3 ? 1 : 0) });
  m.hairs({ ...foot, at: (out, v, q) => set(out, 0.0135 * Math.cos(q), 0.0135 * Math.sin(q), c * (0.88 + 0.12 * v)) }, { many: 40, long: 0.027, wide: 0.0032, lies: 0.55, seed: seed + 3, paint: plain(0.012, 0.01, 0.009, 0.12, 1), where: (_v, q) => (Math.sin(q) < 0.4 ? 1 : 0.3) });
}

/** How fine her shapes are: close by, and lighter and lighter. And the one that throws her shadow. */
const FINE = [1, 0.5, 0.26, 0.11, 0.05] as const, SHADE = 0.11;

/** All of them, the finest first. */
export const jumpingShapes = (rest: Rig): Steps<THREE.BufferGeometry[]> => shapesOf((fine) => shape(rest, fine), FINE, SHADE);
