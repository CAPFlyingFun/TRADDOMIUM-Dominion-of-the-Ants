/**
 * WHAT ALL SPIDERS ARE BUILT ON: a front that carries everything, an abdomen behind a thin waist, two jaws, two palps of two pieces each, and four pairs of legs. Each kind has its own measures (`SpiderPlan`, in the folder of
 * that kind), and its joints and legs follow from them here. So whatever is told of one spider's joints by number holds for all of them.
 *
 * Pure.
 */
import type { GaitPlan } from '../feet';
import type { JointPlan, LegPlan } from '../rig';

/** The joints of her body, by number. After them come three for each leg. */
export const BODY = 0, ABDOMEN = 1, JAW = 2, PALP = 4, PALP_END = 6, LEGS_FROM = 8;

type Spot = readonly [number, number, number];

/** One leg, told for her left: the other one is the same on her right. */
export interface SpiderLeg {
  /** Where its hip is: to the left, up and ahead, cm. */
  readonly hip: Spot;
  /** From hip to knee, from knee to ankle, and from ankle to the tip of its foot, cm. What a book calls patella and tibia is one piece here, and so are metatarsus and tarsus. */
  readonly long: Spot;
  /** Where the foot stands, to the left and ahead; how steep its last piece is; with which set and how much later than the others of that it steps (`rig.ts`). */
  readonly foot: readonly [number, number];
  readonly steep: number;
  readonly late: number;
  /** How far it is turned over toward behind (`LegPlan.bows`). */
  readonly bows?: number;
}

export interface SpiderPlan {
  /** Where her front, her abdomen, her left jaw, and the two pieces of her left palp hang. */
  readonly body: Spot;
  readonly abdomen: Spot;
  readonly jaw: Spot;
  readonly palp: Spot;
  readonly palpEnd: Spot;
  /** From front to hind. */
  readonly legs: readonly [SpiderLeg, SpiderLeg, SpiderLeg, SpiderLeg];
}

const PAIRS = ['first', 'second', 'third', 'fourth'] as const;

/** Her legs by pairs, the left one first. Neighbours never step together. */
export const legsOf = ({ legs }: SpiderPlan): readonly LegPlan[] => Object.freeze(legs.flatMap(({ hip, long, foot, steep, late, bows }, pair) => ([1, -1] as const).map((side, k): LegPlan => ({
  joint: LEGS_FROM + (pair * 2 + k) * 3, on: BODY, hip: [hip[0] * side, hip[1], hip[2]], long, foot: [foot[0] * side, foot[1]], steep, side,
  set: (pair + k) % 2 === 0 ? 0 : 1, late, ...(bows === undefined ? {} : { bows }),
}))));

export function jointsOf({ body, abdomen, jaw, palp, palpEnd }: SpiderPlan, legs: readonly LegPlan[]): readonly JointPlan[] {
  const right = ([x, y, z]: Spot): Spot => [-x, y, z];
  return Object.freeze([
    { name: 'body', on: -1, at: body },
    { name: 'abdomen', on: BODY, at: abdomen },
    { name: 'jaw left', on: BODY, at: jaw },
    { name: 'jaw right', on: BODY, at: right(jaw) },
    { name: 'palp left', on: BODY, at: palp },
    { name: 'palp right', on: BODY, at: right(palp) },
    { name: 'palp end left', on: PALP, at: palpEnd },
    { name: 'palp end right', on: PALP + 1, at: right(palpEnd) },
    ...legs.flatMap(({ joint, on, hip, side }, i): JointPlan[] => {
      const name = `${PAIRS[i >> 1]} ${side > 0 ? 'left' : 'right'}`;
      // Where the knee and the ankle are follows from where the foot stands (`bendLeg`).
      return [{ name: `${name} hip`, on, at: hip }, { name: `${name} knee`, on: joint, at: hip }, { name: `${name} ankle`, on: joint + 1, at: hip }];
    }),
  ]);
}

/** All there is to a kind of spider before anything moves: her joints, her legs and how she walks. */
export interface SpiderFrame {
  readonly long: number;
  readonly joints: readonly JointPlan[];
  readonly legs: readonly LegPlan[];
  readonly gait: GaitPlan;
}
export const frameOf = (long: number, plan: SpiderPlan, gait: GaitPlan): SpiderFrame => {
  const legs = legsOf(plan);
  return Object.freeze({ long, legs, joints: jointsOf(plan, legs), gait: Object.freeze(gait) });
};
