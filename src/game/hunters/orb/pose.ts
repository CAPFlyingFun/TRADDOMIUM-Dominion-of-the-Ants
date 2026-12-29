/**
 * HOW THE ORB WEAVER HOLDS HERSELF, act by act. What makes her read as one:
 *
 *   SHE SITS IN THE MIDDLE OF HER WEB (`sits`), head down, and her legs lie by twos along the four arms of an X, as still as if she were part of it.
 *   THE SIGN BEFORE SHE COMES (`rocks`): she throws herself to and fro on her eight feet, away from the web and back against it, so hard that all of it swings. On the ground, where there is nothing to swing, she bounces up and down just the same.
 *   ON HER WEB SHE IS QUICK (`runs`): along a spoke, her feet close to one line, and her abdomen doesn't sway. On the ground she feels her way.
 *   WHAT HANGS IN HER WEB SHE WRAPS (`wraps`). She stands over it and bends her abdomen in under her until its end is right above it, her third legs turn it round, and with the last two she draws the silk out of herself and lays it over it, one and then the other.
 *   THE SIGN BEFORE HER BITE (`rears`): she gets up high in front, throws her first two pairs of legs wide open over whoever is there, and opens her jaws.
 *   OUT OF HER WEB SHE HANGS ON A THREAD (`hangs`), head down, her legs stretched out along her before and behind, and one of the last on the thread: as thin as she can be, like a twig that has caught there.
 *
 * Pure.
 */
import { hold, ramp, swing } from '../acts';
import type { Kind } from '../moves';
import { AHEAD, ASIDE, BREATH, NOD, RISE, SWINGS, TILT, TURN, WAG, WEAVE, type Want } from '../posture';
import { ABDOMEN, BODY, JAW } from '../spider/frame';
import { always, bendOf, DRUMS, faces, FANGS, GAPE, glance, mix, pair, PALPS, PALPS_WIDE, poseOf, REAR, REAR_TILT, REAR_TURN, tires, type Acts, type Manner } from '../spider/pose';
import { GAIT, JOINTS, LEGS, LONG } from './plan';

const K = 1.4;
const MANNER: Manner = {
  k: K, guards: [0.42, 0.6, 1.3],
  flung: [[1.9, -0.45, 2.35], [2.4, -0.45, 1.3], [1.42, -0.3, 0.3], [1.85, -0.45, -1.05]], curled: [[0.07, 0.08, 0.62], [0.065, 0.065, 0.52], [0.065, 0.065, 0.4], [0.07, 0.07, 0.31]], curls: 3.3,
  // Her last leg goes behind her under her abdomen, and not beside it, or she would lie on that.
  along: [[0.2, 0.24, 3.38], [0.26, 0.22, 3.16], [0.3, 0.17, 1.77], [0.34, 0.04, -2.13]], arcs: 1.7, over: 3.05,
  slips: 0.2, slides: [-0.08, 0, 0, 0.12], slack: -0.56,
};
/** Where her feet are when her legs make the X, by pairs, against where they stand otherwise: out, and ahead. The first and the second lie side by side, and so do the third and the last, though the third is hardly half as long. */
const CROSS = [[0.18, 0.26], [-0.3, 0.92], [-0.08, -0.85], [-0.24, -0.52]] as const;
const crossed = (want: Want, much: number, flat: number, takes = 0): void => {
  for (let p = 0; p < 4; p += 1) pair(p, (i, side) => {
    want.place(i, side, CROSS[p][0] * much, CROSS[p][1] * much, takes);
    want.steep(i, flat * much);
  });
};
/** So often a second each of her last legs lays silk over what she has under her, and so much higher she stands for that, cm: as thick as a fly it may be. */
const LAYS = 3.1, HIGH = 0.62;

const ALWAYS = always(MANNER);

