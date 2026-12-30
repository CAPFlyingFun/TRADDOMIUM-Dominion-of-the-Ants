/**
 * THE GRASS SPIDER IN NUMBERS: a grown female of *Agelenopsis*, the funnel weavers of lawns and low bushes (Agelenidae).
 *
 * WHERE THEY ARE FROM. How long she is: females 10 to 20 mm, the usual one about 14 (en.wikipedia.org/wiki/Agelenopsis and mdc.mo.gov/discover-nature/field-guide/grass-spiders, read on December 29, 2026). From the same two: her front is
 * narrow at the head and has two dark bands along it, her abdomen is a long oval with a paler band down its middle, her eight eyes are small and all about alike, in two rows so bent that they look like three, and her hind spinnerets are long,
 * of two pieces, and stick out behind her where everybody sees them. Nobody here has read how long each piece of her legs is: they are slender, the last pair is the longest and the third the shortest, as with her whole family, and what
 * each is here is a guess made by that and by pictures of her.
 *
 * Joshua has no model of her. She is worked out like the wolf spider, whose build she has, but lighter, longer in the leg and higher on her feet: she runs on a sheet of silk, and very fast.
 *
 * All in cm, without legs, jaws, palps and spinnerets.
 *
 * Pure.
 */
import { frameOf } from '../spider/frame';

/** How long she is, cm. */
export const LONG = 1.6;

/** Where her hips are over what she stands on, cm. */
const HIPS = 0.24;

/** How she walks: four feet and four, in quick short strides. A funnel weaver is among the fastest spiders there are for her size. */
export const { joints: JOINTS, legs: LEGS, gait: GAIT } = frameOf(LONG, {
  body: [0, 0.27, 0.4], abdomen: [0, 0.27, 0.083], jaw: [0.064, 0.27, 0.77], palp: [0.128, 0.23, 0.72], palpEnd: [0.173, 0.3, 0.97],
  legs: [
    { hip: [0.21, HIPS, 0.557], long: [0.62, 0.78, 0.7], foot: [0.9, 1.9], steep: 0.74, late: 0.07 },
    { hip: [0.256, HIPS, 0.435], long: [0.58, 0.7, 0.62], foot: [1.4, 1.2], steep: 0.76, late: 0 },
    { hip: [0.262, HIPS, 0.3], long: [0.54, 0.62, 0.59], foot: [1.48, 0.2], steep: 0.78, late: 0.05 },
    { hip: [0.23, HIPS, 0.186], long: [0.68, 0.85, 0.92], foot: [1.2, -1.45], steep: 0.64, late: 0 },
  ],
}, { reach: [0.17, 0.5], full: 30, stands: [0.7, 0.46], quickest: 12, lifts: [0.07, 0.16], takes: [0.035, 0.13], arm: 0.8, sole: 0.012, quick: 26 });
