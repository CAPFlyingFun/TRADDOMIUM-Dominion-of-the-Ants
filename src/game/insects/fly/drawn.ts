/**
 * WHERE THE PARTS OF A FLY ARE AS IT IS DRAWN: read off the bones the engine has posed in this frame, into `FlyParts`. So whoever holds on to it goes with what is seen: with a leg that steps, a wing that opens, and the whole of it as it leans into a turn.
 *
 * Only for one that somebody holds on to or stands by: nobody else asks.
 */
import * as THREE from 'three';
import { local } from '../../../engine/world/coords';
import { toWorld } from '../../../engine/world/origin';
import { set, type Vec3 } from '../../vec';
import { FLY, FlyParts, foldedWing, layLeg, LIMB_BONES, TURNING, UNIT, WINGS_AT } from './parts';

interface Bound {
  readonly bone: THREE.Bone;
  /** From the model as it stands to the bone: what it was bound with. */
  readonly from: THREE.Matrix4;
}
interface Bones {
  readonly head: Bound;
  readonly abdomen: Bound;
  readonly wings: readonly Bound[];
  readonly legs: readonly (readonly Bound[])[];
}
const known = new WeakMap<THREE.Object3D, Bones | null>();

function bonesIn(root: THREE.Object3D): Bones | null {
  let bones = known.get(root);
  if (bones !== undefined) return bones;
  const all = new Map<string, Bound>();
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) mesh.skeleton.bones.forEach((bone, i) => all.set(bone.name, { bone, from: mesh.skeleton.boneInverses[i].clone() }));
  });
  const body = all.get(TURNING.body), names = [TURNING.body, TURNING.head, TURNING.abdomen, ...TURNING.wings, ...LIMB_BONES.flat()];
  // A plain shape that stands for a model that couldn't be had has none of them.
  bones = names.some((name) => !all.has(name)) ? null : { head: all.get(TURNING.head)!, abdomen: all.get(TURNING.abdomen)!, wings: TURNING.wings.map((name) => all.get(name)!), legs: LIMB_BONES.map((leg) => leg.map((name) => all.get(name)!)) };
  if (bones !== null && body !== undefined) {
    // What they were bound in has a measure and a middle of its own. That is the same for all of them, and one of them still is where it was.
    root.updateMatrixWorld(true);
    const own = body.from.clone().invert().multiply(new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(body.bone.matrixWorld).invert());
    for (const { from } of new Set(all.values())) from.multiply(own);
  }
  known.set(root, bones);
  return bones;
}

const back = new THREE.Matrix4(), moved = new THREE.Matrix4(), spot = new THREE.Vector3(), turn = new THREE.Quaternion(), at12 = new Float64Array(12);
const FOLDED = [foldedWing(1), foldedWing(-1)] as const, STRAIGHT = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }] as const, REST = FLY.rest().p;

/** False: it isn't drawn with bones. `size`: how many times as long as the mean of its kind. */
export function readFly(parts: FlyParts, root: THREE.Object3D, size: number): boolean {
  const bones = bonesIn(root);
  if (bones === null) return false;
  root.updateMatrixWorld(true);
  back.copy(root.matrixWorld).invert();
  const { rig, frame: f } = parts, { wx, wz } = toWorld(local(root.position.x, root.position.z));
  set(f.at, wx, root.position.y, wz);
  f.size = size;
  for (const [i, way] of ([f.x, f.y, f.z] as Vec3[]).entries()) {
    spot.copy(STRAIGHT[i] as THREE.Vector3).applyQuaternion(root.quaternion);
    set(way, spot.x, spot.y, spot.z);
  }
  // What goes with a bone has moved with it from where it was when the two were bound.
  const turns = ({ bone, from }: Bound, j: number, ways: readonly Vec3[]): void => {
    moved.multiplyMatrices(back, bone.matrixWorld).multiply(from);
    carries(j, rig.p, j * 3);
    turn.setFromRotationMatrix(moved);
    ways.forEach((way, k) => {
      spot.set(way.x, way.y, way.z).applyQuaternion(turn);
      rig.r.set([spot.x, spot.y, spot.z], j * 9 + k * 3);
    });
  };
  turns(bones.head, 1, STRAIGHT);
  turns(bones.abdomen, 2, STRAIGHT);
  bones.wings.forEach((wing, i) => turns(wing, WINGS_AT + i, FOLDED[i]));
  bones.legs.forEach((leg, i) => {
    const { joint } = FLY.legs[i];
    for (let q = 0; q < 4; q += 1) {
      moved.multiplyMatrices(back, leg[q].bone.matrixWorld);
      at12.set([moved.elements[12] * UNIT, moved.elements[13] * UNIT, moved.elements[14] * UNIT], q * 3);
    }
    layLeg(rig, joint, at12);
  });
  return true;
}

/** Where a joint that stood at its place in the model is now. */
function carries(j: number, out: Float64Array, o: number): void {
  spot.set(REST[j * 3] / UNIT, REST[j * 3 + 1] / UNIT, REST[j * 3 + 2] / UNIT).applyMatrix4(moved);
  out.set([spot.x * UNIT, spot.y * UNIT, spot.z * UNIT], o);
}
