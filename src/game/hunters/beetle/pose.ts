/**
 * HOW THE STAG BEETLE HOLDS ITSELF, act by act. It is heavy, and everything it does takes its weight along: it rocks from side to side as it walks, and its head, its shield and its wing cases bend against one another at the neck
 * and at the waist.
 *
 *   THE SIGN BEFORE A CHARGE (`rears`): it stands up on its middle and hind legs, its head thrown back, its jaws as wide as they go and its front legs in the air, as real ones do before they fight. It is half as high again as it was,
 *   and then it tips forward and is off.
 *   A CHARGE is low: its jaws open just over the ground.
 *   IT CLAMPS with both jaws, and TOSSES what it has from below, up and to one side.
 *
 * Knocked out it sinks onto its belly with its legs slack; dead it lies on its back, as beetles do, with its legs folded over its belly.
 *
 * Pure.
 */
import { stableHash } from '../../../engine/world/random';
import { clamp, hold, ramp, swing } from '../acts';
import type { Act } from '../contract';
import type { Kind } from '../moves';
import { AHEAD, BREATH, LIES, NOD, OWN, RISE, SHIVER, TILT, TURN, WAG, WEAVE, type Pose, type Self, type Want } from '../posture';
import { BODY, CLUB, FEELER, GAIT, HEAD, JAW, JOINTS, LEGS, LONG, PALPS, SHIELD } from './plan';

/** Its own numbers: its shield against its wing cases, and its head against its shield; how far its jaws are open, rad, 0 as it stands and `SHUT` closed; its feelers: up, out, and how far they swing. */
const SHIELD_NOD = OWN, SHIELD_TURN = OWN + 1, HEAD_NOD = OWN + 2, HEAD_TURN = OWN + 3, HEAD_TILT = OWN + 4, GAPE = OWN + 5, FEELERS = OWN + 6, FEELERS_OUT = OWN + 7, FEELS = OWN + 8;
const SHUT = -0.6, WIDE = 0.62;

type Does = (want: Want, m: Parameters<Pose>[1], self: Self) => void;

