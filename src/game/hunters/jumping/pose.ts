/**
 * HOW THE JUMPING SPIDER HOLDS HERSELF, act by act. What makes her read as one, on a phone and from an ant's height:
 *
 *   SHE LOOKS. Her head doesn't turn on her body, so all of her front does, in quick little jerks, and rises toward whoever she looks at. Two big eyes are always on you.
 *   SHE GOES IN JERKS: a run of a few millimetres, a stop, a run.
 *   THE SIGN BEFORE A LEAP (`crouches`): she sinks back on her hind legs and throws her front legs up and apart, like a V, with her jaws open under them. She stands like that, trembling, and goes down once more just before
 *   she is off. From in front it is the V one sees, from the side how low her end is.
 *   A LEAP is legs: the front ones reach for you, the hind ones trail.
 *
 * Awake her abdomen is carried level, whatever her front does. Knocked out she sinks onto her belly with her legs slack round her; dead she lies on her back and they are drawn in.
 *
 * Pure.
 */
import { hold, ramp, swing } from '../acts';
import type { Kind } from '../moves';
import { AHEAD, BREATH, NOD, RISE, SHIVER, TURN } from '../posture';
import { ABDOMEN, BODY, JAW } from '../spider/frame';
import { always, bendOf, DRUMS, faces, FANGS, GAPE, glance, held, mix, pair, PALPS, PALPS_WIDE, poseOf, REAR, REAR_TURN, tires, type Acts, type Manner } from '../spider/pose';
import { GAIT, JOINTS, LEGS, LONG } from './plan';

/** Where her feet are when she flinches, dies and sleeps. Her hind ones are held farther off her belly than the others when she is dead: they are so long that their knees would be under her back otherwise, and she would lie on them. */
const MANNER: Manner = {
  k: 1, guards: [0.24, 0.22, 0.74],
  flung: [[0.42, 0.16, 0.86], [0.6, 0.12, 0.52], [0.62, 0.12, 0.06], [0.54, 0.14, -0.5]], curled: [[0.085, 0.03, 0.4], [0.07, 0.0, 0.31], [0.075, 0.0, 0.22], [0.1, -0.13, 0.1]], curls: 1.65,
  slips: 0.16, slides: [-0.08, -0.02, 0.0, -0.1], slack: -0.85,
};

