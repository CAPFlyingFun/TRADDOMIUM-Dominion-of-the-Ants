/**
 * THE SKIN OF AN ANT WHO IS FADING (`crowd.ts`). Every ant of a kind that is far
 * enough off wears the same one: how much of her is left is worked out on the chip,
 * from how far she stands from the player.
 */
import * as THREE from 'three';
import { DOTS_GLSL } from '../ground/dots';
import type { AntLookId } from './kinds';

/** The player's own place, local, set every frame. */
const her = { value: new THREE.Vector3() };
const reaches = new Map<AntLookId, { value: THREE.Vector2 }>();

const reachOf = (kind: AntLookId): { value: THREE.Vector2 } => {
  let reach = reaches.get(kind);
  if (reach === undefined) reaches.set(kind, reach = { value: new THREE.Vector2(1e6, 2e6) });
  return reach;
};

export function fadeFrom(place: THREE.Vector3): void {
  her.value.copy(place);
}

export function fadeBetween(kind: AntLookId, from: number, gone: number): void {
  reachOf(kind).value.set(from, gone);
}

const made = new WeakMap<THREE.Material, THREE.Material>();

/** The same skin for one of a kind who is fading. `prepare` is whatever else is done to the skin's shader. */
export function fadingSkin(skin: THREE.Material, kind: AntLookId, prepare?: (material: THREE.Material) => void): THREE.Material {
  let fading = made.get(skin);
  if (fading !== undefined) return fading;
  fading = skin.clone();
  prepare?.(fading);
  const before = fading.onBeforeCompile.bind(fading), key = fading.customProgramCacheKey.bind(fading);
  fading.customProgramCacheKey = () => `${key()}|fades`;
  fading.onBeforeCompile = (shader, gl) => {
    before(shader, gl);
    shader.uniforms.uFadeHer = her;
    shader.uniforms.uFadeReach = reachOf(kind);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uFadeHer;\nuniform vec2 uFadeReach;\nvarying float vLeft;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeft = 1.0 - smoothstep(uFadeReach.x, uFadeReach.y, distance(modelMatrix[3].xyz, uFadeHer));');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLeft;\n${DOTS_GLSL}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dotPlace() > vLeft) discard;');
  };
  made.set(skin, fading);
  return fading;
}
