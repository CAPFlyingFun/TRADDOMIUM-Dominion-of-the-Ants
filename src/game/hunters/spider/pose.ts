/**
 * WHAT EVERY SPIDER DOES THE SAME WAY, whichever she is: how her abdomen, her jaws and her palps go, how she shakes somebody off, flinches, staggers, dies, lies there and sleeps. What sets one kind apart from the other, how she stands,
 * goes, warns and strikes, is in the folder of each (`pose.ts`).
 *
 * All lengths here are those of the jumping spider. Another one does it so many times as big (`Manner.k`).
 *
 * Pure.
 */
import { stableHash } from '../../../engine/world/random';
import type { Vec3 } from '../../vec';
import { clamp, hold, ramp, swing } from '../acts';
import type { Act } from '../contract';
import type { Kind } from '../moves';
import { AHEAD, BREATH, LIES, NOD, OWN, RISE, SHIVER, TILT, TURN, WAG, WEAVE, type Pose, type Self, type Want } from '../posture';
import { ABDOMEN, JAW, PALP, PALP_END } from './frame';

/** Her own numbers: her abdomen against the level (its end up is less than 0), aside and tilted; how far her jaws are apart and how far they swing out ahead; how high her palps are, how far apart, and how far they go up and down. */
export const REAR = OWN, REAR_TURN = OWN + 1, REAR_TILT = OWN + 2, GAPE = OWN + 3, FANGS = OWN + 4, PALPS = OWN + 5, PALPS_WIDE = OWN + 6, DRUMS = OWN + 7;

export type Does = (want: Want, m: Parameters<Pose>[1], self: Self) => void;
export type Acts = Readonly<Partial<Record<Act, Does>>>;

/** Both legs of a pair, 0 the first: the left one and the right one. */
export const pair = (p: number, does: (i: number, side: 1 | -1) => void): void => {
  does(p * 2, 1);
  does(p * 2 + 1, -1);
};
/** A pair held in the air, both feet alike: so far out, up and ahead. */
export const held = (want: Want, p: number, out: number, up: number, ahead: number): void => pair(p, (i, side) => want.free(i, out * side, up, ahead));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Toward whoever she looks at, as far as she can turn without a step. `most`: to a side, and up or down. */
export function faces({ v }: Want, { left, up, sees }: Self, side: number, most = 0.35): void {
  if (!sees) return;
  v[TURN] += clamp(left, -side, side);
  v[NOD] += clamp(up, -0.2, most) * 0.7;
}

/** Now here, now there, for a second or two each: one of the numbers from -1 to 1. */
export const glance = (self: Self, every: number, what: number): number => stableHash(Math.floor(self.clock / every + self.own[3]), Math.floor(self.own[4] * 1e6), what) * 2 - 1;

/** What breath she has left shows in all she does on her feet. */
export function tires({ v }: Want, weary: number, k = 1): void {
  v[RISE] -= 0.03 * k * weary;
  v[BREATH] = Math.max(v[BREATH], 0.03 + 0.05 * weary);
  v[PALPS] -= 0.25 * weary;
}

/** By name what she does. What she doesn't know she doesn't do, and stands there. */
export const poseOf = (acts: Acts): Pose => (want, m, self) => (acts[m.act] ?? (acts.stands as Does))(want, m, self);

type Spot = readonly [out: number, up: number, ahead: number];
type Pairs<T> = readonly [T, T, T, T];

