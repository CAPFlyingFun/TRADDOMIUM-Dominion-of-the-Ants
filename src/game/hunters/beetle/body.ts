/**
 * THE STAG BEETLE'S BODY, worked out and not modelled, after what is known of it (`plan.ts`): a wide head with sickles before it, a round shield, a waist, wing cases grown together into one egg, and six short legs that widen
 * to their spurs. Each piece is a table of how wide and how high it is from front to end, so its outline is changed by changing a number.
 *
 * Its colours are in its points: nearly black with a little bronze, browner at the joints and feet, amber on the clubs and the hairs at its neck and waist, and dust where dust stays. The grooves, the pits and the shine are the
 * skin's (`skin.ts`).
 *
 * Pure but for three's geometry.
 */
import type * as THREE from 'three';
import { set, v3, type Vec3 } from '../../vec';
import { limbAt, Make, plain, smooth, trunkAt, type Loft, type Paint, type Painter, type Trunk } from '../make';
import type { Rig } from '../rig';
import type { Steps } from '../steps';
import { BODY, CLUB, FEELER, HEAD, JAW, LEGS, LONG, PALPS, SHIELD } from './plan';

/** The wing cases with the belly under them: z, half as wide, how high the edge is, the back over that, the belly under it. */
const CASES: Trunk = {
  rows: [[0.02, 0.3, 0.232, 0.175, 0.11], [-0.05, 0.352, 0.226, 0.23, 0.128], [-0.15, 0.395, 0.217, 0.275, 0.135], [-0.29, 0.414, 0.208, 0.303, 0.135], [-0.44, 0.4, 0.2, 0.294, 0.125], [-0.58, 0.342, 0.196, 0.25, 0.107], [-0.69, 0.25, 0.192, 0.186, 0.085], [-0.775, 0.15, 0.188, 0.12, 0.06]],
  round: [0.05, 0.13], square: [0.94, 0.93, 1.25], sweeps: [-0.02, 0],
};
/** The shield behind its head. */
const SHELL: Trunk = {
  rows: [[0.475, 0.3, 0.238, 0.122, 0.11], [0.42, 0.352, 0.236, 0.161, 0.125], [0.34, 0.392, 0.231, 0.195, 0.135], [0.25, 0.406, 0.228, 0.212, 0.14], [0.16, 0.39, 0.228, 0.21, 0.135], [0.09, 0.345, 0.231, 0.188, 0.125], [0.03, 0.27, 0.236, 0.15, 0.108]],
  round: [0.03, 0.04], square: [0.86, 0.95, 1.35], sweeps: [0.035, 0.055],
};
/** Its head, a wide flat box with round corners. */
const SKULL: Trunk = {
  rows: [[0.775, 0.25, 0.2, 0.058, 0.075], [0.735, 0.292, 0.203, 0.086, 0.092], [0.68, 0.325, 0.209, 0.108, 0.1], [0.61, 0.334, 0.214, 0.124, 0.104], [0.53, 0.33, 0.219, 0.13, 0.104], [0.47, 0.3, 0.223, 0.122, 0.098], [0.4, 0.24, 0.226, 0.1, 0.085]],
  round: [0.05, 0.03], square: [0.78, 0.85, 1.05], sweeps: [-0.045, 0],
};
/** The neck between shield and wing cases. */
const WAIST: Trunk = { rows: [[0.1, 0.16, 0.232, 0.1, 0.09], [0.04, 0.165, 0.232, 0.105, 0.095], [-0.02, 0.19, 0.232, 0.115, 0.1]], round: [0.03, 0.02] };

/** How far round it the points of a trunk are: evenly, and three more beside the middle of its back, for the seam there. */
const seamed = (sides: number): number[] => {
  const out = Array.from({ length: sides + 1 }, (_, i) => i / sides).filter((t) => Math.abs(t - 0.5) > 0.3 / sides);
  return [...out, 0.4962, 0.5, 0.5038].sort((a, b) => a - b);
};

/** Linear. Nearly black, but no colour in the sun is quite black; the brown of its feet; amber. */
const BLACK = [0.0165, 0.0118, 0.0085] as const, BROWN = [0.05, 0.023, 0.011] as const, BELLY = [0.034, 0.0185, 0.011] as const, AMBER = [0.42, 0.17, 0.035] as const, HAIR = [0.3, 0.135, 0.045] as const;
/** How big one of the skin's pictures is on it, cm. */
const PITS = 0.215;
/** How it shines: its shell, its legs, and what is matt. */
const SHELL_SHINE = 0.7, LEG_SHINE = 0.6, MATT = 0.12;

