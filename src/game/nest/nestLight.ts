/**
 * LIGHT UNDER THE GROUND. Whatever can be in a nest (its walls, ants, what they
 * carry) takes the sun and the sky by how far it is from a mouth: the sun only
 * where it really looks in through the hole, the sky a hand's breadth further.
 * Deeper in there is a dim warm light of the game's own, a little brighter round
 * her, as an ant feels her way about in the dark.
 *
 * It is worked out from where a point is, so nobody has to be told what is
 * inside: an ant that walks in goes dark by herself, on every phone.
 */
import * as THREE from 'three';
import { toLocal } from '../../engine/world/origin';
import type { Vec3 } from '../vec';
import { SKY_SHARE } from '../ground/NearShadow';
import { CAVE } from '../settings';
import type { Nest } from './Nest';

/** Most mouths a nest has. After them comes the one of a worm's tunnel. */
export const MOUTHS = 2;
/** The nest, and the tunnel of a worm (`fight/`). */
const HOLLOWS = 2;

const vectors = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4());

/** One set for every material: there is one nest near her, and one tunnel at the most. */
export const nestUniforms = {
  /** The middle of each in the scene, and whether it is there. */
  uNest: { value: vectors(HOLLOWS) },
  /** How wide its mound is, how high, and how the ground under it leans. */
  uNestMound: { value: vectors(HOLLOWS) },
  /** The mouths in the scene, and how wide they are; and the way out of each. */
  uNestMouth: { value: vectors(MOUTHS + 1) },
  uNestOut: { value: vectors(MOUTHS + 1) },
  /** Where she is, for the light round her. */
  uNestHer: { value: new THREE.Vector3() },
};

/** Once a frame, and whenever the origin moved. `lean`: how the survey's ground rises along x and z there. */
export function lightNest(nest: Nest | null, lean: { readonly x: number; readonly z: number }, her: Vec3): void {
  put(0, 0, MOUTHS, nest, lean);
  nestUniforms.uNestHer.value.set(her.x, her.y, her.z);
}

/** The same for a worm's tunnel. */
export const lightTunnel = (tunnel: Nest | null, lean: { readonly x: number; readonly z: number }): void => put(1, MOUTHS, MOUTHS + 1, tunnel, lean);

/** Into its place, with its mouths from the one number to the other. */
function put(n: number, from: number, to: number, nest: Nest | null, lean: { readonly x: number; readonly z: number }): void {
  const { uNest, uNestMound, uNestMouth, uNestOut } = nestUniforms;
  uNest.value[n].w = nest === null ? 0 : 1;
  if (nest === null) return;
  const { lx, lz } = toLocal(nest.at), { mound, mouths } = nest.plan;
  uNest.value[n].set(lx, nest.base, lz, 1);
  uNestMound.value[n].set(mound.radius, mound.height, lean.x, lean.z);
  for (let i = from; i < to; i += 1) {
    const m = mouths[i - from];
    if (m === undefined) uNestMouth.value[i].set(0, 0, 0, 0);
    else {
      uNestMouth.value[i].set(lx + m.at.x, nest.base + m.at.y, lz + m.at.z, m.radius);
      uNestOut.value[i].set(m.out.x, m.out.y, m.out.z, 0);
    }
  }
}

const n = (v: number): string => v.toFixed(3);

