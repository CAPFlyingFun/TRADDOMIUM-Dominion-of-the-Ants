/**
 * HOW THE BLACK WIDOW HOLDS HERSELF, act by act. What makes her read as one:
 *
 *   SHE HANGS (`hangs`), belly up under her web, her legs on the threads round her and the red hourglass open to the sky. Whoever moves her tells her which way is up as for anybody else: under a web that is down.
 *   ON THE GROUND SHE IS CLUMSY. The ball drags behind her and sways from side to side, one long leg after another feels its way, and she stops to rest.
 *   THE SIGN BEFORE SHE LUNGES (`drums`): she draws all her legs in under her and is as tall and as narrow as she gets, with the ball tipped forward between them, so that the hourglass looks at you, and she drums on the ground with her first
 *   legs, faster and faster. The others get broad when they warn. She gets thin, and red.
 *
 * Pure.
 */
import { hold, ramp, swing } from '../acts';
import type { Kind } from '../moves';
import { AHEAD, ASIDE, BREATH, NOD, RISE, SHIVER, TILT, TURN, WAG, WEAVE } from '../posture';
import { ABDOMEN, BODY, JAW } from '../spider/frame';
import { always, bendOf, DRUMS, faces, FANGS, GAPE, glance, mix, pair, PALPS, PALPS_WIDE, poseOf, REAR, REAR_TILT, REAR_TURN, tires, type Acts, type Manner } from '../spider/pose';
import { GAIT, JOINTS, LEGS, LONG } from './plan';

const K = 1;
const MANNER: Manner = {
  k: K, guards: [0.34, 0.42, 1.0],
  flung: [[0.75, -0.3, 1.3], [0.85, -0.22, 0.75], [0.7, -0.15, 0.2], [0.85, -0.3, -0.5]], curled: [[0.05, 0.06, 0.45], [0.045, 0.045, 0.37], [0.045, 0.045, 0.29], [0.05, 0.05, 0.22]], curls: 3.3,
  // Her last leg can't go straight behind her: there is the ball.
  along: [[0.13, 0.17, 2.33], [0.15, 0.16, 1.66], [0.17, 0.1, 1.17], [0.5, 0.12, -1.36]], arcs: 0.85, over: 3.06,
  slips: 0.16, slides: [-0.05, 0, 0, 0.1], slack: -0.72,
};
/** Where her feet stand when she has drawn them in, by pairs, against where they stand otherwise: out, and ahead. */
const DRAWN = [[0, 0], [-0.5, -0.34], [-0.34, 0.02], [-0.72, 0.42]] as const;
/** And where they hold on when she hangs: close beside her, but for the last: those go round the ball. */
const THREADS = [[-0.36, -0.1], [-0.42, 0.02], [-0.26, 0], [0.04, 0.19]] as const;

const ALWAYS = always(MANNER);

