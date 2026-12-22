import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin, toLocal, toWorld } from '../../src/engine/world/origin';
import { GroundPaint } from '../../src/game/ground/paint';
import { GroundShape } from '../../src/game/ground/shape';
import { solidDistance, type Solid } from '../../src/game/ground/surface';
import { ThingsView } from '../../src/game/ground/ThingsView';
import { ThingStore } from '../../src/game/ground/thingStore';
import { AT_LOOK, BALL, BITS, CLASSES, CRUMBS, GRAINS, LOOK, SCRAP, SHOOTS, STICK, STICK_TAPER, STRIDE, ThingMaker } from '../../src/game/ground/things';
import { SCRAPS } from '../../src/game/ground/scraps';
import { v3 } from '../../src/game/vec';
import { PLACES, testIsland, type TestIsland } from './groundIsland';

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

function maker(under?: (wx: number, wz: number) => number): { make: ThingMaker; shape: GroundShape; heightAt: (wx: number, wz: number) => number } {
  const shape = new GroundShape(island.habitatAt);
  const heightAt = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz);
  return { make: new ThingMaker(shape, heightAt, under), shape, heightAt };
}

const squareAt = (size: number, p: WorldPoint): readonly [number, number] => {
  const span = CLASSES[size].pitch * CLASSES[size].places;
  return [Math.floor(p.wx / span), Math.floor(p.wz / span)];
};

