/**
 * THE JUMPING SPIDER IN NUMBERS: a grown female of *Phidippus audax*.
 *
 * HER BONES ARE THOSE OF JOSHUA'S MODEL (`jumping-spider.glb`, TRADDOMIUM; Anthill Airways has it too), measured joint by joint: 3.24 of the file's units from her face to the end of her abdomen, which are 1.05 cm here.
 * So where her hips are, how long every piece of every leg is and how far she reaches are his. HER SKIN IS WORKED OUT ANEW (`body.ts`), for the file's can't be shown from as near as an ant is: one flank of the abdomen is
 * open where a ninth leg was cut off, there are no eyes, its triangles were thinned out across the cuts in its picture, and all of one front leg hangs on a single joint. `measured` keeps what was read off the file, and
 * `tests/game/hunterBodies.test.ts` holds the plan to it.
 *
 * All in cm, for one as long as the mean of her species (`lengthMm` in `data/creatures.json`), without legs, jaws and palps. She stands lower than the model does, as a living one.
 *
 * Pure.
 */
import type { GaitPlan } from '../feet';
import type { JointPlan, LegPlan } from '../rig';

/** How long she is, cm. */
export const LONG = 1.05;

/** What the file has, in its own units: from her face to her end; and of each leg on her left, front to hind: where the hip is (from the middle of her body, to the left and ahead) and how long its three pieces are. */
export const measured = Object.freeze({
  long: 3.24,
  legs: Object.freeze([
    { hip: [0.499, 1.283], long: [0.788, 0.625, 0.71] },
    { hip: [0.614, 0.957], long: [0.701, 0.522, 0.725] },
    { hip: [0.634, 0.688], long: [0.763, 0.554, 0.726] },
    { hip: [0.345, 0.208], long: [0.973, 1.045, 0.708] },
  ]),
});
const UNIT = LONG / measured.long;

/** The joints of her body, by number. After them come three for each leg. */
export const BODY = 0, ABDOMEN = 1, JAW = 2, PALP = 4, PALP_END = 6, LEGS_FROM = 8;

/** Where her hips are over the ground while she stands, cm. */
const HIPS = 0.165;
/** Where each foot stands, to the left and ahead; how steep its last piece is; with which set and how much later it steps. */
const STANCE = [
  { foot: [0.37, 0.79], steep: 1.02, late: 0.07 },
  { foot: [0.5, 0.54], steep: 1.05, late: 0 },
  { foot: [0.54, 0.1], steep: 1.05, late: 0.05 },
  { foot: [0.5, -0.43], steep: 0.9, late: 0 },
] as const;

export const LEGS: readonly LegPlan[] = Object.freeze(measured.legs.flatMap(({ hip, long }, pair) => ([1, -1] as const).map((side, k): LegPlan => {
  const { foot, steep, late } = STANCE[pair];
  return {
    joint: LEGS_FROM + (pair * 2 + k) * 3, on: BODY, hip: [hip[0] * UNIT * side, HIPS, hip[1] * UNIT], long: [long[0] * UNIT, long[1] * UNIT, long[2] * UNIT], foot: [foot[0] * side, foot[1]], steep, side,
    set: (pair + k) % 2 === 0 ? 0 : 1, late,
  };
})));

const LEG_NAMES = ['first', 'second', 'third', 'fourth'] as const;

export const JOINTS: readonly JointPlan[] = Object.freeze([
  { name: 'body', on: -1, at: [0, 0.225, 0.26] },
  { name: 'abdomen', on: BODY, at: [0, 0.235, 0.065] },
  { name: 'jaw left', on: BODY, at: [0.046, 0.215, 0.47] },
  { name: 'jaw right', on: BODY, at: [-0.046, 0.215, 0.47] },
  { name: 'palp left', on: BODY, at: [0.098, 0.17, 0.465] },
  { name: 'palp right', on: BODY, at: [-0.098, 0.17, 0.465] },
  { name: 'palp end left', on: PALP, at: [0.112, 0.185, 0.575] },
  { name: 'palp end right', on: PALP + 1, at: [-0.112, 0.185, 0.575] },
  ...LEGS.flatMap(({ joint, on, hip, side }, i): JointPlan[] => {
    const name = `${LEG_NAMES[i >> 1]} ${side > 0 ? 'left' : 'right'}`;
    // Where the knee and the ankle are follows from where the foot stands (`bendLeg`).
    return [{ name: `${name} hip`, on, at: hip }, { name: `${name} knee`, on: joint, at: hip }, { name: `${name} ankle`, on: joint + 1, at: hip }];
  }),
]);

/** How she walks: four feet and four, quick and light. */
export const GAIT = Object.freeze<GaitPlan>({
  reach: [0.09, 0.24], full: 9, stands: [0.72, 0.5], quickest: 12, lifts: [0.05, 0.1], takes: [0.035, 0.12], arm: 0.42, sole: 0.012,
});
