/**
 * HOW WET A SPOT IS, and what that does to it. Water makes what it lies on darker and smoother; what is smooth throws the sun
 * back and shows a little of the sky (`shine.ts` is where that goes into the shaders). Three waters wet the ground:
 *
 * - THE SEA. Sand is soaked and dark to `WET_SAND.top` over the sea's level and dry `fade` higher: that is a height, the same
 *   for the fine ground and the island's sheet, and was there before any of this. It has a soft shine now.
 * - THE WATER'S EDGE. Right behind where the water ends just now there is a film on the sand, which is a mirror. Where the
 *   water ends is `engine/sea/front.ts`, the one sum the sea's shader and her feet go by, so the mirror runs up the sand
 *   under a crest and slides back after it with the foam.
 * - RAIN, in mm an hour from the weather. Ground darkens within half a minute of a shower and pales over minutes after it
 *   (`easeRainWetness`, the engine's own, which the island's sheet was made for and never given).
 *
 * The numbers are `WET` in `settings.ts`. What is here in TypeScript is in the shaders in GLSL, written out of the same
 * numbers below, so a test of these is a test of those.
 *
 * Only for the eye: nobody slips, sticks or drinks by it, so no two phones need to agree on it.
 *
 * Pure.
 */
import { easeRainWetness } from '../../engine/terrain/wetness';
import { WET, WET_SAND } from '../settings';

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (from: number, to: number, x: number): number => {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toFixed(4))));

/** How damp the sea keeps ground so high over its level, cm: 1 soaked, 0 dry. */
export function dampAt(height: number): number {
  return 1 - smooth(WET_SAND.top, WET_SAND.top + WET_SAND.fade, height);
}

/**
 * How much of a mirror the film behind the water's edge is, 0..1. `over`: cm above where the water ends just now.
 * `height`: cm over the sea's level, for no tongue of a crest gets higher than `film.top`. It goes on under the edge, to where
 * the bed is `film.drowned` deep: in a trough the water that is drawn stands lower than its edge, and the sand between was dry.
 */
export function filmAt(over: number, height: number): number {
  const { film } = WET;
  return smooth(-film.drowned[1], -film.drowned[0], height) * (1 - smooth(film.high, film.high + film.fade, over)) * (1 - smooth(film.top, film.top + film.topFade, height));
}

/** How wet rain of so many mm an hour makes the ground in the end, 0..1. */
export function rainOf(mmHr: number): number {
  return Number.isFinite(mmHr) ? clamp01(mmHr / WET.rain) : 0;
}

export interface Spot {
  /** cm over the sea's level. */
  readonly height: number;
  /** cm over where the water ends just now. Left out: far from any. */
  readonly over?: number;
  /** How wet the rain has made things, 0..1 (`Wetness.rain`). */
  readonly rain?: number;
}

export interface WetLook {
  /** How wet it is, 0 dry to 1 soaked: by this much it is darker and has a shine. */
  readonly wet: number;
  /** Of that, the mirror behind the water's edge. */
  readonly film: number;
  /** How dull its shine is, 0 a mirror to 1 chalk. */
  readonly rough: number;
}

/** A spot of ground: how wet, and how dull. The fine ground's shader does this sum for every dot (`WET_GROUND_GLSL`). */
export function wetAt({ height, over = Infinity, rain = 0 }: Spot): WetLook {
  const damp = dampAt(height), film = filmAt(over, height), showers = clamp01(rain) * WET.rainMost;
  return { wet: Math.max(damp, showers, film), film, rough: mix(mix(WET.rough.rain, WET.rough.damp, damp), WET.rough.film, film) };
}

/** The rain's wetness as it is just now. It is kept by whoever draws (`scene/World.ts`), and goes by the game's own time. */
export class Wetness {
  /** 0 dry .. 1 as wet as rain makes it. */
  rain = 0;
  private begun = false;

  /** `dt`: seconds of the game. Whoever comes into a shower finds the ground wet already: the first time it is as wet as that rain makes it. */
  update(rainMmHr: number, dt: number): number {
    if (!this.begun) {
      this.begun = true;
      return (this.rain = rainOf(rainMmHr));
    }
    return (this.rain = easeRainWetness(this.rain, rainOf(rainMmHr), dt));
  }
}

/** `dampAt` in GLSL, of a height `y`. */
export const dampGlsl = (y: string): string => `(1.0 - smoothstep(${f(WET_SAND.top)}, ${f(WET_SAND.top + WET_SAND.fade)}, ${y}))`;
/** `filmAt` in GLSL. */
export const filmGlsl = (over: string, y: string): string =>
  `(smoothstep(${f(-WET.film.drowned[1])}, ${f(-WET.film.drowned[0])}, ${y}) * (1.0 - smoothstep(${f(WET.film.high)}, ${f(WET.film.high + WET.film.fade)}, ${over})) * (1.0 - smoothstep(${f(WET.film.top)}, ${f(WET.film.top + WET.film.topFade)}, ${y})))`;
/** Above this no film is looked for, cm over the sea. */
export const FILM_CEILING = WET.film.top + WET.film.topFade;
