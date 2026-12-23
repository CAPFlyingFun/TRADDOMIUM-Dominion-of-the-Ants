/**
 * THE CHEAP ANT, for when she is only a few dozen pixels long.
 *
 * The models are far heavier than anything that size needs (56,000 to 103,000
 * triangles). This stands a model in its resting pose once, melts together
 * every point that falls in the same small cube, and keeps what is left: one
 * plain shape with no bones and no pictures, its colours read off the skin,
 * shared by every distant ant of that kind. It is made on the phone the first time it is needed; no file is added.
 */
import * as THREE from 'three';

/** Cubes along her body. More keeps thinner legs and costs more triangles. */
export const FAR_GRAIN = 36;
/** The same for one only a few dozen dots long. */
export const PLAIN_GRAIN = 18;

/** Side of the shrunken picture colours are read from. */
const PICTURE = 256;

export interface FarAnt {
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
}

/** The skin's picture, small, as numbers to read a colour from. Null where there is no canvas to draw it on. */
function readPicture(picture: THREE.Texture | null): Uint8ClampedArray | null {
  if (picture === null || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PICTURE;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (pen === null) return null;
  pen.drawImage(picture.image as CanvasImageSource, 0, 0, PICTURE, PICTURE);
  return pen.getImageData(0, 0, PICTURE, PICTURE).data;
}

const wrap = (v: number): number => v - Math.floor(v);

/** `posed` must stand at the origin, unscaled, in the pose to keep. */
export function meltAnt(posed: THREE.Object3D, length: number, grain = FAR_GRAIN): FarAnt {
  posed.updateMatrixWorld(true);
  const cube = length / grain;
  const slots = new Map<number, number>();
  const at: number[] = [], count: number[] = [], tint: number[] = [];
  const faces: number[] = [];
  const seen = new Set<string>();
  const p = new THREE.Vector3();
  const colour = new THREE.Color();
  posed.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const { position, uv: coords } = mesh.geometry.attributes;
    const from = new Int32Array(position.count);
    const skin = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const picture = coords === undefined ? null : readPicture(skin.map ?? null);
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
        tint.push(0, 0, 0);
      }
      at[slot * 3] += p.x;
      at[slot * 3 + 1] += p.y;
      at[slot * 3 + 2] += p.z;
      count[slot]++;
      // Colours are kept, not places in the picture: those jump at every seam, and melting would smear across it.
      colour.copy(skin.color);
      if (picture !== null) {
        const pixel = (Math.floor(wrap(coords.getY(i)) * PICTURE) * PICTURE + Math.floor(wrap(coords.getX(i)) * PICTURE)) * 4;
        colour.setRGB(picture[pixel] / 255, picture[pixel + 1] / 255, picture[pixel + 2] / 255, THREE.SRGBColorSpace).multiply(skin.color);
      }
      tint[slot * 3] += colour.r;
      tint[slot * 3 + 1] += colour.g;
      tint[slot * 3 + 2] += colour.b;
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
  });
  for (let i = 0; i < count.length; i++) {
    for (let k = 0; k < 3; k++) {
      at[i * 3 + k] /= count[i];
      tint[i * 3 + k] /= count[i];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { geometry, material: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) };
}
