/**
 * WHAT STANDS BETWEEN THE CAMERA AND HER GOES SEE-THROUGH.
 *
 * Joshua, 2026-12-23: "fades the leaf or object you are under or blocking the
 * view so you can still see under it, but also the object as well." It is what
 * TOTL does (its `render/seeThrough.ts`), told to work on plants that are drawn
 * by the hundred in one go: there a whole piece fades, here only its part that
 * is in the way, worked out for every dot.
 *
 * A ray is walked from her to the camera through everything there is to climb.
 * Only while it meets something do plants and small things wear the material that
 * can leave dots out: a phone draws one that can't a good deal faster. In that
 * material the dots inside a cone from the eye to her are thinned to a fixed
 * pattern, so nothing has to be sorted or drawn twice and nothing crawls.
 *
 * The leaf she stands on stays whole, unless the camera is on its other side.
 */
import * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import type { AntBody } from '../ants/body';
import { SEE_THROUGH } from '../settings';
import { newHit, type SurfaceWorld } from './surface';

const hit = newHit();
const eyes = new THREE.Vector3();
const middle = new THREE.Vector3();
const up = new THREE.Vector3();

/** Body lengths above her feet that the ray and the cone aim at. */
const MIDDLE = 0.3;
/** Where along her the three rays begin, body lengths ahead of her middle. One is walked each frame. */
const ALONG = [0, 0.4, -0.4] as const;
/** The most places one ray asks about, and the least distance between two, cm: a leaf is this thick. */
const LOOKS = 48;
const LEAST_STEP = 0.03;
/** How many new lists of things one ray may have made. From half a meter out a walking ant needs a few every frame, and all at once is a hitch. */
const MOST_NEW = 2;
/** cm. A thing farther than this from a point may go unreported (`CombinedSurface`). */
const KNOWN = 3;

export class SeeThrough {
  /** Handed to every material that can thin. */
  readonly uniforms = {
    /** Her middle as the eye sees it, cm, and how far things have faded, 0..1. */
    uSeeHer: { value: new THREE.Vector4(0, 0, -1, 0) },
    /** The way up from what she stands on, as the eye sees it, and how far up things may fade from. */
    uSeeFloor: { value: new THREE.Vector4(0, 0, 0, -1) },
    /** Her length, and how far round her the cone reaches, cm. */
    uSeeSize: { value: new THREE.Vector2(1, 1) },
  };
  private readonly blocked = [false, false, false];
  private turn = 0;
  private linger = 0;
  private readonly probe = { wx: 0, wz: 0 };

  /** `things` answers for what can fade, and not for the ground: the camera stays out of that by itself. `made` counts the lists it has made for that. */
  constructor(private readonly things: SurfaceWorld, private readonly made: () => number = () => 0) {}

  /** Whether anything is faded at all, and the thinning materials are wanted. */
  get on(): boolean {
    return this.uniforms.uSeeHer.value.w > 0;
  }

  /** Once a frame, when the camera is where the picture will be taken from. `length` is hers, cm. */
  update(camera: THREE.PerspectiveCamera, body: AntBody, length: number, seen: boolean, dt: number): void {
    const p = toLocal(body.at);
    const eye = eyes.copy(camera.position).sub(middle.set(p.lx, body.height, p.lz));
    this.turn = (this.turn + 1) % ALONG.length;
    this.blocked[this.turn] = seen && this.blocks(body, length, eye, ALONG[this.turn], this.blocked[this.turn]);
    this.linger = seen && this.blocked.includes(true) ? SEE_THROUGH.linger : Math.max(0, this.linger - dt);

    const her = this.uniforms.uSeeHer.value;
    const to = seen && this.linger > 0 ? 1 : 0;
    let much = her.w + (to - her.w) * (1 - Math.exp(-dt * SEE_THROUGH.speed));
    if (!seen || (to === 0 && much < 0.02)) much = 0;

    // As the eye sees it: the shaders have every dot's place that way already.
    up.set(body.up.x, body.up.y, body.up.z);
    const hers = eye.dot(up) > 0;
    middle.addScaledVector(up, MIDDLE * length).applyMatrix4(camera.matrixWorldInverse);
    her.set(middle.x, middle.y, middle.z, much);
    up.transformDirection(camera.matrixWorldInverse);
    // From her feet up. Seen from the other side of her leaf there is no such floor: that leaf is in the way.
    if (hers) this.uniforms.uSeeFloor.value.set(up.x, up.y, up.z, middle.dot(up) - (MIDDLE - SEE_THROUGH.floor) * length);
    else this.uniforms.uSeeFloor.value.set(0, 0, 0, -1);
    this.uniforms.uSeeSize.value.set(length, Math.max(SEE_THROUGH.atHer * length, SEE_THROUGH.share * eye.length()));
  }

