/**
 * THE BLACK WIDOW IN NUMBERS: a grown female of *Latrodectus*.
 *
 * WHERE THEY ARE FROM. 8 to 13 mm for a female (Penn State Extension, "Southern Black Widow Spider"). How long her legs are, piece by piece: from the table for a female of *L. lucacha* (Miller and others 2026, Naturalis), made longer as she is:
 * the first are nearly twice as long as she, then come the fourth, the second and the third, which is hardly half as long as the first. Eight small eyes in two rows, those at the sides apart from the others. She hangs belly up under her web,
 * and there the red hourglass is seen (University of California, IPM, "Black Widow and Other Widow Spiders").
 *
 * Joshua's model (`black-widow.glb`) has the round black abdomen, but its legs are all about as long as each other, and the red is a few flecks at one side of it. There the animal is right.
 *
 * All in cm, without legs, jaws and palps. SHE IS MADE FOR HANGING: on the ground she carries a ball that is as heavy as the rest of her five times over, a hair's breadth off the soil.
 *
 * Pure.
 */
import { frameOf } from '../spider/frame';

/** How long she is, cm. */
export const LONG = 1.05;

/** Where her hips are over the ground while she stands, cm. */
const HIPS = 0.185;

/** How she walks: slowly, with short steps. No leg goes to and fro more than five times a second. */
export const { joints: JOINTS, legs: LEGS, gait: GAIT } = frameOf(LONG, {
  body: [0, 0.205, 0.33], abdomen: [0, 0.235, 0.16], jaw: [0.028, 0.2, 0.505], palp: [0.058, 0.19, 0.475], palpEnd: [0.084, 0.205, 0.585],
  legs: [
    { hip: [0.1, HIPS, 0.41], long: [0.59, 0.625, 0.745], foot: [0.7, 1.6], steep: 0.98, late: 0.07 },
    { hip: [0.12, HIPS, 0.35], long: [0.42, 0.41, 0.5], foot: [0.98, 0.86], steep: 0.98, late: 0 },
    { hip: [0.12, HIPS, 0.28], long: [0.32, 0.28, 0.38], foot: [0.77, 0.17], steep: 1.0, late: 0.05 },
    // Out to her side, past the ball.
    { hip: [0.12, HIPS, 0.22], long: [0.56, 0.56, 0.68], foot: [1.18, -0.66], steep: 0.95, late: 0 },
  ],
}, { reach: [0.1, 0.24], full: 5, stands: [0.78, 0.62], quickest: 5, lifts: [0.07, 0.13], takes: [0.07, 0.22], arm: 0.55, sole: 0.008, quick: 11 });
