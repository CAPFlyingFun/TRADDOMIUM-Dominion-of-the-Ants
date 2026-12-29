/**
 * ONE OF THEM AS IT IS SEEN: a skin on its joints (`rig.ts`). The joints are plain numbers in the animal's own frame, and what the chip needs is made straight from them, so nothing is worked out twice and nothing hangs in the
 * scene but the one mesh. Where the animal is in the world is the mesh's own place, so far from the drawing origin its legs are as exact as near it.
 */
import * as THREE from 'three';
import { castShade } from '../../engine/fauna/detail';
import type { Rig } from './rig';

/** three wants a bone and a matrix for every joint, and nobody ever looks at them. So one set does for all of a kind: they would be nine tenths of what one animal weighs. */
interface Idle {
  readonly bones: THREE.Bone[];
  readonly inverses: THREE.Matrix4[];
}
const idle = new WeakMap<Rig, Idle>();
function idleOf(rest: Rig): Idle {
  let set = idle.get(rest);
  if (set === undefined) idle.set(rest, set = { bones: rest.joints.map(() => new THREE.Bone()), inverses: rest.joints.map(() => new THREE.Matrix4()) });
  return set;
}

/** Joints for the chip, out of a rig instead of out of three's bones. */
class Joints extends THREE.Skeleton {
  /** Something about them has changed since they were sent. */
  stale = true;

  constructor(private readonly rest: Rig, private readonly now: Rig) {
    super(idleOf(rest).bones, idleOf(rest).inverses);
  }

  override update(): void {
    if (!this.stale) return;
    this.stale = false;
    const { rest: { p: p0, r: r0 }, now: { p, r, s }, boneMatrices: m } = this;
    if (m === null) return;
    for (let j = 0, o = 0, k = 0, q = 0; o < r.length; j += 1, o += 9, k += 3, q += 16) {
      const ax = r[o] * s[k], ay = r[o + 1] * s[k], az = r[o + 2] * s[k], bx = r[o + 3] * s[k + 1], by = r[o + 4] * s[k + 1], bz = r[o + 5] * s[k + 1], cx = r[o + 6] * s[k + 2], cy = r[o + 7] * s[k + 2], cz = r[o + 8] * s[k + 2];
      const x = p0[k], y = p0[k + 1], z = p0[k + 2];
      // Out of the way it was turned at rest, and into the way it is turned now.
      for (let c = 0; c < 3; c += 1) {
        const u = r0[o + c], v = r0[o + 3 + c], w = r0[o + 6 + c];
        m[q + c * 4] = ax * u + bx * v + cx * w;
        m[q + c * 4 + 1] = ay * u + by * v + cy * w;
        m[q + c * 4 + 2] = az * u + bz * v + cz * w;
        m[q + c * 4 + 3] = 0;
      }
      m[q + 12] = p[k] - m[q] * x - m[q + 4] * y - m[q + 8] * z;
      m[q + 13] = p[k + 1] - m[q + 1] * x - m[q + 5] * y - m[q + 9] * z;
      m[q + 14] = p[k + 2] - m[q + 2] * x - m[q + 6] * y - m[q + 10] * z;
      m[q + 15] = 1;
    }
    if (this.boneTexture !== null) this.boneTexture.needsUpdate = true;
  }
}

export class Drawn {
  readonly mesh: THREE.SkinnedMesh;
  private readonly joints: Joints;
  /** Which of its shapes it wears, 0 the finest. */
  private level = 0;

  /** `rest`: its joints as its skin was made on them. `now`: as they are. `reach`: how far any of it gets from the middle, cm. `shade`: what its shadow is drawn with, where that isn't all of it. */
  constructor(private readonly shapes: readonly THREE.BufferGeometry[], skin: THREE.Material, rest: Rig, now: Rig, reach: number, shade: THREE.Material | null = null) {
    const mesh = new THREE.SkinnedMesh(shapes[0], skin);
    this.joints = new Joints(rest, now);
    // The joints are told in the mesh's own frame, and not in the world.
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(this.joints, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, reach * 0.2, 0), reach);
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    castShade(mesh);
    if (shade !== null) mesh.customDepthMaterial = shade;
    this.mesh = mesh;
  }

  /** Its joints have moved. */
  moved(): void {
    this.joints.stale = true;
  }

  wear(level: number): void {
    const now = Math.min(level, this.shapes.length - 1);
    if (now === this.level) return;
    this.level = now;
    this.mesh.geometry = this.shapes[now];
  }

  get worn(): number {
    return this.level;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.joints.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial?.dispose();
  }
}
