/**
 * THE ORB WEAVER'S BODY, worked out over the bones in `plan.ts`: a small flat front in silver hair, and behind it a broad shield of an abdomen, on long banded legs.
 *
 * WHAT ONE SEES FROM AFAR IS HER BACK. In front it is silver, with fine black lines across it, then comes a black band with pale spots in it, then yellow, and from there on black with yellow spots that get smaller toward her end. Under her she is black with two
 * yellow stripes. The black is in her skin and not in her hair: it has clean edges and shines like the rest (`SkinLook.flecks`).
 *
 * Pure but for three's geometry.
 */
import type * as THREE from 'three';
import { valueNoise } from '../../../engine/world/random';
import { v3 } from '../../vec';
import { Make, shapesOf, smooth, through, trunkAt, type Loft, type Paint, type Painter, type Trunk } from '../make';
import type { Rig } from '../rig';
import type { SkinLook } from '../skin';
import { ABDOMEN, BODY } from '../spider/frame';
import { FURRY } from '../spider/fur';
import { limb, type LegLook } from '../spider/limb';
import { eye, eyes, jaws, palp, tint, type Colour, type Eye, type JawLook, type Much, type PalpLook } from '../spider/shapes';
import type { Steps } from '../steps';
import { LEGS, LONG } from './plan';

/** Smooth, and her second colour is the black. */
export const LOOK = Object.freeze<SkinLook>({ ...FURRY, second: [0.0085, 0.0075, 0.0075], edge: 0.06, flecks: 0, dips: 0.72, deep: 0.4, shine: [0.05, 0.05, 0.05], rough: [0.66, 0.08], mirror: 0.7, velvet: 0.12, flesh: [0.42, 0.33, 0.2] });

/** Her front: z, half as wide, how high its edge is, its back over that, its belly under it. */
const FRONT: Trunk = {
  rows: [
    [0.765, 0.082, 0.24, 0.045, 0.055], [0.735, 0.122, 0.24, 0.078, 0.075], [0.66, 0.15, 0.236, 0.096, 0.085], [0.56, 0.205, 0.23, 0.096, 0.092], [0.44, 0.258, 0.226, 0.086, 0.094], [0.32, 0.262, 0.224, 0.076, 0.09],
    [0.22, 0.21, 0.224, 0.06, 0.075], [0.14, 0.12, 0.226, 0.04, 0.05], [0.1, 0.06, 0.228, 0.025, 0.03],
  ],
  round: [0.045, 0.04], square: [0.92, 0.9, 1], sweeps: [-0.03, 0],
};
/** Broad at its shoulders, and it runs out to a blunt end. It lies over the back of her front. */
const BACK: Trunk = {
  rows: [
    [0.25, 0.17, 0.372, 0.06, 0.075], [0.215, 0.252, 0.365, 0.112, 0.125], [0.12, 0.312, 0.352, 0.16, 0.17], [0, 0.336, 0.345, 0.182, 0.195], [-0.14, 0.342, 0.34, 0.188, 0.205], [-0.3, 0.315, 0.336, 0.18, 0.2], [-0.45, 0.255, 0.332, 0.158, 0.178],
    [-0.59, 0.175, 0.332, 0.12, 0.132], [-0.7, 0.096, 0.338, 0.075, 0.078], [-0.752, 0.045, 0.342, 0.04, 0.042],
  ],
  round: [0.06, 0.075], square: [0.92, 0.95, 1], sweeps: [-0.05, 0],
};

const SILVER: Colour = [0.57, 0.575, 0.545], CREAM: Colour = [0.6, 0.52, 0.3], YELLOW: Colour = [0.66, 0.41, 0.035], AMBER: Colour = [0.33, 0.165, 0.04], GREY: Colour = [0.35, 0.345, 0.32], DARK: Colour = [0.03, 0.021, 0.014], WHITE: Colour = [0.62, 0.62, 0.59];