  /** Walk from her to the camera. Each answer says how far the next step is safe. Out of time, it is as it `was`; the next ray gets farther. */
  private blocks(body: AntBody, length: number, eye: THREE.Vector3, along: number, was: boolean): boolean {
    const enough = this.made() + MOST_NEW;
    const { up: u, forward: f } = body;
    const h = MIDDLE * length, a = along * length;
    const x = u.x * h + f.x * a, y = u.y * h + f.y * a, z = u.z * h + f.z * a;
    const dx = eye.x - x, dy = eye.y - y, dz = eye.z - z;
    const long = Math.hypot(dx, dy, dz);
    // The first bit is hers: a leg over the rim of a leaf hides nothing.
    let t = SEE_THROUGH.before * length;
    for (let i = 0; i < LOOKS && t < long; i += 1) {
      const s = t / long;
      this.probe.wx = body.at.wx + x + dx * s;
      this.probe.wz = body.at.wz + z + dz * s;
      const gap = this.things.nearest(this.probe as WorldPoint, body.height + y + dy * s, hit).distance;
      if (gap < 0) return true;
      if (this.made() >= enough) return was;
      t += Math.max(LEAST_STEP, Math.min(KNOWN, gap));
    }
    return false;
  }
}

const num = (v: number): string => v.toFixed(3);

/** For the head of a fragment shader. Without `SEE_THROUGH` defined it adds nothing. */
export const SEE_THROUGH_HEAD = /* glsl */ `
#ifdef SEE_THROUGH
uniform vec4 uSeeHer;
uniform vec4 uSeeFloor;
uniform vec2 uSeeSize;
/** Whether the dot at \`p\`, as the eye sees it, is one of those left out. */
bool leftOut(vec3 p) {
  float far = length(uSeeHer.xyz), stop = far - ${num(SEE_THROUGH.before)} * uSeeSize.x;
  vec3 way = uSeeHer.xyz / far;
  float s = dot(p, way);
  if (s > stop || dot(p, uSeeFloor.xyz) < uSeeFloor.w) return false;
  float wide = mix(${num(SEE_THROUGH.atCamera)} * uSeeSize.x, uSeeSize.y, clamp(s / far, 0.0, 1.0));
  float gone = uSeeHer.w * ${num(1 - SEE_THROUGH.keep)} * (1.0 - smoothstep(wide * ${num(1 - SEE_THROUGH.soft)}, wide, length(p - way * s)))
    * (1.0 - smoothstep(stop - ${num(SEE_THROUGH.before)} * uSeeSize.x, stop, s));
  // Sixty-four steps in a square of eight by eight dots, always the same. With sixteen there were rings in the soft edge.
  ivec2 at = ivec2(gl_FragCoord.xy) & 7;
  int x = at.x ^ at.y, y = at.y;
  int place = ((x & 1) << 5) | ((y & 1) << 4) | ((x & 2) << 2) | ((y & 2) << 1) | ((x & 4) >> 1) | ((y & 4) >> 2);
  return (float(place) + 0.5) / 64.0 < gone;
}
#endif`;

/** First thing in the shader's work. `bark` picks out the parts that are round: from inside one of those there is nothing to see of it. */
export const seeThroughTest = (bark: string | null): string => /* glsl */ `
#ifdef SEE_THROUGH
  ${bark === null ? '' : `if (uSeeHer.w > 0.0 && !gl_FrontFacing && ${bark}) discard;`}
  if (uSeeHer.w > 0.0 && leftOut(-vViewPosition)) discard;
#endif`;

/** What a material needs to be one that can thin. */
export const SEE_THROUGH_DEFINES = Object.freeze({ SEE_THROUGH: '' });
