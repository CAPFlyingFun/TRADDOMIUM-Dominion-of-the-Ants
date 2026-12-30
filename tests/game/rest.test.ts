/** What isn't kept up while nothing of it can be seen, and what is drawn before it is needed. */
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { setOrigin } from '../../src/engine/world/origin';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { drawEach } from '../../src/game/scene/drawEach';
import { DESIGNS } from '../../src/game/nest/plan';
import { seesOut, spotsOf } from '../../src/game/nest/outlook';
import { CAVE } from '../../src/game/settings';
import { PLACES, testIsland, type TestIsland } from './groundIsland';
import { nestPlace } from './nestPlace';

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

/** How often the fine mesh and the lists were sent to the chip anew, and the heights the mesh has. */
const sent = ({ parts }: GroundDetail): { ground: number; lists: number } => ({
  ground: parts.ground.children.reduce((n, m) => n + Object.values((m as THREE.Mesh).geometry.attributes).reduce((k, a) => k + (a as THREE.BufferAttribute).version, 0), 0), lists: parts.thingLists,
});
const drawn = ({ parts }: GroundDetail): { at: number[]; heights: number[] }[] => (parts.ground.children as THREE.Mesh[]).map((m) => ({ at: m.position.toArray(), heights: [...(Object.values(m.geometry.attributes)[0] as THREE.BufferAttribute).array.slice(0, 400)] }));

describe('deep in a nest', () => {
  it('the ground outside and what lies on it stay as they are, and are whole again before she is out', () => {
    const p = PLACES.forest ?? Object.values(PLACES)[0];
    setOrigin(p);
    const made = (): GroundDetail => new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
    const detail = made(), at = (x: number): ReturnType<typeof world> => world(p.wx + x, p.wz), go = (d: GroundDetail, x: number): void => d.update(at(x), d.heightAt(at(x)), 1 / 60, 0.8);
    for (let i = 0; i < 30; i += 1) go(detail, 0);
    const before = sent(detail);
    // Hidden, but near a mouth: it all goes on.
    detail.hide(true);
    for (let x = 0; x < 6; x += 0.1) go(detail, x);
    const near = sent(detail);
    expect(near.ground).toBeGreaterThan(before.ground);
    expect(near.lists).toBeGreaterThan(before.lists);
    detail.resting = true;
    // What was still to be made is made first.
    for (let i = 0; i < 40; i += 1) go(detail, 6);
    const still = sent(detail);
    for (let x = 6; x < 30; x += 0.1) go(detail, x);
    expect(sent(detail)).toEqual(still);
    // Something is laid down in there with her: the lists take it in, once.
    (detail as unknown as { things: { touch: () => void } }).things.touch();
    // As long as it takes: a slow machine gets less of it done in one frame.
    for (let i = 0, quiet = 0, was = -1; i < 2000 && quiet < 60; i += 1) {
      go(detail, 30);
      const { lists } = sent(detail);
      quiet = lists === was ? quiet + 1 : 0;
      was = lists;
    }
    expect(sent(detail).lists).toBeGreaterThan(still.lists);
    const once = sent(detail).lists;
    for (let i = 0; i < 40; i += 1) go(detail, 30 + i / 10);
    expect(sent(detail).lists).toBe(once);
    // On her way out it is caught up with in a few frames.
    detail.resting = false;
    for (let i = 0; i < 12; i += 1) go(detail, 34);
    detail.hide(false);
    const fresh = made();
    for (let i = 0; i < 12; i += 1) go(fresh, 34);
    expect(drawn(detail).filter((_, i) => detail.parts.ground.children[i].visible)).toEqual(drawn(fresh).filter((_, i) => fresh.parts.ground.children[i].visible));
    detail.dispose();
    fresh.dispose();
  }, 60_000);
});

describe('waking up on the way out', () => {
  it('begins well before daylight can be seen, in every layout', () => {
    for (const seed of [1, 2, 3]) {
      DESIGNS.forEach((_, i) => {
        const { nest: { plan, hollow } } = nestPlace(i + 1, seed), spots = spotsOf(plan.mouths);
        let farthest = 0, deepest = 0;
        for (const { points } of plan.tunnels) {
          for (const p of points) {
            const away = Math.min(...plan.mouths.map(({ at }) => Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z)));
            deepest = Math.max(deepest, away);
            for (const [dx, dy, dz] of [[0, 0, 0], [1.2, 0, 0], [-1.2, 0, 0], [0, 1.2, 0], [0, -1.2, 0], [0, 0, 1.2], [0, 0, -1.2]]) if (seesOut(hollow, spots, p.x + dx, p.y + dy, p.z + dz)) farthest = Math.max(farthest, away);
          }
        }
        expect(farthest).toBeLessThan(CAVE.wakes - 5);
        // And there is a part of it so deep.
        expect(deepest).toBeGreaterThan(CAVE.wakes + 2);
      });
    }
  }, 60_000);
});

describe('drawing a little of everything', () => {
  it('shows what is hidden, out of the picture or has no copies, and leaves all of it as it was', () => {
    const shape = new THREE.BoxGeometry(), root = new THREE.Group(), inner = new THREE.Group(), light = new THREE.DirectionalLight();
    const plain = new THREE.Mesh(shape), twin = new THREE.Mesh(shape), many = new THREE.Mesh(new THREE.BoxGeometry(), [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()]);
    const stamped = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 5), shade = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 5);
    root.add(inner, light, stamped, shade);
    inner.add(plain, twin, many);
    root.visible = inner.visible = plain.visible = light.visible = shade.visible = false;
    shape.setDrawRange(6, 12);
    stamped.count = shade.count = 0;
    Object.assign(shade.userData, { isShade: true, count: 0 });
    const state = (): unknown => [root, inner, plain, twin, many, stamped, shade, light].map((o) => {
      const { geometry, count } = o as THREE.InstancedMesh;
      return [o.visible, o.frustumCulled, geometry === undefined ? null : { ...geometry.drawRange }, count, o.userData.count];
    });
    const was = state(), draw = vi.fn(() => {
      expect([root, inner, plain, twin, many, stamped, shade].every((o) => o.visible)).toBe(true);
      expect([plain, twin, many, stamped, shade].some((o) => o.frustumCulled)).toBe(false);
      expect([shape.drawRange.count, many.geometry.drawRange.count, stamped.count, shade.count, shade.userData.count]).toEqual([3, Infinity, 1, 0, 1]);
      // Another light would be another shader for everything.
      expect(light.visible).toBe(false);
    });
    drawEach([root], draw);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(state()).toEqual(was);
    // And when the picture fails.
    expect(() => drawEach([root], () => { throw new Error('no picture'); })).toThrow('no picture');
    expect(state()).toEqual(was);
  });
});