/** Skin from one colour to another with so much of the black on it. `hair`: it wears that and isn't bare. */
const skin = (from: Colour, to: Colour, how: Much, black: Much, gloss = 0.4, hair = false): Painter => (out, v, a, p) => {
  tint(out, from, to, how(p, v, a));
  out.relief = hair ? 0 : 1;
  out.gloss = gloss;
  out.second = black(p, v, a);
};
const single = (colour: Colour, gloss = 0.25): Painter => (out) => {
  tint(out, colour, colour, 0);
  out.relief = 1;
  out.gloss = gloss;
  out.second = 0;
};
const no: Much = () => 0;

/** How black it is so far inside a mark, cm, less than 0 outside: told so that it is half black at the very edge. */
const inside = (cm: number, sharp = 11): number => Math.min(1, Math.max(0, 0.5 + sharp * cm));
const wideAt = through(BACK.rows), FIRST = BACK.rows[0][0], ALONG = FIRST - BACK.rows[BACK.rows.length - 1][0];
/** Half of the rows of points on her back are in the first two fifths of it, where the fine lines are. */
const spaced = (t: number): number => (t < 0.5 ? 0.8 * t : 0.4 + 1.2 * (t - 0.5));
/** How far inside an egg a point is, cm, about. */
const egg = (x: number, z: number, cx: number, cz: number, rx: number, rz: number): number => (1 - Math.hypot((x - cx) / rx, (z - cz) / rz)) * Math.min(rx, rz);
/** Fine lines right across: where they are, cm. Two rows of points are 0.02 apart there, and every spider has a little more or less of the black than the next: so steep that no line gets lost between them, and no steeper. */
const LINES = [0.172, 0.106, 0.034], STEEP = 33;

/** What of her back is black. `x`: how far from the middle of it, cm. `z`: along the rows of its points, which bend back a little to the sides (`Trunk.sweeps`), so all her marks do. */
function marks(x: number, y: number, z: number): number {
  const wide = Math.max(0.03, wideAt(z, 1)), out = x / wide;
  let black = Math.max(...LINES.map((at) => 1 - 0.12 * out * out - STEEP * Math.abs(z - at)));
  // The band, with four pale spots in it.
  const band = Math.min(z + 0.162 + 0.012 * Math.cos(x * 24), -0.052 - z);
  black = Math.max(black, Math.min(inside(band), inside(-Math.max(egg(x, z, 0.078, -0.107, 0.045, 0.029), egg(x, z, 0.215, -0.107, 0.036, 0.026)))));
  // The yellow between that and her dark end is notched from behind, in its middle and at both sides.
  const rear = -0.262 - z + 0.075 * Math.max(0, 1 - x / 0.055) - 0.05 * Math.sin(Math.min(1, x / 0.24) * Math.PI) + 0.02 * out;
  const spots = Math.max(egg(x, z, 0.1, -0.375, 0.055, 0.034), egg(x, z, 0.076, -0.478, 0.044, 0.029), egg(x, z, 0.054, -0.57, 0.034, 0.024), egg(x, z, 0.032, -0.65, 0.023, 0.019));
  // Along her sides it stays yellow, with a notch between any two of the spots.
  const rim = (x - (wide - 0.05 - 0.028 * Math.sin((z + 0.3) * 58))) * 0.8;
  black = Math.max(black, Math.min(inside(rear), inside(-spots), z < -0.67 ? 1 : inside(-rim)));
  return Math.min(1, Math.max(0, black)) * smooth(wideAt(z, 2) - 0.03, wideAt(z, 2) + 0.015, y);
}
/** Under her edge: slanting bars on her flanks, and her belly is black with two broad stripes and a pair of spots behind them. */
function under(x: number, y: number, z: number): number {
  const low = wideAt(z, 2) - y, deep = wideAt(z, 4), belly = low / Math.max(0.02, deep);
  const bars = 0.5 + 0.62 * Math.sin((z + low * 0.75) * 46) + 0.35 * (valueNoise(z / 0.07, y / 0.05, 87) - 0.5);
  const stripes = Math.min(0.034 - Math.abs(x - 0.112), z + 0.34, 0.15 - z), spots = egg(x, z, 0.1, -0.435, 0.034, 0.028);
  const dark = inside(-Math.max(stripes, spots));
  return Math.min(1, Math.max(0, bars + (dark - bars) * smooth(0.5, 0.72, belly))) * smooth(-0.05, 0.22, belly);
}
const backPaint: Painter = (out, v, _a, p) => {
  const x = Math.abs(p.x), z = FIRST - v * ALONG, over = p.y > wideAt(z, 2);
  // Silver in front, yellow from the band on, and cream where they meet and on her flanks.
  tint(out, SILVER, CREAM, smooth(0.02, -0.06, z) + 0.25 * smooth(0.14, 0.24, x));
  tint(out, [out.r, out.g, out.b], YELLOW, Math.min(1, smooth(-0.13, -0.19, z) + (over ? 0 : 0.45)));
  out.relief = 1;
  out.gloss = 0.46;
  out.second = Math.max(marks(x, p.y, z), over ? 0 : under(x, p.y, z));
};
/** Silver hair all over, thinner along the middle groove and in rays out from it. Her breast is black with a pale stripe down its middle. */
const frontPaint = skin(SILVER, GREY, (p) => Math.min(1, 0.75 * smooth(0.24, 0.17, p.y) + 0.5 * smooth(0.035, 0.0, Math.abs(p.x)) * smooth(0.5, 0.35, p.z) + 0.35 * (0.5 + 0.5 * Math.cos(Math.atan2(Math.abs(p.x), p.z - 0.36) * 9)) * smooth(0.06, 0.14, Math.hypot(p.x, p.z - 0.36))), (p) => Math.max(0.75 * smooth(0.745, 0.765, p.z), smooth(0.19, 0.165, p.y) * Math.min(inside(0.15 - Math.abs(p.x)), inside(Math.abs(p.x) - 0.04))), 0.3, true);