/** For the head of a fragment shader. */
export const NEST_LIGHT = /* glsl */ `
uniform vec4 uNest[${HOLLOWS}];
uniform vec4 uNestMound[${HOLLOWS}];
uniform vec4 uNestMouth[${MOUTHS + 1}];
uniform vec4 uNestOut[${MOUTHS + 1}];
uniform vec3 uNestHer;
/** The same for one of the two, whose mouths go from the one number to the other. */
vec3 dayIn(vec4 middle, vec4 mound, int from, int to, vec3 p, vec3 sun) {
  if (middle.w == 0.0) return vec3(1.0, 1.0, 0.0);
  vec2 off = p.xz - middle.xz;
  float away = length(off);
  if (away > 56.0) return vec3(1.0, 1.0, 0.0);
  float top = middle.y + dot(off, mound.zw) + (away < mound.x ? mound.y * 0.5 * (1.0 + cos(3.14159 * away / max(mound.x, 1.0))) : 0.0);
  // The ground has bumps of a centimetre either way, and nobody on it is to go dark in a dip.
  float under = smoothstep(0.7, 2.4, top - p.y);
  if (under <= 0.0) return vec3(1.0, 1.0, 0.0);
  float lit = 0.0, sky = 0.0;
  for (int i = from; i < to; i++) {
    float wide = uNestMouth[i].w;
    if (wide == 0.0) continue;
    vec3 to = uNestMouth[i].xyz - p, way = uNestOut[i].xyz;
    float far = length(to), up = dot(sun, way), t = dot(to, way) / max(up, 1e-3);
    sky = max(sky, exp(-max(0.0, far - 1.5) / ${n(CAVE.sky)}));
    // Where the way to the sun goes through the round of the mouth.
    if (up > 0.03) lit = max(lit, (1.0 - smoothstep(wide * 0.72, wide * 1.12, length(sun * t - to))) * smoothstep(-1.5, 0.5, t) * (1.0 - smoothstep(${n(CAVE.sun[0])}, ${n(CAVE.sun[1])}, far)));
  }
  return vec3(mix(1.0, lit, under), mix(1.0, sky, under), under);
}
/** How much of the sun (x) and of the sky (y) comes to a point, and how much of it is under the ground at all (z). */
vec3 nestDay(vec3 p, vec3 sun) {
  vec3 day = dayIn(uNest[0], uNestMound[0], 0, ${MOUTHS}, p, sun);
  if (uNest[1].w == 0.0) return day;
  vec3 tunnel = dayIn(uNest[1], uNestMound[1], ${MOUTHS}, ${MOUTHS + 1}, p, sun);
  return tunnel.z > day.z ? tunnel : day;
}
/** The light there is where none comes from outside. normal and toEye in the scene's directions. */
vec3 nestDark(vec3 p, vec3 normal, vec3 toEye) {
  vec3 off = p - uNestHer;
  float near = 1.0 / (1.0 + dot(off, off) * ${n(1 / CAVE.reach ** 2)});
  return vec3(1.0, 0.8, 0.58) * (${n(CAVE.base)} * (0.65 + 0.35 * normal.y) + ${n(CAVE.near)} * near * (0.3 + 0.7 * max(0.0, dot(normal, toEye))));
}`;

const swap = (code: string, from: string, to: string): string => {
  if (!code.includes(from)) throw new Error(`nest: the light under the ground has nothing to go by any more: ${from.slice(0, 40)}`);
  return code.replace(from, to);
};

/**
 * Give a material that takes the light as the ground does (`ground/NearShadow.ts`) the light of the nest as well: called
 * on its shader when all else is in. `much`: how much of the dim light it takes, against the walls.
 */
export function lightInNest(shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }, much = 1): void {
  Object.assign(shader.uniforms, nestUniforms);
  let code = swap(shader.fragmentShader, 'void main() {', `${NEST_LIGHT}\nvoid main() {`);
  code = swap(code, 'bool looks = true;', `vec3 nestAt = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
    vec3 nest = vec3( 1.0, 1.0, 0.0 );
    #if NUM_DIR_LIGHTS > 0
      nest = nestDay( nestAt, ( vec4( directionalLights[ 0 ].direction, 0.0 ) * viewMatrix ).xyz );
    #endif
    // Where neither comes there is no shade to look for.
    bool looks = max( nest.x, nest.y ) > 0.004;`);
  code = swap(code, 'directLight.color *= sunShade * ', 'directLight.color *= nest.x * sunShade * ');
  shader.fragmentShader = swap(code, SKY_SHARE, `${SKY_SHARE}
    reflectedLight.indirectDiffuse *= nest.y;
    if ( nest.z > 0.0 ) reflectedLight.indirectDiffuse += diffuseColor.rgb * nestDark( nestAt, ( vec4( normal, 0.0 ) * viewMatrix ).xyz, normalize( cameraPosition - nestAt ) ) * ( nest.z * ( 1.0 - nest.y ) * ${n(much)} );`);
}
