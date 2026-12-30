/**
 * NIGHT VISION, as Joshua wants it (2026-12-29): “Black or nearly black surfaces with thin neon-green outlines … Stronger nearby outlines that gradually fade with distance.” It is his Neon Borders lens from Sensor Studio
 * (“Neon Borders copy”: channel edges, 0 to 160, gamma 0.5, from #000000 to #00ff00 on black; `src/v2/filters/lens-shader.ts` there): how much of an edge there is, that to the power of 0.5, and a ramp from black to neon green.
 *
 * WHAT AN EDGE IS. His lens only has a camera's picture, so it finds edges in light and dark (Sobel). Here the chip also knows how far off every dot is, and that is a better thing to ask: it needs no light at all, so it works at
 * midnight and deep in a nest, and the ground's painted grains aren't edges. What is kept for each dot is one over how far off it is, and over anything flat, however it leans, that goes up by the same amount from dot to dot. So of
 * two dots on either side of one and that one itself the middle one is just between them on any flat thing, and stands out where something ends before what is behind it, or where it bends.
 *
 * WHERE IT IS TOO FAR FOR THAT (past the near picture, `TwoPass.ts`) hills and trees have the edges of his lens, by light and dark, whatever little light there is.
 *
 * Nothing shows that couldn't be seen: only what is drawn in the picture has a distance in it, and what stands behind something solid isn't in the picture.
 *
 * NOT EVERYTHING COUNTS THE SAME (Joshua and ChatGPT, 2026-12-29): an insect has all of its outline, what lies on the ground a quarter, a web next to none. Which kind a dot is of is known by what the thing is called (`kindOf`).
 *
 * Pure.
 */
import { NIGHT } from '../settings';

/** The top of his ramp. */
export const NEON = '#00ff00';

/** One over how far off a dot is, 1/cm, by what the chip has kept for it: 0 at the nearest there is, 1 at the farthest. */
export const nearness = (kept: number, nearest: number, farthest: number): number => 1 / nearest - kept * (1 / nearest - 1 / farthest);

/** How far a dot stands out before the two on either side of it, as a share of how near it is. 0 on anything flat. */
export const standsOut = (one: number, here: number, other: number): number => Math.max(0, 2 * here - one - other) / here;

/** The ramp of his lens: from nothing at `low` to everything at `high`, by the power of `curve`. */
export const ramp = (much: number, low: number, high: number): number => Math.min(1, Math.max(0, (much - low) / (high - low))) ** NIGHT.curve;

/** How strong an outline still is so far off, cm: all of it up to `whole`, and by `faint` only `least` of it. As far again is always as much less. */
export function fades(far: number): number {
  const { whole, faint, least } = NIGHT.fades, t = Math.min(1, Math.max(0, Math.log(far / whole) / Math.log(faint / whole)));
  return 1 + (least - 1) * t;
}

/** What a thing is, for how strong its outline is. In this order they are numbered: 0 is where nothing is drawn, and that is the sky. A `hunter` is an insect or a spider that has noticed her: nothing is called that, it is said of one while it is so. */
export const KINDS = ['sky', 'insect', 'rock', 'resource', 'anthill', 'stem', 'leaf', 'ground', 'silk', 'water', 'hunter'] as const;
export type Kind = (typeof KINDS)[number];

const NAMED: Readonly<Record<string, Kind>> = {
  terrain: 'ground', 'ground-detail': 'ground', 'nest mound': 'anthill', 'nest wall': 'anthill', 'tutorial anthill': 'anthill', beacon: 'rock',
  'moved-things': 'resource', 'food and water': 'resource', drops: 'water', ocean: 'water', freshwater: 'water', web: 'silk', cloth: 'silk',
  vegetation: 'leaf', tree: 'stem', twig: 'resource', stone: 'rock', rock: 'rock', ball: 'rock', stick: 'resource', scrap: 'resource', tuft: 'leaf',
};
/** By its own name, or that of whatever it belongs to, from itself outward. Whoever has none that is known is alive. */
export function kindOf(names: readonly string[]): Kind {
  for (const name of names) if (Object.hasOwn(NAMED, name)) return NAMED[name];
  return 'insect';
}

/** How strong the outline of a kind is before what is right behind it, and before what is far behind it, 0..1, by how strong she has it, %. */
export function strengths(kind: Kind, much: number): readonly [number, number] {
  const share = much / 100;
  if (kind === 'sky') return [0, 0];
  if (kind === 'ground') return [share, Math.max(share, Math.min(1, share * NIGHT.ridge))];
  return [share * ((NIGHT.within as Partial<Record<Kind, number>>)[kind] ?? 1), share];
}

/** Coming on, it spreads from her: how far it has got after so long, cm. As far again always takes as long. Infinity: it is everywhere. */
export const spreads = (seconds: number): number => (seconds >= NIGHT.comes.in ? Infinity : NIGHT.comes.from * (NIGHT.comes.to / NIGHT.comes.from) ** Math.max(0, seconds / NIGHT.comes.in));

