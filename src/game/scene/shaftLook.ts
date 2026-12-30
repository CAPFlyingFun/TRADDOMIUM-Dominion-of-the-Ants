/**
 * WHERE SHAFTS OF SUNLIGHT ARE, AND HOW STRONG. Joshua's guide: "March through
 * the air between the camera and every pixel ... and check at every step whether
 * the mountains block the sun, so you get real light shafts."
 *
 * At an ant's size what blocks the sun is a blade of grass, a stem, the edge of
 * a leaf: things a millimetre wide. The sun's shadow maps can't tell those
 * apart in the air (the island's has a dot for about every centimetre and
 * reaches 2.5 m, and the fine one round her is 13 cm wide), and how far a dot of
 * the picture is from the eye isn't kept anywhere a later step could read it: it
 * would take drawing everything once more to know. So the march is done in the
 * picture itself, which has every blade in it: from
 * each dot a short way toward where the sun stands in the picture, asking at each
 * step whether what is there lets light through, which is to say whether it is
 * bright sky near the sun. The air in front of something dark then has light in
 * it wherever the way to the sun is open, and none behind a stem: shafts, between
 * the blades, that turn as she turns. Nothing is lit that the sun doesn't reach
 * in the picture, so no shaft comes out of the ground or through a hill.
 *
 * Only what is dark and stands up against the sky gets them. Open sky has its
 * own light already, so the sky is never made brighter by this; and what she
 * looks down on is the ground a few centimetres before her, with no air in
 * between to be lit, so no beach is washed over under a low sun.
 *
 * It can only be done while the sun is in the picture or just outside it. With
 * the sun behind her there are none, and nothing is drawn or copied for them.
 *
 * Pure.
 */
import { SHAFTS } from '../settings';
import type { Vec3 } from '../vec';

const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** To this power the closeness to the sun is taken, so that `SHAFTS.round` degrees off it half is left. */
export const TIGHT = Math.log(0.5) / Math.log(Math.cos((SHAFTS.round * Math.PI) / 180));

export interface SunSeen {
  /** It is before the camera and not behind it. */
  readonly ahead: boolean;
  /** Where it is in the picture, 0..1 across and up; outside of that when it is out of the picture. */
  readonly x: number;
  readonly y: number;
  /** How far out of the picture, in halves of its height; 0 in it. */
  readonly out: number;
}

/**
 * Where the sun is in the picture. `way`: the way to it as the camera sees it, x to the right, y up, z toward the eye.
 * `halfHigh`: half the picture's height one unit ahead. `aspect`: its width over its height.
 */
export function sunInPicture(way: Vec3, halfHigh: number, aspect: number): SunSeen {
  if (way.z > -0.02) return { ahead: false, x: 0.5, y: 0.5, out: Infinity };
  const x = way.x / -way.z / (halfHigh * aspect), y = way.y / -way.z / halfHigh;
  return { ahead: true, x: x * 0.5 + 0.5, y: y * 0.5 + 0.5, out: Math.max(0, (Math.abs(x) - 1) * aspect, Math.abs(y) - 1) };
}

/**
 * How much of them there is, 0..1: none while the sun is down or behind cloud, fewer when it is high or out of the
 * picture. `elevation`: degrees over the horizon. `through`: how much of the sun the weather lets through.
 */
export function shaftShare(seen: SunSeen, elevation: number, through: number): number {
  if (!seen.ahead) return 0;
  const { rises, high, highShare, outside } = SHAFTS;
  const up = smooth(rises[0], rises[1], elevation), thin = 1 - (1 - highShare) * smooth(high[0], high[1], elevation);
  return Math.min(1, Math.max(0, through)) * up * thin * (1 - smooth(0, outside, seen.out));
}

/** How much light a dot of the picture lets through to what is behind it, by its own light, 0..1: sky does, a leaf doesn't. */
export function letsThrough(light: number): number {
  return smooth(SHAFTS.bright[0], SHAFTS.bright[1], light);
}

/** How much of a shaft's light a dot of the picture shows, by its own light, 0..1: a leaf against the light all of it, sky and sand none. */
export function takesLight(light: number): number {
  return 1 - smooth(SHAFTS.dark[0], SHAFTS.dark[1], light);
}

/** And by how steeply the eye looks up at it, as the rise over one unit ahead, 0 level: nothing she looks down on. */
export function standsUp(rise: number): number {
  return smooth(SHAFTS.ground[0], SHAFTS.ground[1], rise);
}

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/** `letsThrough`, `takesLight` and `standsUp` on the chip. */
export const LETS_GLSL = /* glsl */ `
float letsThrough(float light) {
  return smoothstep(${f(SHAFTS.bright[0])}, ${f(SHAFTS.bright[1])}, light);
}
float takesLight(float light) {
  return 1.0 - smoothstep(${f(SHAFTS.dark[0])}, ${f(SHAFTS.dark[1])}, light);
}
float standsUp(float rise) {
  return smoothstep(${f(SHAFTS.ground[0])}, ${f(SHAFTS.ground[1])}, rise);
}`;
