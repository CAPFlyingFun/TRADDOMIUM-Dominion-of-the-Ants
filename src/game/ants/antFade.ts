/**
 * THE SKIN OF AN ANT WHO IS FADING (`crowd.ts`). Every ant of a kind that is far
 * enough off wears the same one: how much of her is left is worked out on the chip,
 * from how far she stands from the player and how long each of the two is just now.
 *
 * AND OF ONE THE EYE IS RIGHT BEHIND: in a worm's tunnel, or between a worm and a wall, a wing or her abdomen comes so close that it fills the
 * picture (Joshua, 2026-12-26). What of her is nearer to the eye than `CLOSE` of her own lengths isn't drawn (`closeSkin`).
 */
import * as THREE from 'three';
import { DOTS_GLSL } from '../ground/dots';
import { OTHERS } from '../settings';

/** The player's own place, local, and how long she is, cm. Set every frame. */
const her = { value: new THREE.Vector4() };

export function fadeFrom(place: THREE.Vector3, length: number): void {
  her.value.set(place.x, place.y, place.z, length);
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
