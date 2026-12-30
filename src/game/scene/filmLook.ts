/**
 * WHAT THE FILM FINISH DOES TO A COLOUR. Joshua's guide, its last step: "bloom
 * only on really bright things, a filmic tone curve, warm highlights and blue
 * shadows, a light vignette, a touch of lens fringing at the edges and fine
 * grain. Don't let the sky clip to white."
 *
 * The picture it is done to is the finished one, as it is on the screen: eight
 * bits, nothing brighter than white. So the curve can't bring back what was cut
 * off before; what it does is keep everything under white from here on, the glow
 * too: the dark deeper, grey where it was, what is brighter than grey brighter,
 * and the bright bent over so that white itself comes out just under white and
 * only a glow gets nearer. Colours are a little farther from grey than they were,
 * the dark a little cooler, and what the sun lights warmer, but never the sky.
 *
 * Everything is worked out twice from the same numbers (`FILM` in `settings.ts`):
 * here in plain arithmetic, for the tests and for anybody who wants to know what
 * a colour becomes, and as the text the chip runs (`FILM_GLSL`). Brightness is
 * "light", what is on the screen times itself, which is near enough to real light
 * and costs a multiplication to get and a root to undo.
 *
 * Pure.
 */
import type { MySettings } from '../mine';
import { FILM } from '../settings';
import { LETS_GLSL, takesLight } from './shaftLook';

export type Rgb = readonly [number, number, number];

/** How much each of red, green and blue counts for brightness. */
const LUMA: Rgb = [0.2126, 0.7152, 0.0722];
const luma = (c: Rgb): number => c[0] * LUMA[0] + c[1] * LUMA[1] + c[2] * LUMA[2];
/** A tint that leaves the brightness of grey as it was. */
const even = (c: Rgb): Rgb => {
  const l = luma(c);
  return [c[0] / l, c[1] / l, c[2] / l];
};
const COOL = even(FILM.cool), WARM = even(FILM.warm);

const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** 0 when it is off, else her strength: 1 is 100%. */
export function filmStrength(mine: Pick<MySettings, 'film' | 'filmStrength'>): number {
  return mine.film ? mine.filmStrength / 100 : 0;
}

/** The three numbers of the curve at a strength: where the dark begins to deepen, what all is multiplied by so that grey stays, and where the bright begins to bend. */
export function curveAt(strength: number): { readonly toe: number; readonly gain: number; readonly knee: number } {
  const toe = FILM.toe.at * strength, { grey } = FILM;
  const deep = toe <= 0 ? grey : (grey * (grey + toe * FILM.toe.slope)) / (grey + toe);
  return { toe, gain: grey / deep, knee: 1 - (1 - FILM.knee) * Math.min(strength, 2) };
}

/** Light in, light out. Never falls as the light grows, and never gets to 1. */
export function curve(light: number, strength = 1): number {
  const { toe, gain, knee } = curveAt(strength);
  const x = Math.max(0, light);
  const low = ((x * (x + toe * FILM.toe.slope)) / Math.max(x + toe, 1e-5)) * gain;
  const room = Math.max(1 - knee, 1e-4);
  return Math.min(low, knee) + room * (1 - Math.exp(-Math.max(low - knee, 0) / room));
}

/** How much of a spot's light is taken for the glow: nothing under `glow.from`, all of it at white. */
export function glowShare(light: number): number {
  const t = Math.min(1, Math.max(0, (light - FILM.glow.from) / (1 - FILM.glow.from)));
  return t * t;
}

/** What the corners lose: 0 in the middle, `corners.dark` in the very corner at 100%. `x`, `y`: 0..1 across and up the picture. */
export function cornerLoss(x: number, y: number, strength = 1): number {
  const far = Math.hypot(x * 2 - 1, y * 2 - 1) * Math.SQRT1_2;
  return strength * FILM.corners.dark * smooth(FILM.corners.from, 1, far);
}

/**
 * A colour of the screen, 0..1, as it comes out, without grain: `glow` is the light that reaches it from bright things near
 * it (`glowShare` of them, spread), `x`, `y` where it is in the picture, and `shaft` the sunlight in the air before it
 * (`scene/Shafts.ts`), which only what is dark gets. At strength 0 it is the colour it was, and the shaft.
 */