/** How much of one hangs, 0..1, by which way is up for her: on the ground nothing, under her threads all, and on one that goes straight down nothing again. */
export const hung = ({ up }: { readonly up: Readonly<Vec3> }): number => ramp(0.3, 0.8, -up.y);
/** What she does on her feet. The rest says itself how far she is from what she holds on to. */
const ON_FEET: ReadonlySet<Act> = new Set<Act>(['stands', 'walks', 'watches', 'lunges', 'bites', 'shakes', 'flinches', 'staggers']);
/** Knocked out while she hangs in her web (`sleeps`): so far under her threads she hangs then, cm, and where her feet have hold of them, by pairs: out and ahead of where they would stand. Where her first feet dangle, that have let go. */
export interface Dangles {
  readonly low: number;
  readonly feet: Pairs<readonly [out: number, ahead: number]>;
  readonly loose: readonly [out: number, down: number, ahead: number];
}
/** Her claws hold on by themselves, and all the rest of her is slack: her front has sunk, her end hangs down, and her first legs with it. On the ground she lies as anybody does. */
export const limp = (lies: Does, { low, feet, loose: [out, down, ahead] }: Dangles): Does => (want, m, self) => {
  if (hung(m) < 0.5) {
    lies(want, m, self);
    return;
  }
  const { v } = want;
  want.ease = 0.3;
  v[RISE] = low;
  v[NOD] = -0.2;
  v[TILT] = 0.16 * self.falls + 0.02 * swing(self.clock, 0.19, self.own[2]);
  v[TURN] = 0.05 * swing(self.clock, 0.13, self.own[3]);
  v[REAR] = -0.34;
  v[REAR_TURN] = 0.12 * self.falls;
  v[BREATH] = 0.04;
  v[PALPS] = -0.5;
  v[PALPS_WIDE] = 0.5;
  v[FANGS] = -0.3;
  v[GAPE] = 0.14;
  pair(0, (i, side) => {
    const own = self.own[(i + 1) % 6] - 0.5, to = swing(self.clock, 0.21 + 0.05 * own, own);
    want.free(i, side * out * (1 + 0.25 * own), down * (1 + 0.12 * own), ahead * (1 + 0.2 * own) + 0.04 * to * out);
  });
  for (let p = 1; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, feet[p][0], feet[p][1]));
};

/** Told as standing on her feet, that is made into hanging by them wherever she hangs: `low` farther from her threads than she stands from the ground, cm, her end so much lower, rad, and her feet so much farther out and ahead, by pairs, cm. */
export const hangsToo = (pose: Pose, low: number, end: number, feet: Pairs<readonly [out: number, ahead: number]>): Pose => (want, m, self) => {
  pose(want, m, self);
  const much = ON_FEET.has(m.act) ? hung(m) : 0;
  if (much === 0) return;
  want.v[RISE] += low * much;
  want.v[REAR] -= end * much;
  for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.shift(i, side, feet[p][0] * much, feet[p][1] * much));
};

/** How one kind does what all of them do. */
export interface Manner {
  /** So many times as big as a jumping spider's are her movements. */
  readonly k: number;
  /** Where her front feet are drawn up to while she flinches. */
  readonly guards: Spot;
  /** Where her feet are, by pairs, as if she stood: flung out while she goes over, and drawn in for good. And how far past the upright their last piece goes then, rad. */
  readonly flung: Pairs<Spot>;
  readonly curled: Pairs<Spot>;
  readonly curls: number;
  /** One with long legs would be lifted by those she goes over. So they are stretched out before her and behind her until she is on her back: where their feet are then. Left out: they are drawn in at once. */
  readonly along?: Pairs<Spot>;
  /** And so high over her belly long legs go on their way in, cm, or their knees would push her off the ground. */
  readonly arcs?: number;
  /** How far she goes over, rad. Left out: `OVER`, so she lies a little to one side. One with very long legs lies flat on her back, or the knees of that side would hold her up. */
  readonly over?: number;
  /** Knocked out: how far out her feet slip and how far ahead, by pairs, cm. How much flatter their last piece lies, rad. */
  readonly slips: number;
  readonly slides: Pairs<number>;
  readonly slack: number;
}

const OVER = 2.92;

/** She is hit, stretches, goes over and is drawn together: all of that by how much of it is done, and at 1 she lies as she will lie. */
function falls(want: Want, t: number, self: Self, { k, flung, curled, curls: most, along, arcs = 0, over: whole = OVER }: Manner): void {
  const { v } = want, shock = hold(0, 0.08, 0.16, 0.3, t), over = ramp(0.16, 0.52, t), curls = ramp(0.46, 0.92, t), kicks = hold(0.2, 0.34, 0.5, 0.86, t);
  want.ease = 0.04;
  v[RISE] = 0.05 * k * shock;
  v[LIES] = ramp(0.14, 0.4, t);
  v[TILT] = whole * over * self.falls;
  v[NOD] = 0.18 * shock - 0.05 * over;
  v[TURN] = 0.3 * over * self.falls;
  v[REAR] = -0.1 * over;
  v[SHIVER] = 0.004 * k * shock;
  v[GAPE] = 0.5 * (1 - over) + 0.16 * over;
  v[FANGS] = 0.5 * (1 - over) + 0.05;
  v[PALPS] = -0.7 * over;
  v[PALPS_WIDE] = -0.1 * over;
  if (t < 0.1) return;
  for (let p = 0; p < 4; p += 1) pair(p, (i, side) => {
    // Those of the side she goes over are drawn in at once. The others are flung out and kick, and then they follow. None is quite like the next.
    const under = side !== self.falls, long = under && along !== undefined, [ox, oy, oz] = (long ? along : flung)[p], [cx, cy, cz] = curled[p], own = self.own[(i * 5 + 2) % 6] - 0.5;
    const c = long ? ramp(0.44 + 0.03 * p, 0.82, t) : under ? ramp(0.1, 0.3, t) : ramp(0.04 * i, 0.72 + 0.04 * i, curls), kick = under ? 0 : 0.09 * k * kicks * swing(self.clock, 3.1 + own, i * 0.37);
    const arc = arcs * Math.sin(Math.PI * c);
    want.free(i, side * mix(ox, cx + 0.04 * k * own, c), mix(oy + kick, cy + 0.05 * k * own, c) - arc, mix(oz - kick, cz + 0.05 * k * own, c));
    // Her feet curl in under her: their last piece goes past the upright and lies along her belly.
    want.steep(i, most * c);
  });
}

