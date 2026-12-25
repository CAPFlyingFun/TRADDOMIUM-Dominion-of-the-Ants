/**
 * THE GROUND'S SHADER. It paints what `paintOriginal.ts` paints, for far fewer looks at pictures, which is what a dot of the
 * close ground costs. Four things make the difference:
 *
 * - What changes slowly over the ground (which sort it is, how damp, how red, the broad lumps) is worked out at the corners of
 *   the fine mesh, a millimetre apart at her feet, and only blended in between. Farther than `CORNERS_TO` from the eye, and on
 *   the island's big sheet, each dot looks it up itself.
 * - Where one laying of a picture gives way to the next, the strip that needs both is narrow.
 * - Where the eye meets a pebble is found in fewer, better guesses, and the shade in fewer looks at the shadow maps.
 * - From her outward less and less is worked out, in the bands of `MATERIAL_LEVELS`. Each fades into the next.
 *
 * The big sheet is only ever plain here: the fine mesh reaches farther than any of the bands can be set to.
 */
import { MATERIALS, type MaterialName } from './materials';
import { PICTURES_GLSL, reads } from './Pictures';
import { SHEETS } from '../settings';
import { HABITAT_SIDE, HABITAT_STEP, LAYINGS, RISE } from './shape';
import { LAYER, LAYER_COUNT, TILE_SIDE, tiles } from './tiles';
import { colour, DEEP_TO, f, layerOf, LIGHT_GAIN, LITTER_FADE, ORDER, photoLay, PHOTO_NAMES, PHOTOS, PLAIN, STANDS } from './paintNumbers';

/** cm from the eye: nearer, the corners of the mesh are close enough together to know what each dot is. */
const CORNERS_TO = 40;
/** Steps down through a picture's shape before the last guess. */
const DEEP_STEPS = 5;

const deep = (name: MaterialName, wide = MATERIALS[name].repeat): string => f(Number(((MATERIALS[name].tall * (STANDS[name] ?? 1) * wide) / MATERIALS[name].repeat).toFixed(4)));
const slot = (name: (typeof ORDER)[number]): string => `uLay[${ORDER.indexOf(name)}]`;
/** Dots of a tile there are to a centimetre, as a power of two. */
const dots = (name: (typeof ORDER)[number]): string => f(Number(Math.log2(TILE_SIDE / LAYINGS[name].size).toFixed(4)));

/** What both the corners and the dots need to know of the ground. */
const LAND = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uTiles;
uniform sampler2DArray uHabitat;
uniform vec4 uLay[${ORDER.length}];
uniform vec2 uHabitatAt;
uniform vec3 uHeap;
#ifndef ONCE
/** Which sorts of ground a point is made of, all together 1. */
varying vec4 vSorts;
varying vec4 vNoise;
varying vec4 vWide;
/** How green the place is, how red and how damp, and how much of it is a nest's mound. */
varying vec4 vPlace;
/** The broad lumps and ripples: how they lean and how high they are. */
varying vec3 vBroad;
#endif

struct Land { vec4 sorts; vec4 noise; vec4 wide; vec4 place; };
const float STEEP[${LAYER_COUNT}] = float[${LAYER_COUNT}](${Array.from(tiles().steepest, (s) => s.toFixed(3)).join(', ')});
mat2 turned(vec4 lay) { return mat2(lay.x, -lay.y, lay.y, lay.x); }
/** A tile's lean, off the chip and turned the way it lies. */
vec2 leaning(vec4 t, vec4 lay, int layer) {
  vec2 g = (t.rg * 2.0 - 1.004) * STEEP[layer];
  return vec2(g.x * lay.x - g.y * lay.y, g.x * lay.y + g.y * lay.x);
}
float patchy(float share, float noise) { return clamp((share * 1.4 - 0.2 - noise) * 2.8 + 0.5, 0.0, 1.0); }
Land landAt(vec2 p, vec4 noise, vec4 wide) {
  vec2 hu = p * ${(1 / (HABITAT_SIDE * HABITAT_STEP)).toExponential(6)} + uHabitatAt;
  vec4 kind = textureLod(uHabitat, vec3(hu, 0.0), 0.0), tone = textureLod(uHabitat, vec3(hu, 1.0), 0.0);
  float rock = patchy(kind.g, noise.b);
  float sand = (1.0 - rock) * patchy(kind.r, noise.r);
  float litter = (1.0 - rock - sand) * patchy(kind.b, noise.g);
  // A nest's mound is what they brought up from below, whatever lies round it.
  float heap = uHeap.z > 0.0 ? 1.0 - smoothstep(uHeap.z * 0.74, uHeap.z * 1.03, distance(p, uHeap.xy) + 5.0 * (noise.r - 0.5)) : 0.0;
  vec3 sorts = vec3(sand, rock, litter) * (1.0 - heap);
  return Land(vec4(1.0 - sorts.x - sorts.y - sorts.z, sorts), noise, wide, vec4(kind.a, tone.r, tone.g, heap));
}
`;

/** The broad lumps and ripples of a place. `step_`: how far apart places are asked about, cm, as a power of two. No picture is read finer than that. */
const BROAD = /* glsl */ `
vec4 cornerTile(vec4 lay, int layer, vec2 p, float lod) { return textureLod(uTiles, vec3(turned(lay) * p + lay.zw, float(layer)), max(lod, 0.0)); }
vec3 broadAt(vec4 sorts, vec2 p, float step_) {
  float tall = dot(sorts, vec4(${f(RISE.soil.broad)}, ${f(RISE.sand.broad * 0.2)}, ${f(RISE.rock.broad)}, ${f(RISE.litter.broad)})), sand = sorts.y;
  vec4 a = cornerTile(${slot('broadA')}, ${LAYER.lumps}, p, step_ + ${dots('broadA')}), b = cornerTile(${slot('broadB')}, ${LAYER.lumps}, p, step_ + ${dots('broadB')});
  vec3 broad = vec3((leaning(a, ${slot('broadA')}, ${LAYER.lumps}) * 0.62 + leaning(b, ${slot('broadB')}, ${LAYER.lumps}) * 0.38) * tall, a.b * 0.62 + b.b * 0.38);
  if (sand > 0.004) {
    vec4 w = cornerTile(${slot('wind')}, ${LAYER.ripples}, p, step_ + ${dots('wind')});
    broad.xy += leaning(w, ${slot('wind')}, ${LAYER.ripples}) * (0.8 * ${f(RISE.sand.broad)} * sand);
    broad.z = mix(broad.z, w.b, sand * 0.7);
  }
  return broad;
}
`;

/** For the mesh's own corners: goes before its `main`. */
export const CORNER_HEAD = /* glsl */ `
${LAND}
${BROAD}
/** apart: how far the next corner is, cm. */
void corner(vec2 p, float apart) {
  float step_ = log2(apart);
  Land land = landAt(p, cornerTile(${slot('patch')}, ${LAYER.patch}, p, step_ + ${dots('patch')}), cornerTile(${slot('far')}, ${LAYER.patch}, p, step_ + ${dots('far')}));
  vSorts = land.sorts;
  vNoise = land.noise;
  vWide = land.wide;
  vPlace = land.place;
  vBroad = broadAt(land.sorts, p, step_);
}
`;
/** And in it, where the corner's place (`vGroundXZ`), its square's step and how far it bends onto the next one's lines are known. */
export const CORNER = 'corner(vGroundXZ, gStep * (1.0 + gBend));';
/** All of it a second time, a hair to one side, to see what it takes (`GROUND_PIECES`). */
export const CORNER_AGAIN = `{
  vec4 once = vSorts + vNoise + vWide + vPlace + vec4(vBroad, 0.0);
  corner(vGroundXZ + 0.01, gStep * (1.0 + gBend));
  vNoise += once * 1e-6;
}`;

/** What the close ground can be painted without, for finding out what it takes (Settings → DEV). */
export const GROUND_PIECES = ['depth', 'bumps', 'pictures', 'grain', 'sorts', 'slant', 'shadows', 'edges', 'corners'] as const;
export type GroundPiece = (typeof GROUND_PIECES)[number];

const HEAD = /* glsl */ `
${LAND}
uniform float uCut;
uniform sampler2D uContact;
uniform vec2 uContactAt;
uniform vec2 uStanding;
uniform sampler2D uSoil;
uniform sampler2D uSand;
uniform sampler2D uLava;
uniform sampler2D uLitter;
uniform sampler2D uMoss;
uniform vec4 uPhotoLay[${PHOTO_NAMES.length}];
varying vec2 vGroundXZ;
${PICTURES_GLSL}
struct GroundLook { vec3 colour; vec2 slope; float sun; vec2 rise; };

