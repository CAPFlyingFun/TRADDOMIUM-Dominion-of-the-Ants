/**
 * HOW THE GRASS SPIDER HOLDS HERSELF, act by act. What makes her read as one:
 *
 *   SHE WAITS IN THE MOUTH OF HER FUNNEL (`sits`): low, her first two pairs of legs stretched out before her and laid flat on the sheet, for that is what she feels with. Nothing of her moves.
 *   THE SIGN BEFORE SHE RUSHES OUT (`drums`): she comes up on her legs and her first pair beats the sheet before her, left and right in turn, from as high as her back and faster and faster, while her palps go like drumsticks. Just before
 *   she is off she ducks.
 *   SHE RUSHES (`darts`): flat, straight and very fast, her first legs held out wide to take hold.
 *   SHE HAS HER (`grabs`, `bites`) and then she DRAGS her catch off (`drags`): high on six legs, her head down over what hangs in her jaws, her first pair round it, and her long spinnerets up behind her.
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
const K = 1.5;
const MANNER: Manner = {
  k: K, guards: [0.4, 0.38, 1.25],
  flung: [[0.8, -0.32, 1.35], [1.2, -0.26, 0.86], [1.2, -0.22, 0.22], [0.96, -0.29, -0.85]], curled: [[0.1, 0.013, 0.63], [0.09, -0.02, 0.5], [0.09, -0.02, 0.38], [0.11, -0.026, 0.26]], curls: 3.35,
  along: [[0.27, 0.19, 2.1], [0.38, 0.17, 1.9], [0.4, 0.17, -1.2], [0.27, 0.19, -1.95]], arcs: 0.67,
  slips: 0.19, slides: [-0.115, -0.03, 0, -0.13], slack: -0.36,
};
/** Where the feet of her two front pairs are when they are round somebody: out, up and ahead. */
const ROUND = [[0.13, 0.1, 1.23], [0.27, 0.08, 1.04]] as const;

