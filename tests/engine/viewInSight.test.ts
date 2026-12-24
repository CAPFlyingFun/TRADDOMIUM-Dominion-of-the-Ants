/**
 * Only what the camera sees is drawn: and everything it sees is.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TerrainView } from '../../src/engine/terrain/TerrainView';
import { blockOf, RIM_BLOCKS, RimHeights, roundTwice, wearRound } from '../../src/engine/view/blocks';
import { InSight, shadeOf, throwShade, type Shade } from '../../src/engine/view/InSight';
import { View } from '../../src/engine/view/View';
import { world } from '../../src/engine/world/coords';
import type { Heightfield } from '../../src/engine/world/heightfield';
import { setOrigin } from '../../src/engine/world/origin';

let seed = 7;
const rnd = (): number => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const between = (a: number, b: number): number => a + (b - a) * rnd();
const camera = (fov = 60, aspect = 932 / 430): THREE.PerspectiveCamera => new THREE.PerspectiveCamera(fov, aspect, 0.1, 1e6);
const inPicture = (c: THREE.PerspectiveCamera, p: THREE.Vector3): boolean => {
  const q = p.clone().applyMatrix4(c.matrixWorldInverse).applyMatrix4(c.projectionMatrix);
  return Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1 && q.z >= -1 && q.z <= 1;
};

describe('the view', () => {
  it('has all that is in the picture, also while it is held and the eye goes on a little', () => {
    const view = new View();
    let held = 0, inside = 0;
    for (let k = 0; k < 60; k += 1) {
      const c = camera([40, 60, 90][k % 3], [932 / 430, 430 / 932, 1.6][k % 3]);
      c.position.set(between(-500, 500), between(1, 90), between(-500, 500));
      c.lookAt(c.position.x + between(-1, 1), c.position.y + between(-0.9, 0.5), c.position.z + between(-1, 1));
      for (let step = 0; step < 12; step += 1) {
        c.position.add(new THREE.Vector3(between(-0.6, 0.6), between(-0.3, 0.3), between(-0.6, 0.6)));
        c.rotateY(0.006);
        c.updateMatrixWorld();
        const before = view.version;
        view.look(c);
        if (view.version === before) held += 1;
        for (let i = 0; i < 60; i += 1) {
          const p = new THREE.Vector3(between(-1, 1), between(-1, 1), between(-1, 1)).multiplyScalar(10 ** between(0, 4)).add(c.position);
          if (!inPicture(c, p)) continue;
          inside += 1;
          p.sub(view.eye);
          expect(view.sees(p.x, p.y, p.z, 0)).toBe(true);
        }
      }
    }
    expect(held).toBeGreaterThan(200);
    expect(inside).toBeGreaterThan(500);
  });

  it('leaves out what is behind her, and is taken anew when the picture is made wider', () => {
    const view = new View(), c = camera();
    c.updateMatrixWorld();
    view.look(c);
    expect(view.sees(0, 0, -100, 1)).toBe(true);
    expect(view.sees(0, 0, 100, 1)).toBe(false);
    // Big enough to reach round to where she looks.
    expect(view.sees(0, 0, 100, 150)).toBe(true);
    expect(view.sees(0, 70, -100, 1)).toBe(false);
    c.fov = 90;
    view.look(c);
    expect(view.version).toBe(2);
    expect(view.sees(0, 70, -100, 1)).toBe(true);
  });
});

describe('the lists cut to it', () => {
  const stand = (n: number, spread: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2, 1).translate(0, 1, 0), new THREE.MeshBasicMaterial(), n + 5);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((n + 5) * 3), 3);
    for (let i = 0; i < n; i += 1) {
      const s = between(0.5, 6);
      mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationY(between(0, 6)).scale(new THREE.Vector3(s, s, s)).setPosition(between(-spread, spread), between(-2, 2), between(-spread, spread)));
      // Its own number, to know it by.
      mesh.instanceColor.setX(i, i);
    }
    mesh.count = n;
    return mesh;
  };
  const numbers = (mesh: THREE.InstancedMesh, from: number, to: number): number[] => Array.from({ length: to - from }, (_, i) => (mesh.instanceColor as THREE.InstancedBufferAttribute).getX(from + i));

  it('hold every one that is in the picture, each with its own place and colour', () => {
    const root = new THREE.Group(), mesh = stand(400, 300), was = mesh.instanceMatrix.array.slice(), sight = new InSight(), view = new View(), c = camera();
    root.position.set(40, 0, -25);
    root.add(mesh);
    c.position.set(40, 6, -25);
    c.lookAt(140, -10, 30);
    c.updateMatrixWorld();
    view.look(c);
    sight.cut(root, 1, view, []);
    const shown = numbers(mesh, 0, mesh.count), m = new THREE.Matrix4(), p = new THREE.Vector3();
    expect(new Set(shown).size).toBe(shown.length);
    expect(shown.length).toBeLessThan(250);
    for (let i = 0; i < 400; i += 1) {
      m.fromArray(was, i * 16);
      const box = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => p.set((k & 1) - 0.5, (k >> 1 & 1) * 2, (k >> 2) - 0.5).applyMatrix4(m).add(root.position).clone());
      if (box.some((q) => inPicture(c, q))) expect(shown).toContain(i);
    }
    shown.forEach((i, at) => expect(Array.from(mesh.instanceMatrix.array.slice(at * 16, at * 16 + 16))).toEqual(Array.from(was.slice(i * 16, i * 16 + 16))));
  });

  it('are left alone while nothing changes, and follow her turning round and their owner writing anew', () => {
    const root = new THREE.Group(), mesh = stand(200, 200), sight = new InSight(), view = new View(), c = camera();
    root.add(mesh);
    const look = (x: number, z: number): void => {
      c.position.set(0, 5, 0);
      c.lookAt(x, 0, z);
      c.updateMatrixWorld();
      view.look(c);
    };
    look(100, 0);
    sight.cut(root, 1, view, []);
    const sent = mesh.instanceMatrix.version, east = new Set(numbers(mesh, 0, mesh.count));
    sight.cut(root, 1, view, []);
    expect(mesh.instanceMatrix.version).toBe(sent);
    look(-100, 0);
    sight.cut(root, 1, view, []);
    const west = numbers(mesh, 0, mesh.count);
    // Only those right beside her are in both.
    expect(west.filter((i) => east.has(i)).length).toBeLessThan(west.length * 0.2);
    expect(west.length + east.size).toBeGreaterThan(100);
    // Its owner has cleared the ground: none is left over from before.
    mesh.count = 0;
    sight.cut(root, 2, view, []);
    expect(mesh.count).toBe(0);
  });

  it('are another list for the shadow map: all that stands in its square, in the picture or not, and a shape of its own', () => {
    const root = new THREE.Group(), mesh = stand(300, 120), sight = new InSight(), view = new View(), c = camera();
    mesh.castShadow = true;
    // Its own number again, where a shape's shader would look for it.
    const own = new THREE.InstancedBufferAttribute(new Float32Array(305 * 2), 2);
    for (let i = 0; i < 300; i += 1) own.setX(i, i);
    mesh.geometry.setAttribute('aThing', own);
    root.add(mesh);
    const simple = new THREE.OctahedronGeometry(1), depth = new THREE.MeshDepthMaterial(), light = new THREE.DirectionalLight(), map = light.shadow.camera as THREE.OrthographicCamera;
    const shade = throwShade(mesh, 'island', simple, (camera) => camera === map, depth);
    expect([shadeOf(mesh), shade.parent, mesh.castShadow, shade.castShadow, shade.customDepthMaterial]).toEqual([shade, root, false, true, depth]);
    expect(shade.geometry.getAttribute('position')).toBe(simple.getAttribute('position'));
    light.castShadow = true;
    [map.left, map.right, map.top, map.bottom] = [-40, 40, 40, -40];
    light.position.set(600, 500, 100);
    const shades: Shade[] = [{ casts: 'island', light }];
    c.position.set(0, 5, 0);
    c.lookAt(100, 0, 0);
    c.updateMatrixWorld();
    view.look(c);
    const was = mesh.instanceMatrix.array.slice();
    sight.cut(root, 1, view, shades);
    // None of it is drawn but while its own map is.
    const into = (camera: THREE.Camera): number => {
      shade.onBeforeShadow(null as never, shade as never, null as never, camera, shade.geometry, null as never, null as never);
      const n = shade.count;
      shade.onAfterShadow(null as never, shade as never, null as never, camera, shade.geometry, null as never, null as never);
      expect(shade.count).toBe(0);
      return n;
    };
    const thrown = into(map);
    expect(shade.count).toBe(0);
    expect(into(new THREE.OrthographicCamera())).toBe(0);
    const throwing = Array.from({ length: thrown }, (_, i) => (shade.geometry.getAttribute('aThing') as THREE.InstancedBufferAttribute).getX(i)), all = new Set(throwing), m = new THREE.Matrix4(), p = new THREE.Vector3();
    throwing.forEach((i, at) => expect(Array.from(shade.instanceMatrix.array.slice(at * 16, at * 16 + 16))).toEqual(Array.from(was.slice(i * 16, i * 16 + 16))));
    map.position.copy(light.position);
    map.lookAt(0, 0, 0);
    map.updateMatrixWorld();
    let inside = 0;
    for (let i = 0; i < 300; i += 1) {
      p.setFromMatrixPosition(m.fromArray(was, i * 16)).applyMatrix4(map.matrixWorldInverse);
      const off = Math.hypot(p.x, p.y);
      if (Math.abs(p.x) < 40 && Math.abs(p.y) < 40) {
        inside += 1;
        expect(all.has(i)).toBe(true);
      } else if (off > 110) expect(all.has(i)).toBe(false);
    }
    expect(inside).toBeGreaterThan(20);
    expect(all.size).toBeLessThan(300);
    // Behind her there is some of it; and what is far ahead throws none.
    const seen = new Set(numbers(mesh, 0, mesh.count));
    expect(throwing.some((i) => !seen.has(i))).toBe(true);
    expect([...seen].some((i) => !all.has(i))).toBe(true);
    // Turning round changes what is seen and not what is thrown.
    const sent = shade.instanceMatrix.version;
    c.lookAt(-100, 0, 0);
    c.updateMatrixWorld();
    view.look(c);
    sight.cut(root, 1, view, shades);
    expect([shade.instanceMatrix.version, into(map)]).toEqual([sent, thrown]);
    // With no sun there is no shade.
    light.castShadow = false;
    sight.cut(root, 1, view, shades);
    expect([into(map), shade.visible]).toEqual([0, false]);
  });
});

describe('the rings of ground', () => {
  it('have every triangle once in once round, wherever the hole is, and the same ones the second time', () => {
    const quads = 32;
    for (const [hx, hz] of [[0, 0], [1, 0], [0, 1], [-1, 1], [1, 1]]) {
      const blocks: number[][] = Array.from({ length: RIM_BLOCKS }, () => []);
      let cells = 0;
      for (let row = 0; row < quads; row += 1) {
        for (let col = 0; col < quads; col += 1) {
          if (col >= 8 + hx && col < 24 + hx && row >= 8 + hz && row < 24 + hz) continue;
          const b = blockOf(col, row, quads);
          expect(b).toBeGreaterThanOrEqual(0);
          blocks[b].push(row * 100 + col, 0, 0);
          cells += 1;
        }
      }
      const geometry = new THREE.BufferGeometry();
      wearRound(geometry, roundTwice(blocks, false));
      const index = Array.from((geometry.getIndex() as THREE.BufferAttribute).array).filter((_, i) => i % 3 === 0);
      expect(geometry.drawRange.count / 3).toBe(cells);
      expect(new Set(index.slice(0, cells)).size).toBe(cells);
      expect(index.slice(cells)).toEqual(index.slice(0, cells));
    }
  });

  it('are drawn wherever they are in the picture, the strip beside the hole too, on any slope', () => {
    // Steep and uneven, as the cliffs are.
    const heightAt = (at: { wx: number; wz: number }): number => at.wx * 0.7 + 3000 * Math.sin(at.wz / 5000) + 900 * Math.cos(at.wx / 2100);
    const start = world(400_000, 300_000);
    setOrigin(start);
    const terrain = new TerrainView({ field: { heightAt, normalAt: () => ({ x: 0, y: 1, z: 0 }), slopeAt: () => 0, revision: () => 1, revisionNear: () => 1, detailAt: () => 'hd' } as unknown as Heightfield, levels: 7, refillsPerUpdate: 100 });
    const view = new View(), p = new THREE.Vector3();
    let drawn = 0, there = 0, seen = 0;
    for (let k = 0; k < 40; k += 1) {
      const at = world(start.wx + between(-60_000, 60_000), start.wz + between(-60_000, 60_000));
      terrain.update(at);
      terrain.group.updateMatrixWorld(true);
      const c = camera(60);
      const ring0 = terrain.group.children[0].position;
      c.position.set(ring0.x + between(-20, 20), heightAt(at) + between(5, 4000), ring0.z + between(-20, 20));
      c.lookAt(c.position.x + between(-1, 1), c.position.y + between(-0.8, 0.4), c.position.z + between(-1, 1));
      c.updateMatrixWorld();
      view.look(c);
      for (const m of terrain.group.children as THREE.Mesh[]) m.geometry.setDrawRange(0, Infinity);
      terrain.look(view);
      for (const mesh of (terrain.group.children as THREE.Mesh[]).slice(1)) {
        const index = mesh.geometry.getIndex() as THREE.BufferAttribute, flat = mesh.geometry.getAttribute('position'), { start: from, count } = mesh.geometry.drawRange;
        const kept = new Set<number>();
        for (let i = from; i < from + count; i += 3) kept.add(index.getX(i) * 70_000 + index.getX(i + 1));
        drawn += count;
        there += index.count / 2;
        for (let i = 0; i < index.count / 2; i += 3) {
          const any = [0, 1, 2].some((j) => inPicture(c, p.fromBufferAttribute(flat, index.getX(i + j)).add(mesh.position)));
          if (!any) continue;
          seen += 1;
          if (!kept.has(index.getX(i) * 70_000 + index.getX(i + 1))) throw new Error(`${mesh.name}: a triangle in the picture is not drawn`);
        }
      }
    }
    expect(seen).toBeGreaterThan(5000);
    expect(drawn / there).toBeLessThan(0.75);
    terrain.dispose();
  });

  it('know how high each part of them lies', () => {
    const rim = new RimHeights(), geometry = new THREE.BufferGeometry(), view = new View(), c = camera();
    const blocks = Array.from({ length: RIM_BLOCKS }, () => [0, 0, 0]);
    wearRound(geometry, roundTwice(blocks, false));
    // Flat ground, looked at from straight above and from far to one side.
    rim.measure(16, () => 0);
    c.position.set(0, 50, 0);
    c.lookAt(0, 0, 0.01);
    c.updateMatrixWorld();
    view.look(c);
    expect(rim.draw(geometry, view, 0, -50, 0, 100, 1, 0)).toBe(true);
    expect(rim.draw(geometry, view, 5000, -50, 0, 100, 1, 0)).toBe(false);
  });
});