const tint = (out: Paint, from: readonly number[], to: readonly number[], t: number): void => {
  out.r = from[0] + (to[0] - from[0]) * t;
  out.g = from[1] + (to[1] - from[1]) * t;
  out.b = from[2] + (to[2] - from[2]) * t;
};

const shell = (relief: number, dusty: (v: number, a: number, p: Readonly<Vec3>) => number, edge: number): Painter => (out, v, a, p, n) => {
  // Above, below, and a little browner along the edge where its shell is thin.
  const under = smooth(0.05, 0.5, -n.y), rim = Math.exp(-(((p.y - edge) / 0.02) ** 2));
  tint(out, BLACK, BELLY, Math.min(1, under + rim * 0.35));
  out.relief = relief * (1 - under);
  out.gloss = SHELL_SHINE * (1 - 0.45 * under);
  out.second = Math.min(0.8, dusty(v, a, p));
};

/** Dust stays where nothing wipes it off: in the seam and the grooves, at the ends, low on the flanks. */
const casesDust = (_v: number, _a: number, p: Readonly<Vec3>): number => 0.06 + 0.3 * Math.exp(-((p.x / 0.012) ** 2)) * smooth(0.3, 0.36, p.y) + 0.42 * smooth(0.3, 0.2, p.y) + 0.25 * smooth(-0.6, -0.75, p.z) + 0.35 * smooth(-0.05, 0.01, p.z);
const shellDust = (_v: number, _a: number, p: Readonly<Vec3>): number => 0.05 + 0.4 * smooth(0.29, 0.21, p.y) + 0.5 * smooth(0.09, 0.035, p.z) + 0.25 * smooth(0.4, 0.46, p.z);
const skullDust = (_v: number, _a: number, p: Readonly<Vec3>): number => 0.05 + 0.3 * smooth(0.23, 0.15, p.y) + 0.45 * smooth(0.52, 0.45, p.z);

/** The seam between the wing cases, a hair's breadth deep. */
const seam = (at: Loft['at']): Loft['at'] => (out, v, a) => {
  at(out, v, a);
  if (out.y > 0.25) out.y -= 0.0055 * Math.exp(-((out.x / 0.0045) ** 2)) * smooth(0, 0.08, v);
};

