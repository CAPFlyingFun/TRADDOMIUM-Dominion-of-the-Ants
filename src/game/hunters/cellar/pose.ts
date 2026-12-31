/**
 * HOW THE CELLAR SPIDER HOLDS HERSELF, act by act. What makes her read as one:
 *
 *   SHE HANGS (`hangs`) belly up under her web, a good way below it, as far as her long legs let her down, and swings there a little.
 *   WHOEVER TOUCHES HER SEES HER BLUR (`whirls`): her feet stay on their threads, and she swings her body round and round between them, so quickly that one can't tell any more where she is. That is her sign as well: after it comes her silk.
 *   SHE KEEPS EVERYBODY OFF (`throws`): she has turned round, so that the end of her abdomen points at somebody, and with her last legs, one and then the other, she flings silk at them. They are four times as long as she, so whoever it is may be a long way off.
 *   ON THE GROUND SHE IS ALL KNEES. Her body dangles between them and goes up and down with every step.
 *
 * Pure.
 */
import { hold, ramp, swing } from '../acts';
import type { Kind } from '../moves';
import { AHEAD, ASIDE, BREATH, NOD, RISE, SWINGS, TILT, TURN, WEAVE } from '../posture';
import { ABDOMEN, BODY, JAW } from '../spider/frame';
import { always, bendOf, DRUMS, faces, FANGS, GAPE, glance, hangsToo, hung, limp, mix, pair, PALPS, PALPS_WIDE, poseOf, REAR, REAR_TURN, tires, type Acts, type Manner } from '../spider/pose';
import { GAIT, JOINTS, LEGS, LONG } from './plan';

const K = 0.8;
const MANNER: Manner = {
  k: K, guards: [0.75, 1.05, 1.5],
  flung: [[2.15, -0.3, 2.8], [2.18, -0.2, 0.78], [1.58, -0.1, 0.13], [1.7, -0.2, -1.1]], curled: [[0.045, 0.34, 0.36], [0.04, 0.33, 0.27], [0.04, 0.33, 0.18], [0.045, 0.34, 0.1]], curls: 3.3,
  along: [[0.16, 0.43, 4.0], [0.2, 0.42, 2.76], [0.24, 0.4, 1.95], [0.22, 0.38, -2.27]], arcs: 2.1, over: 3.07,
  slips: 0.3, slides: [-0.1, 0, 0, 0.1], slack: -0.6,
};
/** Half as wide as the circle she goes round in when she whirls, cm. */
const WHIRL = 0.42;
/** So much farther from her threads she hangs than she stands from the ground, whatever she is at there, cm, and so much nearer or farther out her feet are then, by pairs. */
const LOW = 0.45, MOVING = [[-0.1, -0.1], [0, 0], [0.1, 0], [0, 0]] as const;
/** So often a second each of her last legs flings silk. */
const FLINGS = 2.6;

const ALWAYS = always(MANNER);