const ACTS: Acts = {
  ...always(MANNER),

  stands(want, m, self) {
    const { v } = want;
    want.calm = true;
    want.ease = 0.05;
    // A look round, and a rest from it.
    if (glance(self, 1.9, 1) > -0.3) {
      v[TURN] = 0.24 * glance(self, 1.9, 2);
      v[NOD] = 0.05 + 0.07 * glance(self, 1.9, 3);
    } else v[NOD] = 0.03;
    v[BREATH] = 0.025;
    v[DRUMS] = 0.16 * ramp(0, 0.3, glance(self, 1.3, 4));
    v[PALPS] = 0.05;
    faces(want, self, 0.3);
    tires(want, m.weary);
  },

  walks(want, m, self) {
    const { v } = want, { cycle, going } = self, runs = ramp(5, 11, self.speed);
    want.ease = 0.06;
    v[RISE] = 0.012 * going * Math.abs(Math.sin(cycle * Math.PI * 2)) - 0.02 * runs;
    v[NOD] = 0.05 + 0.02 * going * Math.sin(cycle * Math.PI * 4);
    v[REAR_TURN] = 0.07 * going * Math.sin(cycle * Math.PI * 2);
    v[REAR] = -0.05;
    v[BREATH] = 0.02;
    v[DRUMS] = 0.12;
    v[PALPS] = 0.12;
    // At a walk she stops and goes on. Whoever runs, runs.
    want.jerks = runs > 0.5 ? 0 : 0.34;
    faces(want, self, 0.25);
    tires(want, m.weary);
  },

  watches(want, m, self) {
    const { v } = want;
    want.ease = 0.045;
    v[RISE] = 0.075;
    v[NOD] = 0.3;
    v[REAR] = 0.06;
    v[BREATH] = 0.025;
    // Her palps go up and down by turns: that is how she thinks.
    v[PALPS] = 0.42;
    v[PALPS_WIDE] = 0.12;
    v[DRUMS] = 0.34;
    faces(want, self, 0.5, 0.5);
    tires(want, m.weary);
  },

  creeps(want, m, self) {
    const { v } = want, { cycle, going } = self;
    want.ease = 0.09;
    v[RISE] = -0.066 + 0.008 * going * Math.abs(Math.sin(cycle * Math.PI * 2));
    v[NOD] = 0.02;
    v[REAR] = 0.05;
    v[AHEAD] = 0.035;
    v[BREATH] = 0.015;
    v[PALPS] = -0.1;
    v[SHIVER] = 0.0012;
    // Flat to the ground, her front legs far ahead of her.
    pair(0, (i, side) => want.place(i, side, 0.02, 0.1));
    pair(1, (i, side) => want.place(i, side, 0.07, 0.05));
    pair(2, (i, side) => want.place(i, side, 0.07, 0));
    pair(3, (i, side) => want.place(i, side, 0.07, -0.03));
    want.jerks = 0.17;
    faces(want, self, 0.35);
    tires(want, m.weary);
  },

  crouches(want, m, self) {
    const { v } = want, t = m.along, down = ramp(0, 0.3, t), last = ramp(0.76, 0.95, t);
    want.ease = 0.035;
    want.holds = true;
    v[RISE] = -0.055 * down - 0.035 * last;
    v[AHEAD] = -0.1 * down - 0.06 * last;
    v[NOD] = 0.34 * down - 0.16 * last;
    // Her end goes to the ground: there she fastens the thread she leaps on.
    v[REAR] = 0.2 * down;
    v[GAPE] = 0.42 * down;
    v[FANGS] = 0.5 * down;
    v[PALPS] = -0.35 * down;
    v[PALPS_WIDE] = 0.5 * down;
    v[SHIVER] = 0.0035 * ramp(0.25, 0.7, t);
    // The V. It opens as she sinks, and just before she is off it comes down toward you.
    const up = ramp(0, 0.16, t), shake = 0.016 * ramp(0.25, 0.7, t);
    pair(0, (i, side) => want.free(i,
      side * mix(0.36, mix(0.44, 0.3, last), up) + shake * swing(self.clock, 11, side * 0.2),
      mix(0.12, mix(0.68, 0.56, last), up) + shake * swing(self.clock, 13, side * 0.3),
      mix(0.8, mix(0.68, 0.86, last), up)));
    faces(want, self, 0.4, 0.4);
  },

  leaps(want, m, self) {
    const { v } = want, t = m.along, falls = ramp(0.45, 1, t);
    want.ease = 0.03;
    want.holds = true;
    v[NOD] = mix(0.42, -0.12, ramp(0.1, 0.9, t));
    v[REAR] = mix(0.1, -0.12, falls);
    v[GAPE] = 0.45;
    v[FANGS] = 0.6;
    v[PALPS] = 0.2;
    v[PALPS_WIDE] = 0.3;
    v[AHEAD] = 0.04;
    held(want, 0, mix(0.24, 0.28, falls), mix(0.42, 0.06, falls), mix(0.96, 0.99, falls));
    held(want, 1, mix(0.44, 0.48, falls), mix(0.36, 0.04, falls), mix(0.74, 0.7, falls));
    // Her hind legs push until they are straight. Then they trail, and are drawn in for the ground.
    if (self.come < 0.1) return;
    held(want, 2, mix(0.42, 0.54, falls), mix(0.06, 0.03, falls), mix(-0.24, 0.02, falls));
    held(want, 3, mix(0.2, 0.46, falls), mix(0.08, 0.04, falls), mix(-0.78, -0.4, falls));
  },

  lands(want, m, self) {
    const { v } = want, t = m.along, sinks = hold(0, 0.18, 0.3, 1, t);
    want.ease = 0.025;
    want.stops = true;
    v[RISE] = -0.075 * sinks;
    v[NOD] = -0.14 * sinks + 0.05;
    v[REAR] = 0.12 * sinks;
    v[AHEAD] = 0.03 * sinks;
    v[GAPE] = 0.3 * (1 - t);
    v[FANGS] = 0.3 * (1 - t);
    for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, 0.05, 0, 0.045));
    faces(want, self, 0.3);
  },

  bites(want, m, self) {
    const { v } = want, t = m.along, draws = hold(0, 0.2, 0.24, 0.36, t), strikes = hold(0.24, 0.38, 0.7, 1, t), shuts = ramp(0.36, 0.44, t);
    want.ease = 0.02;
    want.holds = t < 0.8;
    v[AHEAD] = -0.05 * draws + 0.18 * strikes;
    v[RISE] = 0.03 * draws - 0.02 * strikes;
    v[NOD] = 0.2 * draws - 0.13 * strikes;
    v[REAR] = -0.1 * strikes;
    v[GAPE] = 0.6 * ramp(0, 0.16, t) * (1 - shuts);
    v[FANGS] = 0.85 * ramp(0, 0.16, t) * (1 - 0.9 * shuts);
    v[PALPS] = 0.3 * draws - 0.2 * strikes;
    v[PALPS_WIDE] = 0.4;
    // Her front legs go round whoever it is and draw her in.
    if (t < 0.85) held(want, 0, mix(0.36, 0.13, ramp(0.24, 0.42, t)), mix(0.34, 0.05, ramp(0.24, 0.42, t)), mix(0.9, 0.86, ramp(0.24, 0.42, t)));
    faces(want, self, 0.4);
  },
};

export const JUMPING: Kind = Object.freeze<Kind>({
  key: 'jumping-spider', long: LONG, joints: JOINTS, legs: LEGS, gait: GAIT, pose: poseOf(ACTS), bend: bendOf(0.86, 2.7), shakes: 4.2, trembles: 12, breathes: 0.6,
  eggs: [
    { on: BODY, at: [0, 0.298, 0.28], r: [0.194, 0.155, 0.228], along: [0, 0.45] },
    { on: ABDOMEN, at: [0, 0.292, -0.215], r: [0.196, 0.166, 0.3], along: [0.45, 1] },
  ],
  chin: [{ on: JAW, at: [0.045, 0.14, 0.48], r: [0.04, 0.045, 0.04] }, { on: JAW + 1, at: [-0.045, 0.14, 0.48], r: [0.04, 0.045, 0.04] }],
  knee: 0.036,
});
