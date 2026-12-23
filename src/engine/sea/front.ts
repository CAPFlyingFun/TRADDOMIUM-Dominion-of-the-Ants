/**
 * WHERE THE SEA ENDS ON THE SAND, right now. Asked twice: by the shader that
 * draws the water's edge and its foam (`waterLook.ts`), and by whoever wants to
 * know if she stands in it (`SeaSwell.crestAt` gives the wave). Both work it out
 * from these same numbers, so she is in the water where the foam is and nowhere
 * else (Joshua, 2026-12-23: "the point which the speed slows down for being 'on
 * water' is not where the foam and water is").
 *
 * It is a depth, in world units: the water begins where the bed lies that far
 * under the sea's level. On a beach a unit of depth is a dozen along it.
 *
 * Pure.
 */
import type { WorldPoint } from '../world/coords';

/** Where it stands between two waves, and where a crest pushes it. A soft edge a step wide was no edge at all from an ant's height. */
export const FRONT_LOW = 0.95;
export const FRONT_HIGH = 0.3;
/** It never reaches the very level of the sea, where water and sand are one plane. */
export const FRONT_LEAST = 0.12;
/** The wave under it, trough to crest as −1 to 1, between which it runs from low to high. */
const RUNS_FROM = -0.6;
const RUNS_TO = 0.4;

/** The front isn't a line but tongues. They repeat after this many world units, both ways. */
export const TONGUES_REPEAT = 1040;
/** How often each goes over that stretch, along x and along z, how much depth it is worth, and where it starts. */
const TONGUES: readonly (readonly [number, number, number, number])[] = Object.freeze([
  [5, 7, 0.1, 0.4], [-7, 13, 0.09, 2.1], [19, 11, 0.08, 4.4], [-23, 17, 0.07, 1.2], [31, -29, 0.05, 5.3], [41, 37, 0.04, 3.3], [-61, 23, 0.03, 0.9],
]);

/** The deepest it ever stands: from here on there is always water. */
export const FRONT_DEEPEST = FRONT_LOW + TONGUES.reduce((sum, [, , much]) => sum + much, 0);

/** A coordinate folded into one stretch. The shader is given its middle folded like this: it can't hold the whole number. */
export const folded = (w: number): number => w - Math.floor(w / TONGUES_REPEAT) * TONGUES_REPEAT;

const ease = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The depth the water begins at, for the wave that is there (−1 trough … 1 crest). */
export function frontAt(crest: number, wx: number, wz: number): number {
  const x = (folded(wx) / TONGUES_REPEAT) * 2 * Math.PI, z = (folded(wz) / TONGUES_REPEAT) * 2 * Math.PI;
  let tongues = 0;
  for (const [a, b, much, from] of TONGUES) tongues += much * Math.sin(a * x + b * z + from);
  return Math.max(FRONT_LEAST, FRONT_LOW + (FRONT_HIGH - FRONT_LOW) * ease(RUNS_FROM, RUNS_TO, crest) + tongues);
}

/** The part of the sea's swell that is asked here (`world/sea/swell.ts`). */
export interface FrontSwell {
  crestAt(at: WorldPoint): number;
  heightAt(at: WorldPoint, depth: number): number;
}

/** Right behind its edge the water is a film on the sand, and this much deeper it stands at its full height: so she is lifted, not thrown. */
const FILM = 0.1;

/** The sea's surface over a bed so deep under its level, or null where there is none right now. */
export function waterOver(swell: FrontSwell, at: WorldPoint, depth: number): number | null {
  if (depth <= FRONT_LEAST) return null;
  const past = depth < FRONT_DEEPEST ? depth - frontAt(swell.crestAt(at), at.wx, at.wz) : FILM;
  if (past <= 0) return null;
  const level = swell.heightAt(at, depth);
  return past >= FILM ? level : -depth + ((level + depth) * past) / FILM;
}

/** The same in GLSL: `front` from `crest` and `frontXZ`, the place folded into one stretch; and `swash`, how far up it runs, 0 to 1. */
export const FRONT_GLSL = `float swash = smoothstep(${RUNS_FROM.toFixed(1)}, ${RUNS_TO.toFixed(1)}, crest);
            vec2 round_ = frontXZ * ${((2 * Math.PI) / TONGUES_REPEAT).toFixed(10)};
            float tongues = ${TONGUES.map(([a, b, much, from]) => `${much.toFixed(3)} * sin(${a.toFixed(1)} * round_.x + ${b.toFixed(1)} * round_.y + ${from.toFixed(2)})`).join(' + ')};
            float front = max(${FRONT_LEAST.toFixed(2)}, mix(${FRONT_LOW.toFixed(2)}, ${FRONT_HIGH.toFixed(2)}, swash) + tongues);`;