/** One shape of it. `fine`: 1 for close by. */
function* beetleShape(rest: Rig, fine: number): Steps<Make> {
  const m = new Make(rest, fine, LONG / 2, -LONG / 2), near = fine > 0.4, small = fine > 0.2;
  const hair = plain(HAIR[0], HAIR[1], HAIR[2], 0.2), dark = plain(0.03, 0.02, 0.014, 0.3);

  const cases: Loft = { on: BODY, trunk: true, rows: 21, sides: 34, angles: seamed(34), tile: [9, 3.1], at: seam(trunkAt(CASES)), paint: shell(1, casesDust, 0.2) };
  m.loft(cases);
  yield;
  m.loft({ on: BODY, trunk: true, rows: 4, sides: 14, tile: PITS, at: trunkAt(WAIST), paint: plain(0.02, 0.011, 0.007, MATT, 0, 0.3) });
  // The little shield where the wing cases meet: three corners, a hair higher than they are.
  if (near) {
    const on = trunkAt(CASES), long = -CASES.rows[CASES.rows.length - 1][0] + CASES.rows[0][0];
    m.loft({
      on: BODY, trunk: true, rows: 5, sides: 8, tile: PITS, paint: shell(0, () => 0.2, 0),
      at: (out, v, a) => {
        on(out, (0.028 + 0.075 * v) / long, Math.PI / 2 - ((0.052 * (1 - v) * rim(v) * Math.cos(a)) / 0.3));
        out.y += 0.0055 * Math.sin(a) * rim(v);
      },
    });
  }
  const pronotum: Loft = { on: SHIELD, trunk: true, rows: 15, sides: 30, tile: PITS, at: trunkAt(SHELL), paint: shell(0, shellDust, 0.23) };
  m.loft(pronotum);
  yield;
  const skull: Loft = { on: HEAD, trunk: true, rows: 13, sides: 26, tile: PITS, at: trunkAt(SKULL), paint: shell(0, skullDust, 0.21) };
  m.loft(skull);
  yield;
  for (const s of [1, -1]) {
    // Its eyes are small, dark red and half cut in two by a ridge of the cheek.
    m.ball(HEAD, [0.312 * s, 0.226, 0.665], [0.026, 0.033, 0.042], near ? 12 : 8, plain(0.05, 0.012, 0.007, 0.95), { trunk: true });
    if (near) m.thorn(HEAD, v3(0.3 * s, 0.215, 0.61), v3(0.336 * s, 0.216, 0.705), 0.017, plain(BLACK[0], BLACK[1], BLACK[2], 0.6), { trunk: true, bend: v3(0.02 * s, 0, 0) });
    jaw(m, s, near);
    if (small) feeler(m, s, near);
    // The two pairs of small feelers at its mouth.
    if (near) for (const [x, y, long] of [[0.075, 0.15, 0.1], [0.035, 0.135, 0.07]]) {
      m.loft({ on: PALPS, rows: 9, sides: 5, tile: PITS, spaced: (t) => t, paint: plain(0.05, 0.022, 0.01, 0.6), at: (out, v, a) => { const r = 0.0085 * (0.75 + 0.35 * Math.abs(Math.sin(v * Math.PI * 3))) * rim(v); set(out, x * s + 0.03 * s * Math.sin(v * 1.9) + r * Math.cos(a), y - 0.035 * v * v + r * Math.sin(a), 0.735 + long * v); } });
    }
  }
  if (near) {
    // Short gold hair where its pieces meet, and the brush of its mouth between its jaws.
    m.loft({ on: HEAD, trunk: true, rows: 5, sides: 12, tile: PITS, paint: shell(0, () => 0.1, 0), at: (out, v, a) => set(out, 0.095 * rim(0.35 + 0.65 * v * 0.5) * Math.cos(a), 0.158 + 0.02 * Math.sin(a) * rim(v), 0.812 - 0.08 * v) });
    yield;
    m.hairs(pronotum, { many: 230, long: 0.036, wide: 0.0045, lies: 0.86, seed: 11, paint: hair, where: (_v, _a, p) => (p.z < 0.075 && p.y > 0.15 ? 0.95 : 0) });
    yield;
    m.hairs(skull, { many: 150, long: 0.028, wide: 0.004, lies: 0.8, seed: 12, paint: hair, where: (_v, _a, p) => (p.z < 0.45 && p.y > 0.2 ? 0.8 : 0) });
    m.hairs({ ...skull, at: (out, v, a) => set(out, 0.08 * Math.cos(a), 0.15 + 0.014 * Math.sin(a), 0.79 + 0.022 * (1 - v)) }, { many: 34, long: 0.04, wide: 0.004, lies: -0.9, seed: 13, paint: hair });
    m.hairs(cases, { many: 150, long: 0.024, wide: 0.0035, lies: 0.9, seed: 14, paint: hair, where: (_v, _a, p) => (p.y < 0.16 ? 0.55 : 0) });
  }
  for (const [i, leg] of LEGS.entries()) {
    yield;
    limb(m, leg.joint, leg.long, leg.side, i >> 1, near, small, dark);
  }
  return m;
}

/** Round at both ends, and full in between. */
const rim = (v: number): number => Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 6));

