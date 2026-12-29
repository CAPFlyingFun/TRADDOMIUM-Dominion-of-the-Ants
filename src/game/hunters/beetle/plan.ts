/**
 * THE STAG BEETLE IN NUMBERS: *Apterocyclus honoluluensis*, which lives on Kauaʻi and nowhere else on earth, and can't fly.
 *
 * What is known of it (Paulsen & Hawks 2014, ZooKeys 433: 77–88; the photograph of a male by M. J. Paulsen in the Generic Guide to New World Scarab Beetles): 14 to 17 mm long, rarely 21; black, the males from shiny to
 * finely leathery; the pronotum wide and round, about half as wide as the animal is long; a real waist behind it; the wing cases grown together, nearly as wide as long, with fine grooves; jaws shorter than the head, like
 * sickles, with one tooth inside; short strong legs that widen to their spurs; a small amber club on each feeler. The shares below are measured off that photograph, the heights are after other flightless ones of its family.
 *
 * All in cm, for one as long as the mean of its species (`lengthMm` in `data/creatures.json`), from the front of its head to the end of its wing cases. Its jaws stick out before that.
 *
 * Pure.
 */
import type { GaitPlan } from '../feet';
import type { JointPlan, LegPlan } from '../rig';

/** How long it is, cm. */
export const LONG = 1.55;

/** The joints of its body, by number. After them come three for each leg. */
export const BODY = 0, SHIELD = 1, HEAD = 2, JAW = 3, FEELER = 5, CLUB = 7, PALPS = 9, LEGS_FROM = 10;

/** One leg of a pair: which pair, 0 the front one; where its hip is and what it hangs on; its three pieces; where its foot stands; how steep; and with which set and how much later it steps. */
const PAIRS = [
  { on: SHIELD, hip: [0.24, 0.112, 0.25], long: [0.32, 0.39, 0.25], foot: [0.79, 0.74], steep: 0.46, late: 0 },
  { on: BODY, hip: [0.25, 0.105, -0.06], long: [0.31, 0.3, 0.28], foot: [0.94, -0.02], steep: 0.42, late: 0.06 },
  { on: BODY, hip: [0.23, 0.105, -0.22], long: [0.34, 0.45, 0.27], foot: [0.84, -0.78], steep: 0.38, late: 0.1 },
] as const;

export const LEGS: readonly LegPlan[] = Object.freeze(PAIRS.flatMap(({ on, hip, long, foot, steep, late }, pair) => ([1, -1] as const).map((side, k): LegPlan => ({
  joint: LEGS_FROM + (pair * 2 + k) * 3, on, hip: [hip[0] * side, hip[1], hip[2]], long, foot: [foot[0] * side, foot[1]], steep, side, set: (pair + k) % 2 === 0 ? 0 : 1, late,
}))));

const LEG_NAMES = ['front', 'middle', 'hind'] as const;

export const JOINTS: readonly JointPlan[] = Object.freeze([
  { name: 'body', on: -1, at: [0, 0.25, -0.12] },
  { name: 'shield', on: BODY, at: [0, 0.245, 0.015] },
  { name: 'head', on: SHIELD, at: [0, 0.23, 0.45] },
  { name: 'jaw left', on: HEAD, at: [0.19, 0.195, 0.735] },
  { name: 'jaw right', on: HEAD, at: [-0.19, 0.195, 0.735] },
  { name: 'feeler left', on: HEAD, at: [0.27, 0.2, 0.69] },
  { name: 'feeler right', on: HEAD, at: [-0.27, 0.2, 0.69] },
  { name: 'club left', on: FEELER, at: [0.405, 0.225, 0.775] },
  { name: 'club right', on: FEELER + 1, at: [-0.405, 0.225, 0.775] },
  { name: 'palps', on: HEAD, at: [0, 0.15, 0.74] },
  ...LEGS.flatMap(({ joint, on, hip, side }, i): JointPlan[] => {
    const name = `${LEG_NAMES[i >> 1]} ${side > 0 ? 'left' : 'right'}`;
    // Where the knee and the ankle are follows from where the foot stands (`bendLeg`).
    return [{ name: `${name} hip`, on, at: hip }, { name: `${name} knee`, on: joint, at: hip }, { name: `${name} ankle`, on: joint + 1, at: hip }];
  }),
]);

/** How it walks: heavily, three feet and three, and never very fast. */
export const GAIT = Object.freeze<GaitPlan>({
  reach: [0.13, 0.27], full: 9, stands: [0.68, 0.52], quickest: 11, lifts: [0.07, 0.12], takes: [0.05, 0.17], arm: 0.55, sole: 0.012,
});
