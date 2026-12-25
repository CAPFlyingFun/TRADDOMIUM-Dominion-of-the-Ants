/**
 * HOW THICK A WORM IS ALL ALONG ITS BODY, read off its own skin, so that what she climbs is what she sees. For every joint: the
 * middle of the skin that follows it, and a point on that skin, both as the joint has them. Moved along with the joint they
 * say, in any pose, where the worm's middle is and how far its skin is from there.
 */
import * as THREE from 'three';
import type { SolidList } from '../ground/solidBox';

export interface Ring {
  readonly middle: THREE.Vector3;
  readonly skin: THREE.Vector3;
}

/** One ring for every joint of these names, in their order, or null when the model has no such joints. */
export function ringsOf(root: THREE.Object3D, names: readonly string[]): Ring[] | null {
  let mesh: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh ??= o as THREE.SkinnedMesh;
  });
  if (mesh === null) return null;
  const { geometry, skeleton, bindMatrix } = mesh as THREE.SkinnedMesh, { position, skinIndex, skinWeight } = geometry.attributes;
  const joints = names.map((name) => skeleton.bones.findIndex((b) => b.name === name));
  if (joints.length < 2 || joints.includes(-1)) return null;
  const at = joints.map((j) => new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[j].clone().invert()));
  const skins: THREE.Vector3[][] = joints.map(() => []);
  for (let i = 0; i < position.count; i += 1) {
    let main = 0;
    for (let k = 1; k < 4; k += 1) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, main)) main = k;
    skins[joints.indexOf(skinIndex.getComponent(i, main))]?.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(bindMatrix));
  }
  const along = new THREE.Vector3(), off = new THREE.Vector3(), rings: Ring[] = [];
  let thin = 0;
  joints.forEach((j, i) => {
    const skin = skins[i], middle = new THREE.Vector3();
    along.copy(at[Math.min(i + 1, at.length - 1)]).sub(at[Math.max(i - 1, 0)]).normalize();
    if (skin.length === 0) middle.copy(at[i]);
    else {
      const box = new THREE.Box3().setFromPoints(skin);
      box.getCenter(middle);
      thin = skin.reduce((sum, p) => sum + off.copy(p).sub(middle).addScaledVector(along, -off.dot(along)).length(), 0) / skin.length;
    }
    const aside = new THREE.Vector3(along.y, along.z, along.x).cross(along).normalize().multiplyScalar(thin).add(middle), into = skeleton.boneInverses[j];
    rings.push({ middle: middle.applyMatrix4(into), skin: aside.applyMatrix4(into) });
  });
  return rings;
}

const middle = new THREE.Vector3(), skin = new THREE.Vector3();

/** The body as it lies now, round bars from joint to joint. `place` says where in the world a point of the picture is. */
export function layChain(bones: readonly THREE.Object3D[], rings: readonly Ring[], place: (x: number, z: number) => { readonly wx: number; readonly wz: number }, into: SolidList): void {
  let ax = 0, ay = 0, az = 0, ra = 0;
  for (let i = 0; i < bones.length; i += 1) {
    const { matrixWorld } = bones[i];
    bones[i].updateWorldMatrix(true, false);
    middle.copy(rings[i].middle).applyMatrix4(matrixWorld);
    skin.copy(rings[i].skin).applyMatrix4(matrixWorld);
    const { wx, wz } = place(middle.x, middle.z), { y } = middle, rb = middle.distanceTo(skin);
    if (i > 0) into.add({ shape: 'capsule', kind: 'plant', ax, ay, az, bx: wx, by: y, bz: wz, ra, rb });
    ax = wx;
    ay = y;
    az = wz;
    ra = rb;
  }
}
