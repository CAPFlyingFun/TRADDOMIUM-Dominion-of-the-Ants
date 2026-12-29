/**
 * HOW THE WOLF SPIDER HOLDS HERSELF, act by act. What makes her read as one:
 *
 *   SHE LIES IN WAIT. Standing she is low and quite still, and only a front leg comes up now and then and feels. Then she runs, evenly and very fast, and stops as suddenly.
 *   THE SIGN BEFORE SHE CHARGES (`rears`): she gets up on her hind legs, and FOUR legs go up, the first two as high as they reach and the next two out to both sides, with her jaws wide open between them. That is a wall and not the V of a
 *   jumping spider. Her orange breast shows as long as she stands like that.
 *   SHE TAKES HOLD (`grabs`): her front legs go round whoever it is from both sides and draw her under the jaws, and only then she `bites`.
 *
 * Pure.
 */
import { hold, ramp, swing } from '../acts';
import type { Kind } from '../moves';
import { AHEAD, BREATH, NOD, RISE, SHIVER, TILT, TURN } from '../posture';
import { ABDOMEN, BODY, JAW } from '../spider/frame';
import { always, bendOf, DRUMS, faces, FANGS, GAPE, glance, held, mix, pair, PALPS, PALPS_WIDE, poseOf, REAR, REAR_TURN, tires, type Acts, type Manner } from '../spider/pose';
import { GAIT, JOINTS, LEGS, LONG } from './plan';

/** So many times as big as a jumping spider's are her movements. */
const K = 2.3;
const MANNER: Manner = {
  k: K, guards: [0.62, 0.6, 1.95],
  flung: [[1.25, -0.5, 2.1], [1.85, -0.4, 1.35], [1.9, -0.35, 0.35], [1.5, -0.45, -1.3]], curled: [[0.16, 0.02, 0.98], [0.14, -0.03, 0.78], [0.14, -0.03, 0.6], [0.17, -0.04, 0.4]], curls: 3.35,
  along: [[0.42, 0.3, 3.3], [0.6, 0.26, 3.0], [0.62, 0.26, -1.9], [0.42, 0.3, -3.0]], arcs: 1.05,
  slips: 0.3, slides: [-0.18, -0.05, 0, -0.2], slack: -0.36,
};
/** Where the feet of her two front pairs are when they are round somebody: out, up and ahead. */
const ROUND = [[0.2, 0.16, 1.92], [0.42, 0.12, 1.62]] as const;

