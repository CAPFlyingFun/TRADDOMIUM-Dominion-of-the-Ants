/**
 * The bushes, the crowns and the palms: whole, inside the room their instances
 * give them, and with a light form of the same plant.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { broadleafGeometry, coastalGeometry, crownGeometry, shrubGeometry } from '../../src/engine/flora/leafy';
import { TREE_SHAPES, unitTree } from '../../src/engine/flora/treeGeometry';
import { WorldObjects } from '../../src/engine/flora/WorldObjects';

const box = (g: THREE.BufferGeometry): THREE.Box3 => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);
const triangles = (g: THREE.BufferGeometry): number => g.getAttribute('position').count / 3;
const wide = (g: THREE.BufferGeometry): number => {
  const p = g.getAttribute('position');
  let most = 0;
  for (let i = 0; i < p.count; i += 1) most = Math.max(most, Math.hypot(p.getX(i), p.getZ(i)));
  return most;
};

// Climbing looks for a plant this far out from its foot (`plantSolids.reachOf`).
describe('bushes', () => {
  it.each([['shrub', shrubGeometry, 0.66, 0], ['coastal', coastalGeometry, 1.2, -0.04], ['broadleaf', broadleafGeometry, 1.1, -0.04]] as const)('%s keeps to its room, near and far', (_name, make, most, foot) => {
    for (const light of [false, true]) {
      const g = make(light), b = box(g);
      expect(b.min.y).toBeCloseTo(foot, 2);
      expect(b.max.y).toBeGreaterThan(0.85);
      expect(b.max.y).toBeLessThan(1.1);
      expect(wide(g)).toBeLessThan(most);
      expect(wide(g)).toBeGreaterThan(most * 0.75);
      for (const name of ['position', 'normal', 'color', 'aLeaf']) expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true);
    }
    expect(triangles(make(true))).toBeLessThan(triangles(make()) / 2);
    // Every phone grows the same one.
    expect(Array.from(make().getAttribute('position').array)).toEqual(Array.from(make().getAttribute('position').array));
  });
});

describe('trees', () => {
  it('have leaves round the end of every bough, near and far', () => {
    for (const shape of TREE_SHAPES) {
      const { tufts } = unitTree(shape, 0x7e11);
      for (const light of [false, true]) {
        const p = crownGeometry(shape, 0x7e11, light).getAttribute('position');
        for (const t of tufts) {
          let near = 0;
          for (let i = 0; i < p.count; i += 1) if (Math.hypot(p.getX(i) - t.at.x, p.getY(i) - t.at.y, p.getZ(i) - t.at.z) < t.r * 2.4) near += 1;
          expect(near, `${shape} ${light ? 'far' : 'near'}`).toBeGreaterThan(20);
        }
      }
    }
  });

  it('are drawn with all of them: none are lost where wood and leaves are joined', () => {
    const flat = { heightAt: () => 0, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), revision: () => 0, revisionNear: () => 0, detailAt: () => 'hd' };
    const plants = new WorldObjects({ field: flat as never, habitatAt: () => ({}) as never, seed: 1, detail: 'low', radius: 100 });
    const trees = plants.group.children.filter((o) => o.name === 'tree') as THREE.InstancedMesh[];
    expect(trees).toHaveLength(6);
    trees.forEach((tree, i) => {
      const leaves = crownGeometry(TREE_SHAPES[i >> 1], 0x7e11, i % 2 === 1).getAttribute('position'), all = tree.geometry.getAttribute('position');
      const last = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number[] => [a.getX(a.count - 1), a.getY(a.count - 1), a.getZ(a.count - 1)];
      expect(all.count).toBeGreaterThan(leaves.count);
      expect(last(all)).toEqual(last(leaves));
    });
    plants.dispose();
  });
});
