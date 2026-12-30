/**
 * THE GROUND RUSHING PAST. It goes by how fast she really moves, whatever speed
 * mode she is in: nothing below one speed, all of it from another (`mine.ts`).
 *
 * Real motion blur, worked out rather than guessed. The picture is copied, and
 * every spot is smeared along the way that spot of GROUND moved past the camera:
 * a lot at her sides and underfoot, less farther off, hardly at all at the
 * horizon and in the sky. Toward the picture's edges a little is added whatever
 * is there, which is where an eye notices speed. She herself stays sharp, and
 * the lane she is steering into stays easy to read.
 *
 * On open ground that is about 63% of the picture walking and 70% sprinting.
 *
 * One copy and one full picture of drawing, and only while it shows. Off, it
 * costs nothing. The copy is the one the film finish reads too (`PictureCopy`),
 * and when that is on, or the sun's shafts are in the picture, what is smeared
 * here goes through the same `finished()`, or the blurred part of the picture
 * would be the only part without them.
 */
import * as THREE from 'three';
import type { MySettings } from '../mine';
import type { Vec3 } from '../vec';
import type { FilmUniforms } from './Film';
import { FILM_GLSL, FILM_UNIFORMS } from './filmLook';
import type { PictureCopy } from './PictureCopy';

/** How long the "shutter" stays open, s. Longer smears more. */
const SHUTTER = 1 / 85;
/** The longest smear, as a share of the picture's height. */
const LONGEST = 0.05;
/** Added toward the edges, as if something were this many camera heights away there. */
const EDGE_FAR = 5;
/** The share of her top speed it was drawn for. Faster than this the shutter closes to match, so nothing smears farther. */
const MADE_FOR = 0.5;
/** How quickly it comes and goes, s. */
const COMES = 0.12;
const GOES = 0.2;
const TAPS = 9;

/** How strong it is at this speed, cm/s, 0..1: eased in between the two speeds the player set. Pure. */
export function blurAt(speed: number, mine: MySettings): number {
  if (!mine.blur) return 0;
  const from = mine.blurFrom, full = Math.max(from + 0.5, mine.blurFull);
  const t = Math.min(1, Math.max(0, (speed - from) / (full - from)));
  return (t * t * (3 - 2 * t) * mine.blurStrength) / 100;
}

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uPicture;
/** Half the width and height of the picture one unit in front of the camera. */
uniform vec2 uHalf;
/** The camera's movement and the surface's way up, both as the camera sees them. cm/s. */
uniform vec3 uGoing;
uniform vec3 uUp;
/** How far the camera is above that surface, cm. */
uniform float uAbove;
/** Her middle and her size in the picture: x, y, half-width, half-height, 0..1. */
uniform vec4 uHer;
uniform float uShutter;
uniform float uStrength;
varying vec2 vAt;
${FILM_UNIFORMS}
${FILM_GLSL}

/** 0 on her, 1 clear of her. */
float clearOf(vec2 at) {
  vec2 d = (at - uHer.xy) / max(uHer.zw, vec2(1e-4));
  return smoothstep(0.8, 2.8, length(d));
}

