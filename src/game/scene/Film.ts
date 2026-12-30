/**
 * THE FILM FINISH, the last step of a picture (`filmLook.ts` says what it does
 * to a colour, `FILM` in `settings.ts` has the numbers): the dark a little
 * deeper and cooler, the bright bent over and a little warmer so that nothing
 * gets to white by itself, a soft glow round what is really bright, corners a
 * little darker, red and blue a dot apart out there, and fine grain.
 *
 * How it is drawn: the finished picture is copied (`PictureCopy`, the same copy
 * the blur of speed reads). What is bright in it is taken out into a picture a
 * quarter as wide and as high, which is a sixteenth of the dots, and spread
 * there, once across and once up. Then the whole picture is drawn anew from the
 * copy, each dot through `finished()` with the glow added. That is three small
 * pictures and one whole one, each a single look-up or a handful.
 *
 * Nothing after it has to know: the blur of speed reads the copy from before
 * and puts its own dots through the same `finished()`, and the screen's buttons
 * and panels are HTML over the picture, which this never sees.
 *
 * The sun's shafts (`Shafts.ts`) are light added in the same `finished()`. So
 * while there are any, the whole picture is drawn anew here even with the finish
 * off: then it is the picture as it was, and the shafts.
 *
 * Off, it draws nothing, copies nothing and keeps no memory on the chip.
 */
import * as THREE from 'three';
import { FILM } from '../settings';
import { curveAt, FILM_GLSL, FILM_UNIFORMS, GLOW_GLSL } from './filmLook';
import type { PictureCopy } from './PictureCopy';

/** What `finished()` reads on the chip, for whoever else puts dots through it. */
export interface FilmUniforms {
  readonly uGlow: { value: THREE.Texture | null };
  readonly uFilm: { value: number };
  readonly uCurve: { value: THREE.Vector3 };
  readonly uGrain: { value: THREE.Vector2 };
  /** Written by `Shafts.ts`. */
  readonly uShafts: { value: THREE.Texture | null };
  readonly uShaft: { value: THREE.Vector3 };
}

/** The glow's picture is so much smaller along a side. */
const SMALLER = 4;
/** The spread is nine dots of a bell curve read in five looks, which is about this many dots wide. */
const BELL = 1.75;
const FAR = [1.3846153846, 3.2307692308] as const, WEIGH = [0.227027027, 0.3162162162, 0.0702702703] as const;

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Four looks, each between four dots, so every dot of the picture is seen once. */
const BRIGHT = /* glsl */ `
uniform sampler2D uPicture;
/** One dot of the picture. */
uniform vec2 uDot;
varying vec2 vAt;
${GLOW_GLSL}
void main() {
  vec3 sum = glowOf(texture2D(uPicture, vAt + uDot * vec2(-1.0, -1.0)).rgb) + glowOf(texture2D(uPicture, vAt + uDot * vec2(1.0, -1.0)).rgb)
    + glowOf(texture2D(uPicture, vAt + uDot * vec2(-1.0, 1.0)).rgb) + glowOf(texture2D(uPicture, vAt + uDot * vec2(1.0, 1.0)).rgb);
  gl_FragColor = vec4(sqrt(sum * 0.25), 1.0);
}`;

const SPREAD = /* glsl */ `
uniform sampler2D uPicture;
/** One step along the way it is spread. */
uniform vec2 uStep;
varying vec2 vAt;
void main() {
  vec3 sum = texture2D(uPicture, vAt).rgb * ${WEIGH[0]};
  sum += (texture2D(uPicture, vAt + uStep * ${FAR[0]}).rgb + texture2D(uPicture, vAt - uStep * ${FAR[0]}).rgb) * ${WEIGH[1]};
  sum += (texture2D(uPicture, vAt + uStep * ${FAR[1]}).rgb + texture2D(uPicture, vAt - uStep * ${FAR[1]}).rgb) * ${WEIGH[2]};
  gl_FragColor = vec4(sum, 1.0);
}`;

const WHOLE = /* glsl */ `
uniform sampler2D uPicture;
/** How far red and blue part, across and up, at her strength. */
uniform vec2 uFringe;
varying vec2 vAt;
${FILM_UNIFORMS}
${FILM_GLSL}
void main() {
  // Nothing in the middle, and growing fast toward the corners, as in a lens.
  vec2 off = vAt - 0.5, apart = off * dot(off, off) * uFringe;
  vec3 picture = vec3(texture2D(uPicture, vAt + apart).r, texture2D(uPicture, vAt).g, texture2D(uPicture, vAt - apart).b);
  gl_FragColor = vec4(finished(picture, vAt), 1.0);
}`;