export function finished(screen: Rgb, strength = 1, glow: Rgb = [0, 0, 0], x = 0.5, y = 0.5, shaft: Rgb = [0, 0, 0]): Rgb {
  const own = screen.map((c) => c * c) as unknown as Rgb, dim = takesLight(luma(own));
  const light = own.map((c, i) => curve(c + glow[i] * FILM.glow.strength * strength + shaft[i] * dim, strength)) as unknown as Rgb;
  const l = luma(light), more = 1 + FILM.rich * strength * smooth(0, FILM.richFrom, l), rich = light.map((c) => Math.max(0, l + (c - l) * more)) as unknown as Rgb;
  const dark = 1 - smooth(FILM.shadows[0], FILM.shadows[1], l);
  const bright = smooth(FILM.lights[0], FILM.lights[1], l) * smooth(FILM.warms[0], FILM.warms[1], (rich[0] - rich[2]) / Math.max(l, 1e-4));
  const left = 1 - cornerLoss(x, y, strength);
  return rich.map((c, i) => Math.sqrt(Math.min(1, c * (1 + strength * (dark * (COOL[i] - 1) + bright * (WARM[i] - 1))) * left))) as unknown as Rgb;
}

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const vec3 = (c: Rgb): string => `vec3(${c.map(f).join(', ')})`;

/** Read by `finished()` below. Whoever uses it hands them in. */
export const FILM_UNIFORMS = /* glsl */ `
/** The glow, a quarter as fine as the picture, as it is on a screen. */
uniform sampler2D uGlow;
/** Her strength, 0 when it is off. */
uniform float uFilm;
/** The curve at that strength: toe, gain, knee. */
uniform vec3 uCurve;
/** Another grain for every picture. */
uniform vec2 uGrain;
/** How much of the way to the sun is open, a quarter as fine as the picture and as its root; and the most light that is, in the sun's colour. Nothing while there are no shafts. */
uniform sampler2D uShafts;
uniform vec3 uShaft;`;

/**
 * `finished(picture, at)`: a colour of the finished picture, as it is on the screen, and where it is in it, 0..1. What comes
 * back goes to the screen as it is. The same as `finished` above, and grain. `isFinished()`: is there anything to do at all?
 */
export const FILM_GLSL = /* glsl */ `
${LETS_GLSL}
bool isFinished() {
  return uFilm > 0.0 || uShaft.r + uShaft.g + uShaft.b > 0.0;
}
const vec3 FILM_LUMA = ${vec3(LUMA)};
vec3 filmCurve(vec3 light) {
  vec3 low = light * (light + uCurve.x * ${f(FILM.toe.slope)}) / max(light + uCurve.x, vec3(1e-5)) * uCurve.y;
  float room = max(1.0 - uCurve.z, 1e-4);
  return min(low, vec3(uCurve.z)) + room * (1.0 - exp(-max(low - uCurve.z, vec3(0.0)) / room));
}
vec3 finished(vec3 picture, vec2 at) {
  vec3 glow = texture2D(uGlow, at).rgb, own = picture * picture;
  float open = texture2D(uShafts, at).r;
  // The sun's shafts show in the air before what is dark. Sky has its own light.
  vec3 shaft = uShaft * (open * open) * takesLight(dot(own, FILM_LUMA));
  vec3 light = filmCurve(own + glow * glow * (${f(FILM.glow.strength)} * uFilm) + shaft);
  float l = dot(light, FILM_LUMA);
  // Every colour a little farther from grey, the dark ones less; then the dark cooler and what is bright and isn't blue warmer.
  light = max(vec3(l) + (light - l) * (1.0 + ${f(FILM.rich)} * uFilm * smoothstep(0.0, ${f(FILM.richFrom)}, l)), vec3(0.0));
  float dark = 1.0 - smoothstep(${f(FILM.shadows[0])}, ${f(FILM.shadows[1])}, l);
  float bright = smoothstep(${f(FILM.lights[0])}, ${f(FILM.lights[1])}, l) * smoothstep(${f(FILM.warms[0])}, ${f(FILM.warms[1])}, (light.r - light.b) / max(l, 1e-4));
  light *= 1.0 + uFilm * (dark * (${vec3(COOL)} - 1.0) + bright * (${vec3(WARM)} - 1.0));
  light *= 1.0 - uFilm * ${f(FILM.corners.dark)} * smoothstep(${f(FILM.corners.from)}, 1.0, length(at * 2.0 - 1.0) * ${f(Math.SQRT1_2)});
  float grain = fract(sin(dot(gl_FragCoord.xy + uGrain, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  // The darkest and the brightest keep still: black stays black, and nothing is pushed over white.
  return sqrt(min(light, vec3(1.0))) + grain * (${f(FILM.grain * 2)} * uFilm) * smoothstep(0.0, 0.02, l) * (1.0 - 0.75 * l);
}`;

/** What is taken out of the picture for the glow, on the chip: `glowShare` of a spot's light. */
export const GLOW_GLSL = /* glsl */ `
vec3 glowOf(vec3 picture) {
  vec3 light = picture * picture;
  float t = clamp((dot(light, ${vec3(LUMA)}) - ${f(FILM.glow.from)}) / ${f(1 - FILM.glow.from)}, 0.0, 1.0);
  return light * t * t;
}`;
