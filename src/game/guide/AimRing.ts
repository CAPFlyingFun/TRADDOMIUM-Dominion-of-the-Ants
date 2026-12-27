/**
 * THE QUIET RING round what the big button is for just now: food and water, or the spot on an animal her jaws are for. What she could pick up has a shining
 * rim of its own instead (`ground/MovedView.ts`). It always faces the eye, and lies over everything.
 */
import * as THREE from 'three';
import { world } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import type { Vec3 } from '../vec';

export const TINT = Object.freeze({ food: 0xffe2a6, foe: 0xff8a4c });

export class AimRing {
  readonly mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

  constructor(color: number) {
    this.mesh = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  /** Before the picture is taken. Null: there is nothing. `at`: x = wx, y = height, z = wz. */
  look(at: Vec3 | null, round: number, camera: THREE.Camera, opacity = 0.6): void {
    const { mesh } = this;
    mesh.visible = at !== null;
    if (at === null) return;
    const { lx, lz } = toLocal(world(at.x, at.z));
    mesh.position.set(lx, at.y, lz);
    mesh.quaternion.copy(camera.quaternion);
    mesh.scale.setScalar(round);
    mesh.material.opacity = opacity;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
