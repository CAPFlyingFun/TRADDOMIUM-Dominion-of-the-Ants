/**
 * HOW THE ANT-MIMIC HOLDS HERSELF, act by act. What makes her read as an ant, and then as what she is:
 *
 *   SHE HAS FEELERS. Whenever she stands her first legs go up before her face, bent like an ant's, and are never still; she runs on all eight, in short dashes with a stop between them, and her abdomen bobs.
 *   THE SIGN BEFORE SHE LUNGES (`crouches`): the feelers drop, and there are eight legs on the ground. Her front goes down after them, and her abdomen goes up behind until it points at the sky, and trembles. No ant round her does
 *   that, and small as she is it is seen from afar: what was long and low is short and high.
 *   A LUNGE is a dash along the ground, not a leap: Myrmarachne hardly ever jumps.
 *
 * Pure.
 */
import { hold, ramp, swing } from '../acts';
import type { Kind } from '../moves';
import { AHEAD, BREATH, NOD, RISE, SHIVER, TURN, type Self, type Want } from '../posture';
import { ABDOMEN, BODY, JAW } from '../spider/frame';
import { always, bendOf, DRUMS, faces, FANGS, GAPE, glance, held, mix, pair, PALPS, PALPS_WIDE, poseOf, REAR, REAR_TURN, tires, type Acts, type Manner } from '../spider/pose';
import { GAIT, JOINTS, LEGS, LONG } from './plan';

/** So many times as big as a jumping spider's are her movements. */
const K = 0.52;
const MANNER: Manner = {
  k: K, guards: [0.12, 0.13, 0.36],
  flung: [[0.2, -0.08, 0.4], [0.26, -0.07, 0.27], [0.29, -0.06, 0.07], [0.27, -0.08, -0.19]], curled: [[0.028, 0.03, 0.215], [0.024, 0.025, 0.175], [0.024, 0.025, 0.125], [0.028, 0.02, 0.09]], curls: 3.3,
  along: [[0.06, 0.085, 0.59], [0.062, 0.08, 0.475], [0.062, 0.08, -0.265], [0.055, 0.085, -0.455]], arcs: 0.2, over: 3.02,
  slips: 0.07, slides: [-0.03, -0.01, 0, -0.04], slack: -0.8,
};

/** Her first legs as feelers: before her and bent down at the end, each in its own time. `up`: how high they are held, cm. */
function feels(want: Want, { clock, own }: Self, up = 0.17, wide = 1): void {
  pair(0, (i, side) => {
    const at = own[2] + side * 0.21;
    want.free(i, side * wide * (0.118 + 0.03 * swing(clock, 2.1, at)), up + 0.032 * swing(clock, 3.4, at * 1.7) + 0.012 * swing(clock, 7.3, at), 0.435 + 0.022 * swing(clock, 2.7, at));
    want.steep(i, -0.35 + 0.2 * swing(clock, 3.4, at * 1.7));
  });
}

