/**
 * THE SKIN OF AN ANT WHO IS FADING (`crowd.ts`). Every ant of a kind that is far
 * enough off wears the same one: how much of her is left is worked out on the chip,
 * from how far she stands from the player and how long each of the two is just now.
 */
import * as THREE from 'three';
import { DOTS_GLSL } from '../ground/dots';
import { OTHERS } from '../settings';

/** The player's own place, local, and how long she is, cm. Set every frame. */
const her = { value: new THREE.Vector4() };

export function fadeFrom(place: THREE.Vector3, length: number): void {
  her.value.set(place.x, place.y, place.z, length);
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
