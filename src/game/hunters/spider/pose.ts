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
import { stableHash } from '../../../engine/world/random';
import { clamp, hold, ramp, swing } from '../acts';
import type { Act } from '../contract';
import type { Kind } from '../moves';
import { AHEAD, BREATH, LIES, NOD, OWN, RISE, SHIVER, TILT, TURN, WAG, WEAVE, type Pose, type Self, type Want } from '../posture';
import { ABDOMEN, BODY, GAIT, JAW, JOINTS, LEGS, LONG, PALP, PALP_END } from './plan';

/** Her own numbers: her abdomen against the level (its end up is less than 0), aside and tilted; how far her jaws are apart and how far they swing out ahead; how high her palps are, how far apart, and how far they go up and down. */
const REAR = OWN, REAR_TURN = OWN + 1, REAR_TILT = OWN + 2, GAPE = OWN + 3, FANGS = OWN + 4, PALPS = OWN + 5, PALPS_WIDE = OWN + 6, DRUMS = OWN + 7;

/** Breaths a second, at rest, and how often her palps go up and down. */
const BREATHES = 0.6, DRUM = 2.7;
/** So much of what her front leans her abdomen makes good, to stay level. */
const LEVEL = 0.86;

type Does = (want: Want, m: Parameters<Pose>[1], self: Self) => void;

/** Both legs of a pair, 0 the first: the left one and the right one. */
const pair = (p: number, does: (i: number, side: 1 | -1) => void): void => {
  does(p * 2, 1);
  does(p * 2 + 1, -1);
};
/** A pair held in the air, both feet alike: so far out, up and ahead. */
const held = (want: Want, p: number, out: number, up: number, ahead: number): void => pair(p, (i, side) => want.free(i, out * side, up, ahead));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Toward whoever she looks at, as far as she can turn without a step. `most`: to a side, and up or down. */
function faces({ v }: Want, { left, up, sees }: Self, side: number, most = 0.35): void {
  if (!sees) return;
  v[TURN] += clamp(left, -side, side);
  v[NOD] += clamp(up, -0.2, most) * 0.7;
}

/** Now here, now there, for a second or two each: one of the numbers from -1 to 1. */
const glance = (self: Self, every: number, what: number): number => stableHash(Math.floor(self.clock / every + self.own[3]), Math.floor(self.own[4] * 1e6), what) * 2 - 1;

/** What breath she has left shows in all she does on her feet. */
function tires({ v }: Want, weary: number): void {
  v[RISE] -= 0.03 * weary;
  v[BREATH] = Math.max(v[BREATH], 0.03 + 0.05 * weary);
  v[PALPS] -= 0.25 * weary;
}

const ACTS: Readonly<Partial<Record<Act, Does>>> = {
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
    const { v } = want, { cycle, going } = self, runs = ramp(5, 11, m.speed / m.size);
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

  shakes(want, m) {
    const { v } = want, on = hold(0, 0.1, 0.82, 1, m.along);
    want.ease = 0.04;
    v[WAG] = 0.32 * on;
    v[RISE] = 0.03 * on;
    v[NOD] = 0.08 * on;
    v[GAPE] = 0.35 * on;
    v[FANGS] = 0.4 * on;
    v[PALPS_WIDE] = 0.4 * on;
    v[BREATH] = 0.05;
    for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, 0.05, 0, 0.06));
  },

  flinches(want, m, self) {
    const { v } = want, on = hold(0, 0.16, 0.3, 1, m.along);
    want.ease = 0.018;
    v[RISE] = -0.055 * on;
    v[AHEAD] = -0.08 * on;
    v[NOD] = 0.12 * on;
    v[TILT] = 0.17 * on * self.falls;
    v[TURN] = 0.12 * on * self.falls;
    v[REAR] = -0.14 * on;
    v[GAPE] = 0.3 * on;
    v[PALPS] = -0.5 * on;
    // Her front legs are drawn up before her face for a moment.
    if (on > 0.35) held(want, 0, 0.24, 0.22, 0.74);
  },

  staggers(want, _m, self) {
    const { v } = want;
    want.ease = 0.14;
    v[RISE] = -0.085;
    v[NOD] = -0.17;
    v[REAR] = 0.14;
    v[WEAVE] = 0.13;
    v[BREATH] = 0.085;
    v[GAPE] = 0.24;
    v[FANGS] = 0.1 + 0.08 * self.breath;
    v[PALPS] = -0.75;
    for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, 0.09, p === 0 ? -0.06 : 0, 0.16));
  },

  dies: (want, m, self) => falls(want, m.along, self),
  lies: (want, _m, self) => falls(want, 1, self),

  sleeps(want, _m, self) {
    const { v } = want;
    want.ease = 0.22;
    v[LIES] = 1;
    // Down on her belly and over to one side, her face on the ground.
    v[TILT] = 0.24 * self.falls;
    v[NOD] = 0.04;
    v[TURN] = 0.12 * self.falls;
    v[REAR_TURN] = 0.26 * self.falls;
    v[REAR_TILT] = 0.12 * self.falls;
    v[BREATH] = 0.045;
    v[PALPS] = -0.5;
    v[PALPS_WIDE] = 0.6;
    v[FANGS] = -0.35;
    v[GAPE] = 0.16;
    // Slack: each a little otherwise, stretched out and nearly flat on the ground.
    for (let p = 0; p < 4; p += 1) pair(p, (i, side) => {
      const own = self.own[(i + 1) % 6] - 0.5;
      want.place(i, side, 0.16 + 0.1 * own, [-0.08, -0.02, 0.0, -0.1][p] + 0.2 * own, 0.12);
      want.steep(i, -0.85);
    });
  },
};

