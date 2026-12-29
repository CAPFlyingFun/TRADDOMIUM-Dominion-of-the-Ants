/**
 * THE WOLF SPIDER IN NUMBERS: a grown female of the big Hawaiian one, *Lycosa* (or *Hogna*) *hawaiiensis*.
 *
 * WHERE THEY ARE FROM. How long she is: about an inch (National Park Service, Haleakalā, "Insects, Arachnids & Arthropods"), and 27.5 mm for one that was measured (Journal of Arachnology 13, p. 393). Nobody seems to have measured her legs, so
 * they are those of a relative of her build, *Lycosa macrophthalma*, piece by piece from the table in Nadolny 2020 (Zoosystematica Rossica 29 (2)), made longer as her body is. Where her eyes are and how big: *Rabidosa rabida*, the best
 * measured of all wolf spiders (Brady & McKinley 1994, Journal of Arachnology 22, p. 138): a row of four small ones, two big ones over them that look ahead, and two nearly as big far back on her head that look up and aside.
 *
 * Joshua's model of her (`wolf-spider.glb`) has the look to go by, brown with dark patches all over, but its first legs are half as long as the others, and it has no eyes. There the animal is right.
 *
 * All in cm, without legs, jaws and palps. She carries herself low, with her knees higher than her back.
 *
 * Pure.
 */
import { frameOf } from '../spider/frame';

/** How long she is, cm. */
export const LONG = 2.5;

/** Where her hips are over the ground while she stands, cm. */
const HIPS = 0.34;

/** How she walks: like every spider four feet and four, and she is made for running. At her fastest a leg goes to and fro nine times a second (*Cupiennius* does so five to eight times: Weihmann 2013). */
export const { joints: JOINTS, legs: LEGS, gait: GAIT } = frameOf(LONG, {
  body: [0, 0.42, 0.62], abdomen: [0, 0.42, 0.13], jaw: [0.1, 0.42, 1.2], palp: [0.2, 0.36, 1.13], palpEnd: [0.27, 0.47, 1.52],
  legs: [
    { hip: [0.33, HIPS, 0.87], long: [0.87, 1.1, 0.93], foot: [1.3, 2.8], steep: 0.76, late: 0.07 },
    { hip: [0.4, HIPS, 0.68], long: [0.79, 1.01, 0.92], foot: [2.05, 1.76], steep: 0.78, late: 0 },
    { hip: [0.41, HIPS, 0.47], long: [0.75, 0.9, 1.1], foot: [2.16, 0.3], steep: 0.8, late: 0.05 },
    { hip: [0.36, HIPS, 0.29], long: [0.99, 1.16, 1.49], foot: [1.72, -1.98], steep: 0.66, late: 0 },
  ],
}, { reach: [0.24, 0.66], full: 26, stands: [0.72, 0.5], quickest: 9, lifts: [0.12, 0.26], takes: [0.045, 0.16], arm: 1.1, sole: 0.022, quick: 26 });
