/**
 * WHAT ISN'T CLOSE. The layers nearest her (`TwoPass.ts`) hold a few centimetres
 * of ground, but a family of plants is one mesh however far apart they stand, and
 * would be worked through whole for each layer. This says which have not one plant
 * within reach, so they can be left out.
 */
import * as THREE from 'three';

/** A plant may lean this much farther than it is drawn, cm, and she may go this far before anyone looks again. */
const LEAN = 6;
const STEP = 3;
/** Plants come and go as she walks: look again after this many frames whatever she does. */
const STALE = 30;

const eye = new THREE.Vector3();

export class CloseUp {
  private readonly from = new THREE.Vector3(Infinity, 0, 0);
  private reach = 0;
  private age = 0;
  private none: THREE.Object3D[] = [];

  /** Those of `group`'s meshes that have nothing within `reach` cm of `at`, both in the scene's frame. */
  without(group: THREE.Object3D, at: THREE.Vector3, reach: number): readonly THREE.Object3D[] {
    eye.copy(at).sub(group.position);
    this.age += 1;
    if (this.age < STALE && reach <= this.reach && eye.distanceToSquared(this.from) < STEP * STEP) return this.none;
    this.age = 0;
    this.reach = reach + STEP;
    this.from.copy(eye);
    this.none = group.children.filter((o) => o instanceof THREE.InstancedMesh && !anyWithin(o, eye, reach + LEAN + 2 * STEP));
    return this.none;
  }
}

/** Is any of them within `reach` of a point? */
export function anyWithin(mesh: THREE.InstancedMesh, at: THREE.Vector3, reach: number): boolean {
  const { geometry, instanceMatrix, count } = mesh;
  if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
  const { center, radius } = geometry.boundingSphere as THREE.Sphere;
  const wide = center.length() + radius, m = instanceMatrix.array;
  for (let i = 0; i < count; i += 1) {
    const o = i * 16;
    const x = m[o + 12] - at.x, y = m[o + 13] - at.y, z = m[o + 14] - at.z;
    const big = Math.max(m[o] ** 2 + m[o + 1] ** 2 + m[o + 2] ** 2, m[o + 4] ** 2 + m[o + 5] ** 2 + m[o + 6] ** 2, m[o + 8] ** 2 + m[o + 9] ** 2 + m[o + 10] ** 2);
    const r = reach + wide * Math.sqrt(big);
    if (x * x + y * y + z * z < r * r) return true;
  }
  return false;
}