/** Black legs with amber bands, and silver hair on the thighs near her body. */
const band = (from: number, to: number): Much => (_p, v) => Math.min(1, Math.max(0, 0.5 + 9 * Math.min(v - from, to - v)));
const bands = (...all: readonly (readonly [number, number])[]): Much => {
  const each = all.map(([from, to]) => band(from, to));
  return (p, v, a) => 1 - Math.max(...each.map((f) => f(p, v, a)));
};
const BRISTLE = single([0.012, 0.01, 0.009]), PALE = single(GREY);
const legOf = (pair: number): LegLook => ({
  tile: 0.2, pipes: true, thick: [1.03, 1, 0.84, 1], sides: [7, 6, 5], hip: { thick: 0.056, from: 0.05, up: 0, ahead: 0.02 - 0.02 * pair, paint: skin(GREY, AMBER, () => 0.4, no, 0.35) },
  pieces: [
    { paint: skin(GREY, AMBER, (_p, v) => smooth(0.25, 0.6, v), bands([-0.2, 0.42], [0.68, 0.8])), thick: [[-0.03, 0.036, 0.04], [0.14, 0.047, 0.052], [0.5, 0.043, 0.047], [0.88, 0.034, 0.036], [1.02, 0.031, 0.033]], round: [0.04, 0.035], bow: 0.02, tufts: [{ many: 34, long: 0.045, wide: 0.0032, lies: 0.6, paint: PALE }, { many: 7, long: 0.095, wide: 0.0055, lies: 0.45, paint: BRISTLE }] },
    { paint: skin(AMBER, AMBER, no, bands([0.13, 0.3], [0.55, 0.78])), thick: [[-0.03, 0.031, 0.033], [0.1, 0.034, 0.037], [0.24, 0.0285, 0.03], [0.55, 0.0285, 0.03], [0.92, 0.0225, 0.0235], [1.015, 0.0205, 0.021]], round: [0.034, 0.026], tufts: [{ many: 38, long: 0.042, wide: 0.003, lies: 0.5, paint: BRISTLE }, { many: 8, long: 0.1, wide: 0.0055, lies: 0.4, paint: BRISTLE }] },
    { paint: skin(AMBER, AMBER, no, bands([0.02, 0.15], [0.32, 0.5])), thick: [[-0.012, 0.019, 0.02], [0.3, 0.0172, 0.0182], [0.72, 0.0138, 0.0142], [0.78, 0.0142, 0.0142], [0.96, 0.0108, 0.0104], [1, 0.006, 0.0056]], round: [0.02, 0.016], bow: 0.014, tufts: [{ many: 44, long: 0.034, wide: 0.0028, lies: 0.55, paint: BRISTLE }] },
  ],
});
const LEG = [legOf(0), legOf(1), legOf(2), legOf(3)] as const;

