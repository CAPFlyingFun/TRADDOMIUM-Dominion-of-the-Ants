/**
 * THE ANIMALS' MODELS, one of each for the whole game: fetched once, given their lighter shapes once (`detail.ts`), and
 * shared by everybody who draws that animal, a player's ant and a wild one alike. A copy has bones of its own and shares
 * the shapes, the skin and the pictures.
 */
import type * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadModel } from '../assets/assets';
import { addDetail, type DetailPlan } from './detail';

const kept = new Map<string, Promise<THREE.Object3D>>();

/** The shared model of a file, with its lighter shapes. `standIn` is what to show when it can't be had; then the next to ask tries again. */
export function insectModel(path: string, standIn: () => THREE.Object3D, plan: DetailPlan): Promise<THREE.Object3D> {
  let model = kept.get(path);
  if (model === undefined) {
    model = loadModel(path, standIn).then(async (root) => {
      if (root.userData.isPlaceholder === true) kept.delete(path);
      else await addDetail(root, plan);
      return root;
    });
    kept.set(path, model);
  }
  return model;
}

/** One of its own to pose, place and scale. */
export const insectCopy = async (path: string, standIn: () => THREE.Object3D, plan: DetailPlan): Promise<THREE.Object3D> => {
  const model = await insectModel(path, standIn, plan);
  return model.userData.isPlaceholder === true ? model : cloneSkinned(model);
};
