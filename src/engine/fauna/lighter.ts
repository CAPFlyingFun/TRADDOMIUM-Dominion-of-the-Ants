/**
 * THE SAME BODY WITH FEWER TRIANGLES, for an animal that is small on screen.
 *
 * A model from an artist has far more triangles than its picture has dots once it stands a few centimetres off: the
 * queen's hundred thousand land on a few hundred. `lighten` leaves most of them out. It picks from the corners the model
 * already has and makes none, so the light shape shares the model's own points, skin and bones: it costs a list of
 * triangles, moves exactly as the whole one does, and can be swapped for it between two frames.
 *
 * It is worked out once for each model, while it loads. `FaunaView` finds it on the model's shapes (`lighterOf`) and draws
 * it from `lightFrom` on.
 */
import * as THREE from 'three';

/** How far from the model's own surface the light one may stray, as a share of the model's size. Reaching it ends the work early. */
const STRAY = 0.02;
/** How much it counts when a surface would be lit differently, or a spot of the skin land elsewhere, beside the surface itself being elsewhere. */
const SHADING = 0.2;
const SKIN = 0.5;
/** Fewer triangles than this are few enough. */
const WORTH_IT = 5000;

/** The light version of a shape, if it has one. */
export const lighterOf = (geometry: THREE.BufferGeometry): THREE.BufferGeometry | null => (geometry.userData.lighter as THREE.BufferGeometry | undefined) ?? null;

/** Give every heavy shape in a model a light version with about `share` of its triangles. Where that can't be done it stays as it is. */
export async function lighten(model: THREE.Object3D, share: number): Promise<void> {
  const heavy = new Set<THREE.BufferGeometry>();
  model.traverse((o) => {
    const { geometry } = o as THREE.Mesh;
    if (geometry?.index != null && geometry.index.count / 3 > WORTH_IT && lighterOf(geometry) === null) heavy.add(geometry);
  });
  if (heavy.size === 0) return;
  const { MeshoptSimplifier } = await import('meshoptimizer/simplifier');
  if (!MeshoptSimplifier.supported) return;
  await MeshoptSimplifier.ready;
  for (const geometry of heavy) {
    const { position, normal, uv } = geometry.attributes;
    const index = geometry.index as THREE.BufferAttribute;
    const at = new Float32Array(position.count * 3), look = new Float32Array(position.count * 5);
    for (let i = 0; i < position.count; i += 1) {
      at.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
      if (normal !== undefined) look.set([normal.getX(i), normal.getY(i), normal.getZ(i)], i * 5);
      if (uv !== undefined) look.set([uv.getX(i), uv.getY(i)], i * 5 + 3);
    }
    // Along the cuts between the pieces of its skin little is left out, so a model cut into many keeps nearer a third than a
    // quarter. Let it cross them (`Permissive`) and scraps of one piece turn up in another: a fly's wing in its eye.
    const [kept] = MeshoptSimplifier.simplifyWithAttributes(
      Uint32Array.from(index.array), at, 3, look, 5, [SHADING, SHADING, SHADING, SKIN, SKIN], null, Math.floor((index.count / 3) * share) * 3, STRAY,
    );
    // A model in many small pieces can't lose much. Then there is nothing to swap.
    if (kept.length === 0 || kept.length > index.count * 0.8) continue;
    const light = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) light.setAttribute(name, attribute);
    light.setIndex(new THREE.BufferAttribute(position.count > 65_535 ? kept : Uint16Array.from(kept), 1));
    light.boundingBox = geometry.boundingBox;
    light.boundingSphere = geometry.boundingSphere;
    geometry.userData.lighter = light;
    // The points are the model's own: when it goes, so does this.
    geometry.addEventListener('dispose', () => light.dispose());
  }
}
