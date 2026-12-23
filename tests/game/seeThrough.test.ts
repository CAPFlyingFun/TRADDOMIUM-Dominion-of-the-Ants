/** What is between the camera and her fades, and nothing else does. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { toLocal } from '../../src/engine/world/origin';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { SeeThrough } from '../../src/game/ground/SeeThrough';
import { CombinedSurface, type Solid } from '../../src/game/ground/surface';
import { set, v3 } from '../../src/game/vec';

const DT = 1 / 60;
const L = 0.5;
const HERE = world(2_551_015, -914_692);

/** A leaf lying flat, so high, as thick as the game's, and so many cm to either side. */
const leaf = (y: number, half = 4, x = 0, z = 0): Solid => ({ shape: 'slab', kind: 'leaf', x: HERE.wx + x, y, z: HERE.wz + z, hx: half, hy: 0.015, hz: half, up: v3(0, 1, 0), side: v3(1, 0, 0), round: 0 });

function rig(solids: readonly Solid[]) {
  const see = new SeeThrough(new CombinedSurface({ heightAt: () => -1e9 }, { solidsNear: () => solids }));
  const body = newBody('worker', world(HERE.wx, HERE.wz), 0);
  const camera = new THREE.PerspectiveCamera(60, 2, 0.04, 6000);
  /** The camera so far from her feet, cm, looking at her, for so many frames. */
  const watch = (x: number, y: number, z: number, frames = 60, seen = true): number => {
    const p = toLocal(body.at);
    camera.position.set(p.lx + x, body.height + y, p.lz + z);
    camera.lookAt(p.lx, body.height, p.lz);
    camera.updateMatrixWorld();
    for (let i = 0; i < frames; i++) see.update(camera, body, L, seen, DT);
    return see.uniforms.uSeeHer.value.w;
  };
  return { see, body, camera, watch };
}
/** Where a point so far from her feet is, as the eye sees it. */
const seenAt = (camera: THREE.Camera, body: AntBody, x: number, y: number, z: number): THREE.Vector3 => {
  const p = toLocal(body.at as WorldPoint);
  return new THREE.Vector3(p.lx + x, body.height + y, p.lz + z).applyMatrix4(camera.matrixWorldInverse);
};

describe('what is between the camera and her', () => {
  it('fades when a leaf is over her, and comes back when it is not', () => {
    const { see, body, watch } = rig([leaf(1)]);
    expect(watch(0, 3, -1)).toBeGreaterThan(0.95);
    expect(see.on).toBe(true);
    body.at = world(HERE.wx + 20, HERE.wz);
    expect(watch(0, 3, -1)).toBe(0);
    expect(see.on).toBe(false);
  });

  it('is found however thin it is and however far the camera has gone out', () => {
    for (const far of [1, 2, 5, 10, 20]) for (let k = 0; k < 12; k++) {
      const { watch } = rig([leaf(0.5 + k * 0.037)]);
      expect(watch(0, far, -far * 0.6), `${far} cm out, leaf ${k}`).toBeGreaterThan(0.95);
    }
  });

  it('is nothing in the open, beside a leaf, or when she looks out of her own eyes', () => {
    expect(rig([]).watch(0, 3, -1)).toBe(0);
    expect(rig([leaf(1, 1, 5)]).watch(0, 3, -1)).toBe(0);
    expect(rig([leaf(1)]).watch(0, 3, -1, 60, false)).toBe(0);
  });

  it('leaves the leaf she stands on whole, until the camera is on its other side', () => {
    const { see, body, camera, watch } = rig([leaf(1)]);
    body.height = 1.015;
    expect(watch(0, 1, -2)).toBe(0);
    const floor = see.uniforms.uSeeFloor.value;
    const over = (y: number): number => { const p = seenAt(camera, body, 0, y, -0.5); return p.x * floor.x + p.y * floor.y + p.z * floor.z - floor.w; };
    // Its top is under the floor nothing fades below; what hangs over it isn't.
    expect(over(0)).toBeLessThan(0);
    expect(over(0.2)).toBeGreaterThan(0);

    // She walks round the edge to its underside, and the camera has not followed yet.
    set(body.up, 0, -1, 0);
    body.height = 0.985;
    expect(watch(0, 2, -1)).toBeGreaterThan(0.95);
    expect(see.uniforms.uSeeFloor.value.toArray()).toEqual([0, 0, 0, -1]);
  });

  it('gets there bit by bit when what is near still has to be worked out', () => {
    // Every two centimeters another list, as the game's own index makes them.
    const known = new Set<number>();
    const solids = [leaf(30, 8)];
    const see = new SeeThrough(new CombinedSurface({ heightAt: () => -1e9 }, { solidsNear: (_at, height) => { known.add(Math.floor(height / 2)); return Math.abs(height - 30) < 4 ? solids : []; } }), () => known.size);
    const body = newBody('worker', world(HERE.wx, HERE.wz), 0), camera = new THREE.PerspectiveCamera(60, 2, 0.1, 6000), p = toLocal(body.at);
    camera.position.set(p.lx, 45, p.lz - 5);
    camera.lookAt(p.lx, 0, p.lz);
    camera.updateMatrixWorld();
    let most = 0;
    for (let i = 0; i < 60; i++) {
      const before = known.size;
      see.update(camera, body, L, true, DT);
      most = Math.max(most, known.size - before);
    }
    expect(most).toBeLessThanOrEqual(2);
    expect(see.uniforms.uSeeHer.value.w).toBeGreaterThan(0.95);
  });

  it('knows where she is as the eye sees her, and looks wider round her from farther off', () => {
    const { see, body, camera, watch } = rig([leaf(1)]);
    watch(0, 2, -1);
    const her = see.uniforms.uSeeHer.value, middle = seenAt(camera, body, 0, 0.3 * L, 0);
    expect(new THREE.Vector3(her.x, her.y, her.z).distanceTo(middle)).toBeLessThan(1e-3);
    const near = see.uniforms.uSeeSize.value.y;
    watch(0, 20, -5);
    expect(see.uniforms.uSeeSize.value.y).toBeGreaterThan(near * 3);
  });
});