const f = (n: number): string => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const { fades: FADES } = NIGHT;

/** The same on the chip. */
export const NIGHT_GLSL = /* glsl */ `
#define SILK ${KINDS.indexOf('silk')}
#define GROUND ${KINDS.indexOf('ground')}
#define WATER ${KINDS.indexOf('water')}
#define HUNTER ${KINDS.indexOf('hunter')}
uniform vec2 uStrong[${KINDS.length}];
/** One over how far off that dot is, 1/cm. */
float nearnessAt(vec2 at) {
  return uRange.x - texture2D(uKept, at).r * uRange.y;
}
float ramp(float much, float low, float high) {
  return pow(clamp((much - low) / (high - low), 0.0, 1.0), ${f(NIGHT.curve)});
}
float fades(float far) {
  return mix(1.0, ${f(FADES.least)}, clamp(log(max(far, 0.01) / ${f(FADES.whole)}) / ${f(Math.log(FADES.faint / FADES.whole))}, 0.0, 1.0));
}
float lightAt(vec2 at) {
  // As an eye sees it, and with that the dark parts count as much as the bright ones.
  return dot(texture2D(uPicture, at).rgb, vec3(0.299, 0.587, 0.114));
}
/** Sobel, as in his lens, against how light it is there at all: at night there is next to none. */
float lightEdge(vec2 at, vec2 d) {
  float tl = lightAt(at + d * vec2(-1.0, 1.0)), l = lightAt(at - vec2(d.x, 0.0)), bl = lightAt(at - d);
  float tr = lightAt(at + d), r = lightAt(at + vec2(d.x, 0.0)), br = lightAt(at + d * vec2(1.0, -1.0)), t = lightAt(at + vec2(0.0, d.y)), b = lightAt(at - vec2(0.0, d.y));
  float sum = tl + l + bl + tr + r + br + t + b;
  return length(vec2(tr + 2.0 * r + br - tl - 2.0 * l - bl, bl + 2.0 * b + br - tl - 2.0 * t - tr)) / (sum * 0.125 + ${f(NIGHT.light.dark)});
}
/** Which kind is there: its number is kept in the picture's alpha. */
int kindAt(vec2 at) {
  return int(texture2D(uPicture, at).a * 255.0 + 0.5);
}
float edgeAt(vec2 at) {
  int kind = kindAt(at);
  if (kind == 0) return 0.0;
  vec2 strong = uStrong[kind];
  float here = nearnessAt(at), far = 1.0 / here;
  if (kind == SILK) strong *= 1.0 - smoothstep(${f(NIGHT.silk.from)}, ${f(NIGHT.silk.to)}, far);
  // Seen flat, every wrinkle of the ground is a line, and toward the horizon they lie one upon another.
  if (kind == GROUND) strong *= 1.0 - ${f(NIGHT.flat.less)} * smoothstep(${f(NIGHT.flat.from)}, ${f(NIGHT.flat.to)}, far);
  // Where the near picture ends the ground ends too, and that is no edge.
  float reaches = 1.0 - smoothstep(${f(NIGHT.reach.from)}, ${f(NIGHT.reach.to)}, far), edge = 0.0;
  if (reaches > 0.0) {
    vec2 x = vec2(uDot.x, 0.0), y = vec2(0.0, uDot.y), a = uSlant, b = vec2(a.x, -a.y);
    vec4 out4 = max(vec4(0.0), 2.0 * here - vec4(
      nearnessAt(at + x) + nearnessAt(at - x), nearnessAt(at + y) + nearnessAt(at - y),
      nearnessAt(at + a) + nearnessAt(at - a), nearnessAt(at + b) + nearnessAt(at - b))) / here;
    float most = max(max(out4.x, out4.y), max(out4.z, out4.w));
    // Something ends here before what is behind it.
    edge = ramp(most, ${f(NIGHT.ends.low)}, ${f(NIGHT.ends.high)});
    // Or it only bends: that goes by how wide a dot is, and is told apart only near her.
    float bends = ramp(most / uWide, ${f(NIGHT.bends.low)}, ${f(NIGHT.bends.high)}) * ${f(NIGHT.bends.much)} * (1.0 - smoothstep(${f(NIGHT.bends.to * 0.4)}, ${f(NIGHT.bends.to)}, far));
    edge = max(edge * mix(strong.x, strong.y, smoothstep(${f(NIGHT.step.from)}, ${f(NIGHT.step.to)}, most)), bends * strong.x) * reaches * fades(far);
  }
  if (reaches < 1.0) edge = max(edge, (1.0 - reaches) * ramp(lightEdge(at, uFine), ${f(NIGHT.light.low)}, ${f(NIGHT.light.high)}) * ${f(FADES.least)} * strong.y);
  return edge;
}`;