const ACTS: Acts = {
  ...ALWAYS,

  shakes(want, m, self) {
    ALWAYS.shakes?.(want, m, self);
    // The ball is slow to follow, and she is no quicker than that.
    want.v[WAG] *= 0.72;
  },

  stands(want, m, self) {
    const { v } = want, feels = ramp(0.35, 0.6, glance(self, 2.6, 1));
    want.calm = true;
    want.ease = 0.14;
    v[NOD] = 0.03;
    v[TURN] = 0.07 * glance(self, 3.3, 2);
    v[REAR] = 0.02;
    v[WEAVE] = 0.018;
    v[BREATH] = 0.02;
    v[DRUMS] = 0.1;
    // She sees next to nothing, and goes by what she feels.
    if (feels > 0.3) {
      const side = glance(self, 2.6, 5) > 0 ? 1 : -1;
      want.free(side > 0 ? 0 : 1, side * (0.5 + 0.12 * swing(self.clock, 0.7)), 0.3 + 0.14 * swing(self.clock, 1.1, 0.3), 1.38);
    }
    faces(want, self, 0.15);
    tires(want, m.weary, K);
  },

  walks(want, m, self) {
    const { v } = want, { cycle, going } = self, to = Math.sin(cycle * Math.PI * 2);
    want.ease = 0.11;
    // The ball is too heavy for her: it swings to one side and to the other and pulls her along.
    v[RISE] = 0.014 * going * Math.abs(to);
    v[TILT] = 0.085 * going * to;
    v[ASIDE] = 0.03 * going * Math.sin(cycle * Math.PI * 2 - 0.5);
    v[TURN] = 0.08 * going * Math.sin(cycle * Math.PI * 2 + 0.6);
    v[NOD] = 0.03 + 0.03 * going * Math.sin(cycle * Math.PI * 4);
    v[REAR] = 0.03;
    v[REAR_TURN] = -0.17 * going * Math.sin(cycle * Math.PI * 2 - 0.7);
    v[REAR_TILT] = 0.09 * going * Math.sin(cycle * Math.PI * 2 - 0.4);
    v[BREATH] = 0.03;
    v[DRUMS] = 0.1;
    v[PALPS] = 0.1;
    faces(want, self, 0.12);
    tires(want, m.weary, K);
  },

  watches(want, m, self) {
    const { v } = want;
    want.ease = 0.09;
    v[RISE] = 0.05;
    v[NOD] = 0.14;
    v[REAR] = 0.1;
    v[BREATH] = 0.022;
    v[PALPS] = 0.3;
    v[PALPS_WIDE] = 0.15;
    v[DRUMS] = 0.2;
    // Both her long first legs are out before her, and tap by turns.
    pair(0, (i, side) => want.free(i, side * 0.42, 0.24 + 0.12 * swing(self.clock, 1.3, side * 0.25), 1.42));
    faces(want, self, 0.3, 0.3);
    tires(want, m.weary, K);
  },

  drums(want, m, self) {
    // How many beats she has made: more and more of them a second.
    const { v } = want, t = m.along, drawn = ramp(0, 0.26, t), last = ramp(0.88, 1, t), beats = 2.4 * m.since + 1.2 * m.since * m.since;
    want.ease = 0.06;
    v[RISE] = 0.5 * drawn - 0.18 * last;
    v[AHEAD] = -0.1 * drawn;
    v[NOD] = 0.4 * drawn - 0.18 * last;
    // The ball comes forward between her legs, and the hourglass looks at whoever is there.
    v[REAR] = 1.12 * drawn - 0.35 * last;
    v[GAPE] = 0.32 * drawn;
    v[FANGS] = 0.25 * drawn;
    v[PALPS] = 0.35 * drawn;
    v[PALPS_WIDE] = 0.35 * drawn;
    v[DRUMS] = 0.35 * drawn;
    v[SHIVER] = 0.006 * drawn;
    // Drawn in as they are, their last pieces stand upright, or they would cross each other under her.
    for (let p = 1; p < 4; p += 1) pair(p, (i, side) => {
      want.place(i, side, DRAWN[p][0] * drawn, DRAWN[p][1] * drawn, 0.09);
      want.steep(i, 0.5 * drawn);
    });
    // Her first legs beat the ground right before her, one and then the other.
    pair(0, (i, side) => {
      want.free(i, side * mix(0.7, 0.36, drawn), mix(0.03, 0.02 + 0.34 * Math.max(0, swing(beats, 1, side * 0.25)), drawn) - 0.42 * drawn + 0.15 * last, mix(1.6, 0.86, drawn) + 0.25 * last);
      want.steep(i, 0.42 * drawn);
    });
    faces(want, self, 0.25, 0.15);
  },

  lunges(want, m, self) {
    const { v } = want, t = m.along, out = hold(0, 0.35, 0.6, 1, t);
    want.ease = 0.045;
    v[RISE] = 0.08 * out;
    v[AHEAD] = 0.16 * out;
    v[NOD] = 0.1 * out;
    v[REAR] = 0.12;
    v[GAPE] = 0.5;
    v[FANGS] = 0.55;
    v[PALPS] = 0.2;
    v[PALPS_WIDE] = 0.35;
    // She falls on whoever it is more than she runs: her first legs come down from above.
    pair(0, (i, side) => want.free(i, side * mix(0.4, 0.26, t), mix(0.7, 0.12, ramp(0.3, 0.9, t)), mix(1.2, 1.5, t)));
    faces(want, self, 0.2);
  },

  bites(want, m, self) {
    const { v } = want, t = m.along, draws = hold(0, 0.2, 0.24, 0.36, t), strikes = hold(0.24, 0.4, 0.74, 1, t), shuts = ramp(0.38, 0.46, t), closes = ramp(0, 0.24, t);
    want.ease = 0.035;
    want.holds = t < 0.8;
    v[AHEAD] = -0.03 * draws + 0.17 * strikes;
    v[RISE] = 0.06 * draws - 0.02 * strikes;
    v[NOD] = 0.16 * draws - 0.16 * strikes;
    v[REAR] = 0.1 * strikes;
    v[GAPE] = 0.55 * ramp(0, 0.16, t) * (1 - shuts);
    v[FANGS] = 0.75 * ramp(0, 0.16, t) * (1 - 0.9 * shuts);
    v[PALPS] = 0.2 * draws - 0.1 * strikes;
    v[PALPS_WIDE] = 0.35;
    if (t < 0.85) {
      pair(0, (i, side) => {
        want.free(i, side * mix(0.34, 0.23, closes), mix(0.2, 0.05, closes), mix(1.4, 1.2, closes));
        want.steep(i, 0.3 * closes);
      });
      pair(1, (i, side) => {
        want.free(i, side * mix(0.62, 0.31, closes), mix(0.14, 0.04, closes), mix(0.95, 0.9, closes));
        want.steep(i, 0.3 * closes);
      });
    }
    faces(want, self, 0.25);
  },

  hangs(want, m, self) {
    const { v } = want, plucks = ramp(0.5, 0.75, glance(self, 2.2, 1));
    want.calm = true;
    want.ease = 0.16;
    // She lets herself down from the threads as far as her legs are long, and swings a little.
    v[RISE] = 0.36;
    v[NOD] = 0.1 + 0.02 * swing(self.clock, 0.23, self.own[3]);
    v[REAR] = -0.16;
    v[WEAVE] = 0.03;
    v[BREATH] = 0.022;
    v[PALPS] = 0.1;
    v[DRUMS] = 0.08;
    for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, THREADS[p][0], THREADS[p][1]));
    // Now and then she plucks at a thread to hear who is on it.
    if (plucks > 0.3) want.free(self.falls > 0 ? 0 : 1, self.falls * 0.3, 0.02 + 0.06 * swing(self.clock, 2.4), 1.4);
    tires(want, m.weary, K);
  },
};

export const WIDOW: Kind = Object.freeze<Kind>({
  key: 'black-widow', long: LONG, joints: JOINTS, legs: LEGS, gait: GAIT, pose: poseOf(ACTS), bend: bendOf(0.8, 2.1), shakes: 2.7, trembles: 9, breathes: 0.4,
  eggs: [
    { on: BODY, at: [0, 0.206, 0.335], r: [0.16, 0.074, 0.19], along: [0, 0.33] },
    { on: ABDOMEN, at: [0, 0.372, -0.175], r: [0.34, 0.342, 0.35], along: [0.33, 1] },
  ],
  chin: [{ on: JAW, at: [0.029, 0.13, 0.513], r: [0.026, 0.035, 0.026] }, { on: JAW + 1, at: [-0.029, 0.13, 0.513], r: [0.026, 0.035, 0.026] }],
  knee: 0.024, eyes: 0.26, gives: 0.05,
});
