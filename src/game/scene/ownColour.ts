/** SIGNS TO HER, AND NO THINGS IN THE WORLD: a ring round what she could take, the trail, the marks of a quest, what her feelers tell her. With Night Vision on (`NightVision.ts`) they are drawn in their own colours all the same. */
import type * as THREE from 'three';

/** This, and everything under it, is one. */
export function keepsColour<T extends THREE.Object3D>(root: T): T {
  root.userData.keepsColour = true;
  return root;
}
