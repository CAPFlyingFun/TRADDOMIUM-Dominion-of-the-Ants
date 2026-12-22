/**
 * THE CHEAP ANT, for when she is only a few dozen pixels long.
 *
 * The models are far heavier than anything that size needs (56,000 to 103,000
 * triangles). This stands a model in its resting pose once, melts together
 * every point that falls in the same small cube, and keeps what is left: one
 * plain shape with no bones, one material, shared by every distant ant of that
 * kind. It is made on the phone the first time it is needed; no file is added.
 */
import * as THREE from 'three';

/** Cubes along her body. More keeps thinner legs and costs more triangles. */
export const FAR_GRAIN = 52;

export interface FarAnt {
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
}

/** `posed` must stand at the origin, unscaled, in the pose to keep. */
export function meltAnt(posed: THREE.Object3D, length: number): FarAnt {
  posed.updateMatrixWorld(true);
  const cube = length / FAR_GRAIN;
  const slots = new Map<number, number>();
  const at: number[] = [], count: number[] = [], uv: number[] = [];
  const faces: number[] = [];
  const seen = new Set<string>();
  const p = new THREE.Vector3();
  let picture: THREE.Texture | null = null;
  let tint = new THREE.Color(1, 1, 1);
  posed.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const { position, uv: coords } = mesh.geometry.attributes;
    const from = new Int32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
      // Cube numbers fit in 11 bits each: a model is never 1000 cubes across.
      const key = ((Math.round(p.x / cube) + 1024) * 2048 + Math.round(p.y / cube) + 1024) * 2048 + Math.round(p.z / cube) + 1024;
      let slot = slots.get(key);
      if (slot === undefined) {
        slot = count.length;
        slots.set(key, slot);
        at.push(0, 0, 0);
        count.push(0);
        // One point's place in the picture, not an average: averages across a seam land anywhere.
        uv.push(coords === undefined ? 0 : coords.getX(i), coords === undefined ? 0 : coords.getY(i));
      }
      at[slot * 3] += p.x;
      at[slot * 3 + 1] += p.y;
      at[slot * 3 + 2] += p.z;
      count[slot]++;
      from[i] = slot;
    }
    const index = mesh.geometry.index;
    const corners = index === null ? position.count : index.count;
    for (let i = 0; i + 2 < corners; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => from[index === null ? i + k : index.getX(i + k)]);
      if (a === b || b === c || a === c) continue;
      const key = [a, b, c].sort((x, y) => x - y).join();
      if (seen.has(key)) continue;
      seen.add(key);
      faces.push(a, b, c);
    }
    const skin = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    picture ??= skin.map ?? null;
    if (picture === null && skin.color !== undefined) tint = skin.color.clone();
  });
  for (let i = 0; i < count.length; i++) for (let k = 0; k < 3; k++) at[i * 3 + k] /= count[i];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { geometry, material: new THREE.MeshLambertMaterial({ map: picture, color: tint, side: THREE.DoubleSide }) };
}
