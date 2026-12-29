/**
 * THE CANE SPIDER IN NUMBERS: a grown female of *Heteropoda venatoria*, the pantropical huntsman. Kauaʻi has her, brought in long ago, and it calls her that for the cane fields.
 *
 * WHERE THEY ARE FROM. Females are 17 to 34 mm (Spiders of Europe, araneae.nmbe.ch/data/1383), mostly 22 to 28, and 7 to 12 cm across the legs (University of Florida, IN317). From the first of those as well: both rows of eyes curve back, the
 * middle ones of the front row are the smallest, the second legs are the longest and then come the first, the fourth and the third, and all of them are turned over like a crab's. How long every piece is, and how big her eyes are and how far
 * apart: from the tables for females of *Heteropoda* in the European Journal of Taxonomy, made as long as she is.
 *
 * TURNED OVER LIKE A CRAB'S (`bows`): the knees of other spiders are over their legs, and hers are behind them. That is how she is so flat, fits under a strip of bark, and runs sideways as well as ahead.
 *
 * Joshua's model (`huntsman.glb`) stands just like that, and has her bars on the abdomen.
 *
 * All in cm, without legs, jaws and palps.
 *
 * Pure.
 */
import { frameOf } from '../spider/frame';

/** How long she is, cm. */
export const LONG = 2.5;

/** Where her hips are over the ground while she stands, cm. */
const HIPS = 0.3;

export const { joints: JOINTS, legs: LEGS, gait: GAIT } = frameOf(LONG, {
  body: [0, 0.35, 0.72], abdomen: [0, 0.35, 0.28], jaw: [0.1, 0.37, 1.2], palp: [0.22, 0.32, 1.14], palpEnd: [0.32, 0.4, 1.5],
  legs: [
    { hip: [0.36, HIPS, 0.98], long: [1.32, 1.78, 1.52], foot: [2.46, 3.92], steep: 0.62, late: 0.07, bows: 0.8 },
    { hip: [0.44, HIPS, 0.8], long: [1.45, 1.9, 1.65], foot: [4.12, 2.26], steep: 0.6, late: 0, bows: 0.85 },
    { hip: [0.46, HIPS, 0.6], long: [1.2, 1.45, 1.28], foot: [3.44, -0.26], steep: 0.64, late: 0.05, bows: 0.65 },
    { hip: [0.4, HIPS, 0.42], long: [1.3, 1.55, 1.51], foot: [2.3, -2.6], steep: 0.58, late: 0, bows: 0.35 },
  ],
}, { reach: [0.36, 1.05], full: 38, stands: [0.7, 0.42], quickest: 11, lifts: [0.09, 0.2], takes: [0.04, 0.15], arm: 1.8, sole: 0.02, quick: 29 });
