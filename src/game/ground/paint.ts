/**
 * THE GROUND'S COLOUR, GRAIN AND LIGHT, as one piece of shader code used twice:
 * by the fine ground round the ant and by the island's big sheet beyond it.
 * Because both run the same code on the same position, there is no line where
 * one ends and the other begins.
 *
 * It reads the pictures in `tiles.ts` exactly as `shape.ts` does, so the light
 * falls on the bumps she walks over. From near to far: grains, crumbs, lumps,
 * patches of sand and litter, then the green of what grows there.
 */
import * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { Contact, CONTACT_WIDTH } from './Contact';
import { SKY_SHARE, nearSunLoop } from './NearShadow';
import { HABITAT_SIDE, HABITAT_STEP, LAYINGS, RISE, type GroundShape, type Laying } from './shape';
import { MATERIALS, type MaterialName } from './materials';
import { DEPTH_LENGTHS, SPOT } from '../settings';
import type { Vec3 } from '../vec';
import { LEVELS_GLSL, noPictures, PICTURES_GLSL, reads, type PictureUniforms } from './Pictures';
import { LAYER, LAYER_COUNT, TILE_SIDE, tiles } from './tiles';

/** The scene's sun and sky are dim for bare ground, so its colours are lifted by this. Set to 1 if the lights are turned up. */
export const LIGHT_GAIN = 2.9;

/** The ground's own pictures, each turned its own way: colour only, so nothing she walks on knows of them. */
const PHOTOS = Object.freeze({
  soil: { size: MATERIALS.soil.repeat, turn: 0.4 },
  sand: { size: MATERIALS.sand.repeat, turn: 1.1 },
  lava: { size: MATERIALS.lava.repeat, turn: 0.7 },
  lavaClose: { size: (MATERIALS.lava.close as readonly number[])[0], turn: 2.2 },
  litter: { size: MATERIALS.litter.repeat, turn: 1.7 },
  moss: { size: MATERIALS.moss.repeat, turn: 0.9 },
}) satisfies Readonly<Record<string, Laying>>;
const PHOTO_NAMES = Object.keys(PHOTOS) as (keyof typeof PHOTOS)[];
const layerOf = (name: MaterialName): string => reads(name).split(', ')[1];
/**
 * How tall a picture stands before the eye, cm, laid `wide` cm across. Its sides are not in the picture and are drawn out of
 * its edges, so what has sheer ones stands less tall than it is: scraps of leaf most of all.
 */
const STANDS: Readonly<Partial<Record<MaterialName, number>>> = Object.freeze({ litter: 0.36, sand: 0.72 });
const deep = (name: MaterialName, wide = MATERIALS[name].repeat): string => f(Number(((MATERIALS[name].tall * (STANDS[name] ?? 1) * wide) / MATERIALS[name].repeat).toFixed(4)));
const photoLay = (name: keyof typeof PHOTOS): string => `uPhotoLay[${PHOTO_NAMES.indexOf(name)}]`;

const ORDER = ['broadA', 'broadB', 'wind', 'midA', 'midB', 'fine', 'patch', 'far', 'tiny'] as const satisfies readonly (keyof typeof LAYINGS)[];

/** cm: past this a picture is only its average colour, which is what its smaller copies have come to anyway. */
const PHOTO_FAR = 900;
/** Between these, cm away, the leafy floor's own picture gives way to the soil's. */
const LITTER_FADE = [30, 130] as const;
/** Nearer than this, cm, what stands up in a picture stands before what lies behind it. How finely that is looked for. */
const DEEP_TO = 32;
const DEEP_STEPS = 8;

/**
 * How bright plain ground is to be beside the grain it follows, whose small shadows it hasn't got: measured from pictures
 * of both. `near` is from a hand's breadth and `far` from an arm's length, where most of those shadows have run together.
 */
const PLAIN = Object.freeze({ near: 0.57, far: 0.77, litter: 0.95, bareLitter: 0.77 });

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };

