/**
 * THE CELLAR SPIDER IN NUMBERS: a grown female of *Pholcus*.
 *
 * WHERE THEY ARE FROM. How long she is comes from Joshua's workbook (2 to 10 mm, 6 typical). How long her legs are against that, piece by piece, is how it is with *Pholcus* as far as is generally known, and was not read off a table: the first is six times as
 * long as she and more, then come the second and the last, and the third is half as long as the first. The foot, with what is before it, is nearly as long as the rest of the leg. Where that can be looked up stands in the notes on sizes that go with the pictures.
 *
 * All in cm, without legs, jaws and palps. SHE HANGS belly up under her web on legs like hairs, and her body is a small thing in the middle of them that they can carry anywhere. On the ground it dangles between her knees.
 *
 * Pure.
 */
import { frameOf } from '../spider/frame';

/** How long she is, cm. */
export const LONG = 0.6;

/** Where her hips are over what she stands on, cm: high, for one so small. */
const HIPS = 0.43;

/** How she walks: with long slow strides. No leg goes to and fro more than three times a second. */
export const { joints: JOINTS, legs: LEGS, gait: GAIT } = frameOf(LONG, {
  body: [0, 0.455, 0.205], abdomen: [0, 0.463, 0.118], jaw: [0.017, 0.435, 0.285], palp: [0.032, 0.43, 0.275], palpEnd: [0.041, 0.434, 0.33],
  legs: [
    { hip: [0.062, HIPS, 0.25], long: [0.97, 1.03, 1.84], foot: [1.5, 2.25], steep: 0.95, late: 0.07 },
    { hip: [0.078, HIPS, 0.213], long: [0.71, 0.69, 1.2], foot: [1.72, 0.78], steep: 0.95, late: 0 },
    { hip: [0.078, HIPS, 0.176], long: [0.52, 0.47, 0.83], foot: [1.2, -0.02], steep: 1.0, late: 0.05 },
    { hip: [0.06, HIPS, 0.14], long: [0.71, 0.66, 1.1], foot: [1.28, -1.12], steep: 0.95, late: 0 },
  ],
}, { reach: [0.2, 0.42], full: 6, stands: [0.76, 0.6], quickest: 3, lifts: [0.12, 0.22], takes: [0.09, 0.26], arm: 1.1, sole: 0.004, quick: 16 });
