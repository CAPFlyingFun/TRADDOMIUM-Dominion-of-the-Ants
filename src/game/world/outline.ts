/**
 * THE ISLAND'S OUTLINE, for a small map of it: the coast as the survey has it, simplified (`scripts/nests.ts`). In the file
 * it is in whole metres, here in cm as everywhere, so it can be laid under any `WorldPoint`.
 *
 * Pure.
 */
import outline from '../data/outline.json';

/** Closed rings of `[wx, wz]`, cm: the last point joins the first again. The island is the first, islets come after it. North is −wz. */
export const OUTLINE: readonly (readonly (readonly [number, number])[])[] = Object.freeze(outline.rings.map((ring) => Object.freeze(ring.map(([x, z]) => Object.freeze([x * 100, z * 100] as const)))));
