/** A real housefly for the tests, out of its model file and posed by the engine's own code, and the parts of it somebody holds on to. A test file that takes this has to mock `engine/world/origin`, or the island's is used. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { vi } from 'vitest';
import { newMotion, poseGaster, poseHead, poseLegs, type RigMotion } from '../../src/engine/fauna/motion';
import { measureRig, type RigAnatomy } from '../../src/engine/fauna/rig';
import { poseWings } from '../../src/engine/fauna/wings';
import { readFly } from '../../src/game/insects/fly/drawn';
import { FlyParts, UNIT } from '../../src/game/insects/fly/parts';
import type { Vec3 } from '../../src/game/vec';

export async function flyModel(): Promise<THREE.Object3D> {
  (globalThis as { self?: unknown }).self ??= globalThis;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const file = readFileSync('public/models/housefly.glb'), loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');
  scene.updateMatrixWorld(true);
  return scene;
}

const measured = new WeakMap<THREE.Object3D, RigAnatomy>();
/** One that walks, flies and leans as it is told. Everything in the world, cm. */
export class Buzzer {
  readonly parts = new FlyParts('o:7');
  readonly motion: RigMotion = newMotion();
  private readonly is: RigAnatomy;
  constructor(readonly root: THREE.Object3D, readonly size = 1) {
    // Measured once, before anything of it is posed.
    const was = measured.get(root) ?? measureRig(root, null);
    measured.set(root, was);
    this.is = was;
  }
  private bone = (name: string): THREE.Bone => this.root.getObjectByName(name) as THREE.Bone;
  /** `walked`: in its own lengths since the last time. `air`: 0 its wings folded .. 1 spread and beating. */
  put(at: Vec3, turned: THREE.Quaternion, { air = 0, walked = 0, dt = 1 / 60 } = {}): void {
    const { root, motion: m, is, parts, size } = this;
    m.alive += dt;
    m.air = air;
    m.moving = walked > 0 ? 1 : 0;
    m.strides += walked * 2.5;
    poseLegs(is.legs.map((spec) => ({ spec, bone: this.bone(spec.coxa), femur: spec.femur === null ? null : this.bone(spec.femur) })), m, 0.65 * size, 0);
    poseWings(is.wings.map((spec) => ({ spec, bone: this.bone(spec.bone) })), m, 0, 170);
    if (is.head !== null) poseHead({ spec: is.head, bone: this.bone(is.head.bone) }, m, 0);
    if (is.gaster !== null) poseGaster({ spec: is.gaster, bone: this.bone(is.gaster.bone) }, m, 0.65 * size, 0);
    root.position.set(at.x, at.y, at.z);
    root.quaternion.copy(turned);
    root.scale.setScalar(UNIT * size);
    parts.isUp = air > 0;
    if (!readFly(parts, root, size)) throw new Error('no bones');
  }
}