const colour = (hex: number): string => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`;
};
const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export class GroundPaint {
  readonly uniforms: Record<string, THREE.IUniform> = {};
  private readonly lay = ORDER.map(() => new THREE.Vector4());
  private readonly centre = new THREE.Vector2();
  private readonly habitatAt = new THREE.Vector2();
  private readonly her = new THREE.Vector3();
  private readonly standing = new THREE.Vector2(0.7, 28);
  private readonly depthTo = new THREE.Vector2(1, 2);
  private readonly photoLay = PHOTO_NAMES.map(() => new THREE.Vector4());
  private readonly habitat: THREE.DataArrayTexture;
  private readonly pictures: THREE.DataArrayTexture;
  readonly contact = new Contact();
  private readonly contactAt = new THREE.Vector2();
  private readonly holeFrom = [new THREE.Vector4(), new THREE.Vector4()];
  private readonly holeAlong = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)];
  private readonly heap = new THREE.Vector3();
  private uploaded = -1;
  private sinceUpload = 0;

  constructor(private readonly shape: GroundShape, photos: PictureUniforms = noPictures()) {
    this.pictures = new THREE.DataArrayTexture(tiles().data, TILE_SIDE, TILE_SIDE, LAYER_COUNT);
    this.pictures.wrapS = this.pictures.wrapT = THREE.RepeatWrapping;
    this.pictures.magFilter = THREE.LinearFilter;
    this.pictures.minFilter = THREE.LinearMipmapLinearFilter;
    this.pictures.generateMipmaps = true;
    this.pictures.anisotropy = 8;
    this.pictures.needsUpdate = true;
    this.habitat = new THREE.DataArrayTexture(shape.map, HABITAT_SIDE, HABITAT_SIDE, 2);
    this.habitat.wrapS = this.habitat.wrapT = THREE.RepeatWrapping;
    this.habitat.magFilter = this.habitat.minFilter = THREE.LinearFilter;
    Object.assign(this.uniforms, photos);
    this.uniforms.uHer = { value: this.her };
    this.uniforms.uDepthTo = { value: this.depthTo };
    this.uniforms.uPhotoLay = { value: this.photoLay };
    this.uniforms.uTiles = { value: this.pictures };
    this.uniforms.uHabitat = { value: this.habitat };
    this.uniforms.uLay = { value: this.lay };
    this.uniforms.uCentre = { value: this.centre };
    this.uniforms.uHabitatAt = { value: this.habitatAt };
    /** The fine ground is drawn inside this circle and the big sheet outside it, cm. 0: the big sheet everywhere. */
    this.uniforms.uCut = { value: 0 };
    this.uniforms.uContact = { value: this.contact.texture };
    this.uniforms.uContactAt = { value: this.contactAt };
    /** How she herself darkens the ground: how much, and how quickly that falls off round her. */
    this.uniforms.uStanding = { value: this.standing };
    this.uniforms.uHoleFrom = { value: this.holeFrom };
    this.uniforms.uHoleAlong = { value: this.holeAlong };
    this.uniforms.uHeap = { value: this.heap };
  }

  /**
   * The soft dark spot under her. `share`: 1 standing on the ground, 0 well above it. `alone`: her body's length, cm, where
   * no shadow map draws her shade and the spot has to say by itself where she stands; 0 where one does.
   */
  stand(share: number, alone: number): void {
    if (alone > 0) this.standing.set(share * SPOT.dark, 1 / (SPOT.wide * alone) ** 2);
    else this.standing.set(share * 0.7, 28);
  }

  /** Her body's length, cm: the pictures have depth so many of them round her. */
  set length(cm: number) {
    this.depthTo.set(DEPTH_LENGTHS.whole * cm, DEPTH_LENGTHS.none * cm);
  }

  /**
   * Dug-up soil in a heap `radius` cm wide round a place, measured from her, and the round holes in it: from where, how far
   * along, and how wide. The fine ground is left out of those (`HOLES`). Both are nothing by default.
   */
  dug(x: number, z: number, radius: number, holes: readonly { readonly from: Vec3; readonly along: Vec3; readonly radius: number }[]): void {
    this.heap.set(x, z, radius);
    this.holeFrom.forEach((from, i) => {
      const hole = holes[i];
      from.w = hole?.radius ?? 0;
      if (hole === undefined) return;
      from.set(hole.from.x, hole.from.y, hole.from.z, hole.radius);
      this.holeAlong[i].set(hole.along.x, hole.along.y, hole.along.z);
    });
  }

  set cut(radius: number) {
    this.uniforms.uCut.value = radius;
  }

  /** Point everything at the ant. Positions in the shader are measured from her, which keeps them exact. */
  moveTo(at: WorldPoint, height: number): void {
    const here = toLocal(at);
    this.her.set(here.lx, height, here.lz);
    this.centre.set(here.lx, here.lz);
    const put = (into: THREE.Vector4, l: Laying): void => {
      const c = Math.cos(l.turn) / l.size, s = Math.sin(l.turn) / l.size;
      const u = at.wx * c + at.wz * s, v = at.wz * c - at.wx * s;
      into.set(c, s, u - Math.floor(u), v - Math.floor(v));
    };
    ORDER.forEach((name, i) => put(this.lay[i], LAYINGS[name]));
    PHOTO_NAMES.forEach((name, i) => put(this.photoLay[i], PHOTOS[name]));
    this.contact.offset(at.wx, at.wz, this.contactAt);
    const across = HABITAT_SIDE * HABITAT_STEP;
    this.habitatAt.set((at.wx / across) - Math.floor(at.wx / across) + 0.5 / HABITAT_SIDE, (at.wz / across) - Math.floor(at.wz / across) + 0.5 / HABITAT_SIDE);
    this.sinceUpload += 1;
    if (this.shape.filled !== this.uploaded && (this.uploaded < 0 || this.sinceUpload > 12)) {
      this.uploaded = this.shape.filled;
      this.sinceUpload = 0;
      this.habitat.needsUpdate = true;
    }
  }

  /** Paint a Lambert material's fragments as ground. `inside`: this is the fine ground, not the big sheet. */
  patch(shader: Shader, inside: boolean): void {
    Object.assign(shader.uniforms, this.uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GROUND_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float groundOut = dot(vGroundXZ, vGroundXZ);
        ${inside ? 'if (groundOut > uCut * uCut) discard;' : 'float cutIn = max(uCut - 1.5, 0.0);\n        if (groundOut < cutIn * cutIn) discard;'}
        vec3 toEye = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
        ${LEVELS_GLSL}
        GroundLook ground = paintGround(vGroundXZ, toEye.xz / max(toEye.y, 0.42), length(vViewPosition), ${inside ? 'vec3(0.2)' : 'diffuseColor.rgb'});
        ${inside ? `{
          vec2 mark = vGroundXZ / ${f(CONTACT_WIDTH)} + uContactAt;
          vec2 rim = abs(mark - 0.5) * 2.0;
          float under = texture(uContact, mark).r * (1.0 - smoothstep(0.8, 1.0, max(rim.x, rim.y)));
          under = max(under, uStanding.x * exp(-dot(vGroundXZ, vGroundXZ) * uStanding.y));
          ground.colour *= 1.0 - 0.78 * under;
          ground.sun = 1.0 - 0.35 * under;
        }` : ''}
        diffuseColor.rgb = ground.colour;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 up = inverseTransformDirection(normal, viewMatrix);
          vec2 tilt = -up.xz / max(up.y, 0.15) + ground.slope;
          normal = normalize((viewMatrix * vec4(-tilt.x, 1.0, -tilt.y, 0.0)).xyz);
          if (uPhoto > 0.0) normal = raised(normal, -vViewPosition, ground.rise);
        }`)
      .replace('#include <lights_fragment_begin>', nearSunLoop('ground.sun'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKY_SHARE}`);
  }

  dispose(): void {
    this.pictures.dispose();
    this.habitat.dispose();
    this.contact.dispose();
  }
}

/** Leaves out what lies in one of the holes: for whoever knows the height of a point as `vWorldY`. */
export const HOLES = /* glsl */ `
        for (int i = 0; i < 2; i++) {
          if (uHoleFrom[i].w == 0.0) continue;
          vec3 from = vec3(vGroundXZ.x, vWorldY, vGroundXZ.y) - uHoleFrom[i].xyz;
          float wide = length(from - uHoleAlong[i] * clamp(dot(from, uHoleAlong[i]) / dot(uHoleAlong[i], uHoleAlong[i]), 0.0, 1.0));
          if (wide > uHoleFrom[i].w) continue;
          // The rim crumbles: no clean line between the ground and what is under it.
          vec4 crumbs = textureLod(uTiles, vec3(from.xz / 2.9, FINE_SOIL), 1.0), clods = textureLod(uTiles, vec3(from.zx / 8.7, MID_SOIL), 1.0);
          if (wide < uHoleFrom[i].w - 0.95 * smoothstep(0.25, 0.85, 0.55 * crumbs.b + 0.45 * clods.b)) discard;
        }`.replace('FINE_SOIL', f(LAYER.fineSoil)).replace('MID_SOIL', f(LAYER.midSoil));
export const HOLES_HEAD = 'uniform vec4 uHoleFrom[2];\nuniform vec3 uHoleAlong[2];';

const GROUND_GLSL = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uTiles;
uniform sampler2DArray uHabitat;
uniform vec4 uLay[${ORDER.length}];
uniform vec2 uHabitatAt;
uniform float uCut;
uniform sampler2D uContact;
uniform vec2 uContactAt;
uniform vec2 uStanding;
uniform vec3 uHeap;
uniform sampler2D uSoil;
uniform sampler2D uSand;
uniform sampler2D uLava;
uniform sampler2D uLitter;
uniform sampler2D uMoss;
uniform vec4 uPhotoLay[${PHOTO_NAMES.length}];
varying vec2 vGroundXZ;
${PICTURES_GLSL}

struct GroundLook { vec3 colour; vec2 slope; float sun; vec2 rise; };
struct Picture { vec2 slope; float h; float id; };

const float STEEP[${LAYER_COUNT}] = float[${LAYER_COUNT}](${Array.from(tiles().steepest, (s) => s.toFixed(3)).join(', ')});

Picture picture(vec4 lay, int layer, vec2 p, vec2 dx, vec2 dy) {
  mat2 m = mat2(lay.x, -lay.y, lay.y, lay.x);
  vec4 t = textureGrad(uTiles, vec3(m * p + lay.zw, float(layer)), m * dx, m * dy);
  vec2 g = (t.rg * 2.0 - 1.004) * STEEP[layer];
  return Picture(vec2(g.x * lay.x - g.y * lay.y, g.x * lay.y + g.y * lay.x), t.b, t.a);
}

/** One of the island's pictures, laid on the ground without its tiling showing. Far off it is its average. The light feels much of its shape, and none past flat_ cm. */
vec3 photo(sampler2D map, float layer, vec4 lay, vec2 p, vec2 dx, vec2 dy, float slow, float away, vec3 average, float much, float flat_) {
  if (away >= ${f(PHOTO_FAR)} || pics <= 0.0) return average;
  mat2 m = mat2(lay.x, -lay.y, lay.y, lay.x);
  return mix(unrepeated(map, layer, m * p + lay.zw, m * dx, m * dy, slow, 1.0 / length(lay.xy), much * pics * (1.0 - smoothstep(flat_ * 0.3, flat_, away))), average, max(1.0 - pics, smoothstep(${f(PHOTO_FAR * 0.6)}, ${f(PHOTO_FAR)}, away)));
}

float patchy(float share, float noise) { return clamp((share * 1.4 - 0.2 - noise) * 2.8 + 0.5, 0.0, 1.0); }

/** Add a share of one picture to a running total. */
void lay(inout Picture sum, float share, vec4 at, int layer, float tall, vec2 p, vec2 dx, vec2 dy) {
  if (share < 0.004) return;
  Picture t = picture(at, layer, p, dx, dy);
  sum.slope += t.slope * tall * share;
  sum.h += t.h * share;
  sum.id += t.id * share;
}

/**
 * How far to look aside for what is really seen at a point, and how high that is, 0..1 (z). slant is how far along the
 * ground a line to the eye goes for each cm it rises. The line is followed down from the top of the picture's shape until
 * it is under it, and the spot in between is where they meet. The shape is read a little blurred: grains of grains have
 * no sides worth seeing, and their sides would crawl.
 */
vec3 before(float layer, vec4 lay, float tall, vec2 p, vec2 dx, vec2 dy, vec2 slant, float slow) {
  mat2 m = mat2(lay.x, -lay.y, lay.y, lay.x);
  float k = slow * 8.0;
  vec2 at = m * p + lay.zw + sin(vec2(3.0, 7.0) * floor(k + 0.5)), ux = m * dx * 2.0, uy = m * dy * 2.0, by = m * slant * tall;
  float line = 1.0, over = 1.0;
  for (int i = 0; i < ${DEEP_STEPS}; i++) {
    if (textureGrad(uRelief, vec3(at + by * (line - 0.5), layer), ux, uy).z >= line) break;
    over = line;
    line -= ${f(1 / DEEP_STEPS)};
  }
  // Under it here, over it a step before. Halve what is between, or every step shows as a line across a pebble.
  for (int i = 0; i < 4; i++) {
    float mid = 0.5 * (line + over);
    if (textureGrad(uRelief, vec3(at + by * (mid - 0.5), layer), ux, uy).z >= mid) line = mid;
    else over = mid;
  }
  // Where one laying gives way to the next there is no telling which is before which.
  float sure = smoothstep(0.0, 0.2, abs(fract(k) - 0.5));
  return vec3(slant * (line - 0.5) * tall * sure, mix(0.5, line, sure));
}

GroundLook paintGround(vec2 p, vec2 slant, float away, vec3 sheet) {
  vec2 dx = dFdx(p), dy = dFdy(p);
  vec4 noise = textureGrad(uTiles, vec3(mat2(uLay[6].x, -uLay[6].y, uLay[6].y, uLay[6].x) * p + uLay[6].zw, ${f(LAYER.patch)}), mat2(uLay[6].x, -uLay[6].y, uLay[6].y, uLay[6].x) * dx, mat2(uLay[6].x, -uLay[6].y, uLay[6].y, uLay[6].x) * dy);
  vec4 wide = textureGrad(uTiles, vec3(mat2(uLay[7].x, -uLay[7].y, uLay[7].y, uLay[7].x) * p + uLay[7].zw, ${f(LAYER.patch)}), mat2(uLay[7].x, -uLay[7].y, uLay[7].y, uLay[7].x) * dx, mat2(uLay[7].x, -uLay[7].y, uLay[7].y, uLay[7].x) * dy);
  vec2 hu = p * ${(1 / (HABITAT_SIDE * HABITAT_STEP)).toExponential(6)} + uHabitatAt;
  vec4 kind = textureLod(uHabitat, vec3(hu, 0.0), 0.0);
  vec4 tone = textureLod(uHabitat, vec3(hu, 1.0), 0.0);

  float rock = patchy(kind.g, noise.b);
  float sand = (1.0 - rock) * patchy(kind.r, noise.r);
  float litter = (1.0 - rock - sand) * patchy(kind.b, noise.g);
  // A nest's mound is what they brought up from below, whatever lies round it.
  float heap = uHeap.z > 0.0 ? 1.0 - smoothstep(uHeap.z * 0.74, uHeap.z * 1.03, distance(p, uHeap.xy) + 5.0 * (noise.r - 0.5)) : 0.0;
  rock *= 1.0 - heap;
  sand *= 1.0 - heap;
  litter *= 1.0 - heap;
  float soil = 1.0 - rock - sand - litter;
  float strong = 0.7 + 0.5 * noise.b;
  float swap = smoothstep(0.42, 0.58, noise.a);

  // Which of its three sands a beach is here, and how much of the ground's fine grain is in a picture that has its own.
  float sort = wide.a + 0.35 * (noise.a - 0.5);
  float some = smoothstep(0.3, 0.42, sort), all = smoothstep(0.6, 0.72, sort);
  float drawn = uPhoto * (litter + sand * all);

  // Close to, the ground has depth: everything below is asked for where the eye really meets it.
  float high = 0.5;
  if (uPhoto * stands > 0.0 && away < ${f(DEEP_TO)}) {
    float most = max(max(soil, sand * all), max(rock, litter));
    vec3 to = most == litter ? before(${layerOf('litter')}, ${photoLay('litter')}, ${deep('litter')}, p, dx, dy, slant, noise.b)
      : most == soil ? before(${layerOf('soil')}, ${photoLay('soil')}, ${deep('soil')}, p, dx, dy, slant, noise.b)
      : most == rock ? before(${layerOf('lava')}, ${photoLay('lavaClose')}, ${deep('lava', PHOTOS.lavaClose.size)}, p, dx, dy, slant, noise.g)
      : before(${layerOf('sand')}, ${photoLay('sand')}, ${deep('sand')}, p, dx, dy, slant, noise.b);
    float share = uPhoto * stands * smoothstep(0.45, 0.8, most) * (1.0 - smoothstep(${f(DEEP_TO * 0.4)}, ${f(DEEP_TO)}, away));
    p += to.xy * share;
    high = mix(0.5, to.z, share);
  }

  vec2 slope = vec2(0.0);
  float sunlit = 1.0;
  Picture mid = Picture(vec2(0.0), 0.0, 0.0);
  Picture fine = Picture(vec2(0.0), 0.5, 0.5);
  float hollow = 0.5;
  float nook = 1.0;

  if (away < 9000.0 && bare < 1.0) {
    float tall = soil * ${f(RISE.soil.broad)} + rock * ${f(RISE.rock.broad)} + litter * ${f(RISE.litter.broad)} + sand * ${f(RISE.sand.broad * 0.2)};
    Picture a = picture(uLay[0], ${LAYER.lumps}, p, dx, dy);
    Picture b = picture(uLay[1], ${LAYER.lumps}, p, dx, dy);
    slope += (a.slope * 0.62 + b.slope * 0.38) * tall;
    hollow = a.h * 0.62 + b.h * 0.38;
    if (sand > 0.004) {
      Picture w = picture(uLay[2], ${LAYER.ripples}, p, dx, dy);
      slope += w.slope * (0.8 * ${f(RISE.sand.broad)} * sand);
      hollow = mix(hollow, w.h, sand * 0.7);
    }
    for (int k = 0; k < 2; k++) {
      float part = k == 0 ? 1.0 - swap : swap;
      if (part < 0.004) continue;
      vec4 at = uLay[3 + k];
      lay(mid, part * soil, at, ${LAYER.midSoil}, ${f(RISE.soil.mid)}, p, dx, dy);
      lay(mid, part * sand, at, ${LAYER.midSand}, ${f(RISE.sand.mid)}, p, dx, dy);
      lay(mid, part * rock, at, ${LAYER.midRock}, ${f(RISE.rock.mid)}, p, dx, dy);
      lay(mid, part * litter, at, ${LAYER.midLitter}, ${f(RISE.litter.mid)}, p, dx, dy);
    }
    slope += mid.slope;
    // From standing height the small pictures repeat many times across the view. They give way
    // to one of them laid four times as wide, which has room to vary.
    float calm = 1.0 - 0.85 * smoothstep(80.0, 260.0, away) * (1.0 - 0.7 * sand);
    if (calm < 0.99) {
      Picture c = picture(uLay[2], rock > 0.5 ? ${LAYER.midRock} : litter > 0.5 ? ${LAYER.midLitter} : ${LAYER.midSoil}, p, dx, dy);
      slope = slope * calm + c.slope * 0.75 * (1.0 - calm);
      hollow = mix(0.35 + 0.4 * c.h, hollow, calm);
      mid.h = mix(0.15 + 0.55 * c.h, mid.h, calm);
      mid.id = mix(c.id, mid.id, calm);
    }
  }
  // Too far off for any of that: only what it comes to.
  float only = away < 9000.0 ? bare : 1.0;
  if (only > 0.0) {
    slope *= 1.0 - only;
    hollow = mix(hollow, 0.5, only);
    mid.h = mix(mid.h, 0.45, only);
    mid.id = mix(mid.id, 0.5, only);
  }
  slope *= strong;

  if (away < 260.0 && bare < 1.0) {
    float near = (1.0 - smoothstep(120.0, 260.0, away)) * (1.0 - bare);
    fine = Picture(vec2(0.0), 0.0, 0.0);
    lay(fine, soil, uLay[5], ${LAYER.fineSoil}, 0.066, p, dx, dy);
    lay(fine, sand, uLay[5], ${LAYER.fineSand}, 0.05, p, dx, dy);
    lay(fine, rock, uLay[5], ${LAYER.fineRock}, 0.045, p, dx, dy);
    lay(fine, litter, uLay[5], ${LAYER.fineLitter}, 0.055, p, dx, dy);
    fine.h = mix(0.5, fine.h, near);
    fine.id = mix(0.5, fine.id, near);
    slope += fine.slope * near * (1.0 - 0.5 * drawn * stands);
    // Closer still, the grains have grains.
    if (away < 40.0) {
      float close = (1.0 - smoothstep(12.0, 40.0, away)) * (1.0 - bare);
      Picture tiny = Picture(vec2(0.0), 0.0, 0.0);
      lay(tiny, soil + litter, uLay[8], ${LAYER.fineSoil}, 0.026, p, dx, dy);
      lay(tiny, sand, uLay[8], ${LAYER.fineSand}, 0.018, p, dx, dy);
      lay(tiny, rock, uLay[8], ${LAYER.fineRock}, 0.016, p, dx, dy);
      slope += tiny.slope * close * (1.0 - 0.7 * drawn * stands);
      fine.id += (tiny.id - 0.5) * 0.55 * close;
      nook = mix(1.0, mix(0.5, 1.12, smoothstep(0.1, 0.7, tiny.h)), close);
    }
  }

  // Colour: a dark and a light end for each sort of ground, and each grain somewhere between.
  float grain = clamp(0.62 * fine.id + 0.38 * mid.id + 0.35 * (fine.h - 0.5) + 0.3 * (mid.h - 0.5), 0.0, 1.0);
  // The odd pale or dark grain sits at the ends of the scale, so its edge never shows as a ring.
  float pale = smoothstep(0.86, 1.05, fine.id), dark = 1.0 - smoothstep(0.0, 0.14, fine.id);
  vec3 earth = mix(mix(${colour(0x493524)}, ${colour(0x8f6f4d)}, grain), mix(${colour(0x4c2314)}, ${colour(0xa8603a)}, grain), clamp(tone.r + (wide.r - 0.5) * 0.5, 0.0, 1.0));
  earth = mix(earth, ${colour(0xc4b08c)}, pale * 0.4);
  // Sand is one colour made of many: it varies grain by grain and hardly at all from place to place.
  float speck = clamp(fine.id + 0.1 * (mid.id - 0.5), 0.0, 1.0);
  vec3 beach = mix(${colour(0xb18e5c)}, ${colour(0xe8dbbd)}, smoothstep(0.0, 0.8, speck));
  beach = mix(beach, ${colour(0x6a5a47)}, dark * 0.4);
  beach = mix(beach, ${colour(0xf6efe2)}, pale * 0.6);
  vec3 stone = mix(${colour(0x3b3835)}, ${colour(0x8d857a)}, grain);
  stone = mix(stone, ${colour(0x7a4a30)}, 0.55 * clamp(tone.r * 1.2 - 0.2 + (noise.g - 0.5), 0.0, 1.0));
  stone = mix(stone, ${colour(0x9aa287)}, 0.34 * smoothstep(0.72, 0.85, noise.r) * smoothstep(0.35, 0.7, mid.id));
  vec3 floor_ = mix(${colour(0x463325)}, ${colour(0x967048)}, clamp(0.72 * fine.id + 0.28 * mid.id + 0.35 * (fine.h - 0.5), 0.0, 1.0));
  floor_ = mix(floor_, ${colour(0xb99c6b)}, smoothstep(0.8, 1.0, mid.id) * 0.3);

  // Where there is no picture its colours get their lights and darks from the grain, as deep as the ground's own.
  float under = 0.39 + 1.22 * grain;

  // The soil's own picture, in place of the earthy colour. Red dirt is the same picture, tinted; so is the floor under
  // trees from further off than its leaves can be told apart, where they would only show as a pattern.
  float litterFar = smoothstep(${f(LITTER_FADE[0])}, ${f(LITTER_FADE[1])}, away);
  if (uPhoto * (soil + litter * litterFar) > 0.004) {
    vec3 pic = photo(${reads('soil')}, ${photoLay('soil')}, p, dx, dy, noise.b, away, averageOf(uSoil), uPhoto * (soil + litter * litterFar), 200.0) * ${f(MATERIALS.soil.lift)} * mix(under, mix(0.72, 1.28, mid.id), pics);
    vec3 rusty = mix(vec3(1.0), ${colour(0xa8603a)} / ${colour(0x8f6f4d)}, 0.6 * clamp(tone.r + (wide.r - 0.5) * 0.5, 0.0, 1.0));
    earth = mix(earth, pic * rusty, uPhoto);
    floor_ = mix(floor_, pic * ${colour(0x967048)} / ${colour(0x8f6f4d)}, uPhoto);
  }
  // Under trees, close to: scraps of leaves, stalks and root hairs over the dirt, stained by it.
  if (uPhoto * litter * (1.0 - litterFar) > 0.004) {
    vec3 pic = photo(${reads('litter')}, ${photoLay('litter')}, p, dx, dy, noise.b, away, averageOf(uLitter), uPhoto * litter * (1.0 - litterFar), 240.0) * ${f(MATERIALS.litter.lift)} * mix(under, mix(0.75, 1.25, mid.id), pics);
    floor_ = mix(floor_, pic * vec3(1.02, 0.85, 0.68), uPhoto * (1.0 - litterFar));
  }
  if (uPhoto * sand > 0.004) {
    vec3 average = averageOf(uSand), pic = photo(${reads('sand')}, ${photoLay('sand')}, p, dx, dy, noise.b, away, average, uPhoto * sand * mix(0.35 * some, 1.0, all), 200.0);
    // Three sands, a step or two across, each about a third of a beach: the grains' own colours alone, the picture as a
    // tint on them, and the picture alone, whose grains are finer.
    beach = mix(beach, mix(beach * against(pic, average), pic * ${f(MATERIALS.sand.lift)} * mix(0.7 + 0.6 * speck, 1.0, pics), mix(${f(MATERIALS.sand.own)}, 1.0, all)), uPhoto * some);
  }
  if (uPhoto * rock > 0.004) {
    vec3 average = averageOf(uLava), pic = photo(${reads('lava')}, ${photoLay('lava')}, p, dx, dy, noise.b, away, average, uPhoto * rock, 700.0);
    // From a few strides away the same picture again, small, so there is always something fine to see.
    float close = 1.0 - smoothstep(60.0, 220.0, away);
    if (close * pics > 0.0) pic *= mix(vec3(1.0), against(photo(${reads('lava')}, ${photoLay('lavaClose')}, p, dx, dy, noise.g, away, average, 0.7 * close * uPhoto * rock, 220.0), average), 0.7 * close);
    // The red of the place, and its lichen, as they were.
    pic *= ${f(MATERIALS.lava.lift)} * mix(under, mix(0.8, 1.2, mid.id), pics);
    pic = mix(pic, pic * ${colour(0x7a4a30)} / ${colour(0x645f58)}, 0.55 * clamp(tone.r * 1.2 - 0.2 + (noise.g - 0.5), 0.0, 1.0));
    pic = mix(pic, ${colour(0x9aa287)}, 0.34 * smoothstep(0.72, 0.85, noise.r) * smoothstep(0.35, 0.7, mid.id));
    stone = mix(stone, pic, uPhoto);
  }
  vec3 c = earth * soil + beach * sand + stone * rock + floor_ * litter;

  // Moss and algae creep into the damp hollows.
  float green = clamp(tone.g * 1.2 + 0.35 * kind.a - 0.2, 0.0, 1.0) * smoothstep(0.5, 0.8, wide.g * 0.4 + noise.a * 0.6) * (1.0 - sand) * (1.0 - heap);
  vec3 film = mix(${colour(0x2c3513)}, ${colour(0x66742f)}, grain);
  if (uPhoto * green > 0.004) film = mix(film, photo(${reads('moss')}, ${photoLay('moss')}, p, dx, dy, noise.g, away, averageOf(uMoss), 0.5 * uPhoto * green, 120.0) * ${f(MATERIALS.moss.lift)} * mix(0.75, 1.25, grain), uPhoto);
  c = mix(c, film, green * 0.65);
  // Slow changes of tone, so no stretch of ground is one colour.
  c *= (0.78 + 0.44 * noise.b) * (0.86 + 0.28 * wide.b);
  c *= mix(1.0, 0.74, tone.g * (0.4 + 0.6 * noise.a) * (1.0 - rock));
  // Hollows between grains, crumbs and lumps see less of the sky.
  float open = mix(0.5, 1.0, smoothstep(0.05, 0.6, fine.h)) * mix(mix(0.5, 1.0, smoothstep(0.02, 0.5, mid.h)), 0.94, sand * 0.85) * mix(mix(0.8, 1.05, hollow), 1.0, sand * 0.6);
  c *= mix(open * nook, mix(1.0, open, 0.35), drawn);
  // And the low places of the picture itself. Those that were drawn have it in their colour already.
  c *= mix(1.0, mix(0.55, 1.16, smoothstep(0.12, 0.85, high)), smoothstep(0.0, 0.02, abs(high - 0.5)) * mix(0.9, 0.35, drawn));

  // Plain, each sort of ground is as bright as its grain, whose small shadows it no longer has.
  c *= mix(1.0, rock + (soil + sand) * mix(${f(PLAIN.near)}, ${f(PLAIN.far)}, smoothstep(20.0, 70.0, away)) + litter * mix(${f(PLAIN.bareLitter)}, ${f(PLAIN.litter)}, uPhoto), bare);

  // From farther off, what grows here colours the ground more than the dirt does.
  float far = smoothstep(250.0, 2600.0, away) * kind.a * (1.0 - heap);
  vec3 growth = mix(${colour(0x4d5a2a)}, ${colour(0x87904f)}, clamp(wide.a * 0.6 + noise.r * 0.4, 0.0, 1.0));
  c = mix(c, growth, far * 0.8);
  c *= ${f(LIGHT_GAIN)};
  // Beyond the habitat map the sheet keeps its own colours, broken up.
  float gone = smoothstep(7000.0, 11500.0, away);
  if (gone > 0.0) c = mix(c, sheet * (0.72 + 0.35 * wide.r + 0.35 * wide.b), gone);
  return GroundLook(c, slope, sunlit, rise);
}
`;