const ACTS: Acts = {
  ...always(MANNER),

  stands(want, m, self) {
    const { v } = want;
    want.calm = true;
    want.ease = 0.045;
    v[NOD] = 0.04 + 0.05 * glance(self, 1.4, 3);
    v[TURN] = 0.16 * glance(self, 1.4, 2);
    v[REAR] = -0.06 + 0.07 * swing(self.clock, 1.3, self.own[4]) * ramp(-0.2, 0.3, glance(self, 1.7, 5));
    v[BREATH] = 0.015;
    v[PALPS] = -0.05;
    v[DRUMS] = 0.1;
    feels(want, self);
    faces(want, self, 0.25);
    tires(want, m.weary, K);
  },

  walks(want, m, self) {
    const { v } = want, { cycle, going } = self, runs = ramp(4, 9, self.speed);
    want.ease = 0.05;
    v[RISE] = 0.006 * going * Math.abs(Math.sin(cycle * Math.PI * 2)) - 0.008 * runs;
    v[NOD] = 0.03 + 0.03 * going * Math.sin(cycle * Math.PI * 4);
    v[TURN] = 0.05 * going * Math.sin(cycle * Math.PI * 2);
    v[REAR] = -0.1 + 0.08 * going * Math.sin(cycle * Math.PI * 4 + 1);
    v[REAR_TURN] = 0.1 * going * Math.sin(cycle * Math.PI * 2 + 0.8);
    v[BREATH] = 0.015;
    v[DRUMS] = 0.08;
    want.jerks = runs > 0.6 ? 0 : 0.42;
    faces(want, self, 0.2);
    tires(want, m.weary, K);
  },

  watches(want, m, self) {
    const { v } = want;
    want.ease = 0.04;
    v[RISE] = 0.02;
    v[NOD] = 0.24;
    v[REAR] = 0.06;
    v[BREATH] = 0.018;
    v[PALPS] = 0.2;
    v[DRUMS] = 0.2;
    // Two big eyes look at you, and the feelers go apart so as not to be in their way.
    feels(want, self, 0.235, 1.5);
    faces(want, self, 0.5, 0.45);
    tires(want, m.weary, K);
  },

  creeps(want, m, self) {
    const { v } = want, { cycle, going } = self;
    want.ease = 0.07;
    v[RISE] = -0.024 + 0.003 * going * Math.abs(Math.sin(cycle * Math.PI * 2));
    v[NOD] = 0.05;
    v[REAR] = -0.12;
    v[AHEAD] = 0.012;
    v[BREATH] = 0.012;
    for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, 0.03, p === 0 ? 0.04 : 0));
    want.jerks = 0.1;
    faces(want, self, 0.3);
    tires(want, m.weary, K);
  },

  crouches(want, m, self) {
    const { v } = want, t = m.along, down = ramp(0, 0.2, t), up = ramp(0.08, 0.36, t), last = ramp(0.86, 1, t);
    want.ease = 0.03;
    v[RISE] = -0.03 * down - 0.008 * last;
    v[AHEAD] = -0.03 * down - 0.015 * last;
    v[NOD] = -0.2 * down + 0.1 * last;
    // It points at the sky, and trembles.
    v[REAR] = -1.18 * up + 0.35 * last + 0.07 * up * swing(self.clock, 8.5);
    v[GAPE] = 0.4 * down;
    v[FANGS] = 0.35 * down;
    v[PALPS] = 0.35 * down;
    v[PALPS_WIDE] = 0.4 * down;
    v[SHIVER] = 0.0016 * up;
    // Feelers no more: they come down far ahead of her and wide apart, and the other six go out as well.
    pair(0, (i, side) => want.place(i, side, 0.055, 0.045, 0.05));
    for (let p = 1; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, 0.035, p === 3 ? -0.03 : 0, 0.06));
    faces(want, self, 0.35, 0.3);
  },

  lunges(want, m, self) {
    const { v } = want, t = m.along;
    want.ease = 0.025;
    v[RISE] = -0.012 + 0.02 * ramp(0.5, 1, t);
    v[NOD] = 0.12;
    v[AHEAD] = 0.03;
    v[REAR] = -0.12;
    v[GAPE] = 0.5;
    v[FANGS] = 0.6;
    v[PALPS] = 0.3;
    v[PALPS_WIDE] = 0.35;
    held(want, 0, 0.1, mix(0.06, 0.12, t), 0.5);
    faces(want, self, 0.3);
  },

  bites(want, m, self) {
    const { v } = want, t = m.along, draws = hold(0, 0.2, 0.24, 0.36, t), strikes = hold(0.24, 0.38, 0.7, 1, t), shuts = ramp(0.36, 0.44, t), closes = ramp(0.24, 0.42, t);
    want.ease = 0.018;
    want.holds = t < 0.8;
    v[AHEAD] = -0.02 * draws + 0.095 * strikes;
    v[RISE] = 0.016 * draws - 0.01 * strikes;
    v[NOD] = 0.2 * draws - 0.13 * strikes;
    v[REAR] = -0.25 * strikes;
    v[GAPE] = 0.6 * ramp(0, 0.16, t) * (1 - shuts);
    v[FANGS] = 0.85 * ramp(0, 0.16, t) * (1 - 0.9 * shuts);
    v[PALPS] = 0.3 * draws - 0.1 * strikes;
    v[PALPS_WIDE] = 0.4;
    if (t < 0.85) held(want, 0, mix(0.16, 0.055, closes), mix(0.17, 0.03, closes), mix(0.46, 0.44, closes));
    faces(want, self, 0.4);
  },
};

export const MIMIC: Kind = Object.freeze<Kind>({
  key: 'ant-mimic', long: LONG, joints: JOINTS, legs: LEGS, gait: GAIT, pose: poseOf(ACTS), bend: bendOf(0.7, 3.4), shakes: 5.2, trembles: 14, breathes: 0.8,
  eggs: [
    { on: BODY, at: [0, 0.13, 0.215], r: [0.0535, 0.037, 0.062], along: [0, 0.225] },
    { on: BODY, at: [0, 0.115, 0.095], r: [0.041, 0.028, 0.058], along: [0.225, 0.46] },
    { on: ABDOMEN, at: [0, 0.121, -0.13], r: [0.0705, 0.0595, 0.147], along: [0.46, 1] },
  ],
  chin: [{ on: JAW, at: [0.0185, 0.075, 0.27], r: [0.017, 0.02, 0.017] }, { on: JAW + 1, at: [-0.0185, 0.075, 0.27], r: [0.017, 0.02, 0.017] }],
  knee: 0.008, eyes: 0.14, calm: 0.016, gives: 0.035,
});
