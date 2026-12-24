/**
 * THE STILL ANT, for when she is only a dozen or two dots long: her lightest shape (`engine/fauna/detail.ts`) set once in her
 * resting pose, legs as thick as they are on the whole model, with no bones and no pictures. Every distant ant of her kind
 * shares it. It is made on the phone the first time it is needed; no file is added.
 */
import * as THREE from 'three';
import { isPlain, shapeAt, trianglesIn } from '../../engine/fauna/detail';

export interface FarAnt {
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
}

/** `posed` must stand at the origin, unscaled, in the pose to keep. `level` is the shape to take. */
export function stillAnt(posed: THREE.Object3D, level: number): FarAnt {
  posed.updateMatrixWorld(true);
  const at: number[] = [], facing: number[] = [], tint: number[] = [], faces: number[] = [];
  const p = new THREE.Vector3(), q = new THREE.Vector3(), white = new THREE.Color();
  posed.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const was = mesh.geometry, shape = mesh.geometry = shapeAt(was, level), { position, normal, color } = shape.attributes;
    const skin = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const seen = trianglesIn(shape).seen * 3, now = new Map<number, number>(), index = shape.index;
    if (shape.boundingBox === null) shape.computeBoundingBox();
    const step = shape.boundingBox!.getSize(new THREE.Vector3()).length() * 1e-3;
    // Where a point goes when its bones move, and where one goes that stands a hair off it: that way it faces.
    const moved = (i: number, off: number, out: THREE.Vector3): THREE.Vector3 => {
      out.fromBufferAttribute(position, i);
      if (off > 0 && normal !== undefined) out.addScaledVector(new THREE.Vector3().fromBufferAttribute(normal, i), off);
      const skinned = mesh as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh) skinned.applyBoneTransform(i, out);
      return out.applyMatrix4(mesh.matrixWorld);
    };
    for (let k = 0; k < seen; k += 1) {
      const i = index === null ? k : index.getX(k);
      let n = now.get(i);
      if (n === undefined) {
        now.set(i, n = at.length / 3);
        moved(i, 0, p).toArray(at, n * 3);
        moved(i, step, q).sub(p).normalize().toArray(facing, n * 3);
        (isPlain(was, level) && color !== undefined ? white.fromBufferAttribute(color, i) : white.setScalar(1)).multiply(skin.color).toArray(tint, n * 3);
      }
      faces.push(n);
    }
    mesh.geometry = was;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(facing, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  geometry.setIndex(faces);
  geometry.computeBoundingSphere();
  return { geometry, material: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) };
}
