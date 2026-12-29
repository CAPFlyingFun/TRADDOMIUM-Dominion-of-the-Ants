/**
 * HOW THE CANE SPIDER HOLDS HERSELF, act by act. What makes her read as one:
 *
 *   SHE IS A STAR ON THE GROUND. Her legs lie out to all sides with the knees behind them, and there she is, as flat as a leaf, until she isn't there any more: she goes in dashes, faster than anybody.
 *   THE SIGN BEFORE SHE DARTS AT YOU (`flattens`) has two halves. First she presses herself flat, and her legs slide out until there is nothing left of her but that star. Then all at once she stands high up on her toes, twice as tall as
 *   before, with her first legs held out to both sides like a crab's claws, their tips up, and her jaws open. While she is flat one can get at her from above.
 *   SHE TAKES HOLD (`grabs`) with the two front pairs at once, from all sides, and only then she `bites`.
 *
 * Pure.
 */
import { hold, ramp, swing } from '../acts';
import type { Kind } from '../moves';
import { AHEAD, BREATH, NOD, RISE, SHIVER, TURN } from '../posture';
import { ABDOMEN, BODY, JAW } from '../spider/frame';
import { always, bendOf, DRUMS, faces, FANGS, GAPE, glance, held, mix, pair, PALPS, PALPS_WIDE, poseOf, REAR, REAR_TURN, tires, type Acts, type Manner } from '../spider/pose';
import { GAIT, JOINTS, LEGS, LONG } from './plan';

/** So many times as big as a jumping spider's are her movements. */
const K = 2.3;
const MANNER: Manner = {
  k: K, guards: [1.25, 0.95, 2.9],
  flung: [[1.9, -0.7, 3.1], [2.9, -0.6, 1.9], [2.6, -0.5, 0.2], [1.8, -0.6, -2.0]], curled: [[0.18, 0, 1.1], [0.16, -0.04, 0.9], [0.16, -0.04, 0.7], [0.18, -0.05, 0.5]], curls: 3.35,
  along: [[0.36, 0.25, 5.55], [0.44, 0.2, 5.75], [0.44, 0.2, -3.28], [0.36, 0.25, -3.88]], arcs: 2.3, over: 3.09,
  slips: 0.3, slides: [0.1, 0, -0.1, -0.15], slack: -0.28,
};
/** Where the feet of her two front pairs are when they are round somebody: out, up and ahead. And how much steeper they come down there, rad: so long a leg has its knee high over her then. */
const ROUND = [[0.36, 0.2, 2.95], [0.85, 0.16, 2.5]] as const, DOWN = [0.4, 0.55] as const;
/** How much farther out and ahead her feet lie when she is flat, by pairs. */
const SPREAD = [[0.2, 0.32], [0.42, 0.14], [0.36, -0.05], [0.14, -0.26]] as const;