/** Which way the next dots lie, cm: evened out where few looks are to do. */
vec2 gx = vec2(0.0), gy = vec2(0.0);
/** Each dot looks for itself. */
Land landHere(vec2 p) {
  mat2 near = turned(${slot('patch')}), far = turned(${slot('far')});
  return landAt(p, textureGrad(uTiles, vec3(near * p + ${slot('patch')}.zw, ${f(LAYER.patch)}), near * gx, near * gy), textureGrad(uTiles, vec3(far * p + ${slot('far')}.zw, ${f(LAYER.patch)}), far * gx, far * gy));
}
`;

/** The colours a sort of ground has by itself, before any picture: a dark and a light end, and each grain somewhere between. */
const COLOURS = /* glsl */ `
  float grain = clamp(0.62 * fine.w + 0.38 * mid.w + 0.35 * (fine.z - 0.5) + 0.3 * (mid.z - 0.5), 0.0, 1.0);
  // The odd pale or dark grain sits at the ends of the scale, so its edge never shows as a ring.
  float pale = smoothstep(0.86, 1.05, fine.w), dark = 1.0 - smoothstep(0.0, 0.14, fine.w);
  float redder = clamp(tone.x + (wide.r - 0.5) * 0.5, 0.0, 1.0);
  // Where there is no picture its colours get their lights and darks from the grain, as deep as the ground's own.
  float under = 0.39 + 1.22 * grain;
  vec3 c = vec3(0.0);`;
const EARTH = /* glsl */ `
    vec3 earth = mix(mix(${colour(0x493524)}, ${colour(0x8f6f4d)}, grain), mix(${colour(0x4c2314)}, ${colour(0xa8603a)}, grain), redder);
    earth = mix(earth, ${colour(0xc4b08c)}, pale * 0.4);`;
// Sand is one colour made of many: it varies grain by grain and hardly at all from place to place.
const BEACH = /* glsl */ `
    float speck = clamp(fine.w + 0.1 * (mid.w - 0.5), 0.0, 1.0);
    vec3 beach = mix(${colour(0xb18e5c)}, ${colour(0xe8dbbd)}, smoothstep(0.0, 0.8, speck));
    beach = mix(beach, ${colour(0x6a5a47)}, dark * 0.4);
    beach = mix(beach, ${colour(0xf6efe2)}, pale * 0.6);`;
const STONE = /* glsl */ `
    float rust = 0.55 * clamp(tone.x * 1.2 - 0.2 + (noise.g - 0.5), 0.0, 1.0), lichen = 0.34 * smoothstep(0.72, 0.85, noise.r) * smoothstep(0.35, 0.7, mid.w);
    vec3 stone = mix(${colour(0x3b3835)}, ${colour(0x8d857a)}, grain);
    stone = mix(stone, ${colour(0x7a4a30)}, rust);
    stone = mix(stone, ${colour(0x9aa287)}, lichen);`;
const FLOOR = /* glsl */ `
    vec3 floor_ = mix(${colour(0x463325)}, ${colour(0x967048)}, clamp(0.72 * fine.w + 0.28 * mid.w + 0.35 * (fine.z - 0.5), 0.0, 1.0));
    floor_ = mix(floor_, ${colour(0xb99c6b)}, smoothstep(0.8, 1.0, mid.w) * 0.3);`;
const RUSTY = `mix(vec3(1.0), ${colour(0xa8603a)} / ${colour(0x8f6f4d)}, 0.6 * redder)`;

/** Slow changes of tone, plain ground's own brightness, and what grows there from farther off. */
const PLACE = /* glsl */ `
  c *= (0.78 + 0.44 * noise.b) * (0.86 + 0.28 * wide.b);
  c *= mix(1.0, 0.74, tone.y * (0.4 + 0.6 * noise.a) * (1.0 - rock));`;
const PLAINLY = `mix(1.0, rock + (soil + sand) * mix(${f(PLAIN.near)}, ${f(PLAIN.far)}, smoothstep(20.0, 70.0, away)) + litter * mix(${f(PLAIN.bareLitter)}, ${f(PLAIN.litter)}, uPhoto), bare)`;
const GROWN = /* glsl */ `
  // From farther off, what grows here colours the ground more than the dirt does.
  float far = smoothstep(250.0, 2600.0, away) * land.place.x * (1.0 - heap);
  if (far > 0.0) c = mix(c, mix(${colour(0x4d5a2a)}, ${colour(0x87904f)}, clamp(wide.a * 0.6 + noise.r * 0.4, 0.0, 1.0)), far * 0.8);
  c *= ${f(LIGHT_GAIN)};`;
const PARTS = /* glsl */ `
  vec4 noise = land.noise, wide = land.wide;
  vec2 tone = land.place.yz;
  float heap = land.place.w;`;

/** The island's big sheet, and a mound seen from far off: plain ground. */
export const FAR_GLSL = /* glsl */ `${HEAD}
GroundLook paintGround(vec2 p, vec2 slant, float away, vec3 sheet) {
  gx = dFdx(p);
  gy = dFdy(p);
  Land land = landHere(p);${PARTS}
  float soil = land.sorts.x, sand = land.sorts.y, rock = land.sorts.z, litter = land.sorts.w;
  const vec4 mid = vec4(0.0, 0.0, 0.45, 0.5), fine = vec4(0.0, 0.0, 0.5, 0.5);
  float sort = wide.a + 0.35 * (noise.a - 0.5), some = smoothstep(0.3, 0.42, sort), all = smoothstep(0.6, 0.72, sort);
  bare = 1.0;
${COLOURS}
  if (soil + litter > 0.0) {${EARTH}${FLOOR}
    if (uPhoto > 0.0) {
      vec3 pic = averageOf(uSoil) * ${f(MATERIALS.soil.lift)} * under;
      earth = mix(earth, pic * ${RUSTY}, uPhoto);
      floor_ = mix(floor_, pic * ${colour(0x967048)} / ${colour(0x8f6f4d)}, uPhoto);
    }
    c += earth * soil + floor_ * litter;
  }
  if (sand > 0.0) {${BEACH}
    if (uPhoto * some > 0.0) {
      vec3 average = averageOf(uSand);
      beach = mix(beach, mix(beach, average * ${f(MATERIALS.sand.lift)} * (0.7 + 0.6 * speck), mix(${f(MATERIALS.sand.own)}, 1.0, all)), uPhoto * some);
    }
    c += beach * sand;
  }
  if (rock > 0.0) {${STONE}
    if (uPhoto > 0.0) {
      vec3 pic = averageOf(uLava) * ${f(MATERIALS.lava.lift)} * under;
      pic = mix(pic, pic * ${colour(0x7a4a30)} / ${colour(0x645f58)}, rust);
      stone = mix(stone, mix(pic, ${colour(0x9aa287)}, lichen), uPhoto);
    }
    c += stone * rock;
  }
  float green = clamp(tone.y * 1.2 + 0.35 * land.place.x - 0.2, 0.0, 1.0) * smoothstep(0.5, 0.8, wide.g * 0.4 + noise.a * 0.6) * (1.0 - sand) * (1.0 - heap);
  if (green > 0.0) {
    vec3 film = mix(${colour(0x2c3513)}, ${colour(0x66742f)}, grain);
    if (uPhoto > 0.0) film = mix(film, averageOf(uMoss) * ${f(MATERIALS.moss.lift)} * mix(0.75, 1.25, grain), uPhoto);
    c = mix(c, film, green * 0.65);
  }${PLACE}
  // As the hollows between its grains come to, all together.
  float open = mix(0.5, 1.0, smoothstep(0.05, 0.6, fine.z)) * mix(mix(0.5, 1.0, smoothstep(0.02, 0.5, mid.z)), 0.94, sand * 0.85) * mix(mix(0.8, 1.05, 0.5), 1.0, sand * 0.6);
  c *= mix(open, mix(1.0, open, 0.35), uPhoto * (litter + sand * all)) * ${PLAINLY};
${GROWN}
  // Beyond the habitat map the sheet keeps its own colours, broken up.
  float gone = smoothstep(7000.0, 11500.0, away);
  if (gone > 0.0) c = mix(c, sheet * (0.72 + 0.35 * wide.r + 0.35 * wide.b), gone);
  return GroundLook(c, vec2(0.0), 1.0, vec2(0.0));
}
`;

/**
 * Less and less from her outward, for what is drawn close by: goes after `PICTURES_GLSL`. `sparing()` is asked once
 * `levels()` has been, and needs `uMatAt`.
 */
export const SPARING_GLSL = /* glsl */ `
/** The last centimetre of each band of the ground's work (reach.ts). */
uniform vec4 uMatAt;
/** 0 in the first band, 1 from the second on; and 1 from the third on. */
float simple = 0.0, few = 0.0;
void sparing() {
  simple = clamp((fromHer - uMatAt.x) / (0.25 * uMatAt.x), 0.0, 1.0);
  few = clamp((fromHer - uMatAt.y) / (0.25 * uMatAt.y), 0.0, 1.0);
  pics *= 1.0 - smoothstep(0.65, 1.05, fromHer / uMatAt.z);
  bare = max(bare, smoothstep(0.68, 1.02, fromHer / uMatAt.w));
  stands *= 1.0 - few;
}
/**
 * A dot seen at a slant is long and thin, and the chip looks at a picture as many times as it is longer than wide. Never
 * more than so many: what is left over is made up by looking softer across it, and only a little by looking
 * sharper along it, which shimmers as she walks.
 */