void main() {
  vec2 p = (vAt * 2.0 - 1.0) * uHalf;
  // One over the distance to the ground in this direction. The sky never gets there.
  float near = max(0.0, -dot(vec3(p, -1.0), uUp)) / uAbove;
  float edge = smoothstep(0.38, 0.95, length((vAt - vec2(0.5, 0.45)) * vec2(1.7, 1.5)));
  near = max(near, edge / (uAbove * ${EDGE_FAR.toFixed(1)}));
  // How a still thing there slides across the picture while the camera moves.
  vec2 slide = -(uGoing.xy + p * uGoing.z) * near * uShutter;
  // The lane ahead of her stays easy to read; the rush is at the sides and underfoot.
  float side = smoothstep(0.08, 0.5, length((vAt - vec2(0.5, 0.52)) * vec2(1.25, 1.0)));
  vec2 smear = slide * mix(0.36, 1.0, side) / (2.0 * uHalf);
  float tall = length(smear * vec2(uHalf.x / uHalf.y, 1.0));
  smear *= min(1.0, ${LONGEST.toFixed(3)} / max(tall, 1e-5));
  float here = clearOf(vAt);
  float show = uStrength * here * smoothstep(0.0008, 0.004, min(tall, ${LONGEST.toFixed(3)}));
  if (show <= 0.004) discard;
  vec3 sum = vec3(0.0);
  float weight = 0.0;
  // A different start for each spot turns steps into grain.
  float jog = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  for (int i = 0; i < ${TAPS}; i++) {
    vec2 at = vAt + smear * ((float(i) + jog) / ${(TAPS - 1).toFixed(1)} - 0.5);
    float w = 0.02 + clearOf(at);
    sum += texture2D(uPicture, clamp(at, vec2(0.001), vec2(0.999))).rgb * w;
    weight += w;
  }
  vec3 smeared = sum / weight;
  if (isFinished()) smeared = finished(smeared, vAt);
  gl_FragColor = vec4(smeared, show);
}`;

export interface BlurView {
  /** How she and the camera moved, cm/s, world axes. */
  readonly going: Vec3;
  /** The way up out of what she is on. */
  readonly up: Vec3;
  /** Where she is in the drawing frame, and how long, cm. */
  readonly her: THREE.Vector3;
  readonly length: number;
  /** cm the camera is above the ground, when she isn't on it. */
  readonly above: number | null;
  /** She is in the picture. */
  readonly seen: boolean;
}

const v = new THREE.Vector3();
const turn = new THREE.Quaternion();

export class SpeedBlur {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;
  private strength = 0;
  private readonly still: boolean;

  /** `film`: what `finished()` reads on the chip. While there is nothing to finish it says so, and this is the blur it always was. */
  constructor(private readonly gl: THREE.WebGLRenderer, private readonly copy: PictureCopy, film: FilmUniforms) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: {
        uPicture: { value: null }, uHalf: { value: new THREE.Vector2(1, 1) }, uGoing: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) },
        uAbove: { value: 1 }, uHer: { value: new THREE.Vector4() }, uShutter: { value: SHUTTER }, uStrength: { value: 0 }, ...film,
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    // Someone who has asked their phone for less motion gets the slower speed without this.
    this.still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Once a frame, before `draw`: her real speed and the most she could do at all, cm/s, and what the player set. */
  update(speed: number, top: number, mine: MySettings, dt: number): void {
    const to = this.still ? 0 : blurAt(speed, mine);
    this.material.uniforms.uShutter.value = SHUTTER * Math.min(1, (MADE_FOR * top) / Math.max(speed, 1e-3));
    this.strength += (to - this.strength) * (1 - Math.exp(-dt / (to > this.strength ? COMES : GOES)));
    if (to === 0 && this.strength < 0.01) this.strength = 0;
  }

  get showing(): boolean {
    return this.strength > 0;
  }

  /** Over the finished picture. */
  draw(eye: THREE.PerspectiveCamera, view: BlurView): void {
    if (this.strength <= 0) return;
    const u = this.material.uniforms;
    const high = Math.tan((eye.fov * Math.PI) / 360);
    (u.uHalf.value as THREE.Vector2).set(high * eye.aspect, high);
    turn.copy(eye.quaternion).invert();
    (u.uGoing.value as THREE.Vector3).set(view.going.x, view.going.y, view.going.z).applyQuaternion(turn);
    (u.uUp.value as THREE.Vector3).set(view.up.x, view.up.y, view.up.z).applyQuaternion(turn);
    v.copy(eye.position).sub(view.her);
    u.uAbove.value = Math.max(0.25 * view.length, view.above ?? v.x * view.up.x + v.y * view.up.y + v.z * view.up.z);
    // Her place and size in the picture.
    const her = u.uHer.value as THREE.Vector4;
    if (view.seen) {
      const far = v.length();
      v.set(view.her.x + view.up.x * view.length * 0.2, view.her.y + view.up.y * view.length * 0.2, view.her.z + view.up.z * view.length * 0.2).project(eye);
      const tall = (view.length * 0.62) / (far * high * 2);
      her.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, (tall * 1.15) / eye.aspect, tall);
    } else her.set(-10, -10, 0.01, 0.01);
    u.uStrength.value = this.strength;

    // With the film finish on, this is the copy from before it: the finish is done to the smear, not the smear to the finish.
    u.uPicture.value = this.copy.take();
    this.gl.render(this.scene, this.camera);
  }

  dispose(): void {
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