describe('things on the ground', () => {
  it('are the same on every phone, whatever order the squares are made in', () => {
    const a = maker().make, b = maker().make;
    for (const p of Object.values(PLACES)) {
      for (const size of [GRAINS, CRUMBS, BITS]) {
        const [ix, iz] = squareAt(size, p);
        b.square(size, ix + 3, iz - 2);
        b.square(size, ix - 5, iz + 9);
        const one = a.square(size, ix, iz), two = b.square(size, ix, iz);
        expect(two.count).toBe(one.count);
        expect(Array.from(two.data)).toEqual(Array.from(one.data));
      }
    }
  });

  it('are between half a millimetre and a few centimetres, and none of them hovers', () => {
    for (const [name, p] of Object.entries(PLACES)) {
      const { make, heightAt } = maker();
      for (const size of [GRAINS, CRUMBS, BITS]) {
        const [ix, iz] = squareAt(size, p);
        for (let k = 0; k < 12; k += 1) {
          const sq = make.square(size, ix + (k % 4), iz + (k >> 2));
          for (let i = 0; i < sq.count; i += 1) {
            const d = sq.data.subarray(i * STRIDE, (i + 1) * STRIDE);
            const x = sq.x + d[9], y = sq.level + d[10], z = sq.z + d[11];
            if (sq.form[i] === BALL) {
              const long = 2 * Math.hypot(d[0], d[1], d[2]);
              expect(long).toBeGreaterThan(0.05);
              expect(long).toBeLessThan(3);
              // Its underside is under the ground.
              expect(y - Math.hypot(d[1], d[4], d[7]), name).toBeLessThan(heightAt(x, z) - 0.002);
            } else if (sq.form[i] === STICK) {
              // Somewhere along it, it touches.
              const r = Math.hypot(d[0], d[1], d[2]);
              let gap = Infinity;
              for (let t = 0; t <= 1; t += 0.05) gap = Math.min(gap, y + d[4] * t - r * (1 - 0.28 * t) - heightAt(x + d[3] * t, z + d[5] * t));
              expect(gap, name).toBeLessThan(0.02);
            } else if (sq.form[i] !== SHOOTS) {
              // Some corner of a leaf touches, and it isn't buried.
              const { corners } = SCRAPS[sq.form[i] - SCRAP];
              let low = Infinity, high = -Infinity;
              for (let q = 0; q < corners.length; q += 3) {
                const [a, b, e] = [corners[q], corners[q + 1], corners[q + 2]];
                const gap = y + d[1] * a + d[4] * b + d[7] * e - heightAt(x + d[0] * a + d[3] * b + d[6] * e, z + d[2] * a + d[5] * b + d[8] * e);
                low = Math.min(low, gap);
                high = Math.max(high, gap);
              }
              expect(low, name).toBeLessThan(0.005);
              expect(high, name).toBeGreaterThan(0);
            }
          }
        }
      }
    }
  });

  it('gather in drifts with clear ways between, and more under trees', () => {
    const { make } = maker();
    const [ix, iz] = squareAt(CRUMBS, PLACES.start);
    const counts: number[] = [];
    for (let k = 0; k < 900; k += 1) counts.push(make.square(CRUMBS, ix + (k % 30), iz + Math.floor(k / 30)).count);
    counts.sort((a, b) => a - b);
    // The emptiest tenth has under a third of what the fullest tenth has.
    expect(counts[90]).toBeLessThan(counts[810] / 3);
    const bare = maker(() => 0).make, shaded = maker(() => 1).make;
    let open = 0, under = 0;
    const [bx, bz] = squareAt(BITS, PLACES.start);
    for (let k = 0; k < 100; k += 1) {
      open += bare.square(BITS, bx + (k % 10), bz + Math.floor(k / 10)).count;
      under += shaded.square(BITS, bx + (k % 10), bz + Math.floor(k / 10)).count;
    }
    expect(under).toBeGreaterThan(open * 1.2);
  });

  it('dress shell as shell and bark as bark, not as dead leaf', () => {
    const seen = { leaf: 0, shell: 0, bark: 0 };
    for (const p of Object.values(PLACES)) {
      const { make } = maker();
      for (const size of [CRUMBS, BITS]) {
        const [ix, iz] = squareAt(size, p);
        for (let k = 0; k < 60; k += 1) {
          const sq = make.square(size, ix + (k % 10), iz + Math.floor(k / 10));
          for (let i = 0; i < sq.count; i += 1) {
            if (sq.form[i] < SCRAP || sq.form[i] >= SHOOTS) continue;
            const d = sq.data.subarray(i * STRIDE, (i + 1) * STRIDE), look = d[AT_LOOK];
            // Shell is nearly gray and leaf is brown. The last shape is the gutter of bark.
            const pale = d[14] > d[12] * 0.4;
            expect(look).toBe(pale ? LOOK.shell : sq.form[i] === SCRAP + 3 ? LOOK.bark : LOOK.leaf);
            seen[look === LOOK.shell ? 'shell' : look === LOOK.bark ? 'bark' : 'leaf'] += 1;
          }
        }
      }
    }
    expect(Math.min(seen.leaf, seen.shell, seen.bark)).toBeGreaterThan(3);
  });

  it('can be climbed exactly where they are drawn', () => {
    const worst = { ball: 0, stick: 0, scrap: 0 };
    let checked = 0;
    for (const p of Object.values(PLACES)) {
      setOrigin(p);
      const { make, shape, heightAt } = maker();
      const store = new ThingStore(make);
      const view = new ThingsView(store, new GroundPaint(shape, 'medium'), 'medium');
      const height = heightAt(p.wx, p.wz);
      view.update(p, height, 0, 0, () => 0);
      view.finish();
      view.update(p, height, 0, 0, () => 0);
      const R = 9;
      const solids: Solid[] = [];
      store.gather(p.wx - R - 2, height - 20, p.wz - R - 2, p.wx + R + 2, height + 20, p.wz + R + 2, solids);
      const here = toLocal(p), m = new THREE.Matrix4(), v = new THREE.Vector3(), out = v3();
      const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      (view.group.children as THREE.InstancedMesh[]).forEach((mesh, which) => {
        // The first list is the coarsest balls, only for far away; the last is moss shoots, which are soft.
        if (which === 0 || which === view.group.children.length - 1) return;
        const pos = mesh.geometry.getAttribute('position'), roll = mesh.geometry.getAttribute('aRoll'), index = mesh.geometry.getIndex() as THREE.BufferAttribute;
        const thing = mesh.geometry.getAttribute('aThing');
        const kind = which <= 2 ? 'ball' : which <= 4 ? 'stick' : 'scrap';
        for (let i = 0; i < mesh.count; i += 1) {
          mesh.getMatrixAt(i, m);
          const e = m.elements;
          if (Math.hypot(e[12] + view.group.position.x - here.lx, e[14] + view.group.position.z - here.lz) > R - 3) continue;
          // Only what counts as climbable (`thingStore.LOW`), and not what has begun to shrink with distance.
          const size = Math.hypot(e[0], e[1], e[2]);
          if (kind === 'ball' && thing.getW(i) < 0.15) continue;
          if (kind === 'stick' && size - thing.getZ(i) < 0.135) continue;
          if (kind === 'scrap' && thing.getW(i) < 0.5) continue;
          for (let t = 0; t < index.count; t += 3) {
            for (let c = 0; c < 3; c += 1) {
              const at = index.getX(t + c);
              corners[c].fromBufferAttribute(pos, at);
              if (kind === 'stick') {
                // As the vertex shader does it.
                const end = corners[c].y > 0.5 ? 1 : 0, thin = end === 1 ? STICK_TAPER : 1;
                corners[c].set(corners[c].x * thin, end + roll.getX(at) * thing.getW(i) * thin, corners[c].z * thin);
              }
              corners[c].applyMatrix4(m).add(view.group.position);
            }
            v.copy(corners[0]).add(corners[1]).add(corners[2]).divideScalar(3);
            for (const q of [v, corners[0], corners[1], corners[2]]) {
              const w = toWorld(local(q.x, q.z));
              let best = Infinity;
              for (const s of solids) best = Math.min(best, Math.abs(solidDistance(s, w.wx, q.y, w.wz, out)));
              worst[kind] = Math.max(worst[kind], best);
              checked += 1;
            }
          }
        }
      });
      view.dispose();
    }
    expect(checked).toBeGreaterThan(5000);
    expect(worst.ball).toBeLessThan(0.03);
    expect(worst.stick).toBeLessThan(0.02);
    expect(worst.scrap).toBeLessThan(0.03);
  });
});