const ACTS: Acts = {
  ...ALWAYS,
  sleeps: limp(ALWAYS.sleeps!, { low: 0.75, feet: [[-0.15, -0.1], [0, 0.05], [0, 0], [0, 0]], loose: [0.8, 3.1, 1.3] }),

  stands(want, m, self) {
    const { v } = want, feels = ramp(0.35, 0.6, glance(self, 2.8, 1));
    want.calm = true;
    want.ease = 0.16;
    v[RISE] = 0.03 * swing(self.clock, 0.45, self.own[3]);
    v[NOD] = 0.04;
    v[TURN] = 0.08 * glance(self, 3.5, 2);
    v[WEAVE] = 0.03;
    v[BREATH] = 0.02;
    v[DRUMS] = 0.1;
    if (feels > 0.3) {
      const side = glance(self, 2.8, 5) > 0 ? 1 : -1;
      want.free(side > 0 ? 0 : 1, side * (0.95 + 0.4 * swing(self.clock, 0.6)), 0.75 + 0.35 * swing(self.clock, 0.9, 0.3), 2.5);
    }
    faces(want, self, 0.25);
    tires(want, m.weary, K);
  },

  walks(want, m, self) {
    const { v } = want, { cycle, going } = self, to = Math.sin(cycle * Math.PI * 2);
    want.ease = 0.11;
    // She bobs, and hangs back a little behind her own knees.
    v[RISE] = 0.055 * going * Math.sin(cycle * Math.PI * 4 + 0.6);
    v[AHEAD] = -0.05 * going + 0.03 * going * Math.sin(cycle * Math.PI * 4);
    v[ASIDE] = 0.05 * going * Math.sin(cycle * Math.PI * 2 - 0.4);
    v[TILT] = 0.07 * going * to;
    v[NOD] = 0.05 + 0.05 * going * Math.sin(cycle * Math.PI * 4 + 1);
    v[REAR_TURN] = -0.08 * going * to;
    v[BREATH] = 0.025;
    v[DRUMS] = 0.1;
    faces(want, self, 0.2);
    tires(want, m.weary, K);
  },

  watches(want, m, self) {
    const { v } = want;
    want.ease = 0.09;
    v[RISE] = 0.12;
    v[NOD] = 0.16;
    v[BREATH] = 0.02;
    v[PALPS] = 0.25;
    v[PALPS_WIDE] = 0.2;
    v[DRUMS] = 0.15;
    // Long before anybody gets near her body she has felt who it is.
    pair(0, (i, side) => want.free(i, side * (0.85 + 0.2 * swing(self.clock, 0.7, side * 0.25)), 0.55 + 0.35 * swing(self.clock, 1.3, side * 0.25), 2.75));
    faces(want, self, 0.4, 0.3);
    tires(want, m.weary, K);
  },

  hangs(want, m, self) {
    const { v } = want, feels = ramp(0.5, 0.75, glance(self, 2.6, 1));
    want.calm = true;
    want.ease = 0.18;
    v[RISE] = 0.6 + 0.02 * swing(self.clock, 0.31, self.own[3]);
    v[AHEAD] = 0.03 * swing(self.clock, 0.23, self.own[4]);
    // Her abdomen is the heavier end.
    v[NOD] = -0.16 + 0.02 * swing(self.clock, 0.27);
    v[REAR] = -0.06;
    v[WEAVE] = 0.025;
    v[BREATH] = 0.02;
    v[DRUMS] = 0.06;
    pair(0, (i, side) => want.place(i, side, -0.15, -0.1));
    pair(1, (i, side) => want.place(i, side, 0, 0.05));
    if (feels > 0.3) want.free(self.falls > 0 ? 0 : 1, self.falls * 1.2, 0.1 + 0.18 * swing(self.clock, 1.9), 2.35);
    tires(want, m.weary, K);
  },

  whirls(want, m, self) {
    const { v } = want, t = m.along, on = hold(0, 0.12, 0.84, 1, t);
    want.ease = 0.05;
    v[RISE] = mix(LOW * hung(m), 0.5, on);
    // The whole circle lies behind where she was, so she comes no nearer to anybody.
    v[AHEAD] = -WHIRL * on;
    v[SWINGS] = WHIRL * on;
    v[NOD] = 0.1 * on;
    v[REAR] = -0.1 * on;
    v[GAPE] = 0.2 * on;
    v[BREATH] = 0.02;
    // All eight hold on for that. Her short third legs stand so steep that she never swings in under them.
    want.holds = t > 0.1;
    for (let p = 0; p < 4; p += 1) pair(p, (i, side) => {
      want.place(i, side, p === 2 ? 0.2 : 0.05, -0.2, 0.1);
      if (p === 2) want.steep(i, 0.4 * on);
    });
    faces(want, self, 0.1);
  },

  throws(want, m) {
    const { v } = want, t = m.along, on = hold(0, 0.16, 0.84, 1, t), beats = FLINGS * m.since;
    want.ease = 0.045;
    v[RISE] = mix(LOW * hung(m), 0.5, on);
    v[NOD] = -0.12 * on;
    // The end of her abdomen goes with whichever leg comes for silk.
    v[REAR] = 0.1 * on;
    v[REAR_TURN] = 0.14 * on * swing(beats, 1);
    v[PALPS] = -0.3 * on;
    v[BREATH] = 0.02;
    for (let p = 0; p < 3; p += 1) pair(p, (i, side) => want.place(i, side, -0.1 * on, 0));
    if (on < 0.2) return;
    pair(3, (i, side) => {
      // From her end, where it has hold of the silk, over and out behind her as far as it goes in a tenth of a second. Then slowly back for more, while the other does the same.
      const b = beats + side * 0.25, part = b - Math.floor(b), out = ramp(0.02, 0.28, part) * (1 - ramp(0.42, 0.98, part));
      want.free(i, side * mix(0.06, 0.62, out), 0.46 + 0.5 * out * Math.sin(Math.PI * Math.min(1, part * 2.4)), mix(-0.24, -2.1, out));
      want.steep(i, mix(0.2, -0.5, out));
      want.bows(i, -0.5);
    });
  },

  bites(want, m, self) {
    const { v } = want, t = m.along, draws = hold(0, 0.2, 0.24, 0.36, t), strikes = hold(0.24, 0.42, 0.68, 0.93, t), shuts = ramp(0.4, 0.48, t), closes = ramp(0, 0.24, t);
    want.ease = 0.04;
    want.holds = t < 0.8;
    // She lets herself down on whoever it is, from above.
    v[AHEAD] = -0.08 * draws + 0.36 * strikes;
    v[RISE] = 0.16 * draws - 0.29 * strikes;
    v[NOD] = 0.2 * draws - 0.3 * strikes;
    v[REAR] = 0.1 * strikes;
    v[GAPE] = 0.5 * ramp(0, 0.16, t) * (1 - shuts);
    v[FANGS] = 0.7 * ramp(0, 0.16, t) * (1 - 0.9 * shuts);
    v[PALPS_WIDE] = 0.4;
    if (t < 0.85) pair(0, (i, side) => {
      want.free(i, side * mix(1.2, 0.5, closes), mix(0.5, 0.1, closes), mix(2.4, 1.55, closes));
      want.steep(i, 0.35 * closes);
    });
    faces(want, self, 0.25);
  },
};
/** So much of what her front leans her abdomen makes good. */
const LEVEL = 0.35;

export const CELLAR: Kind = Object.freeze<Kind>({
  key: 'cellar-spider', long: LONG, seems: 1.9, joints: JOINTS, legs: LEGS, gait: GAIT, pose: hangsToo(poseOf(ACTS), LOW, 0, MOVING), bend: bendOf(LEVEL, 2.6), shakes: 3.1, trembles: 11, breathes: 0.6, swings: [4.3, 0.1, 1],
  eggs: [
    { on: BODY, at: [0, 0.449, 0.206], r: [0.088, 0.037, 0.096], along: [0, 0.3] },
    { on: ABDOMEN, at: [0, 0.47, -0.09], r: [0.067, 0.068, 0.212], along: [0.3, 1] },
  ],
  chin: [{ on: JAW, at: [0.0155, 0.412, 0.292], r: [0.013, 0.022, 0.012] }, { on: JAW + 1, at: [-0.0155, 0.412, 0.292], r: [0.013, 0.022, 0.012] }],
  knee: 0.009, eyes: 0.48, sticks: 0.05, gives: 0.06,
});