/** A sickle: out, forward and in again, a little up at its point, with one tooth inside near its root. */
function jaw(m: Make, s: number, near: boolean): void {
  const on = s > 0 ? JAW : JAW + 1, line = [[0.17, 0.19, 0.69], [0.228, 0.192, 0.782], [0.262, 0.2, 0.872], [0.24, 0.213, 0.95], [0.17, 0.228, 0.995]], last = line.length - 1;
  const on1 = (v: number, c: number): number => {
    const t = v * last, i = Math.min(last - 1, Math.floor(t)), f = t - i, a = line[Math.max(0, i - 1)][c], b = line[i][c], d = line[i + 1][c], e = line[Math.min(last, i + 2)][c];
    return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f);
  };
  const paint: Painter = (out, v) => {
    tint(out, BLACK, BROWN, 0.25 + 0.35 * v);
    out.relief = 0;
    out.gloss = 0.7;
    out.second = 0.12 * (1 - v);
  };
  m.loft({
    on, rows: near ? 11 : 7, sides: near ? 8 : 5, tile: PITS, spaced: (t) => t, paint,
    at: (out, v, a) => {
      const w = Math.min(1, v + 0.02), u = Math.max(0, v - 0.02), dx = on1(w, 0) - on1(u, 0), dz = on1(w, 2) - on1(u, 2), l = Math.hypot(dx, dz) || 1;
      // Broad at the root, flat, and a sharp point.
      const thick = 0.062 * (1 - v) ** 0.75 + 0.0015, c = Math.cos(a) * thick, h = Math.sin(a) * thick * 0.78;
      set(out, (on1(v, 0) + (dz / l) * c) * s, on1(v, 1) + h, on1(v, 2) - (dx / l) * c);
    },
  });
  if (near) m.thorn(on, v3(0.232 * s, 0.196, 0.818), v3(0.158 * s, 0.204, 0.852), 0.028, paint);
}

/** A long first piece, an elbow, a string of beads, and the club. */
function feeler(m: Make, s: number, near: boolean): void {
  const root = s > 0 ? FEELER : FEELER + 1, end = s > 0 ? CLUB : CLUB + 1, brown = plain(BROWN[0], BROWN[1], BROWN[2], 0.55), sides = near ? 6 : 4;
  const from = [0.27, 0.2, 0.69], elbow = [0.405, 0.225, 0.775], beads = [0.463, 0.262, 0.915];
  m.loft({
    on: root, rows: near ? 7 : 3, sides, tile: PITS, paint: brown,
    at: (out, v, a) => { const r = (0.0085 + 0.0075 * v) * rim(v), bow = 0.018 * 4 * v * (1 - v); set(out, (from[0] + (elbow[0] - from[0]) * v) * s + r * Math.cos(a) * 0.5 * s, from[1] + (elbow[1] - from[1]) * v + bow + r * Math.sin(a), from[2] + (elbow[2] - from[2]) * v - r * Math.cos(a) * 0.86); },
  });
  m.loft({
    on: end, rows: near ? 14 : 4, sides: near ? 5 : 4, tile: PITS, spaced: (t) => t, paint: brown,
    at: (out, v, a) => { const r = 0.0098 * (near ? 0.62 + 0.45 * Math.abs(Math.sin(v * Math.PI * 6)) : 0.85) * (v < 0.02 ? 0.4 : 1); set(out, (elbow[0] + (beads[0] - elbow[0]) * v) * s + r * Math.cos(a) * 0.92 * s, elbow[1] + (beads[1] - elbow[1]) * v + r * Math.sin(a), elbow[2] + (beads[2] - elbow[2]) * v - r * Math.cos(a) * 0.38); },
  });
  // The club: three small leaves side by side, velvet.
  for (let i = 0; i < (near ? 3 : 1); i += 1) m.ball(end, [(0.466 + 0.006 * i) * s, 0.27 + 0.004 * i, 0.924 + 0.015 * i], near ? [0.024, 0.021, 0.0085] : [0.022, 0.02, 0.022], near ? 8 : 5, plain(AMBER[0], AMBER[1], AMBER[2], MATT));
}