void even(inout vec2 dx, inout vec2 dy) {
  float x = length(dx), y = length(dy), long_ = max(x, y) / max(min(x, y), 1e-9), most = mix(mix(4.0, 2.0, simple), 1.0, few);
#ifdef WITHOUT_SLANT
  most = 1.0;
#endif
  if (long_ <= most) return;
  float q = long_ / most, less = pow(q, -0.15), more = q * less;
  if (x > y) { dx *= less; dy *= more; } else { dy *= less; dx *= more; }
}
/** A picture without its tiling showing: it is laid one way here and another there, and only a narrow strip needs both. up: how much it stands up. */
vec3 seamless(sampler2D map, float layer, vec2 at, vec2 dx, vec2 dy, float slow, float wide, float up) {
  float k = slow * 8.0, i = floor(k), part = k - i, strip = mix(0.1, 0.03, simple), over = 0.0;
  vec2 cx = coarse(dx), cy = coarse(dy), one = at + sin(vec2(3.0, 7.0) * (part < 0.5 ? i : i + 1.0)), two = one;
  vec3 pic = textureGrad(map, one, cx, cy).rgb;
  if (abs(part - 0.5) < strip) {
    // Its edge follows what is in the two.
    two = at + sin(vec2(3.0, 7.0) * (part < 0.5 ? i + 1.0 : i));
    vec3 other = textureGrad(map, two, cx, cy).rgb;
    float past = abs(part - 0.5) / strip;
    over = 0.5 * (1.0 - smoothstep(0.0, 0.9, past + clamp(0.6 * dot(pic - other, vec3(1.0)), -0.4, 0.4) * past));
    pic = mix(pic, other, over);
  }
#ifndef WITHOUT_BUMPS
  if (up > 0.02) {
    lean(layer, one, dx, dy, cx, cy, wide, up * (1.0 - over));
    if (over > 0.05) lean(layer, two, dx, dy, cx, cy, wide, up * over);
  }
#endif
  return pic;
}
`;

/** What a point of the fine ground looks like, all of it worked out: once `sparing()` has been asked and `gx` and `gy` are known. With `ONCE` it is painted flat, for `Sheets.ts`: as it lies, seen by nobody. */
const WORKED_OUT = /* glsl */ `
#ifdef ONCE
${BROAD}
/** How the ground leans where its pictures lie flat, and how high the picture is that there is most of, 0..1. */
vec2 flatSlope = vec2(0.0);
float height = 0.5;
float heightOf(float layer, vec4 lay, vec2 p, float slow) {
  mat2 m = turned(lay);
  float k = slow * 8.0;
  return mix(0.5, textureGrad(uRelief, vec3(m * p + lay.zw + sin(vec2(3.0, 7.0) * floor(k + 0.5)), layer), m * gx, m * gy).z, smoothstep(0.0, 0.2, abs(fract(k) - 0.5)));
}
#endif
/** Add a share of one tile to a running total: its lean, then its height and its grains' own shades. */
void lay(inout vec4 sum, float share, vec4 at, int layer, float tall, vec2 p) {
  if (share < 0.02) return;
  mat2 m = turned(at);
  vec4 t = textureGrad(uTiles, vec3(m * p + at.zw, float(layer)), m * gx, m * gy);
  sum += vec4(leaning(t, at, layer) * tall, t.b, t.a) * share;
}
/** One of the island's pictures, laid on the ground. The light feels much of its shape, and none past flat_ cm. */
vec3 photo(sampler2D map, float layer, vec4 lay, vec2 p, float slow, float away, float much, float flat_) {
#ifdef WITHOUT_PICTURES
  return averageOf(map);
#else
  if (pics <= 0.0) return averageOf(map);
  mat2 m = turned(lay);
  vec3 pic = seamless(map, layer, m * p + lay.zw, m * gx, m * gy, slow, 1.0 / length(lay.xy), much * pics * stands * (1.0 - smoothstep(flat_ * 0.3, flat_, away)));
  return pics < 1.0 ? mix(averageOf(map), pic, pics) : pic;
#endif
}
uniform float uShapeSide;
/**
 * How far to look aside for what is really seen at a point, and how high that is, 0..1 (z). slant is how far along the
 * ground a line to the eye goes for each cm it rises. The line is followed down from the top of the picture's shape until
 * it is under it, and the spot in between is where they meet: where a straight slope between the two would meet it. The
 * shape is read a little blurred: grains of grains have no sides worth seeing, and their sides would crawl.
 */