/** Four in a square before her, and on each side two that touch each other. */
const EYES: readonly Eye[] = [[0.026, 0.262, 0.752, 0.0165, 9], [0.031, 0.302, 0.727, 0.0175, 9], [0.092, 0.262, 0.732, 0.0125, 8], [0.103, 0.281, 0.715, 0.0125, 8]];

const jawPaint = (out: Paint, v: number): void => {
  tint(out, AMBER, DARK, smooth(0.1, 0.6, v));
  out.relief = 1;
  out.gloss = 0.5;
  out.second = 0;
};
const JAWS: JawLook = { from: [0.05, 0.215, 0.735], to: [0.054, 0.085, 0.752], thick: [0.043, 0.04], swells: 0.018, paint: jawPaint, fang: [0.07, 0.013], tile: 0.2, hairs: [[20, 0.036, 0.0028, 0.6, 20, BRISTLE]] };
const PALPS: PalpLook = {
  line: [[0.1, 0.2, 0.69], [0.128, 0.217, 0.83], [0.104, 0.112, 0.91]], thick: [[0.02, 0.024, 0.02], [0.019, 0.021, 0.015]], laps: 0.004, tile: 0.2,
  paint: [skin(AMBER, CREAM, () => 0.4, no), skin(AMBER, CREAM, () => 0.3, (_p, v) => smooth(0.45, 0.65, v))], hairs: [[22, 0.036, 0.003, 0.55, 30, PALE], [44, 0.038, 0.003, 0.5, 33, BRISTLE]],
};
/** Where her silk comes from: not at her very end but under her, before that. Two pairs, on a little hill. */
const TUBES = [[0.032, 0.172, -0.44, 0.042, 0.122, -0.468, 0.024], [0.028, 0.176, -0.482, 0.036, 0.128, -0.522, 0.021]] as const;

/** One shape of her. `fine`: 1 for close by. */
function shape(rest: Rig, fine: number): Make {
  const m = new Make(rest, fine, LONG / 2, -LONG / 2), near = fine > 0.4, small = fine > 0.2, tile = 0.2;
  const front: Loft = { on: BODY, trunk: true, rows: 13, sides: 18, tile, at: trunkAt(FRONT), paint: frontPaint };
  // Her back carries all her marks, so most of her points are there.
  const back: Loft = { on: ABDOMEN, trunk: true, keeps: near ? 1 : small ? 1.2 : 0.95, rows: 42, sides: 34, spaced, tile, at: trunkAt(BACK), paint: backPaint };
  m.loft(front);
  m.loft(back);
  if (small) for (const [x0, y0, z0, x1, y1, z1, wide] of TUBES) for (const s of [1, -1]) m.thorn(ABDOMEN, v3(x0 * s, y0, z0), v3(x1 * s, y1, z1), wide, skin(AMBER, DARK, () => 0.8, no), { trunk: true });
  eyes(m, EYES, eye(0.004, 0.0045, 0.004), near, small);
  jaws(m, JAWS, near, small);
  if (near) {
    m.hairs(front, { many: 430, long: 0.05, wide: 0.0035, lies: 0.82, seed: 1, paint: single(WHITE, 0.35), where: (_v, _a, p) => (p.y > 0.23 && p.z < 0.74 ? 0.95 : 0) });
    m.hairs(back, { many: 330, long: 0.034, wide: 0.0028, lies: 0.7, seed: 3, paint: single(GREY), where: (_v, _a, p) => (p.y > 0.3 ? 0.9 : 0.25) });
  }
  for (const s of [1, -1]) palp(m, s, near, PALPS);
  LEGS.forEach((leg, i) => limb(m, leg, i >> 1, LEG[i >> 1], near, small));
  return m;
}

/** How fine her shapes are: close by, and lighter and lighter. And the one that throws her shadow. */
const FINE = [1, 0.5, 0.26, 0.11, 0.05] as const, SHADE = 0.11;

/** All of them, the finest first. */
export const orbShapes = (rest: Rig): Steps<THREE.BufferGeometry[]> => shapesOf((fine) => shape(rest, fine), FINE, SHADE);