/** She is hit, stretches, goes over and is drawn together: all of that by how much of it is done, and at 1 she lies as she will lie. */
function falls(want: Want, t: number, self: Self): void {
  const { v } = want, shock = hold(0, 0.08, 0.16, 0.3, t), over = ramp(0.16, 0.52, t), curls = ramp(0.46, 0.92, t), kicks = hold(0.2, 0.34, 0.5, 0.86, t);
  want.ease = 0.04;
  v[RISE] = 0.05 * shock;
  v[LIES] = ramp(0.14, 0.4, t);
  v[TILT] = 2.92 * over * self.falls;
  v[NOD] = 0.18 * shock - 0.05 * over;
  v[TURN] = 0.3 * over * self.falls;
  v[REAR] = -0.1 * over;
  v[SHIVER] = 0.004 * shock;
  v[GAPE] = 0.5 * (1 - over) + 0.16 * over;
  v[FANGS] = 0.5 * (1 - over) + 0.05;
  v[PALPS] = -0.7 * over;
  v[PALPS_WIDE] = -0.1 * over;
  if (t < 0.1) return;
  for (let p = 0; p < 4; p += 1) pair(p, (i, side) => {
    // Those of the side she goes over are drawn in at once. The others are flung out and kick, and then they follow. None is quite like the next.
    const [ox, oy, oz] = FLUNG[p], [cx, cy, cz] = CURLED[p], own = self.own[(i * 5 + 2) % 6] - 0.5, under = side !== self.falls, c = under ? ramp(0.1, 0.3, t) : ramp(0.04 * i, 0.72 + 0.04 * i, curls), kick = under ? 0 : 0.09 * kicks * swing(self.clock, 3.1 + own, i * 0.37);
    want.free(i, side * mix(ox, cx + 0.04 * own, c), mix(oy + kick, cy + 0.05 * own, c), mix(oz - kick, cz + 0.05 * own, c));
    // Her feet curl in under her: their last piece goes past the upright and lies along her belly.
    want.steep(i, 1.65 * c);
  });
}
/** Where her feet are, by pairs, out, up and ahead, as if she stood: flung out while she goes over, and drawn in for good. The hind ones are held farther off her belly: they are so long that their knees would be under her back otherwise, and she would lie on them. */
const FLUNG = [[0.42, 0.16, 0.86], [0.6, 0.12, 0.52], [0.62, 0.12, 0.06], [0.54, 0.14, -0.5]] as const, CURLED = [[0.085, 0.03, 0.4], [0.07, 0.0, 0.31], [0.075, 0.0, 0.22], [0.1, -0.13, 0.1]] as const;

const pose: Pose = (want, m, self) => (ACTS[m.act] ?? (ACTS.stands as Does))(want, m, self);

/** Her abdomen, her jaws and her palps. */
const bend: Kind['bend'] = (rig, now, { clock, breath }) => {
  rig.turn(ABDOMEN, now[REAR] - now[NOD] * LEVEL * (1 - now[LIES]), now[REAR_TURN], now[REAR_TILT]);
  const swells = 1 + now[BREATH] * breath, k = ABDOMEN * 3;
  rig.s[k] = swells;
  rig.s[k + 1] = 1 + (swells - 1) * 1.3;
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? 1 : -1, drum = now[DRUMS] * swing(clock, DRUM, i * 0.5);
    rig.turn(JAW + i, now[FANGS], 0, side * now[GAPE]);
    rig.turn(PALP + i, now[PALPS] + drum, side * now[PALPS_WIDE], 0);
    rig.turn(PALP_END + i, 0.35 * drum, 0, 0);
  }
};

export const SPIDER: Kind = Object.freeze<Kind>({
  key: 'jumping-spider', long: LONG, joints: JOINTS, legs: LEGS, gait: GAIT, pose, bend, shakes: 4.2, trembles: 12, breathes: BREATHES,
  eggs: [
    { on: BODY, at: [0, 0.298, 0.28], r: [0.194, 0.155, 0.228], along: [0, 0.45] },
    { on: ABDOMEN, at: [0, 0.292, -0.215], r: [0.196, 0.166, 0.3], along: [0.45, 1] },
  ],
  chin: [{ on: JAW, at: [0.045, 0.14, 0.48], r: [0.04, 0.045, 0.04] }, { on: JAW + 1, at: [-0.045, 0.14, 0.48], r: [0.04, 0.045, 0.04] }],
  knee: 0.036,
});