const ACTS: Acts = {
  ...ALWAYS,

  shakes(want, m, self) {
    ALWAYS.shakes?.(want, m, self);
    // Her abdomen is broad and heavy, and slow to follow.
    want.v[WAG] *= 0.8;
  },

  stands(want, m, self) {
    const { v } = want, feels = ramp(0.35, 0.6, glance(self, 2.4, 1));
    want.calm = true;
    want.ease = 0.14;
    v[NOD] = 0.03;
    v[TURN] = 0.06 * glance(self, 3.1, 2);
    v[REAR] = 0.02;
    v[WEAVE] = 0.014;
    v[BREATH] = 0.02;
    v[DRUMS] = 0.12;
    if (feels > 0.3) {
      const side = glance(self, 2.4, 5) > 0 ? 1 : -1;
      want.free(side > 0 ? 0 : 1, side * (0.72 + 0.16 * swing(self.clock, 0.8)), 0.42 + 0.18 * swing(self.clock, 1.2, 0.3), 1.95);
    }
    faces(want, self, 0.2);
    tires(want, m.weary, K);
  },

  walks(want, m, self) {
    const { v } = want, { cycle, going } = self, to = Math.sin(cycle * Math.PI * 2);
    want.ease = 0.1;
    v[RISE] = 0.012 * going * Math.abs(to);
    v[TILT] = 0.045 * going * to;
    v[ASIDE] = 0.025 * going * Math.sin(cycle * Math.PI * 2 - 0.5);
    v[TURN] = 0.05 * going * Math.sin(cycle * Math.PI * 2 + 0.6);
    v[NOD] = 0.03 + 0.02 * going * Math.sin(cycle * Math.PI * 4);
    v[REAR] = 0.02;
    v[REAR_TURN] = -0.1 * going * Math.sin(cycle * Math.PI * 2 - 0.7);
    v[REAR_TILT] = 0.05 * going * Math.sin(cycle * Math.PI * 2 - 0.4);
    v[BREATH] = 0.025;
    v[DRUMS] = 0.1;
    faces(want, self, 0.15);
    tires(want, m.weary, K);
  },

  watches(want, m, self) {
    const { v } = want;
    want.ease = 0.08;
    v[RISE] = 0.07;
    v[NOD] = 0.13;
    v[REAR] = 0.04;
    v[BREATH] = 0.02;
    v[PALPS] = 0.25;
    v[PALPS_WIDE] = 0.2;
    v[DRUMS] = 0.12;
    // Her first legs reach out for whoever it is, and pluck by turns: that is how she knows what hangs in her web.
    pair(0, (i, side) => want.free(i, side * 0.62, 0.3 + 0.17 * swing(self.clock, 1.5, side * 0.25), 2.12));
    faces(want, self, 0.35, 0.3);
    tires(want, m.weary, K);
  },

  sits(want, m, self) {
    const { v } = want, plucks = ramp(0.55, 0.8, glance(self, 2.7, 1));
    want.calm = true;
    want.ease = 0.16;
    // Flat along her web, her end a little away from it.
    v[RISE] = 0.03;
    v[NOD] = -0.05 + 0.012 * swing(self.clock, 0.21, self.own[3]);
    v[REAR] = -0.03;
    v[BREATH] = 0.018;
    v[DRUMS] = 0.05;
    crossed(want, 1, -0.4);
    // Now and then she draws at a spoke with one foot, and stays where she is.
    if (plucks > 0.3) want.place(self.falls > 0 ? 0 : 1, self.falls, CROSS[0][0] - 0.12 * plucks, CROSS[0][1] - 0.16 * plucks, 0.12);
    tires(want, m.weary, K);
  },

  rocks(want, m, self) {
    const { v } = want, t = m.along, on = hold(0, 0.14, 0.86, 1, t);
    want.ease = 0.05;
    v[RISE] = 0.27 * on;
    v[SWINGS] = 0.27 * on;
    v[NOD] = 0.05 * on;
    // Her abdomen comes after the rest of her.
    v[REAR] = 0.17 * on * swing(self.clock, 4.1, 0.3);
    v[GAPE] = 0.3 * on;
    v[FANGS] = 0.25 * on;
    v[PALPS] = 0.3 * on;
    v[PALPS_WIDE] = 0.35 * on;
    v[BREATH] = 0.02;
    crossed(want, 1, -0.15, 0.09);
    faces(want, self, 0.15, 0.1);
  },

  runs(want, m, self) {
    const { v } = want, { cycle, going } = self, to = Math.sin(cycle * Math.PI * 2);
    want.ease = 0.06;
    v[RISE] = 0.02 + 0.012 * going * Math.abs(to);
    v[NOD] = 0.05;
    v[TILT] = 0.025 * going * to;
    v[REAR] = 0.03;
    v[REAR_TURN] = -0.035 * going * to;
    v[GAPE] = 0.12;
    v[PALPS] = 0.2;
    v[BREATH] = 0.03;
    // Everything near one line: the first two pairs reach for it before her, the others push off behind her.
    // Those are steep, or an ankle would come to be right over its hip, and there the knee goes over to the other side.
    pair(0, (i, side) => {
      want.place(i, side, -0.36, 0.1);
      want.steep(i, 0.45);
    });
    pair(1, (i, side) => {
      want.place(i, side, -0.82, 0.55);
      want.steep(i, 0.5);
    });
    pair(2, (i, side) => want.place(i, side, -0.42, -0.62));
    pair(3, (i, side) => want.place(i, side, -0.58, -0.3));
    faces(want, self, 0.15);
    tires(want, m.weary, K);
  },

  wraps(want, m) {
    const { v } = want, t = m.along, on = hold(0, 0.13, 0.88, 1, t), beats = LAYS * m.since;
    want.ease = 0.06;
    v[RISE] = HIGH * on;
    v[AHEAD] = -0.05 * on;
    v[NOD] = 0.1 * on;
    // What her silk comes from is right over what she has under her.
    v[REAR] = (0.92 + 0.06 * swing(beats, 2)) * on;
    v[REAR_TURN] = 0.1 * on * swing(beats, 1);
    v[PALPS] = -0.35 * on;
    v[PALPS_WIDE] = 0.15 * on;
    v[BREATH] = 0.03;
    if (on < 0.15) return;
    // The first two hold on to the web, farther out than usual.
    pair(0, (i, side) => want.place(i, side, 0.1, 0.12, 0.12));
    pair(1, (i, side) => want.place(i, side, 0.1, 0.3, 0.12));
    // The third turn it, always the same way.
    pair(2, (i, side) => {
      const a = (beats * 0.5 + side * 0.25) * Math.PI * 2;
      want.free(i, side * 0.24, 0.17 + 0.1 * Math.sin(a) - HIGH * on, 0.02 + 0.1 * Math.cos(a));
      want.steep(i, 0.35);
    });
    // The last draw the silk out behind and lay it over from above.
    pair(3, (i, side) => {
      const a = (beats + side * 0.25) * Math.PI * 2, out = 0.5 - 0.5 * Math.cos(a);
      want.free(i, side * (0.14 + 0.28 * out), 0.27 + 0.24 * out + 0.19 * Math.sin(a) - HIGH * on, -0.2 - 0.36 * out + 0.2 * Math.sin(a));
      want.steep(i, 0.5);
    });
  },

  rears(want, m, self) {
    const { v } = want, t = m.along, on = hold(0, 0.3, 0.97, 1.2, t), quivers = on * swing(self.clock, 5.5, self.own[2]);
    want.ease = 0.07;
    v[RISE] = 0.16 * on;
    v[AHEAD] = -0.04 * on;
    v[NOD] = 0.42 * on;
    v[REAR] = -0.2 * on;
    v[GAPE] = 0.62 * ramp(0.2, 0.6, t);
    v[FANGS] = 0.85 * ramp(0.25, 0.7, t);
    v[PALPS] = 0.45 * on;
    v[PALPS_WIDE] = 0.6 * on;
    v[BREATH] = 0.03;
    // Wide open over whoever is before her. The third and the last hold her.
    pair(0, (i, side) => want.free(i, side * mix(0.7, 1.12, on), mix(0.2, 1.25, on) + 0.06 * quivers, mix(2.1, 1.75, on) + 0.05 * side * quivers));
    pair(1, (i, side) => want.free(i, side * mix(1.1, 1.75, on), mix(0.15, 0.78, on) + 0.05 * quivers, mix(1.5, 0.95, on)));
    pair(3, (i, side) => want.place(i, side, 0.05, 0.12, 0.12));
    faces(want, self, 0.2, 0.2);
  },

  hangs(want, m, self) {
    const { v } = want, goes = Math.min(1, m.speed / 20);
    want.calm = true;
    want.ease = 0.12;
    v[RISE] = 0.02;
    v[NOD] = 0.02 * swing(self.clock, 0.37, self.own[3]);
    v[TILT] = 0.05 * swing(self.clock, 0.23, self.own[4]);
    v[REAR] = 0.05;
    v[BREATH] = 0.02;
    // On her way down she holds them out a little, and there she lays them along her: the first two pairs straight ahead, the third back beside her, and one of the last keeps hold of the thread she hangs by.
    pair(0, (i, side) => want.free(i, side * mix(0.2, 0.75, goes), mix(0.16, 0.3, goes), mix(3.2, 2.7, goes)));
    pair(1, (i, side) => want.free(i, side * mix(0.4, 1.35, goes), mix(0.13, 0.3, goes), mix(2.95, 2.1, goes)));
    pair(2, (i, side) => want.free(i, side * mix(0.46, 0.95, goes), 0.12, mix(-0.86, -0.4, goes)));
    pair(3, (i, side) => {
      const holds = side === self.falls;
      want.free(i, side * (holds ? 0.07 : mix(0.34, 0.9, goes)), holds ? 0.3 : 0.2, holds ? -2.05 : mix(-1.95, -1.5, goes));
    });
  },

  bites(want, m, self) {
    const { v } = want, t = m.along, draws = hold(0, 0.2, 0.24, 0.36, t), strikes = hold(0.24, 0.4, 0.74, 1, t), shuts = ramp(0.38, 0.46, t), closes = ramp(0, 0.24, t);
    want.ease = 0.035;
    want.holds = t < 0.8;
    v[AHEAD] = -0.05 * draws + 0.26 * strikes;
    v[RISE] = 0.1 * draws - 0.03 * strikes;
    v[NOD] = 0.17 * draws - 0.18 * strikes;
    v[REAR] = 0.1 * strikes;
    v[GAPE] = 0.5 * ramp(0, 0.16, t) * (1 - shuts);
    v[FANGS] = 0.7 * ramp(0, 0.16, t) * (1 - 0.9 * shuts);
    v[PALPS] = 0.25 * draws - 0.1 * strikes;
    v[PALPS_WIDE] = 0.4;
    if (t < 0.85) {
      pair(0, (i, side) => {
        want.free(i, side * mix(0.5, 0.32, closes), mix(0.34, 0.07, closes), mix(2.0, 1.62, closes));
        want.steep(i, 0.3 * closes);
      });
      pair(1, (i, side) => {
        want.free(i, side * mix(0.95, 0.46, closes), mix(0.24, 0.06, closes), mix(1.35, 1.22, closes));
        want.steep(i, 0.3 * closes);
      });
    }
    faces(want, self, 0.25);
  },
};

export const ORB: Kind = Object.freeze<Kind>({
  key: 'orb-weaver', long: LONG, joints: JOINTS, legs: LEGS, gait: GAIT, pose: poseOf(ACTS), bend: bendOf(0.7, 2.3), shakes: 2.5, trembles: 9, breathes: 0.4, swings: [4.1, 1, 0.08],
  eggs: [
    { on: BODY, at: [0, 0.236, 0.44], r: [0.258, 0.09, 0.325], along: [0, 0.345] },
    { on: ABDOMEN, at: [0, 0.34, -0.24], r: [0.335, 0.194, 0.51], along: [0.345, 1] },
  ],
  chin: [{ on: JAW, at: [0.053, 0.125, 0.75], r: [0.045, 0.05, 0.045] }, { on: JAW + 1, at: [-0.053, 0.125, 0.75], r: [0.045, 0.05, 0.045] }],
  knee: 0.036, eyes: 0.28, sticks: 0.15, gives: 0.05,
});