vec3 before(float layer, vec4 lay, float tall, vec2 p, vec2 slant, float slow) {
  mat2 m = turned(lay);
  float k = slow * 8.0, lod = uShapeSide + 1.0 + 0.5 * log2(max(dot(gx, gx), dot(gy, gy)) * dot(lay.xy, lay.xy));
  vec2 at = m * p + lay.zw + sin(vec2(3.0, 7.0) * floor(k + 0.5)), by = m * slant * tall;
  float line = 1.0, over = 1.0, was = 0.0, high = 0.0;
  for (int i = 0; i < ${DEEP_STEPS}; i++) {
    high = textureLod(uRelief, vec3(at + by * (line - 0.5), layer), lod).z;
    if (high >= line) break;
    over = line;
    was = high;
    line -= ${f(1 / DEEP_STEPS)};
  }
  // Under it here, over it a step before. One straight guess between the two, and one more from there.
  float a = over - was, b = high - line;
  if (line < 1.0 && a + b > 0.0) {
    float guess = mix(over, line, a / (a + b));
    float there = textureLod(uRelief, vec3(at + by * (guess - 0.5), layer), lod).z;
    if (there >= guess) { b = there - guess; line = guess; } else { a = guess - there; over = guess; }
    line = mix(over, line, clamp(a / max(a + b, 1e-4), 0.0, 1.0));
  }
  // Where one laying gives way to the next there is no telling which is before which.
  float sure = smoothstep(0.0, 0.2, abs(fract(k) - 0.5));
  return vec3(slant * (line - 0.5) * tall * sure, mix(0.5, line, sure));
}