const ACTS: Acts = {
  ...always(MANNER),

  stands(want, m, self) {
    const { v } = want, feels = ramp(0.55, 0.75, glance(self, 2.3, 1));
    want.calm = true;
    want.ease = 0.09;
    v[RISE] = -0.02;
    v[NOD] = 0.03 + 0.02 * glance(self, 2.9, 3);
    v[TURN] = 0.05 * glance(self, 2.9, 2);
    v[BREATH] = 0.022;
    v[DRUMS] = 0.08 * ramp(0, 0.3, glance(self, 1.7, 4));
    // Now and then one front leg comes up and feels before her.
    if (feels > 0.3 && !self.sees) {
      const side = glance(self, 2.3, 5) > 0 ? 1 : -1;
      want.free(side > 0 ? 0 : 1, side * 0.86, 0.62 + 0.16 * swing(self.clock, 1.4), 2.6);
    }
    faces(want, self, 0.25);
    tires(want, m.weary, K);
  },

  walks(want, m, self) {
    const { v } = want, { cycle, going } = self, runs = ramp(11, 26, self.speed);
    want.ease = 0.07;
    // The faster she is the lower she gets, and the straighter she goes.
    v[RISE] = 0.02 * going * Math.abs(Math.sin(cycle * Math.PI * 2)) - 0.07 * runs;
    v[NOD] = 0.03 + 0.012 * going * Math.sin(cycle * Math.PI * 4) - 0.03 * runs;
    v[TILT] = 0.022 * going * Math.sin(cycle * Math.PI * 2) * (1 - 0.5 * runs);
    v[REAR_TURN] = 0.05 * going * Math.sin(cycle * Math.PI * 2 + 0.6);
    v[REAR] = -0.03;
    v[BREATH] = 0.02;
    v[DRUMS] = 0.1 * (1 - runs);
    v[PALPS] = 0.08 + 0.2 * runs;
    faces(want, self, 0.2);
    tires(want, m.weary, K);
  },

  watches(want, m, self) {
    const { v } = want, side = self.falls;
    want.ease = 0.06;
    v[RISE] = 0.1;
    v[NOD] = 0.17;
    v[REAR] = 0.03;
    v[BREATH] = 0.022;
    v[PALPS] = 0.3;
    v[PALPS_WIDE] = 0.12;
    v[DRUMS] = 0.12;
    // One front leg stays up, bent, and is ready.
    want.free(side > 0 ? 0 : 1, side * 0.8, 0.95 + 0.05 * swing(self.clock, 0.9), 2.35);
    faces(want, self, 0.42, 0.4);
    tires(want, m.weary, K);
  },

  creeps(want, m, self) {
    const { v } = want, { cycle, going } = self;
    want.ease = 0.1;
    v[RISE] = -0.12 + 0.012 * going * Math.abs(Math.sin(cycle * Math.PI * 2));
    v[NOD] = 0.03;
    v[REAR] = 0.03;
    v[AHEAD] = 0.06;
    v[BREATH] = 0.012;
    v[PALPS] = -0.06;
    // Flat to the ground, her legs wide: a patch of soil that comes nearer.
    pair(0, (i, side) => want.place(i, side, 0.12, 0.16));
    for (let p = 1; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, 0.18, p === 3 ? -0.08 : 0.04));
    faces(want, self, 0.3);
    tires(want, m.weary, K);
  },

  rears(want, m, self) {
    const { v } = want, t = m.along, up = ramp(0, 0.2, t), last = ramp(0.84, 1, t), shows = ramp(0.2, 0.45, t);
    want.ease = 0.04;
    want.holds = true;
    v[RISE] = 0.2 * up - 0.1 * last;
    v[AHEAD] = -0.3 * up - 0.06 * last;
    v[NOD] = 0.62 * up - 0.3 * last;
    // Her end stays down, on the ground nearly.
    v[REAR] = 0.24 * up;
    v[GAPE] = 0.42 * up;
    v[FANGS] = 0.12 * up;
    v[PALPS] = -0.1 * up;
    v[PALPS_WIDE] = 0.6 * up;
    v[SHIVER] = 0.008 * shows;
    // The first two as high as they reach, beating slowly, and the next two out to both sides. Just before she is off they come down toward you.
    const beats = 0.09 * shows * (1 - last);
    pair(0, (i, side) => want.free(i,
      side * mix(1.05, mix(0.92, 0.66, last), up) + beats * swing(self.clock, 2.6, side * 0.25),
      mix(0.4, mix(2.42, 1.35, last), up) + beats * swing(self.clock, 5.2, side * 0.1),
      mix(2.45, mix(1.72, 2.5, last), up)));
    pair(1, (i, side) => want.free(i,
      side * mix(1.8, mix(1.94, 1.5, last), up),
      mix(0.25, mix(1.28, 0.75, last), up) + beats * swing(self.clock, 2.6, side * 0.25 + 0.3),
      mix(1.6, mix(1.42, 1.9, last), up)));
    faces(want, self, 0.35, 0.3);
  },

  charges(want, _m, self) {
    const { v } = want, { cycle, going } = self;
    want.ease = 0.05;
    v[RISE] = 0.03 + 0.02 * going * Math.abs(Math.sin(cycle * Math.PI * 2));
    v[NOD] = 0.16;
    v[REAR] = 0.02;
    v[AHEAD] = 0.08;
    v[GAPE] = 0.5;
    v[FANGS] = 0.6;
    v[PALPS] = 0.35;
    v[PALPS_WIDE] = 0.45;
    // She runs on six legs, and the first two are held out before her.
    held(want, 0, 0.7, 0.98, 2.5);
    faces(want, self, 0.3);
  },

  grabs(want, m, self) {
    const { v } = want, t = m.along, out = hold(0, 0.25, 0.4, 0.75, t), closes = ramp(0.3, 0.72, t);
    want.ease = 0.03;
    want.stops = true;
    v[AHEAD] = 0.3 * ramp(0, 0.4, t);
    v[RISE] = 0.1 * out - 0.05 * closes;
    v[NOD] = 0.26 * out + 0.06 * closes;
    v[REAR] = -0.05;
    v[GAPE] = 0.62;
    v[FANGS] = 0.85;
    v[PALPS] = 0.4 * out;
    v[PALPS_WIDE] = 0.5;
    pair(0, (i, side) => want.free(i, side * mix(0.86, ROUND[0][0], closes), mix(0.92, ROUND[0][1], closes), mix(2.62, ROUND[0][2], closes)));
    pair(1, (i, side) => want.free(i, side * mix(1.25, ROUND[1][0], closes), mix(0.7, ROUND[1][1], closes), mix(2.05, ROUND[1][2], closes)));
    faces(want, self, 0.3);
  },

  bites(want, m, self) {
    const { v } = want, t = m.along, draws = hold(0, 0.2, 0.24, 0.36, t), strikes = hold(0.24, 0.38, 0.72, 1, t), shuts = ramp(0.36, 0.44, t), lets = ramp(0.72, 0.95, t);
    want.ease = 0.025;
    want.holds = t < 0.8;
    v[AHEAD] = 0.1 * draws + 0.32 * strikes;
    v[RISE] = 0.12 * draws - 0.08 * strikes;
    v[NOD] = 0.22 * draws - 0.14 * strikes;
    v[REAR] = 0.12 * draws - 0.08 * strikes;
    v[GAPE] = 0.62 * ramp(0, 0.1, t) * (1 - shuts);
    v[FANGS] = 0.9 * ramp(0, 0.1, t) * (1 - 0.9 * shuts);
    v[PALPS] = 0.2 * draws - 0.15 * strikes;
    v[PALPS_WIDE] = 0.45 * (1 - lets);
    // She has her in her arms, and lets go when she is done.
    if (t < 0.84) ROUND.forEach(([x, y, z], p) => held(want, p, x + 0.05 * draws, y + 0.12 * draws, z + 0.06 * draws));
    faces(want, self, 0.3);
  },
};

export const WOLF: Kind = Object.freeze<Kind>({
  key: 'wolf-spider', long: LONG, joints: JOINTS, legs: LEGS, gait: GAIT, pose: poseOf(ACTS), bend: bendOf(0.86, 2.2), shakes: 3.4, trembles: 10, breathes: 0.5,
  eggs: [
    { on: BODY, at: [0, 0.425, 0.67], r: [0.43, 0.215, 0.58], along: [0, 0.46] },
    { on: ABDOMEN, at: [0, 0.49, -0.56], r: [0.47, 0.35, 0.7], along: [0.46, 1] },
  ],
  chin: [{ on: JAW, at: [0.108, 0.2, 1.24], r: [0.09, 0.11, 0.09] }, { on: JAW + 1, at: [-0.108, 0.2, 1.24], r: [0.09, 0.11, 0.09] }],
  knee: 0.08, eyes: 0.55, calm: 0.3, gives: 0.06, sticks: 0.3,
});