/** Both legs of a pair, 0 the front ones: the left one and the right one. */
const pair = (p: number, does: (i: number, side: 1 | -1) => void): void => {
  does(p * 2, 1);
  does(p * 2 + 1, -1);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Toward whoever it looks at: its head most, its shield less, its whole body last. */
function faces({ v }: Want, { left, up, sees }: Self, much = 1): void {
  if (!sees) return;
  const to = clamp(left, -0.9, 0.9) * much, high = clamp(up, -0.25, 0.5) * much;
  v[TURN] += to * 0.3;
  v[SHIELD_TURN] += to * 0.25;
  v[HEAD_TURN] += to * 0.35;
  v[HEAD_NOD] += high * 0.5;
  v[SHIELD_NOD] += high * 0.25;
}

const glance = (self: Self, every: number, what: number): number => stableHash(Math.floor(self.clock / every + self.own[3]), Math.floor(self.own[4] * 1e6), what) * 2 - 1;

/** What breath it has left shows in all it does on its feet. */
function tires({ v }: Want, weary: number): void {
  v[RISE] -= 0.05 * weary;
  v[HEAD_NOD] -= 0.12 * weary;
  v[BREATH] = Math.max(v[BREATH], 0.012 * weary);
  v[FEELERS] -= 0.3 * weary;
}

const ACTS: Readonly<Partial<Record<Act, Does>>> = {
  stands(want, m, self) {
    const { v } = want;
    want.calm = true;
    want.ease = 0.22;
    v[HEAD_TURN] = 0.12 * glance(self, 2.7, 2);
    v[HEAD_NOD] = 0.05 * glance(self, 2.7, 3);
    v[FEELS] = 0.2;
    v[GAPE] = -0.12;
    faces(want, self, 0.6);
    tires(want, m.weary);
  },

  walks(want, m, self) {
    const { v } = want, { cycle, going } = self, a = cycle * Math.PI * 2;
    want.ease = 0.05;
    v[TILT] = 0.04 * going * Math.sin(a);
    v[TURN] = 0.035 * going * Math.cos(a);
    v[RISE] = 0.018 * going * Math.abs(Math.cos(a));
    v[NOD] = 0.015 * going * Math.sin(a * 2);
    v[SHIELD_TURN] = -0.05 * going * Math.cos(a);
    v[HEAD_TURN] = -0.03 * going * Math.cos(a);
    v[FEELS] = 0.3;
    v[FEELERS_OUT] = -0.15;
    v[GAPE] = -0.12;
    faces(want, self, 0.5);
    tires(want, m.weary);
  },

  watches(want, m, self) {
    const { v } = want;
    want.ease = 0.1;
    v[NOD] = 0.07;
    v[SHIELD_NOD] = 0.09;
    v[HEAD_NOD] = 0.1;
    v[RISE] = 0.02;
    v[GAPE] = 0.12;
    v[FEELERS] = 0.25;
    v[FEELERS_OUT] = -0.4;
    v[FEELS] = 0.12;
    faces(want, self);
    tires(want, m.weary);
  },

  rears(want, m, self) {
    const { v } = want, t = m.along, up = ramp(0, 0.36, t), tips = ramp(0.8, 1, t);
    want.ease = 0.045;
    want.holds = true;
    v[NOD] = 0.5 * up - 0.26 * tips;
    v[RISE] = 0.1 * up - 0.06 * tips;
    v[AHEAD] = -0.1 * up + 0.05 * tips;
    v[SHIELD_NOD] = 0.24 * up - 0.12 * tips;
    v[HEAD_NOD] = 0.26 * up - 0.3 * tips;
    v[GAPE] = WIDE * ramp(0.04, 0.3, t);
    v[FEELERS] = 0.5 * up;
    v[FEELERS_OUT] = 0.75 * up;
    v[SHIVER] = 0.0045 * ramp(0.3, 0.7, t);
    // Its front legs claw the air, one and then the other.
    pair(0, (i, side) => {
      const claw = 0.09 * ramp(0.2, 0.4, t) * swing(m.since, 2.6, side * 0.25);
      want.free(i, side * mix(0.7, 0.72, up), mix(0.12, 0.44, up) + claw - 0.2 * tips, mix(0.86, 0.68, up) + claw * 0.6 + 0.15 * tips);
    });
    faces(want, self, 0.6);
  },

  charges(want, m, self) {
    const { v } = want, { cycle, going } = self, a = cycle * Math.PI * 2, on = ramp(0, 0.12, m.along);
    want.ease = 0.045;
    v[NOD] = -0.045 * on + 0.015 * going * Math.sin(a * 2);
    v[RISE] = 0.022 * going * Math.abs(Math.cos(a));
    v[TILT] = 0.045 * going * Math.sin(a);
    v[AHEAD] = 0.07 * on;
    v[SHIELD_NOD] = -0.045 * on;
    v[HEAD_NOD] = 0.02 * on;
    v[GAPE] = 0.42 * on;
    v[FEELERS] = 0.1;
    v[FEELERS_OUT] = 0.85 * on;
    faces(want, self, 0.4);
  },

  clamps(want, m, self) {
    const { v } = want, t = m.along, thrusts = hold(0, 0.12, 0.7, 1, t), shuts = ramp(0.1, 0.24, t);
    want.ease = 0.022;
    v[AHEAD] = 0.1 * thrusts;
    v[NOD] = -0.05 * thrusts;
    v[HEAD_NOD] = -0.08 + 0.16 * ramp(0.2, 0.5, t);
    v[SHIELD_NOD] = -0.06 + 0.08 * ramp(0.2, 0.5, t);
    v[GAPE] = mix(0.5, SHUT * 0.72, shuts);
    v[FEELERS_OUT] = 0.7;
    // It squeezes with all it has.
    v[SHIVER] = 0.004 * hold(0.22, 0.34, 0.85, 1, t);
    want.holds = t < 0.85;
    faces(want, self, 0.3);
  },

  tosses(want, m, self) {
    const { v } = want, t = m.along, digs = hold(0, 0.2, 0.24, 0.42, t), flings = hold(0.24, 0.5, 0.62, 1, t);
    want.ease = 0.02;
    want.holds = true;
    v[NOD] = -0.05 * digs + 0.3 * flings;
    v[RISE] = -0.02 * digs + 0.07 * flings;
    v[AHEAD] = 0.1 * digs + 0.05 * flings;
    v[SHIELD_NOD] = -0.05 * digs + 0.28 * flings;
    v[HEAD_NOD] = -0.09 * digs + 0.5 * flings;
    v[HEAD_TILT] = 0.35 * flings * self.falls;
    v[HEAD_TURN] = 0.3 * flings * self.falls;
    v[GAPE] = mix(SHUT * 0.72, WIDE, ramp(0.38, 0.5, t)) * (1 - 0.7 * ramp(0.7, 1, t));
    v[FEELERS] = 0.3 * flings;
    v[FEELERS_OUT] = 0.7;
  },

  shakes(want, m, self) {
    const { v } = want, on = hold(0, 0.12, 0.84, 1, m.along);
    want.ease = 0.05;
    v[WAG] = 0.23 * on;
    v[NOD] = 0.06 * on * swing(m.since, 1.9);
    v[RISE] = 0.05 * on;
    v[SHIELD_TURN] = 0.14 * on * swing(self.clock, 2.7, self.own[2]);
    v[HEAD_TURN] = 0.22 * on * swing(self.clock, 2.7, self.own[2] - 0.08);
    v[GAPE] = 0.35 * on;
    v[FEELERS_OUT] = 0.6 * on;
    for (let p = 0; p < 3; p += 1) pair(p, (i, side) => want.place(i, side, 0.05, 0, 0.13));
  },

  flinches(want, m, self) {
    const { v } = want, on = hold(0, 0.18, 0.34, 1, m.along);
    want.ease = 0.02;
    want.holds = true;
    // It ducks: head and shield drawn in, down on its belly.
    v[RISE] = -0.075 * on;
    v[AHEAD] = -0.05 * on;
    v[SHIELD_NOD] = -0.12 * on;
    v[HEAD_NOD] = -0.2 * on;
    v[TILT] = 0.07 * on * self.falls;
    v[GAPE] = -0.3 * on;
    v[FEELERS] = -0.4 * on;
    v[FEELERS_OUT] = 0.8 * on;
  },

  staggers(want, _m, self) {
    const { v } = want;
    want.ease = 0.16;
    v[RISE] = -0.08 + 0.018 * self.breath;
    v[NOD] = -0.03;
    v[HEAD_NOD] = -0.2;
    v[SHIELD_NOD] = -0.06;
    v[WEAVE] = 0.1;
    v[BREATH] = 0.02;
    v[GAPE] = 0.06 + 0.06 * self.breath;
    v[FEELERS] = -0.55;
    v[FEELERS_OUT] = 0.2;
    for (let p = 0; p < 3; p += 1) pair(p, (i, side) => want.place(i, side, 0.06, p === 0 ? -0.08 : 0, 0.2));
  },

  dies: (want, m, self) => falls(want, m.along, self),
  lies: (want, _m, self) => falls(want, 1, self),

  sleeps(want, _m, self) {
    const { v } = want;
    want.ease = 0.25;
    v[LIES] = 1;
    // Down on its belly and over to one side, its chin on the ground.
    v[TILT] = 0.2 * self.falls;
    v[HEAD_NOD] = -0.08;
    v[HEAD_TURN] = 0.26 * self.falls;
    v[HEAD_TILT] = 0.08 * self.falls;
    v[SHIELD_TURN] = 0.14 * self.falls;
    v[BREATH] = 0.018;
    v[GAPE] = 0.16;
    v[FEELERS] = -0.5;
    v[FEELERS_OUT] = 0.1;
    // Slack: each a little otherwise, stretched out and flat on the ground.
    for (let p = 0; p < 3; p += 1) pair(p, (i, side) => {
      const own = self.own[(i + 1) % 6] - 0.5;
      want.place(i, side, 0.06 + 0.14 * own, [-0.05, 0.02, -0.06][p] + 0.3 * own, 0.16);
      want.steep(i, -0.42);
    });
  },
};

/** Its legs give way on one side, it goes over onto its back, kicks, and folds them. All of that by how much of it is done, and at 1 it lies as it will lie. */
function falls(want: Want, t: number, self: Self): void {
  const { v } = want, sinks = ramp(0, 0.2, t), over = ramp(0.16, 0.5, t), folds = ramp(0.52, 0.95, t), kicks = hold(0.24, 0.36, 0.56, 0.9, t);
  want.ease = 0.05;
  v[RISE] = -0.06 * sinks;
  v[LIES] = ramp(0.1, 0.36, t);
  v[TILT] = (0.14 * sinks + 2.86 * over) * self.falls;
  // On its back it rests on its wing cases and the edge of its shield, and its head hangs back.
  v[NOD] = -0.1 * over;
  v[TURN] = 0.22 * over * self.falls;
  v[SHIELD_NOD] = -0.1 * sinks + 0.16 * over;
  v[HEAD_NOD] = -0.16 * sinks + 0.34 * over;
  v[HEAD_TURN] = 0.1 * over * self.falls;
  v[GAPE] = 0.3 * hold(0, 0.12, 0.4, 0.8, t) + 0.1 * over;
  v[FEELERS] = 0.35 * over;
  v[FEELERS_OUT] = 0.55 * over;
  if (t < 0.12) return;
  for (let p = 0; p < 3; p += 1) pair(p, (i, side) => {
    // Those of the side it goes over give way and fold at once. The others are in the air and kick, and then they follow. None is quite like the next.
    const [ox, oy, oz] = FLUNG[p], [cx, cy, cz] = FOLDED[p], own = self.own[(i * 5 + 2) % 6] - 0.5, under = side !== self.falls, c = under ? ramp(0.12, 0.32, t) : ramp(0.05 * i, 0.7 + 0.05 * i, folds), kick = under ? 0 : 0.13 * kicks * swing(self.clock, 1.9 + own * 0.8, i * 0.31);
    want.free(i, side * mix(ox, cx + 0.07 * own, c), mix(oy + kick, cy + 0.06 * own, c), mix(oz - kick, cz + 0.09 * own, c));
    // Its feet curl in: their last piece goes past the upright and lies across its belly.
    want.steep(i, 2.45 * c);
  });
}
/** Where its feet are, by pairs, out, up and ahead, as if it stood: in the air while it goes over, and folded for good. */
const FLUNG = [[0.78, 0.0, 0.72], [0.86, -0.06, 0.02], [0.8, -0.02, -0.76]] as const, FOLDED = [[0.03, -0.19, 0.32], [0.0, -0.21, -0.04], [0.03, -0.19, -0.33]] as const;

const pose: Pose = (want, m, self) => (ACTS[m.act] ?? (ACTS.stands as Does))(want, m, self);

/** Its shield, its head, its jaws and its feelers. */
const bend: Kind['bend'] = (rig, now, { clock, own, breath }) => {
  rig.turn(SHIELD, now[SHIELD_NOD], now[SHIELD_TURN], 0);
  rig.turn(HEAD, now[HEAD_NOD], now[HEAD_TURN], now[HEAD_TILT]);
  // Its wing cases lift a hair's breadth with each breath.
  rig.s[BODY * 3 + 1] = 1 + now[BREATH] * breath;
  rig.turn(PALPS, 0.12 * swing(clock, 1.7, own[1]) * (1 - now[LIES]), 0, 0);
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? 1 : -1, feels = now[FEELS] * swing(clock, 0.9 + 0.35 * own[i], own[i + 2]), tests = now[FEELS] * swing(clock, 1.7 + 0.4 * own[i + 1], own[i]);
    rig.turn(JAW + i, 0, side * now[GAPE], 0);
    rig.turn(FEELER + i, now[FEELERS] + feels, side * (now[FEELERS_OUT] + tests * 0.6), 0);
    rig.turn(CLUB + i, 0.5 * tests + now[FEELERS] * 0.4, side * 0.4 * feels, 0);
  }
};

export const BEETLE: Kind = Object.freeze<Kind>({
  key: 'stag-beetle', long: LONG, joints: JOINTS, legs: LEGS, gait: GAIT, pose, bend, shakes: 2.7, trembles: 10, breathes: 0.45,
  eggs: [
    { on: HEAD, at: [0, 0.227, 0.6], r: [0.33, 0.115, 0.2], along: [0, 0.24] },
    { on: SHIELD, at: [0, 0.265, 0.25], r: [0.405, 0.175, 0.24], along: [0.24, 0.49] },
    { on: BODY, at: [0, 0.29, -0.37], r: [0.413, 0.218, 0.42], along: [0.49, 1] },
  ],
  chin: [{ on: JAW, at: [0.22, 0.203, 0.86], r: [0.06, 0.035, 0.13] }, { on: JAW + 1, at: [-0.22, 0.203, 0.86], r: [0.06, 0.035, 0.13] }],
  knee: 0.05,
});
