/**
 * THE SKIN OF AN ANT WHO IS FADING (`crowd.ts`). Every ant of a kind that is far
 * enough off wears the same one: how much of her is left is worked out on the chip,
 * from how far she stands from the player and how long each of the two is just now.
 *
 * AND OF ONE THE EYE IS RIGHT BEHIND: in a worm's tunnel, or between a worm and a wall, a wing or her abdomen comes so close that it fills the
 * picture (Joshua, 2026-12-26). What of her is nearer to the eye than `CLOSE` of her own lengths isn't drawn (`closeSkin`).
 *
 * AND OF ANYBODY ELSE WHO STANDS BETWEEN THE EYE AND HER: whoever is after her comes from behind as often as not, and whoever keeps him off (`guard/stand.ts`) stands right before the camera then. She is seen
 * through, all of her, for as long as she does (`clearSkin`), as a leaf is there (`ground/SeeThrough.ts`).
 */
import * as THREE from 'three';
import { DOTS_GLSL } from '../ground/dots';
import { OTHERS, SEE_THROUGH } from '../settings';

/** The player's own place, local, and how long she is, cm, and where the eye is. Set every frame. */
const her = { value: new THREE.Vector4() }, eye = { value: new THREE.Vector3() };

export function fadeFrom(place: THREE.Vector3, length: number, from: THREE.Vector3): void {
  her.value.set(place.x, place.y, place.z, length);
  eye.value.copy(from);
}

/** So near to the eye nothing of her is left, and from here on all of it, in her own lengths. */
const CLOSE = [0.45, 0.85] as const;
/** How long she is, cm. */
const herLong = { value: 1 };
const closeUp = new WeakMap<THREE.Material, THREE.Material>();

/** Before she is drawn with one of these. */
export function closeFrom(length: number): void {
  herLong.value = length;
}

/** The same skin for my own ant while the eye is right behind her. */
export function closeSkin(skin: THREE.Material, prepare?: (material: THREE.Material) => void): THREE.Material {
  let close = closeUp.get(skin);
  if (close !== undefined) return close;
  close = skin.clone();
  prepare?.(close);
  const before = close.onBeforeCompile.bind(close), key = close.customProgramCacheKey.bind(close);
  close.customProgramCacheKey = () => `${key()}|close`;
  close.onBeforeCompile = (shader, gl) => {
    before(shader, gl);
    shader.uniforms.uHerLong = herLong;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uHerLong;\n${DOTS_GLSL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (dotPlace() > smoothstep(${n(CLOSE[0])}, ${n(CLOSE[1])}, length(vViewPosition) / uHerLong)) discard;`);
  };
  closeUp.set(skin, close);
  return close;
}

const made = new WeakMap<THREE.Material, THREE.Material>();
const n = (v: number): string => v.toFixed(3);

const clears = new WeakMap<THREE.Material, THREE.Material>();
/** How far off the line from the eye to her, against half of both their lengths, one is thinned as much as a leaf there, and from where on no longer; and so far along it, for right beside her nobody hides her. */
const OFF = [0.45, 1] as const, UP_TO = [0.78, 0.95] as const;

/** The same skin for somebody else who comes between the eye and the player. `long` and `prepare` as with `fadingSkin`. */
export function clearSkin(skin: THREE.Material, long: number, prepare?: (material: THREE.Material) => void): THREE.Material {
  let clear = clears.get(skin);
  if (clear !== undefined) return clear;
  clear = skin.clone();
  prepare?.(clear);
  const before = clear.onBeforeCompile.bind(clear), key = clear.customProgramCacheKey.bind(clear), own = { value: long };
  clear.customProgramCacheKey = () => `${key()}|clear`;
  clear.onBeforeCompile = (shader, gl) => {
    before(shader, gl);
    shader.uniforms.uFadeHer = her;
    shader.uniforms.uFadeEye = eye;
    shader.uniforms.uFadeLong = own;
    // As `isBefore` in `crowd.ts` has it.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uFadeHer;\nuniform vec3 uFadeEye;\nuniform float uFadeLong;\nvarying float vLeft;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 toHer = uFadeHer.xyz - uFadeEye, toThis = modelMatrix[3].xyz - uFadeEye;
float along = dot(toThis, toHer) / dot(toHer, toHer), both = 0.5 * (length(modelMatrix[1].xyz) * uFadeLong + uFadeHer.w);
vLeft = 1.0 - ${n(1 - SEE_THROUGH.keep)} * (1.0 - smoothstep(${n(OFF[0])} * both, ${n(OFF[1])} * both, length(toThis - toHer * max(0.0, along)))) * (1.0 - smoothstep(${n(UP_TO[0])}, ${n(UP_TO[1])}, along));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLeft;\n${DOTS_GLSL}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dotPlace() > vLeft) discard;');
  };
  clears.set(skin, clear);
  return clear;
}

/**
 * The same skin for one of a kind who is fading. `long`: how long she is in the mesh's own units, whatever her age: how big
 * the mesh is drawn says the rest, so a young one fades by her own length and all of them wear one skin. `prepare` is
 * whatever else is done to the skin's shader.
 */
export function fadingSkin(skin: THREE.Material, long: number, prepare?: (material: THREE.Material) => void): THREE.Material {
  let fading = made.get(skin);
  if (fading !== undefined) return fading;
  fading = skin.clone();
  prepare?.(fading);
  const before = fading.onBeforeCompile.bind(fading), key = fading.customProgramCacheKey.bind(fading), own = { value: long };
  fading.customProgramCacheKey = () => `${key()}|fades`;
  fading.onBeforeCompile = (shader, gl) => {
    before(shader, gl);
    shader.uniforms.uFadeHer = her;
    shader.uniforms.uFadeLong = own;
    // As `fadeReach` in `crowd.ts` has it: by whichever of the two is longer.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uFadeHer;\nuniform float uFadeLong;\nvarying float vLeft;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float fadeBy = max(uFadeHer.w, length(modelMatrix[1].xyz) * uFadeLong);
vLeft = 1.0 - smoothstep(${n(OTHERS.fadeFrom)} * fadeBy, ${n(OTHERS.goneAt)} * fadeBy, distance(modelMatrix[3].xyz, uFadeHer.xyz));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLeft;\n${DOTS_GLSL}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dotPlace() > vLeft) discard;');
  };
  made.set(skin, fading);
  return fading;
}