const ACTS: Acts = {
  ...always(MANNER),

  stands(want, m, self) {
    const { v } = want;
    want.calm = true;
    want.ease = 0.09;
    v[RISE] = -0.01;
    v[NOD] = 0.02 + 0.015 * glance(self, 2.9, 3);
    v[TURN] = 0.04 * glance(self, 2.9, 2);
    v[REAR] = -0.05;
    v[BREATH] = 0.022;
    v[DRUMS] = 0.06 * ramp(0, 0.3, glance(self, 1.7, 4));
    faces(want, self, 0.25);
    tires(want, m.weary, K);
  },

  /** In the mouth of her funnel: flat, and her first legs out before her on the sheet. */
  sits(want, m, self) {
    const { v } = want;
    want.calm = true;
    want.ease = 0.12;
    v[RISE] = -0.07;
    v[NOD] = 0.02;
    v[REAR] = -0.04;
    v[BREATH] = 0.016;
    v[PALPS] = -0.1;
    pair(0, (i, side) => want.place(i, side, -0.42, 0.28));
    pair(1, (i, side) => want.place(i, side, -0.4, 0.3));
    pair(2, (i, side) => want.place(i, side, -0.45, -0.1));
    pair(3, (i, side) => want.place(i, side, -0.5, -0.1));
    faces(want, self, 0.2);
    tires(want, m.weary, K);
  },

  walks(want, m, self) {
    const { v } = want, { cycle, going } = self, runs = ramp(9, 24, self.speed);
    want.ease = 0.06;
    // The faster she is the lower she gets, and the straighter she goes.
    v[RISE] = 0.012 * going * Math.abs(Math.sin(cycle * Math.PI * 2)) - 0.04 * runs;
    v[NOD] = 0.02 + 0.01 * going * Math.sin(cycle * Math.PI * 4) - 0.02 * runs;
    v[TILT] = 0.018 * going * Math.sin(cycle * Math.PI * 2) * (1 - 0.5 * runs);
    v[REAR_TURN] = 0.04 * going * Math.sin(cycle * Math.PI * 2 + 0.6);
    v[REAR] = -0.06;
    v[BREATH] = 0.02;
    v[DRUMS] = 0.08 * (1 - runs);
    v[PALPS] = 0.06 + 0.16 * runs;
    faces(want, self, 0.2);
    tires(want, m.weary, K);
  },

  watches(want, m, self) {
    const { v } = want;
    want.ease = 0.06;
    v[RISE] = 0.04;
    v[NOD] = 0.1;
    v[REAR] = -0.02;
    v[BREATH] = 0.022;
    v[PALPS] = 0.26;
    v[PALPS_WIDE] = 0.1;
    v[DRUMS] = 0.14;
    // Her first legs lie out before her and feel what the sheet tells her.
    pair(0, (i, side) => want.place(i, side, -0.2, 0.22));
    faces(want, self, 0.4, 0.3);
    tires(want, m.weary, K);
  },

  /** Backwards, low, into her tube. */
  creeps(want, m, self) {
    const { v } = want, { cycle, going } = self;
    want.ease = 0.08;
    v[RISE] = -0.06 + 0.008 * going * Math.abs(Math.sin(cycle * Math.PI * 2));
    v[NOD] = 0.06;
    v[REAR] = 0.02;
    v[BREATH] = 0.02;
    v[GAPE] = 0.3;
    v[FANGS] = 0.35;
    v[PALPS] = 0.2;
    v[PALPS_WIDE] = 0.3;
    for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, -0.3, p < 2 ? 0.1 : -0.05));
    faces(want, self, 0.3);
    tires(want, m.weary, K);
  },

  drums(want, m, self) {
    const { v } = want, t = m.along, up = ramp(0, 0.16, t), last = ramp(0.86, 1, t), beats = up * (1 - last), fast = 4 + 4 * t;
    want.ease = 0.035;
    want.holds = true;
    v[RISE] = 0.15 * up - 0.16 * last;
    v[AHEAD] = -0.1 * up + 0.05 * last;
    v[NOD] = 0.2 * up - 0.14 * last;
    v[REAR] = -0.16 * up;
    v[GAPE] = 0.45 * up;
    v[FANGS] = 0.3 * up + 0.3 * last;
    v[PALPS] = 0.3 * up;
    v[PALPS_WIDE] = 0.35 * up;
    v[DRUMS] = 0.5 * beats;
    v[SHIVER] = 0.006 * beats;
    // Her first legs beat the sheet before her in turn, and the second stand wide. At the last they come up and out, to take hold.
    pair(0, (i, side) => want.free(i,
      side * mix(0.62, mix(0.5, 0.75, last), up),
      mix(0.1, mix(0.58 + 0.2 * swing(self.clock, fast, side * 0.25), 0.5, last), up),
      mix(1.5, mix(1.45, 1.6, last), up)));
    pair(1, (i, side) => want.place(i, side, 0.12 * up, 0.08 * up));
    faces(want, self, 0.35, 0.25);
  },

  darts(want, _m, self) {
    const { v } = want, { cycle, going } = self;
    want.ease = 0.04;
    v[RISE] = -0.03 + 0.012 * going * Math.abs(Math.sin(cycle * Math.PI * 2));
    v[NOD] = 0.08;
    v[REAR] = -0.03;
    v[AHEAD] = 0.06;
    v[GAPE] = 0.5;
    v[FANGS] = 0.6;
    v[PALPS] = 0.3;
    v[PALPS_WIDE] = 0.45;
    // She runs on six legs, and the first two are held out wide before her.
    held(want, 0, 0.45, 0.4, 1.5);
    faces(want, self, 0.3);
  },

  grabs(want, m, self) {
    const { v } = want, t = m.along, out = hold(0, 0.25, 0.4, 0.75, t), closes = ramp(0.3, 0.72, t);
    want.ease = 0.03;
    want.stops = true;
    v[AHEAD] = 0.19 * ramp(0, 0.4, t);
    v[RISE] = 0.06 * out - 0.03 * closes;
    v[NOD] = 0.24 * out + 0.06 * closes;
    v[REAR] = -0.08;
    v[GAPE] = 0.62;
    v[FANGS] = 0.85;
    v[PALPS] = 0.4 * out;
    v[PALPS_WIDE] = 0.5;
    pair(0, (i, side) => want.free(i, side * mix(0.45, ROUND[0][0], closes), mix(0.4, ROUND[0][1], closes), mix(1.5, ROUND[0][2], closes)));
    pair(1, (i, side) => want.free(i, side * mix(0.8, ROUND[1][0], closes), mix(0.4, ROUND[1][1], closes), mix(1.3, ROUND[1][2], closes)));
    faces(want, self, 0.3);
  },

  bites(want, m, self) {
    const { v } = want, t = m.along, draws = hold(0, 0.2, 0.24, 0.36, t), strikes = hold(0.24, 0.38, 0.72, 1, t), shuts = ramp(0.36, 0.44, t), lets = ramp(0.72, 0.95, t);
    want.ease = 0.025;
    want.holds = t < 0.8;
    v[AHEAD] = 0.06 * draws + 0.2 * strikes;
    v[RISE] = 0.08 * draws - 0.05 * strikes;
    v[NOD] = 0.2 * draws - 0.12 * strikes;
    v[REAR] = 0.1 * draws - 0.08 * strikes;
    v[GAPE] = 0.62 * ramp(0, 0.1, t) * (1 - shuts);
    v[FANGS] = 0.9 * ramp(0, 0.1, t) * (1 - 0.9 * shuts);
    v[PALPS] = 0.2 * draws - 0.15 * strikes;
    v[PALPS_WIDE] = 0.45 * (1 - lets);
    // She has her in her arms, and lets go when she is done.
    if (t < 0.84) ROUND.forEach(([x, y, z], p) => held(want, p, x + 0.03 * draws, y + 0.08 * draws, z + 0.04 * draws));
    faces(want, self, 0.3);
  },

  /** Off with what hangs in her jaws: high on her legs, her head down over it. */
  drags(want, m, self) {
    const { v } = want, { cycle, going } = self;
    want.ease = 0.05;
    v[RISE] = 0.07 + 0.012 * going * Math.abs(Math.sin(cycle * Math.PI * 2));
    v[NOD] = -0.14;
    v[REAR] = -0.2;
    v[TILT] = 0.02 * going * Math.sin(cycle * Math.PI * 2);
    v[REAR_TURN] = 0.05 * going * Math.sin(cycle * Math.PI * 2 + 0.6);
    v[GAPE] = 0.2;
    v[FANGS] = 0.25;
    v[PALPS] = -0.3;
    v[PALPS_WIDE] = 0.3;
    v[BREATH] = 0.03;
    // On six legs: her first pair is round what she has, and keeps it under her jaws.
    held(want, 0, 0.3, 0.26, 1.3);
    tires(want, m.weary, K);
  },
};

export const GRASS: Kind = Object.freeze<Kind>({
  key: 'grass-spider', long: LONG, joints: JOINTS, legs: LEGS, gait: GAIT, pose: poseOf(ACTS), bend: bendOf(0.86, 7), shakes: 3.8, trembles: 11, breathes: 0.55,
  eggs: [
    { on: BODY, at: [0, 0.28, 0.43], r: [0.27, 0.14, 0.37], along: [0, 0.46] },
    { on: ABDOMEN, at: [0, 0.305, -0.36], r: [0.26, 0.215, 0.45], along: [0.46, 1] },
  ],
  chin: [{ on: JAW, at: [0.066, 0.13, 0.79], r: [0.055, 0.07, 0.055] }, { on: JAW + 1, at: [-0.066, 0.13, 0.79], r: [0.055, 0.07, 0.055] }],
  knee: 0.035, eyes: 0.35, calm: 0.15, gives: 0.05, sticks: 0.26,
});
