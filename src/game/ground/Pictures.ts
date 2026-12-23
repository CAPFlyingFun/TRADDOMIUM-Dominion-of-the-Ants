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
import { MATERIAL_NAMES, pictureBytes, pictureSide, pictureUrl, type MaterialName, type PictureQuality, type TextureChoice } from './materials';

type Bitmap = { readonly width: number; readonly height: number; close?: () => void };

export interface PicturesOptions {
  readonly gl: Pick<THREE.WebGLRenderer, 'initTexture'> & { readonly domElement?: Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener'> };
  readonly base?: string;
  /** For tests. */
  readonly fetchPicture?: (url: string) => Promise<Bitmap>;
}

/** Seconds the new look takes to come up. */
const EASE = 0.35;

async function fetchPicture(url: string): Promise<Bitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} did not load (${response.status})`);
  return createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

const UNIFORM: Readonly<Record<MaterialName, string>> = Object.freeze({
  soil: 'uSoil', dryLeaf: 'uDryLeaf', greenLeaf: 'uGreenLeaf', bark: 'uBark', sand: 'uSand', lava: 'uLava', grass: 'uGrass', foliage: 'uFoliage',
  litter: 'uLitter', moss: 'uMoss', palm: 'uPalm', petal: 'uPetal',
});

export type PictureUniforms = Record<string, THREE.IUniform>;

/** What the materials read where there are no pictures: their old selves. */
export function noPictures(): PictureUniforms {
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  blank.needsUpdate = true;
  return { uPhoto: { value: 0 }, ...Object.fromEntries(MATERIAL_NAMES.map((name) => [UNIFORM[name], { value: blank }])) };
}

export class Pictures {
  readonly uniforms = noPictures();
  private readonly blank = this.uniforms.uSoil.value as THREE.DataTexture;
  private readonly shown = new Map<MaterialName, THREE.Texture>();
  private readonly listeners = new Set<() => void>();
  /** What was asked for last, and what is on the chip. */
  private asked: TextureChoice = 'original';
  private have: TextureChoice = 'original';
  private failed = false;
  /** Each order is numbered: one overtaken by a later one stops where it is. */
  private order = 0;
  private disposed = false;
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

  /** For the settings and the test info. */
  get words(): string {
    if (this.failed) return this.have === 'original' ? 'The textures didn’t load, so this is the original look. Tap one to try again.' : 'That size didn’t load, so the one before is still showing. Tap it to try again.';
    if (this.asked !== this.have) return 'Loading…';
    if (this.have === 'original') return 'The look from before there were textures.';
    const side = this.sideOf('soil'), mb = pictureBytes(this.have) / 1_048_576;
    return `${side} × ${side} pixels, ${mb < 1 ? 'less than 1' : `about ${mb.toFixed(0)}`} MB of graphics memory.`;
  }

  /** One line, for the test info. */
  get brief(): string {
    return this.have === 'original' ? 'textures original' : `textures ${this.sideOf('soil')} px, ${(pictureBytes(this.have) / 1_048_576).toFixed(1)} MB, in ${this.tookMs.toFixed(0)} ms`;
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  /** Use this quality from now on. Settles when it is there, or when it is clear it won't be. */
  async use(choice: TextureChoice): Promise<void> {
    if (this.disposed || (choice === this.asked && !this.failed)) return;
    this.asked = choice;
    this.failed = false;
    this.order += 1;
    const { order } = this;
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
      for (const name of MATERIAL_NAMES) if (!(await this.bring(name, choice, order))) return;
      this.have = choice;
      this.tookMs = performance.now() - began;
    } catch (error) {
      if (order !== this.order) return;
      console.warn('[pictures]', error);
      this.failed = true;
      if (!(await this.goBack(order))) return;
    }
    this.tell();
  }

  /** Some of a size came and some didn't: all of the one before again, or none. False when a newer order has taken over. */
  private async goBack(order: number): Promise<boolean> {
    const { have } = this;
    try {
      if (have !== 'original') {
        for (const name of MATERIAL_NAMES) if (!(await this.bring(name, have, order))) return false;
        return true;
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
  private async bring(name: MaterialName, quality: PictureQuality, order: number): Promise<boolean> {
    if (this.shown.get(name)?.userData.quality === quality) return true;
    const bitmap = await (this.options.fetchPicture ?? fetchPicture)(pictureUrl(name, quality, this.options.base));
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
    void this.use(choice);
  };

  dispose(): void {
    this.disposed = true;
    this.order += 1;
    this.options.gl.domElement?.removeEventListener('webglcontextlost', this.lost);
    this.options.gl.domElement?.removeEventListener('webglcontextrestored', this.restored);
    this.letGo();
    this.blank.dispose();
    this.listeners.clear();
  }
}

/**
 * Reading them. `unrepeated` hides the tiling: it lays the picture twice, each
 * shifted by a number that changes every few repeats with `slow` (a slowly
 * changing noise, 0..1), and crosses over where the two are alike. The slopes
 * dx and dy are handed in, so it can be used behind an `if`.
 */
export const PICTURES_GLSL = /* glsl */ `
uniform float uPhoto;
/** The picture's average colour: its smallest copy. */
vec3 averageOf(sampler2D map) { return textureLod(map, vec2(0.5), 20.0).rgb; }
/** How much lighter or darker, and what other tint, a point is than the whole. Eased, or a colour the picture has next to none of would run wild. */
vec3 against(vec3 pic, vec3 average) { float ease = 0.35 * max(average.r, max(average.g, average.b)); return (pic + ease) / (average + ease); }
/** How high a point of a picture is, from -1 to 1. */
float heightOf(vec4 pic) { return pic.a * 4.0 - 3.0; }
/** Tilt the light's idea of a surface by a height in cm laid on it. Steps are eased: a leaf's edge is a slope to the light, never a cliff. */
vec3 raised(vec3 n, vec3 at, float high) {
  vec3 q0 = dFdx(at), q1 = dFdy(at), r1 = cross(q1, n), r0 = cross(n, q0);
  float across = dot(q0, r1);
  vec3 slope = (dFdx(high) * r1 + dFdy(high) * r0) * sign(across) / max(abs(across), 1e-12);
  return normalize(n - slope / (1.0 + length(slope) * 0.6));
}
/** Everything the pictures raise a point by, cm: the light is bent by it at the end (raised). */
float rise = 0.0;
/** A picture's colour, and its height added to rise: half_ is half of how far it is from its lowest to its highest, cm. */
vec3 took(vec4 pic, float half_) { rise += heightOf(pic) * half_; return pic.rgb; }
vec4 unrepeated(sampler2D map, vec2 at, vec2 dx, vec2 dy, float slow) {
  float k = slow * 8.0, i = floor(k), part = k - i;
  // Most of the ground is one or the other, and is read once.
  if (part < 0.2 || part > 0.8) return textureGrad(map, at + sin(vec2(3.0, 7.0) * (part < 0.5 ? i : i + 1.0)), dx, dy);
  vec4 a = textureGrad(map, at + sin(vec2(3.0, 7.0) * i), dx, dy);
  vec4 b = textureGrad(map, at + sin(vec2(3.0, 7.0) * (i + 1.0)), dx, dy);
  return mix(a, b, smoothstep(0.32, 0.68, part - clamp(0.35 * dot(a.rgb - b.rgb, vec3(1.0)), -0.12, 0.12)));
}
`;