const ACTS: Acts = {
  ...always(MANNER),

  stands(want, m, self) {
    const { v } = want;
    want.calm = true;
    want.ease = 0.08;
    v[NOD] = 0.02 + 0.015 * glance(self, 3.1, 3);
    v[TURN] = 0.04 * glance(self, 3.1, 2);
    v[BREATH] = 0.018;
    v[DRUMS] = 0.07 * ramp(0.1, 0.4, glance(self, 1.9, 4));
    faces(want, self, 0.22);
    tires(want, m.weary, K);
  },

  walks(want, m, self) {
    const { v } = want, { cycle, going } = self, runs = ramp(14, 36, self.speed);
    want.ease = 0.06;
    // Hardly up and down at all: she slides.
    v[RISE] = 0.012 * going * Math.abs(Math.sin(cycle * Math.PI * 2)) - 0.05 * runs;
    v[NOD] = 0.02;
    v[TURN] = 0.03 * going * Math.sin(cycle * Math.PI * 2);
    v[REAR_TURN] = 0.06 * going * Math.sin(cycle * Math.PI * 2 + 0.7);
    v[BREATH] = 0.016;
    v[PALPS] = 0.05 + 0.2 * runs;
    faces(want, self, 0.18);
    tires(want, m.weary, K);
  },

  watches(want, m, self) {
    const { v } = want;
    want.ease = 0.06;
    v[RISE] = 0.12;
    v[NOD] = 0.13;
    v[REAR] = 0.04;
    v[BREATH] = 0.02;
    v[PALPS] = 0.26;
    v[PALPS_WIDE] = 0.2;
    v[DRUMS] = 0.1;
    // Her long front legs feel for whoever it is, by turns.
    pair(0, (i, side) => {
      const up = ramp(0.2, 0.7, side * swing(self.clock, 0.55, self.own[2]));
      if (up > 0.25) want.free(i, side * 1.7, 0.3 + 0.75 * up, 3.6);
    });
    faces(want, self, 0.42, 0.3);
    tires(want, m.weary, K);
  },

  creeps(want, m, self) {
    const { v } = want;
    want.ease = 0.1;
    v[RISE] = -0.05;
    v[NOD] = 0.01;
    v[AHEAD] = 0.06;
    v[BREATH] = 0.01;
    pair(0, (i, side) => want.place(i, side, 0.1, 0.2));
    pair(1, (i, side) => want.place(i, side, 0.2, 0.12));
    pair(2, (i, side) => want.place(i, side, 0.2, 0));
    want.jerks = 0.5;
    faces(want, self, 0.25);
    tires(want, m.weary, K);
  },

  flattens(want, m, self) {
    const { v } = want, t = m.along, flat = hold(0, 0.12, 0.46, 0.54, t), up = ramp(0.48, 0.62, t), last = ramp(0.88, 1, t), beats = 0.1 * ramp(0.62, 0.72, t) * (1 - last);
    want.ease = 0.035;
    v[RISE] = -0.12 * flat + 0.72 * up - 0.3 * last;
    v[AHEAD] = -0.12 * up;
    v[NOD] = -0.02 * flat + 0.3 * up - 0.14 * last;
    v[REAR] = 0.1 * up;
    v[GAPE] = 0.45 * up;
    v[FANGS] = 0.3 * up;
    v[PALPS] = -0.12 * flat + 0.5 * up;
    v[PALPS_WIDE] = 0.5 * up;
    v[BREATH] = 0.006;
    v[SHIVER] = 0.007 * up;
    // Flat: her feet slide out to all sides. Up: they are drawn in under her, and the first two are held out like claws.
    for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, SPREAD[p][0] * flat - 0.8 * up, SPREAD[p][1] * flat - (p < 2 ? 0.35 : p === 3 ? -0.4 : 0) * up, 0.07));
    if (up > 0.02) pair(0, (i, side) => {
      want.free(i, side * mix(2.6, mix(2.75, 1.9, last), up) + beats * swing(self.clock, 3.1, side * 0.25), mix(0.4, mix(2.35, 1.3, last), up) + beats * swing(self.clock, 3.1, side * 0.25 + 0.25), mix(3.7, mix(1.9, 3.4, last), up));
      want.steep(i, -1.75 * up * (1 - 0.6 * last));
    });
    faces(want, self, 0.3 * up, 0.25);
  },

  darts(want, _m, self) {
    const { v } = want;
    want.ease = 0.04;
    v[RISE] = -0.02;
    v[NOD] = 0.07;
    v[AHEAD] = 0.1;
    v[GAPE] = 0.45;
    v[FANGS] = 0.6;
    v[PALPS] = 0.3;
    v[PALPS_WIDE] = 0.4;
    // Her first legs are out before her already.
    held(want, 0, 1.15, 0.62, 4.1);
    faces(want, self, 0.25);
  },

  grabs(want, m, self) {
    const { v } = want, t = m.along, closes = ramp(0.22, 0.68, t), out = hold(0, 0.2, 0.35, 0.7, t);
    want.ease = 0.025;
    want.stops = true;
    v[AHEAD] = 0.32 * ramp(0, 0.4, t);
    v[RISE] = 0.16 * out - 0.04 * closes;
    v[NOD] = 0.2 * out + 0.04 * closes;
    v[GAPE] = 0.6;
    v[FANGS] = 0.85;
    v[PALPS] = 0.4 * out;
    v[PALPS_WIDE] = 0.5;
    pair(0, (i, side) => want.free(i, side * mix(1.35, ROUND[0][0], closes), mix(0.95, ROUND[0][1], closes), mix(3.9, ROUND[0][2], closes)));
    pair(1, (i, side) => want.free(i, side * mix(2.4, ROUND[1][0], closes), mix(0.8, ROUND[1][1], closes), mix(2.9, ROUND[1][2], closes)));
    for (let i = 0; i < 4; i += 1) want.steep(i, DOWN[i >> 1] * closes);
    faces(want, self, 0.25);
  },

  bites(want, m, self) {
    const { v } = want, t = m.along, draws = hold(0, 0.18, 0.22, 0.34, t), strikes = hold(0.22, 0.36, 0.72, 1, t), shuts = ramp(0.34, 0.42, t), lets = ramp(0.72, 0.95, t);
    want.ease = 0.022;
    want.holds = t < 0.8;
    v[AHEAD] = 0.08 * draws + 0.34 * strikes;
    v[RISE] = 0.14 * draws - 0.03 * strikes;
    v[NOD] = 0.2 * draws - 0.1 * strikes;
    v[REAR] = 0.1 * draws - 0.05 * strikes;
    v[GAPE] = 0.6 * ramp(0, 0.1, t) * (1 - shuts);
    v[FANGS] = 0.9 * ramp(0, 0.1, t) * (1 - 0.9 * shuts);
    v[PALPS] = 0.2 * draws - 0.12 * strikes;
    v[PALPS_WIDE] = 0.45 * (1 - lets);
    if (t < 0.84) ROUND.forEach(([x, y, z], p) => {
      held(want, p, x + 0.06 * draws, y + 0.12 * draws, z + 0.06 * draws);
      pair(p, (i) => want.steep(i, DOWN[p]));
    });
    faces(want, self, 0.25);
  },
};

export const CANE: Kind = Object.freeze<Kind>({
  key: 'cane-spider', long: LONG, joints: JOINTS, legs: LEGS, gait: GAIT, pose: poseOf(ACTS), bend: bendOf(0.86, 2.4), shakes: 3.8, trembles: 11, breathes: 0.5,
  eggs: [
    { on: BODY, at: [0, 0.36, 0.75], r: [0.475, 0.17, 0.5], along: [0, 0.38] },
    { on: ABDOMEN, at: [0, 0.395, -0.47], r: [0.5, 0.285, 0.78], along: [0.38, 1] },
  ],
  chin: [{ on: JAW, at: [0.112, 0.18, 1.24], r: [0.095, 0.1, 0.09] }, { on: JAW + 1, at: [-0.112, 0.18, 1.24], r: [0.095, 0.1, 0.09] }],
  knee: 0.075, eyes: 0.45, calm: 0.5, gives: 0.06, sticks: 0.26,
});
