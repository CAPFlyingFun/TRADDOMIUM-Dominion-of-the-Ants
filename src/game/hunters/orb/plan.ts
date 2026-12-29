/**
 * THE ORB WEAVER IN NUMBERS: a grown female of the garden spider of Hawaiʻi, *Argiope appensa*.
 *
 * WHERE THEY ARE FROM. How long she is comes from Joshua's workbook (5 to 25 mm, 15 typical). How long her legs are against that, piece by piece, is how it is with the females of *Argiope* as far as is generally known, and was not read off a
 * table: the first two pairs nearly twice as long as she and as long as each other, the last a little shorter, the third hardly half as long. Where that can be looked up stands in the notes on sizes that go with the pictures.
 *
 * All in cm, without legs, jaws and palps. SHE IS MADE FOR HER WEB: there she sits head down in its middle, her legs by twos along the four arms of an X. Whoever moves her says which way is up as for anybody else: on a web that is away from it,
 * on the side she sits on, and ahead is down. On the ground she can hardly do more than stand.
 *
 * Pure.
 */
import { frameOf } from '../spider/frame';

/** How long she is, cm. */
export const LONG = 1.5;

/** Where her hips are over what she stands on, cm. */
const HIPS = 0.19;

/** How she walks. On her web she is quick: its spokes are her paths. No leg goes to and fro more than seven times a second. */
export const { joints: JOINTS, legs: LEGS, gait: GAIT } = frameOf(LONG, {
  body: [0, 0.24, 0.43], abdomen: [0, 0.29, 0.17], jaw: [0.055, 0.215, 0.735], palp: [0.1, 0.2, 0.7], palpEnd: [0.128, 0.215, 0.835],
  legs: [
    { hip: [0.175, HIPS, 0.6], long: [0.84, 0.92, 1.07], foot: [1.12, 2.28], steep: 0.85, late: 0.06 },
    { hip: [0.245, HIPS, 0.475], long: [0.82, 0.88, 1.03], foot: [1.82, 1.32], steep: 0.85, late: 0 },
    { hip: [0.25, HIPS, 0.345], long: [0.5, 0.44, 0.52], foot: [1.18, 0.2], steep: 0.95, late: 0.05 },
    { hip: [0.19, HIPS, 0.225], long: [0.82, 0.75, 0.87], foot: [1.5, -1.08], steep: 0.85, late: 0 },
  ],
}, { reach: [0.18, 0.46], full: 15, stands: [0.74, 0.55], quickest: 7, lifts: [0.09, 0.17], takes: [0.064, 0.19], arm: 0.85, sole: 0.012, quick: 18 });