/** What all of them do alike. */
export const always = (manner: Manner): Acts => {
  const { k, guards, slips, slides, slack } = manner;
  return {
    shakes(want, m) {
      const { v } = want, on = hold(0, 0.1, 0.82, 1, m.along);
      want.ease = 0.04;
      v[WAG] = 0.32 * on;
      v[RISE] = 0.03 * k * on;
      v[NOD] = 0.08 * on;
      v[GAPE] = 0.35 * on;
      v[FANGS] = 0.4 * on;
      v[PALPS_WIDE] = 0.4 * on;
      v[BREATH] = 0.05;
      for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, 0.05 * k, 0, 0.06));
    },

    flinches(want, m, self) {
      const { v } = want, on = hold(0, 0.16, 0.3, 1, m.along);
      want.ease = 0.018;
      v[RISE] = -0.055 * k * on;
      v[AHEAD] = -0.08 * k * on;
      v[NOD] = 0.12 * on;
      v[TILT] = 0.17 * on * self.falls;
      v[TURN] = 0.12 * on * self.falls;
      v[REAR] = -0.14 * on;
      v[GAPE] = 0.3 * on;
      v[PALPS] = -0.5 * on;
      // Her front legs are drawn up before her face for a moment.
      if (on > 0.35) held(want, 0, ...guards);
    },

    staggers(want, _m, self) {
      const { v } = want;
      want.ease = 0.14;
      v[RISE] = -0.085 * k;
      v[NOD] = -0.17;
      v[REAR] = 0.14;
      v[WEAVE] = 0.13;
      v[BREATH] = 0.085;
      v[GAPE] = 0.24;
      v[FANGS] = 0.1 + 0.08 * self.breath;
      v[PALPS] = -0.75;
      for (let p = 0; p < 4; p += 1) pair(p, (i, side) => want.place(i, side, 0.09 * k, p === 0 ? -0.06 * k : 0, 0.16));
    },

    dies: (want, m, self) => falls(want, m.along, self, manner),
    lies: (want, _m, self) => falls(want, 1, self, manner),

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
        want.place(i, side, slips + 0.1 * k * own, slides[p] + 0.2 * k * own, 0.12);
        want.steep(i, slack);
      });
    },
  };
};

/** Her abdomen, her jaws and her palps. `level`: so much of what her front leans her abdomen makes good, to stay level. `drum`: how often a second her palps go up and down. */
export const bendOf = (level: number, drum: number): Kind['bend'] => (rig, now, { clock, breath }) => {
  rig.turn(ABDOMEN, now[REAR] - now[NOD] * level * (1 - now[LIES]), now[REAR_TURN], now[REAR_TILT]);
  const swells = 1 + now[BREATH] * breath, k = ABDOMEN * 3;
  rig.s[k] = swells;
  rig.s[k + 1] = 1 + (swells - 1) * 1.3;
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? 1 : -1, drums = now[DRUMS] * swing(clock, drum, i * 0.5);
    rig.turn(JAW + i, now[FANGS], 0, side * now[GAPE]);
    rig.turn(PALP + i, now[PALPS] + drums, side * now[PALPS_WIDE], 0);
    rig.turn(PALP_END + i, 0.35 * drums, 0, 0);
  }
};