export class Film {
  /** For the blur of speed, whose dots go through the same finish. */
  readonly shared: FilmUniforms = { uGlow: { value: null }, uFilm: { value: 0 }, uCurve: { value: new THREE.Vector3(0, 1, 1) }, uGrain: { value: new THREE.Vector2() }, uShafts: { value: null }, uShaft: { value: new THREE.Vector3() } };
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scene = new THREE.Scene();
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly bright: THREE.ShaderMaterial;
  private readonly spread: THREE.ShaderMaterial;
  private readonly whole: THREE.ShaderMaterial;
  /** The glow, and where it is while it is spread across. */
  private glow: THREE.WebGLRenderTarget | null = null;
  private across: THREE.WebGLRenderTarget | null = null;
  private strength = 0;
  private left = false;
  private pictures = 0;
  private readonly size = new THREE.Vector2();

  constructor(private readonly gl: THREE.WebGLRenderer, private readonly copy: PictureCopy) {
    const made = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.bright = made(BRIGHT, { uPicture: { value: null }, uDot: { value: new THREE.Vector2() } });
    this.spread = made(SPREAD, { uPicture: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.whole = made(WHOLE, { uPicture: { value: null }, uFringe: { value: new THREE.Vector2() }, ...this.shared });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.whole);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /** How strong it is, 1 for 100%, or 0 for off (`filmStrength`). */
  set(strength: number): void {
    this.strength = Math.max(0, strength);
    this.settle();
  }

  /** Left out of the picture for now, as if it were off: for measuring what it takes. */
  leaveOut(left: boolean): void {
    this.left = left;
    this.settle();
  }

  get on(): boolean {
    return this.strength > 0 && !this.left;
  }

  private settle(): void {
    const { shared } = this, now = this.on ? this.strength : 0, { toe, gain, knee } = curveAt(now);
    shared.uFilm.value = now;
    shared.uCurve.value.set(toe, gain, knee);
    if (this.strength > 0) return;
    // Off for good: the chip gets its memory back.
    this.glow?.dispose();
    this.across?.dispose();
    this.glow = this.across = null;
    shared.uGlow.value = null;
  }

  /** Over the finished picture, when it is on. `lit`: the sun's shafts are in this picture, so it is drawn anew for them even when this is off. */
  draw(lit = false): void {
    if (!this.on && !lit) return;
    const { gl, quad, size, shared } = this, picture = this.copy.take();
    gl.getDrawingBufferSize(size);
    /**
     * Each of them is wiped before it is drawn on, though every dot of it is drawn: a phone draws in small tiles, and for
     * one that isn't wiped it first fetches what was there.
     */
    const onto = (target: THREE.WebGLRenderTarget | null, material: THREE.ShaderMaterial): void => {
      quad.material = material;
      gl.setRenderTarget(target);
      gl.clear(true, false, false);
      gl.render(this.scene, this.camera);
    };
    if (this.on) this.spreadGlow(picture, onto);
    // Never the same grain twice running, and the same on every phone: it goes by the count of pictures.
    this.pictures += 1;
    shared.uGrain.value.set((this.pictures * 17) % 61, (this.pictures * 29) % 67);
    this.whole.uniforms.uPicture.value = picture;
    const apart = 4 * FILM.fringe * shared.uFilm.value;
    (this.whole.uniforms.uFringe.value as THREE.Vector2).set((apart * size.y) / size.x, apart);
    onto(null, this.whole);
  }

  /** What is bright, taken out into a small picture and spread there. */
  private spreadGlow(picture: THREE.Texture, onto: (target: THREE.WebGLRenderTarget | null, material: THREE.ShaderMaterial) => void): void {
    const { size, shared } = this;
    const wide = Math.max(1, Math.ceil(size.x / SMALLER)), high = Math.max(1, Math.ceil(size.y / SMALLER));
    if (this.glow === null || this.across === null || this.glow.width !== wide || this.glow.height !== high) {
      this.glow?.dispose();
      this.across?.dispose();
      const small = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(wide, high, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      this.glow = small();
      this.across = small();
    }
    const { glow, across } = this;
    this.bright.uniforms.uPicture.value = picture;
    (this.bright.uniforms.uDot.value as THREE.Vector2).set(1 / size.x, 1 / size.y);
    onto(glow, this.bright);
    const step = this.spread.uniforms.uStep.value as THREE.Vector2, far = FILM.glow.wide / BELL;
    this.spread.uniforms.uPicture.value = glow.texture;
    step.set((far * size.y) / size.x, 0);
    onto(across, this.spread);
    this.spread.uniforms.uPicture.value = across.texture;
    step.set(0, far);
    onto(glow, this.spread);
    shared.uGlow.value = glow.texture;
  }

  dispose(): void {
    this.glow?.dispose();
    this.across?.dispose();
    for (const m of [this.bright, this.spread, this.whole]) m.dispose();
    this.quad.geometry.dispose();
  }
}