/** One leg, in the ways of its own three joints: z along each piece, y out of the bend. */
function limb(m: Make, j: number, [a, b, c]: readonly [number, number, number], side: number, pair: number, near: boolean, small: boolean, dark: Painter): void {
  const sides = near ? 8 : small ? 6 : 4;
  const leg: Painter = (out, v, _a, p, n) => {
    tint(out, BLACK, BROWN, 0.18 + 0.3 * smooth(0.75, 1, v) + 0.25 * smooth(0.2, 0, v));
    out.relief = 0;
    out.gloss = LEG_SHINE;
    out.second = 0.12 + 0.35 * smooth(0.14, 0.03, p.y) + 0.15 * smooth(0.2, 1, -n.y);
  };
  // A thigh like a club, on a round knob at the hip.
  m.ball(j, [0, 0, 0.012], [0.045, 0.05, 0.05], near ? 8 : 5, leg, { own: true });
  m.loft({ on: j, own: true, rows: near ? 7 : 4, sides, tile: PITS, paint: leg, at: limbAt([[0, 0.026, 0.03], [a * 0.28, 0.038, 0.052], [a * 0.6, 0.04, 0.058], [a * 0.9, 0.031, 0.043], [a + 0.018, 0.028, 0.035]], [0.03, 0.04], 0.008) });
  // The shin widens to its end, the front one most: it digs.
  const wide = pair === 0 ? 0.068 : pair === 1 ? 0.05 : 0.053;
  const shin: Loft = { on: j + 1, own: true, rows: near ? 9 : 4, sides, tile: PITS, paint: leg, at: limbAt([[-0.012, 0.022, 0.027], [b * 0.2, 0.0235, 0.03], [b * 0.6, 0.029, wide * 0.7], [b * 0.88, 0.037, wide], [b + 0.006, 0.036, wide * 0.95]], [0.02, 0.016], pair === 0 ? 0.012 : -0.008) };
  m.loft(shin);
  if (near) {
    // Spurs at its end, a tooth outside, and short stiff hairs on its lower side.
    for (const [x, y, long] of [[0.02, -0.7, 0.062], [-0.02, -0.55, 0.048], [0.0, 0.8, 0.034]]) m.thorn(j + 1, v3(x, y * wide, b - 0.012), v3(x * 1.7, y * wide * 1.35, b - 0.012 + long), 0.0095, dark, { own: true });
    if (pair > 0) m.thorn(j + 1, v3(0, wide * 0.62, b * 0.6), v3(0, wide * 0.62 + 0.024, b * 0.6 + 0.018), 0.008, dark, { own: true });
    m.hairs(shin, { many: 26, long: 0.035, wide: 0.0045, lies: 0.75, seed: 30 + j, paint: plain(0.12, 0.055, 0.022, 0.3), where: (_v, q) => (Math.sin(q) < 0.2 ? 0.95 : 0.15) });
  }
  // Five small pieces to the foot, each wider at its end; the last is the longest and has the claws.
  const foot = plain(BROWN[0] * 0.8, BROWN[1] * 0.8, BROWN[2] * 0.8, 0.5, 0, 0.12), last = 0.62, beads = near ? 4 : 1;
  m.loft({
    on: j + 2, own: true, rows: near ? 14 : 3, sides: near ? 5 : 4, tile: PITS, spaced: (t) => t, paint: foot,
    at: (out, v, q) => {
      const part = v < last ? (v / last) * beads : 0, f = part - Math.floor(part), r = (near ? (v < last ? 0.0085 + 0.0068 * f : 0.0075 + 0.0058 * smooth(last, 1, v)) : 0.0125) * (v > 0.985 ? 0.5 : 1);
      set(out, r * Math.cos(q), r * Math.sin(q) * 0.92 + 0.012 * 4 * v * (1 - v), c * v);
    },
  });
  if (!small) return;
  for (const way of [1, -1]) m.thorn(j + 2, v3(0.004 * way, 0.002, c * 0.985), v3(0.03 * way, -0.02, c + 0.034), near ? 0.0068 : 0.009, dark, { own: true, bend: v3(0.006 * way, 0.014, 0.006) });
  if (near) m.hairs({ on: j + 2, own: true, rows: 3, sides: 4, tile: PITS, paint: foot, at: (out, v, q) => set(out, 0.011 * Math.cos(q), 0.011 * Math.sin(q), c * v) }, { many: 16, long: 0.022, wide: 0.0035, lies: 0.6, seed: 60 + j + side, paint: plain(HAIR[0] * 0.7, HAIR[1] * 0.7, HAIR[2] * 0.7, 0.2), where: (_v, q) => (Math.sin(q) < -0.2 ? 1 : 0) });
}

/** How fine its shapes are: close by, and lighter and lighter. And the one that throws its shadow. */
const FINE = [1, 0.5, 0.26, 0.11, 0.045] as const, SHADE = 0.11;

/** All of them, the finest first. */
export function* beetleShapes(rest: Rig): Steps<THREE.BufferGeometry[]> {
  const shade = yield* beetleShape(rest, SHADE), all: THREE.BufferGeometry[] = [];
  for (const fine of FINE) {
    const shape = yield* beetleShape(rest, fine);
    yield;
    all.push(shape.done(shade));
  }
  return all;
}