GroundLook workedOut(vec2 p, vec2 slant, float away) {
#ifdef ONCE
  Land land = landHere(p);
  vec3 vBroad = broadAt(land.sorts, p, log2(max(gx.x, 1e-4)));
#else
  Land land = Land(vSorts, vNoise, vWide, vPlace);
  if (away > ${f(CORNERS_TO)}) land = landHere(p);
#endif${PARTS}
  vec4 sorts = land.sorts;
#ifdef WITHOUT_SORTS
  sorts = step(max(max(sorts.x, sorts.y), max(sorts.z, sorts.w)), sorts);
#endif
  float little = 0.15 * simple * (1.0 - bare);
  if (little > 0.0) {
    // A sort there is only a little of is left to the others.
    sorts = max(sorts - little, 0.0);
    sorts /= dot(sorts, vec4(1.0));
  }
  float soil = sorts.x, sand = sorts.y, rock = sorts.z, litter = sorts.w;
  float strong = 0.7 + 0.5 * noise.b;

  // Which of its three sands a beach is here, and how much of the ground's fine grain is in a picture that has its own.
  float sort = wide.a + 0.35 * (noise.a - 0.5);
  float some = smoothstep(0.3, 0.42, sort), all = smoothstep(0.6, 0.72, sort);
  float drawn = uPhoto * (litter + sand * all);

  // Close to, the ground has depth: everything below is asked for where the eye really meets it.
  float high = 0.5;
#ifdef ONCE
  if (uPhoto * uDeep > 0.0) {
    float most = max(max(soil, sand * all), max(rock, litter));
    height = most == litter ? heightOf(${layerOf('litter')}, ${photoLay('litter')}, p, noise.b) : most == soil ? heightOf(${layerOf('soil')}, ${photoLay('soil')}, p, noise.b)
      : most == rock ? heightOf(${layerOf('lava')}, ${photoLay('lavaClose')}, p, noise.g) : heightOf(${layerOf('sand')}, ${photoLay('sand')}, p, noise.b);
  }
  // How far it stands up is for whoever looks at it to say.
  stands = uDeep;
#elif !defined(WITHOUT_DEPTH)
  if (uPhoto * stands * pics > 0.0 && away < ${f(DEEP_TO)}) {
    float most = max(max(soil, sand * all), max(rock, litter)), share = uPhoto * stands * smoothstep(0.45, 0.8, most) * (1.0 - smoothstep(${f(DEEP_TO * 0.4)}, ${f(DEEP_TO)}, away));
    if (share > 0.01) {
      vec3 to = most == litter ? before(${layerOf('litter')}, ${photoLay('litter')}, ${deep('litter')}, p, slant, noise.b)
        : most == soil ? before(${layerOf('soil')}, ${photoLay('soil')}, ${deep('soil')}, p, slant, noise.b)
        : most == rock ? before(${layerOf('lava')}, ${photoLay('lavaClose')}, ${deep('lava', PHOTOS.lavaClose.size)}, p, slant, noise.g)
        : before(${layerOf('sand')}, ${photoLay('sand')}, ${deep('sand')}, p, slant, noise.b);
      p += to.xy * share;
      high = mix(0.5, to.z, share);
    }
  }
#endif

  // Each a lean, then how high it is, then its grains' own shades.
  vec4 mid = vec4(0.0, 0.0, 0.45, 0.5), fine = vec4(0.0, 0.0, 0.5, 0.5);
  vec2 slope = vec2(0.0);
  float hollow = 0.5, nook = 1.0;
#ifndef WITHOUT_GRAIN
  if (bare < 1.0) {
    vec4 m = vec4(0.0), n = vec4(0.0);
    float strip = mix(0.05, 0.01, simple), swap = smoothstep(0.5 - strip, 0.5 + strip, noise.a);
    for (int k = 0; k < 2; k++) {
      float part = k == 0 ? 1.0 - swap : swap;
      if (part < 0.02) continue;
      vec4 at = uLay[3 + k];
      lay(m, part * soil, at, ${LAYER.midSoil}, ${f(RISE.soil.mid)}, p);
      lay(m, part * sand, at, ${LAYER.midSand}, ${f(RISE.sand.mid)}, p);
      lay(m, part * rock, at, ${LAYER.midRock}, ${f(RISE.rock.mid)}, p);
      lay(m, part * litter, at, ${LAYER.midLitter}, ${f(RISE.litter.mid)}, p);
    }
    float is = 1.0 - bare, near = 1.0 - smoothstep(120.0, 260.0, away);
    slope = (vBroad.xy + m.xy) * is * strong;
#ifdef ONCE
    flatSlope = slope;
#endif
    hollow = mix(vBroad.z, 0.5, bare);
    mid.zw = mix(m.zw, mid.zw, bare);
    if (near > 0.0) {
      lay(n, soil, ${slot('fine')}, ${LAYER.fineSoil}, 0.066, p);
      lay(n, sand, ${slot('fine')}, ${LAYER.fineSand}, 0.05, p);
      lay(n, rock, ${slot('fine')}, ${LAYER.fineRock}, 0.045, p);
      lay(n, litter, ${slot('fine')}, ${LAYER.fineLitter}, 0.055, p);
      fine.zw = mix(vec2(0.5), n.zw, near * is);
#ifdef ONCE
      flatSlope += n.xy * near * is;
#endif
      slope += n.xy * near * is * (1.0 - 0.5 * drawn * stands);
      // Closer still, the grains have grains.
      float close = (1.0 - smoothstep(12.0, 40.0, away)) * is * (1.0 - simple);
      if (close > 0.01) {
        vec4 tiny = vec4(0.0);
        lay(tiny, soil + litter, ${slot('tiny')}, ${LAYER.fineSoil}, 0.026, p);
        lay(tiny, sand, ${slot('tiny')}, ${LAYER.fineSand}, 0.018, p);
        lay(tiny, rock, ${slot('tiny')}, ${LAYER.fineRock}, 0.016, p);
        slope += tiny.xy * close * (1.0 - 0.7 * drawn * stands);
#ifdef ONCE
        flatSlope += tiny.xy * close;
#endif
        fine.w += (tiny.w - 0.5) * 0.55 * close;
        nook = mix(1.0, mix(0.5, 1.12, smoothstep(0.1, 0.7, tiny.z)), close);
      }
    }
  }
#endif
${COLOURS}
  // The soil's own picture, in place of the earthy colour. Red dirt is the same picture, tinted; so is the floor under
  // trees from further off than its leaves can be told apart, where they would only show as a pattern.
  float litterFar = smoothstep(${f(LITTER_FADE[0])}, ${f(LITTER_FADE[1])}, away), dirt = soil + litter * litterFar;
  vec3 ground = vec3(0.0);
  if (uPhoto * dirt > 0.02) ground = photo(${reads('soil')}, ${photoLay('soil')}, p, noise.b, away, uPhoto * dirt, 200.0) * ${f(MATERIALS.soil.lift)} * mix(under, mix(0.72, 1.28, mid.w), pics);
  if (soil > 0.0) {${EARTH}
    if (uPhoto * dirt > 0.02) earth = mix(earth, ground * ${RUSTY}, uPhoto);
    c += earth * soil;
  }
  if (litter > 0.02) {${FLOOR}
    if (uPhoto * litterFar > 0.0) floor_ = mix(floor_, ground * ${colour(0x967048)} / ${colour(0x8f6f4d)}, uPhoto);
    // Under trees, close to: scraps of leaves, stalks and root hairs over the dirt, stained by it.
    if (uPhoto * (1.0 - litterFar) > 0.0) {
      vec3 pic = photo(${reads('litter')}, ${photoLay('litter')}, p, noise.b, away, uPhoto * litter * (1.0 - litterFar), 240.0) * ${f(MATERIALS.litter.lift)} * mix(under, mix(0.75, 1.25, mid.w), pics);
      floor_ = mix(floor_, pic * vec3(1.02, 0.85, 0.68), uPhoto * (1.0 - litterFar));
    }
    c += floor_ * litter;
  }
  if (sand > 0.02) {${BEACH}
    if (uPhoto * some > 0.0) {
      vec3 average = averageOf(uSand), pic = photo(${reads('sand')}, ${photoLay('sand')}, p, noise.b, away, uPhoto * sand * mix(0.35 * some, 1.0, all), 200.0);
      // Three sands, a step or two across, each about a third of a beach: the grains' own colours alone, the picture as a
      // tint on them, and the picture alone, whose grains are finer.
      beach = mix(beach, mix(beach * against(pic, average), pic * ${f(MATERIALS.sand.lift)} * mix(0.7 + 0.6 * speck, 1.0, pics), mix(${f(MATERIALS.sand.own)}, 1.0, all)), uPhoto * some);
    }
    c += beach * sand;
  }
  if (rock > 0.02) {${STONE}
    if (uPhoto > 0.0) {
      vec3 average = averageOf(uLava), pic = photo(${reads('lava')}, ${photoLay('lava')}, p, noise.b, away, uPhoto * rock, 700.0);
      // From a few strides away the same picture again, small, so there is always something fine to see.
      float close = (1.0 - smoothstep(60.0, 220.0, away)) * (1.0 - few);
      if (close * pics > 0.0) pic *= mix(vec3(1.0), against(photo(${reads('lava')}, ${photoLay('lavaClose')}, p, noise.g, away, 0.7 * close * uPhoto * rock, 220.0), average), 0.7 * close);
      // The red of the place, and its lichen, as they were.
      pic *= ${f(MATERIALS.lava.lift)} * mix(under, mix(0.8, 1.2, mid.w), pics);
      pic = mix(pic, pic * ${colour(0x7a4a30)} / ${colour(0x645f58)}, rust);
      stone = mix(stone, mix(pic, ${colour(0x9aa287)}, lichen), uPhoto);
    }
    c += stone * rock;
  }

  // Moss and algae creep into the damp hollows.
  float green = clamp(tone.y * 1.2 + 0.35 * land.place.x - 0.2, 0.0, 1.0) * smoothstep(0.5, 0.8, wide.g * 0.4 + noise.a * 0.6) * (1.0 - sand) * (1.0 - heap);
  if (green > 0.01) {
    vec3 film = mix(${colour(0x2c3513)}, ${colour(0x66742f)}, grain);
    if (uPhoto > 0.0) film = mix(film, photo(${reads('moss')}, ${photoLay('moss')}, p, noise.g, away, 0.5 * uPhoto * green, 120.0) * ${f(MATERIALS.moss.lift)} * mix(0.75, 1.25, grain), uPhoto);
    c = mix(c, film, green * 0.65);
  }${PLACE}
  // Hollows between grains, crumbs and lumps see less of the sky.
  float open = mix(0.5, 1.0, smoothstep(0.05, 0.6, fine.z)) * mix(mix(0.5, 1.0, smoothstep(0.02, 0.5, mid.z)), 0.94, sand * 0.85) * mix(mix(0.8, 1.05, hollow), 1.0, sand * 0.6);
  c *= mix(open * nook, mix(1.0, open, 0.35), drawn);
  // And the low places of the picture itself. Those that were drawn have it in their colour already.
  c *= mix(1.0, mix(0.55, 1.16, smoothstep(0.12, 0.85, high)), smoothstep(0.0, 0.02, abs(high - 0.5)) * mix(0.9, 0.35, drawn));
  // Plain, each sort of ground is as bright as its grain, whose small shadows it no longer has.
  c *= ${PLAINLY};
#ifndef ONCE
${GROWN}
#endif
  return GroundLook(c, slope, 1.0, rise);
}
`;

/** The fine ground round her, all of it worked out for every dot of every picture. */
export const NEAR_GLSL = /* glsl */ `${HEAD}
${SPARING_GLSL}
${WORKED_OUT}
GroundLook paintGround(vec2 p, vec2 slant, float away, vec3 sheet) {
  sparing();
  gx = dFdx(p);
  gy = dFdy(p);
  even(gx, gy);
  return workedOut(p, slant, away);
}
`;

/** cm across a dot of each sheet, how far round her a sheet is to be read, and from where on the next one comes in. */
export const SHEET_TEXELS = Object.freeze(Array.from({ length: SHEETS.count }, (_, k) => SHEETS.finest * (k < SHEETS.count - 1 ? 2 ** k : SHEETS.last)));
const LAST = SHEETS.count - 1;
const PACK = /* glsl */ `
/** How a slope lies in a byte: finely where it is gentle. */
vec4 packed(vec4 s) { return 0.5 + 0.5 * s / (abs(s) + ${f(SHEETS.gentle)}); }
vec4 unpacked(vec4 b) { vec4 q = b * 2.0 - 1.0; return ${f(SHEETS.gentle)} * q / max(1.0 - abs(q), 0.02); }
`;

/** Painting it: what is worked out of a point goes down as two dots, its colour and height and its two slopes. */
export const ONCE_VERTEX = /* glsl */ `
/** Where the sheet's first dot would be, from her, if it lay on without an end from this patch. */
attribute vec2 aFrom;
flat varying vec2 vFrom;
void main() {
  vFrom = aFrom;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
export const ONCE_FRAGMENT = /* glsl */ `
#define ONCE
layout(location = 0) out vec4 outLook;
layout(location = 1) out vec4 outLean;
${HEAD}
${SPARING_GLSL}
${WORKED_OUT}
${PACK}
flat varying vec2 vFrom;
/** How wide a dot is. For whom it is painted: how far from her, and from the eye. */
uniform float uTexel;
uniform vec2 uFor;
void main() {
  vec2 p = vFrom + gl_FragCoord.xy * uTexel;
  // Read a little sharper than a dot is wide: it is blended once more with its neighbours when it is looked at.
  gx = vec2(uTexel * ${f(SHEETS.sharper)}, 0.0);
  gy = vec2(0.0, uTexel * ${f(SHEETS.sharper)});
  levels(uFor.x);
  sparing();
  GroundLook look = workedOut(p, vec2(0.0), uFor.y);
  // The pictures' own bumps, as \`raised\` would tilt the light by them.
  vec2 lift = look.rise / gx.x;
  lift *= sqrt(1.0 + dot(look.slope, look.slope)) / (1.0 + length(lift) * 0.35);
  // A byte is a coarse step in the dark: which side of it a dot falls on is left to chance, or plain ground would have contours.
  float chance = fract(52.9829189 * fract(dot(mod(gl_FragCoord.xy, 256.0), vec2(0.06711056, 0.00583715)))) - 0.5;
  outLook = vec4(sqrt(max(look.colour, 0.0) / ${f(SHEETS.brightest)}) + chance / 255.0, height);
  outLean = packed(vec4(look.slope + lift, flatSlope));
}
`;

/** The same point read from the sheets `Sheets.ts` keeps painted. What goes by the eye is worked out here: depth, shadows, light. */
const OFF_SHEETS = /* glsl */ `
${PACK}
uniform sampler2DArray uSheets;
uniform sampler2DArray uLeans;
/** Where she is on each sheet, how much of it a centimetre is, and how far round her it is to be read. */
uniform vec4 uSheetAt[${SHEETS.count}];
/** From where on the next one comes in, cm. */
uniform float uSheetIn[${SHEETS.count}];
/** The middle of them all, from her. */
uniform vec2 uSheetMid;
/** The finest there is just now. */
uniform float uFinest;
vec3 onSheet(int k, vec2 p) { return vec3(p * uSheetAt[k].z + uSheetAt[k].xy, float(k)); }
/** \`before\`, off the sheets. */
vec3 meets(int k, float tall, vec2 p, vec2 slant) {
  vec2 by = slant * tall;
  float line = 1.0, over = 1.0, was = 0.0, high = 0.0;
  for (int i = 0; i < ${DEEP_STEPS}; i++) {
    high = textureLod(uSheets, onSheet(k, p + by * (line - 0.5)), 0.0).a;
    if (high >= line) break;
    over = line;
    was = high;
    line -= ${f(1 / DEEP_STEPS)};
  }
  float a = over - was, b = high - line;
  if (line < 1.0 && a + b > 0.0) {
    float guess = mix(over, line, a / (a + b));
    float there = textureLod(uSheets, onSheet(k, p + by * (guess - 0.5)), 0.0).a;
    if (there >= guess) { b = there - guess; line = guess; } else { a = guess - there; over = guess; }
    line = mix(over, line, clamp(a / max(a + b, 1e-4), 0.0, 1.0));
  }
  return vec3(by * (line - 0.5), line);
}
GroundLook offSheets(vec2 p, vec2 slant, float away) {
  // A dot seen at a slant is long and thin: it is so many looks in a row, and what is left over looks softer (\`even\`).
  float x = length(gx), y = length(gy), long_ = max(x, y), short_ = max(min(x, y), 1e-9), most = mix(mix(4.0, 2.0, simple), 1.0, few);
#ifdef WITHOUT_SLANT
  most = 1.0;
#endif
  float q = long_ / (short_ * most), dot_ = q <= 1.0 ? short_ : long_ * pow(q, -0.15) / most;
  int looks = int(clamp(ceil(long_ / short_ - 0.35), 1.0, ceil(most - 0.05)));

  // Which sheet: by how fine a dot is, by how far round her each reaches, and by what is painted already.
  float natural = log2(dot_ * ${f(1 / SHEETS.finest)}) - mix(${f(SHEETS.finer)}, ${f(SHEETS.finerLong)}, clamp(q - 1.0, 0.0, 1.0)), blurred = log2(max(long_ / most, short_) * ${f(1 / SHEETS.finest)}) + 1.0;
  int k = 0;
  vec2 off = abs(p - uSheetMid);
  float out_ = max(off.x, off.y);
  for (int i = 0; i < ${LAST}; i++) if (out_ >= uSheetAt[i].w) k = i + 1;
  float ring = k < ${LAST} ? float(k) + clamp((out_ - uSheetIn[k]) / (uSheetAt[k].w - uSheetIn[k]), 0.0, 1.0) : float(k);
  if (natural > ${f(LAST - 1)}) natural = ${f(LAST - 1)} + (natural - ${f(LAST - 1)}) * ${f(Number((1 / (Math.log2(SHEETS.last) - LAST + 1)).toFixed(4)))};
  natural = max(natural, 0.0);
  float lod = min(max(max(floor(natural) + smoothstep(0.2, 0.85, fract(natural)), ring), uFinest), ${f(LAST)});
  k = min(int(lod), ${LAST - 1});
  float part = lod - float(k);

  float high = 0.5, drawn = 0.0;
#ifndef WITHOUT_DEPTH
  if (uPhoto * stands * pics > 0.0 && away < ${f(DEEP_TO)}) {
    // Off the mesh's corners, as it always was: these are not on the sheets.
    float sort = vWide.a + 0.35 * (vNoise.a - 0.5), all = smoothstep(0.6, 0.72, sort), soil = vSorts.x, sand = vSorts.y * all, rock = vSorts.z, litter = vSorts.w;
    float most_ = max(max(soil, sand), max(rock, litter)), share = uPhoto * stands * smoothstep(0.45, 0.8, most_) * (1.0 - smoothstep(${f(DEEP_TO * 0.4)}, ${f(DEEP_TO)}, away));
    drawn = uPhoto * (litter + sand);
    if (share > 0.01) {
      float tall = most_ == litter ? ${deep('litter')} : most_ == soil ? ${deep('soil')} : most_ == rock ? ${deep('lava', PHOTOS.lavaClose.size)} : ${deep('sand')};
      vec3 to = meets(clamp(int(max(lod, blurred) + 0.5), 0, ${LAST - 1}), tall, p, slant);
      p += to.xy * share;
      high = mix(0.5, to.z, share);
    }
  }
#endif

  vec4 look = vec4(0.0), lean_ = vec4(0.0);
  vec2 along = x > y ? gx : gy;
  float each = 1.0 / float(looks);
  for (int i = 0; i < looks; i++) {
    vec2 at = p + along * ((float(i) + 0.5) * each - 0.5);
    vec4 one = part < 0.99 ? textureLod(uSheets, onSheet(k, at), 0.0) : vec4(0.0), two = part < 0.99 ? textureLod(uLeans, onSheet(k, at), 0.0) : vec4(0.0);
    if (part > 0.01) {
      one = mix(one, textureLod(uSheets, onSheet(k + 1, at), 0.0), part >= 0.99 ? 1.0 : part);
      two = mix(two, textureLod(uLeans, onSheet(k + 1, at), 0.0), part >= 0.99 ? 1.0 : part);
    }
    look += vec4(one.rgb * one.rgb, 0.0) * each;
    lean_ += two * each;
  }
  vec3 c = look.rgb * ${f(SHEETS.brightest)};
  lean_ = unpacked(lean_);
  c *= mix(1.0, mix(0.55, 1.16, smoothstep(0.12, 0.85, high)), smoothstep(0.0, 0.02, abs(high - 0.5)) * mix(0.9, 0.35, drawn));
  if (away > 250.0) {
    Land land = landHere(p);${PARTS}
${GROWN}
  } else c *= ${f(LIGHT_GAIN)};
#ifdef WITHOUT_BUMPS
  return GroundLook(c, vec2(0.0), 1.0, vec2(0.0));
#else
  return GroundLook(c, mix(lean_.zw, lean_.xy, stands), 1.0, vec2(0.0));
#endif
}
`;

/** The fine ground round her, all of it off the sheets. */
export const SHEETS_GLSL = /* glsl */ `${HEAD}
${SPARING_GLSL}
${OFF_SHEETS}
GroundLook paintGround(vec2 p, vec2 slant, float away, vec3 sheet) {
  sparing();
  gx = dFdx(p);
  gy = dFdy(p);
  return offSheets(p, slant, away);
}
`;

/** Going from one to the other, from her outward. */
export const BOTH_GLSL = /* glsl */ `${HEAD}
${SPARING_GLSL}
${WORKED_OUT}
${OFF_SHEETS}
/** How far round her it is off the sheets already, cm. */
uniform float uSheetsTo;
GroundLook paintGround(vec2 p, vec2 slant, float away, vec3 sheet) {
  sparing();
  gx = dFdx(p);
  gy = dFdy(p);
  float chance = fract(52.9829189 * fract(dot(mod(gl_FragCoord.xy, 256.0), vec2(0.06711056, 0.00583715))));
  if (length(p - uSheetMid) < uSheetsTo * (0.6 + 0.8 * chance)) return offSheets(p, slant, away);
  even(gx, gy);
  return workedOut(p, slant, away);
}
`;
