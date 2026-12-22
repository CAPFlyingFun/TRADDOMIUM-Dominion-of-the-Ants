/**
 * ONE ANT ON SCREEN.
 *
 * FOUNDATION VERSION: the right model at the right size, standing the right way
 * up, legs still. The Ants agent owns this file and adds the walk, the wings
 * and the cheap far version.
 */
import * as THREE from 'three';
import { loadModel } from '../../engine/assets/assets';
import { toLocal } from '../../engine/world/origin';
import type { WorldSettings } from '../settings';
import type { AntPose } from './body';
import { ANT_KINDS, bodyLength, type AntKindId } from './kinds';

const box = new THREE.Box3();
const size = new THREE.Vector3();
const middle = new THREE.Vector3();
const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const basis = new THREE.Matrix4();

export class AntView {
  readonly group = new THREE.Group();
  private model: THREE.Object3D | null = null;
  private modelLength = 1;
  private gone = false;

  constructor(readonly kind: AntKindId) {
    void this.load();
  }

  private async load(): Promise<void> {
    const model = await loadModel(ANT_KINDS[this.kind].model, () => new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.6).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8a3b1c })));
    if (this.gone) return;
    model.updateMatrixWorld(true);
    box.setFromObject(model);
    box.getSize(size);
    box.getCenter(middle);
    this.modelLength = Math.max(1e-6, size.z);
    model.position.x -= middle.x;
    model.position.z -= middle.z;
    model.position.y -= box.min.y;
    model.traverse((o) => {
      o.frustumCulled = false;
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.model = model;
    this.group.add(model);
  }

  update(pose: AntPose, _travelled: number, settings: WorldSettings, _dt: number): void {
    const here = toLocal(pose.at);
    this.group.position.set(here.lx, pose.height, here.lz);
    Y.set(pose.up.x, pose.up.y, pose.up.z);
    Z.set(pose.forward.x, pose.forward.y, pose.forward.z);
    X.crossVectors(Y, Z);
    basis.makeBasis(X, Y, Z);
    this.group.quaternion.setFromRotationMatrix(basis);
    this.group.scale.setScalar(bodyLength(this.kind, settings) / this.modelLength);
  }

  get ready(): boolean {
    return this.model !== null;
  }

  dispose(): void {
    this.gone = true;
    this.group.removeFromParent();
  }
}
