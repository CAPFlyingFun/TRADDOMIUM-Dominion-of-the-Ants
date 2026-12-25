/**
 * THE ISLAND'S PICTURES ON THE GRAPHICS CHIP: those in `materials.ts`, in the
 * one size that was chosen and no other. After the way Motherlands does it
 * (`core/textureSizes.ts`).
 *
 * Each is fetched, decoded off to the side and handed over on its own, never two
 * at once. A new size takes the old one's place only when it is there, so the
 * ground is never bare, and the old one is let go at once. `uPhoto` says how much
 * of the pictures is seen: 0 is the look the game had before, which is also what
 * is seen while the first ones are on their way or if they never come.
 *
 * The decoded copy is let go as soon as the chip has its own. So when a phone
 * takes the graphics away and gives them back, the pictures are fetched again.
 */
import * as THREE from 'three';
import { heightSide, heightUrl, MATERIAL_NAMES, MATERIALS, pictureBytes, pictureSide, pictureUrl, type MaterialName, type PictureQuality, type TextureChoice } from './materials';
import { TEXTURE_LEVELS } from '../settings';
import { reachesOf, type ReachId } from './reach';
import { leaning, REACH } from './relief';

type Bitmap = { readonly width: number; readonly height: number; close?: () => void };

export interface PicturesOptions {
  readonly gl: Pick<THREE.WebGLRenderer, 'initTexture'> & { readonly domElement?: Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener'> };
  readonly base?: string;
  /** For tests. */
  readonly fetchPicture?: (url: string) => Promise<Bitmap>;
  readonly pointsOf?: (bitmap: Bitmap) => ArrayLike<number>;
}

/** Seconds the new look takes to come up. */
const EASE = 0.35;

/** How a picture is got: by its address, unpacked. */
type Open = (url: string) => Promise<Bitmap>;

async function download(url: string, signal: AbortSignal): Promise<Blob> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url} did not load (${response.status})`);
  return response.blob();
}

/**
 * All these files are on their way at once: one after another, a phone waits for the network two dozen times over. Each is
 * unpacked only when its turn comes, for unpacked it is ten times as big.
 */
function ahead(urls: readonly string[], signal: AbortSignal): Open {
  const files = new Map(urls.map((url) => [url, download(url, signal)]));
  // Whoever opens it hears of what went wrong. Until then nobody does, and that is no error.
  for (const file of files.values()) file.catch(() => undefined);
  return async (url) => createImageBitmap(await (files.get(url) ?? download(url, signal)), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** A decoded picture's points, four bytes each. */
function pointsOf(bitmap: Bitmap): ArrayLike<number> {
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (pen === null) throw new Error('no canvas to read a picture with');
  pen.drawImage(bitmap as unknown as ImageBitmap, 0, 0);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  // iOS counts a canvas against the page until it is made small.
  canvas.width = canvas.height = 1;
  return data;
}

const UNIFORM: Readonly<Record<MaterialName, string>> = Object.freeze({
  soil: 'uSoil', dryLeaf: 'uDryLeaf', greenLeaf: 'uGreenLeaf', bark: 'uBark', sand: 'uSand', lava: 'uLava', grass: 'uGrass', foliage: 'uFoliage',
  litter: 'uLitter', moss: 'uMoss', palm: 'uPalm', petal: 'uPetal',
});

export type PictureUniforms = Record<string, THREE.IUniform>;

/** A picture as the shaders are handed it: whose colours, and which layer its shape is. */
export const reads = (name: MaterialName): string => `${UNIFORM[name]}, ${MATERIAL_NAMES.indexOf(name)}.0`;

/** What the materials read where there are no pictures: their old selves. */
export function noPictures(): PictureUniforms {
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  blank.needsUpdate = true;
  const flat = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
  flat.needsUpdate = true;
  const out: PictureUniforms = {
    uPhoto: { value: 0 }, uDeep: { value: 0 }, uRelief: { value: flat }, ...Object.fromEntries(MATERIAL_NAMES.map((name) => [UNIFORM[name], { value: blank }])),
    uTexAt: { value: new THREE.Vector4() }, uTexOver: { value: 1 }, uTexOut: { value: new THREE.Vector4() }, uMatAt: { value: new THREE.Vector4() },
    // How many dots wide the pictures' shapes are, as a power of two.
    uShapeSide: { value: 0 },
  };
  reachUniforms(reachesOf({ textureReach: 100, materialReach: 100, ownReach: {} }), out);
  return out;
}

export class Pictures {
  readonly uniforms = noPictures();
  private readonly blank = this.uniforms.uSoil.value as THREE.DataTexture;
  private readonly flat = this.uniforms.uRelief.value as THREE.DataArrayTexture;
  private shape: THREE.DataArrayTexture | null = null;
  private readonly shown = new Map<MaterialName, THREE.Texture>();
  private readonly listeners = new Set<() => void>();
  /** What was asked for last, and what is on the chip. */
  private asked: TextureChoice = 'original';
  private have: TextureChoice = 'original';
  /** The same of their shapes. */
  private askedDepth = true;
  private haveDepth = false;
  private failed = false;
  /** Each order is numbered: one overtaken by a later one stops where it is. */
  private order = 0;
  private disposed = false;
  /** The downloads of the order under way, to call off, and how many of its pictures are on the chip. */
  private loads = new AbortController();
  private there = 0;
  private wanted = 0;
  /** Milliseconds the last change took, from asking to all of them being there. */
  tookMs = 0;

  constructor(private readonly options: PicturesOptions) {
    options.gl.domElement?.addEventListener('webglcontextlost', this.lost);
    options.gl.domElement?.addEventListener('webglcontextrestored', this.restored);
  }

  /** What is on the chip now. */
  get now(): TextureChoice {
    return this.have;
  }

  /** The size of one of them as it really is, in pixels. 0 when there are none. */
  sideOf(name: MaterialName): number {
    return (this.shown.get(name)?.userData.side as number | undefined) ?? 0;
  }

  /** Are their shapes there too? */
  get deep(): boolean {
    return this.haveDepth;
  }

  /** What they take on the chip, bytes. */
  get bytes(): number {
    return pictureBytes(this.have, this.haveDepth);
  }

  /** How much of what was asked for last is there, 0..1. */
  get arrived(): number {
    return this.wanted === 0 ? 1 : this.there / this.wanted;
  }

  /** For the settings and the test info. */
  get words(): string {
    if (this.failed) return this.have === 'original' ? 'The textures didn’t load, so this is the original look. Tap one to try again.' : 'That size didn’t load, so the one before is still showing. Tap it to try again.';
    if (this.asked !== this.have) return 'Loading…';
    if (this.have === 'original') return 'The look from before there were textures.';
    const side = this.sideOf('soil'), mb = this.bytes / 1_048_576;
    return `${side} × ${side} pixels, ${mb < 1 ? 'less than 1' : `about ${mb.toFixed(0)}`} MB of graphics memory.`;
  }

  /** One line, for the test info. */
  get brief(): string {
    return this.have === 'original' ? 'textures original' : `textures ${this.sideOf('soil')} px, ${(this.bytes / 1_048_576).toFixed(1)} MB${this.haveDepth ? '' : ', no depth maps'}, in ${this.tookMs.toFixed(0)} ms`;
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  /** Use this quality from now on. Settles when it is there, or when it is clear it won't be. */
  async use(choice: TextureChoice, depth = true): Promise<void> {
    if (this.disposed || (choice === this.asked && depth === this.askedDepth && !this.failed)) return;
    this.asked = choice;
    this.askedDepth = depth;
    this.failed = false;
    const { order, open } = this.begin(choice === 'original' ? null : choice, depth);
    if (choice === 'original') {
      this.have = 'original';
      this.uniforms.uPhoto.value = 0;
      this.letGo();
      this.tell();
      return;
    }
    this.tell();
    const began = performance.now();
    try {
      for (const name of MATERIAL_NAMES) if (!(await this.bring(name, choice, order, open))) return;
      if (!depth) this.dropShape();
      else if (!(await this.bringShape(choice, order, open))) return;
      this.have = choice;
      this.tookMs = performance.now() - began;
    } catch (error) {
      if (order !== this.order) return;
      console.warn('[pictures]', error);
      this.failed = true;
      if (!(await this.goBack(order))) return;
    }
    this.wanted = 0;
    this.tell();
  }

  /** A new order: the one before is called off, and everything this one lacks is on its way. */
  private begin(quality: PictureQuality | null, depth: boolean): { readonly order: number; readonly open: Open } {
    this.order += 1;
    this.loads.abort();
    this.loads = new AbortController();
    const urls = quality === null ? [] : MATERIAL_NAMES.filter((n) => this.shown.get(n)?.userData.quality !== quality).map((n) => pictureUrl(n, quality, this.options.base));
    if (quality !== null && depth && this.shape?.userData.quality !== quality) urls.push(...MATERIAL_NAMES.map((n) => heightUrl(n, quality, this.options.base)));
    this.there = 0;
    this.wanted = urls.length;
    return { order: this.order, open: this.options.fetchPicture ?? ahead(urls, this.loads.signal) };
  }

  /** Some of a size came and some didn't: all of the one before again, or none. False when a newer order has taken over. */
  private async goBack(order: number): Promise<boolean> {
    const { have } = this;
    this.loads.abort();
    this.loads = new AbortController();
    const open = this.options.fetchPicture ?? ahead([], this.loads.signal);
    try {
      if (have !== 'original') {
        for (const name of MATERIAL_NAMES) if (!(await this.bring(name, have, order, open))) return false;
        return !this.haveDepth || (await this.bringShape(have, order, open));
      }
    } catch {
      if (order !== this.order) return false;
    }
    this.have = 'original';
    this.uniforms.uPhoto.value = 0;
    this.letGo();
    return true;
  }

  /** One picture: fetched, on the chip, and in the old one's place. False when nobody wants it any more. */
  private async bring(name: MaterialName, quality: PictureQuality, order: number, open: Open): Promise<boolean> {
    if (this.shown.get(name)?.userData.quality === quality) return true;
    const bitmap = await open(pictureUrl(name, quality, this.options.base));
    if (order !== this.order || this.disposed) {
      bitmap.close?.();
      return false;
    }
    if (bitmap.width !== pictureSide(quality)) console.warn(`[pictures] ${name} is ${bitmap.width} pixels wide in "${quality}", not ${pictureSide(quality)}`);
    const texture = new THREE.Texture(bitmap as unknown as HTMLImageElement);
    texture.name = name;
    texture.userData = { quality, side: bitmap.width };
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    // The same at every quality: how it reads far off and at a slant is not what is being chosen.
    texture.anisotropy = 8;
    texture.flipY = false;
    texture.needsUpdate = true;
    this.options.gl.initTexture(texture);
    bitmap.close?.();
    const old = this.shown.get(name);
    this.shown.set(name, texture);
    this.uniforms[UNIFORM[name]].value = texture;
    old?.dispose();
    this.there += 1;
    return true;
  }

  /** All their heights, made into one stack of how they lean. False when nobody wants it any more. */
  private async bringShape(quality: PictureQuality, order: number, open: Open): Promise<boolean> {
    if (this.shape?.userData.quality === quality) return true;
    const side = heightSide(quality), layer = side * side * 4;
    const points = new Uint8Array(layer * MATERIAL_NAMES.length);
    for (let i = 0; i < MATERIAL_NAMES.length; i += 1) {
      const name = MATERIAL_NAMES[i];
      const bitmap = await open(heightUrl(name, quality, this.options.base));
      const wanted = order === this.order && !this.disposed, { width } = bitmap;
      if (wanted && width === side) leaning((this.options.pointsOf ?? pointsOf)(bitmap), side, MATERIALS[name].tall, MATERIALS[name].repeat, points, i * layer);
      bitmap.close?.();
      if (!wanted) return false;
      if (width !== side) throw new Error(`the height of ${name} is ${width} pixels wide in "${quality}", not ${side}`);
      this.there += 1;
    }
    const texture = new THREE.DataArrayTexture(points, side, side, MATERIAL_NAMES.length);
    texture.name = 'relief';
    texture.userData = { quality, side };
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    this.options.gl.initTexture(texture);
    // The chip has its own now.
    (texture.image as { data: Uint8Array | null }).data = null;
    this.shape?.dispose();
    this.shape = texture;
    this.uniforms.uRelief.value = texture;
    this.uniforms.uShapeSide.value = Math.log2(side);
    this.uniforms.uDeep.value = 1;
    this.haveDepth = true;
    return true;
  }

  /** Once a frame. */
  tick(dt: number): void {
    const { uPhoto } = this.uniforms;
    if (this.have !== 'original' && uPhoto.value < 1) uPhoto.value = Math.min(1, uPhoto.value + dt / EASE);
  }

  /** No easing: there from the first picture she sees. */
  settle(): void {
    if (this.have !== 'original') this.uniforms.uPhoto.value = 1;
  }

  private letGo(): void {
    for (const name of MATERIAL_NAMES) this.uniforms[UNIFORM[name]].value = this.blank;
    for (const t of this.shown.values()) t.dispose();
    this.shown.clear();
    this.dropShape();
  }

  /** Flat pictures from here on. */
  private dropShape(): void {
    this.uniforms.uDeep.value = 0;
    this.uniforms.uRelief.value = this.flat;
    this.shape?.dispose();
    this.shape = null;
    this.haveDepth = false;
  }

  private tell(): void {
    for (const cb of [...this.listeners]) cb();
  }

  private readonly lost = (): void => {
    this.order += 1;
    this.have = 'original';
    this.uniforms.uPhoto.value = 0;
    this.letGo();
  };

  private readonly restored = (): void => {
    const choice = this.asked;
    this.asked = 'original';
    void this.use(choice, this.askedDepth);
  };

  dispose(): void {
    this.disposed = true;
    this.order += 1;
    this.loads.abort();
    this.options.gl.domElement?.removeEventListener('webglcontextlost', this.lost);
    this.options.gl.domElement?.removeEventListener('webglcontextrestored', this.restored);
    this.letGo();
    this.blank.dispose();
    this.flat.dispose();
    this.listeners.clear();
  }
}

const { ultraLow, plain, picturesThin, plainThins } = TEXTURE_LEVELS;

/**
 * How far the pictures reach, as every shader that reads them is told: to where each size, over how many cm the next takes
 * over, and from where to where first the pictures and then the grain thin out.
 */
export function reachUniforms(now: Readonly<Record<ReachId, number>>, into: PictureUniforms): void {
  const { max, high, medium, low } = now;
  (into.uTexAt.value as THREE.Vector4).set(max, high, medium, low);
  into.uTexOver.value = Math.min(1, Math.max(0.1, max / TEXTURE_LEVELS.max));
  (into.uTexOut.value as THREE.Vector4).set((now.ultraLow * picturesThin) / ultraLow, (now.ultraLow * (ultraLow + 1)) / ultraLow, (now.plain * plainThins) / plain, (now.plain * (plain + 1)) / plain);
  (into.uMatAt.value as THREE.Vector4).set(now.full, now.blended, now.sampled, now.grain);
}
/** The names of all that, for whoever hands a shader its uniforms one by one. */
export const REACH_UNIFORMS = ['uTexAt', 'uTexOver', 'uTexOut'] as const;

/** For the head of a fragment's work, before any picture is read. Whoever uses it is handed `uHer` and `uDepthTo`. */
export const LEVELS_GLSL = 'levels(length(vViewPosition + (viewMatrix * vec4(uHer, 1.0)).xyz));';

/**
 * Reading them, less and less finely the further from her (`TEXTURE_LEVELS`). A picture's smaller
 * copies are already on the chip with it, so a lower level loads nothing: it reads one of those.
 * `unrepeated` hides the tiling: it lays the picture twice, each
 * shifted by a number that changes every few repeats with `slow` (a slowly
 * changing noise, 0..1), and crosses over where the two are alike. The slopes
 * dx and dy are handed in, so it can be used behind an `if`.
 */
export const PICTURES_GLSL = /* glsl */ `
uniform float uPhoto;
/** 1: the pictures have their shapes with them. 0: they are flat, and only the grain under them has bumps. */
uniform float uDeep;
/** Where she is, in the scene. */
uniform vec3 uHer;
/** How far round her the pictures have depth, cm: whole to x, none from y. */
uniform vec2 uDepthTo;
/** How much of the pictures is seen here, 0..1: at 0 there is only their average colour. How much they stand up. How much the grain under them has gone too. */
float pics = 1.0, stands = 1.0, bare = 0.0;
/** The smallest part of a picture that is told apart here, as a share of its width. */
float finest = 0.0;
/** How far from her this is, cm. */
float fromHer = 0.0;
/** To where each size of picture reaches, over how many cm the next takes over, and where pictures and grain thin out (reach.ts). */
uniform vec4 uTexAt;
uniform float uTexOver;
uniform vec4 uTexOut;
void levels(float d) {
  fromHer = d;
  vec4 past = clamp((vec4(d) - uTexAt) / uTexOver, 0.0, 1.0);
  pics = 1.0 - smoothstep(uTexOut.x, uTexOut.y, d);
  stands = uDeep - uDeep * smoothstep(uDepthTo.x, uDepthTo.y, d);
  bare = smoothstep(uTexOut.z, uTexOut.w, d);
  finest = past.x > 0.0 ? exp2(dot(past, vec4(1.0)) - 11.0) : 0.0;
}
/** A step to the next pixel, never shorter than what is told apart. */
vec2 coarse(vec2 d) { return finest > 0.0 ? d * max(1.0, finest * inversesqrt(max(dot(d, d), 1e-14))) : d; }
/** The picture's average colour: its smallest copy. */
vec3 averageOf(sampler2D map) { return textureLod(map, vec2(0.5), 20.0).rgb; }
/** How much lighter or darker, and what other tint, a point is than the whole. Eased, or a colour the picture has next to none of would run wild. */
vec3 against(vec3 pic, vec3 average) { float ease = 0.35 * max(average.r, max(average.g, average.b)); return (pic + ease) / (average + ease); }
/** How the pictures lean and how high they are, a layer each (relief.ts). */
uniform sampler2DArray uRelief;
/** Everything the pictures raise a point by: how much higher it is, cm, one pixel to the right and one pixel up. */
vec2 rise = vec2(0.0);
/** Lean with a picture laid wide cm across. much: 1 is as it is, 0 is flat. */
void lean(float layer, vec2 at, vec2 dx, vec2 dy, vec2 cx, vec2 cy, float wide, float much) {
  vec2 s = (textureGrad(uRelief, vec3(at, layer), cx, cy).xy * 2.0 - 1.0039) * ${(REACH * 255 / 254).toFixed(4)} * wide * much;
  rise += vec2(dot(s, dx), dot(s, dy));
}
/** Tilt the light's idea of a surface by all of that. Steps are eased: a leaf's edge is a slope to the light, never a cliff. */
vec3 raised(vec3 n, vec3 at, vec2 up) {
  vec3 q0 = dFdx(at), q1 = dFdy(at), r1 = cross(q1, n), r0 = cross(n, q0);
  float across = dot(q0, r1);
  vec3 slope = (up.x * r1 + up.y * r0) * sign(across) / max(abs(across), 1e-12);
  return normalize(n - slope / (1.0 + length(slope) * 0.35));
}
/** A picture's colour, leaning with it. */
vec3 laid(sampler2D map, float layer, vec2 at, vec2 dx, vec2 dy, float wide, float much) {
  vec2 cx = coarse(dx), cy = coarse(dy);
  if (much * stands > 0.004) lean(layer, at, dx, dy, cx, cy, wide, much * stands);
  return textureGrad(map, at, cx, cy).rgb;
}
/** The same without its tiling showing. */
vec3 unrepeated(sampler2D map, float layer, vec2 at, vec2 dx, vec2 dy, float slow, float wide, float much) {
  float k = slow * 8.0, i = floor(k), part = k - i;
  vec2 one = at + sin(vec2(3.0, 7.0) * i), two = at + sin(vec2(3.0, 7.0) * (i + 1.0));
  // Most of the ground is one or the other, and is read once.
  if (part < 0.2 || part > 0.8) return laid(map, layer, part < 0.5 ? one : two, dx, dy, wide, much);
  vec2 cx = coarse(dx), cy = coarse(dy);
  vec3 a = textureGrad(map, one, cx, cy).rgb, b = textureGrad(map, two, cx, cy).rgb;
  float over = smoothstep(0.32, 0.68, part - clamp(0.35 * dot(a - b, vec3(1.0)), -0.12, 0.12));
  if (much * stands > 0.004) {
    lean(layer, one, dx, dy, cx, cy, wide, much * stands * (1.0 - over));
    lean(layer, two, dx, dy, cx, cy, wide, much * stands * over);
  }
  return mix(a, b, over);
}
`;
