/**
 * THE ANT-MIMIC IN NUMBERS: a grown female of *Myrmarachne*, a jumping spider that passes for an ant.
 *
 * WHERE THEY ARE FROM. 4.75 to 6.1 mm for a female (Spiders of Europe, *M. formicaria*, araneae.nmbe.ch/speclsid/34782), 5.5 mm in the mean (*M. gisti*, pmc.ncbi.nlm.nih.gov/articles/PMC10926263). A high square head with a notch behind it and a
 * low narrow part after that, a stalk that is seen, an abdomen with a notch of its own, hind eyes that stand out over the sides of the head, thin legs of which the fourth are the longest (the Lucid key to the jumping spiders,
 * apps.lucidcentral.org). She walks on all eight legs, like any spider, and only when she stands, a tenth of a second at a time, do the first two go up and are feelers (Shamble and others 2017, pmc.ncbi.nlm.nih.gov/articles/PMC5524487).
 *
 * Joshua's model (`ant-mimic.glb`) has eight legs and two feelers on its head besides. A spider has no feelers, so here it is her first legs that do it.
 *
 * All in cm, without legs, jaws and palps. She stands high on her legs, as an ant does.
 *
 * Pure.
 */
import { frameOf } from '../spider/frame';

/** How long she is, cm. */
export const LONG = 0.55;

/** Where her hips are over the ground while she stands, cm. */
const HIPS = 0.094;

export const { joints: JOINTS, legs: LEGS, gait: GAIT } = frameOf(LONG, {
  body: [0, 0.112, 0.15], abdomen: [0, 0.108, 0.018], jaw: [0.018, 0.112, 0.262], palp: [0.034, 0.1, 0.255], palpEnd: [0.036, 0.112, 0.298],
  legs: [
    { hip: [0.036, HIPS, 0.205], long: [0.125, 0.145, 0.13], foot: [0.145, 0.385], steep: 0.98, late: 0.07 },
    { hip: [0.039, HIPS, 0.168], long: [0.105, 0.115, 0.1], foot: [0.205, 0.225], steep: 1.02, late: 0 },
    { hip: [0.039, HIPS, 0.112], long: [0.115, 0.13, 0.145], foot: [0.235, 0.055], steep: 1.0, late: 0.05 },
    { hip: [0.034, HIPS, 0.078], long: [0.16, 0.185, 0.205], foot: [0.235, -0.175], steep: 0.9, late: 0 },
  ],
}, { reach: [0.045, 0.12], full: 6, stands: [0.7, 0.5], quickest: 13, lifts: [0.022, 0.048], takes: [0.032, 0.11], arm: 0.2, sole: 0.006, quick: 8 });
