import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { detailFor, objectRadius } from '../../src/engine/assets/detailQuality';
import { WorldObjects } from '../../src/engine/flora/WorldObjects';
import { local, world, type WorldPoint } from '../../src/engine/world/coords';
import { plantPointOf, plantTransformOf } from '../../src/engine/world/objects/plantTransform';
import { seatOf } from '../../src/engine/world/objects/seat';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin, toLocal, toWorld } from '../../src/engine/world/origin';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { GroundShape } from '../../src/game/ground/shape';
import { plantShapes } from '../../src/game/ground/plantShapes';
import { PlantSolids } from '../../src/game/ground/plantSolids';
import { CombinedSurface, newHit, solidDistance, type SlabSolid, type Solid } from '../../src/game/ground/surface';
import { v3 } from '../../src/game/vec';
import { PLACES, testIsland, type TestIsland } from './groundIsland';

let island: TestIsland;
/** The ground she walks on: the survey and its bumps. */
let groundAt: (wx: number, wz: number) => number;
beforeAll(() => {
  island = testIsland();
  const shape = new GroundShape(island.habitatAt);
  groundAt = (wx, wz) => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz);
}, 60_000);

const drawnBy = (quality: 'low' | 'medium' | 'high', p: WorldPoint): WorldObjects => {
  const detail = detailFor(quality);
  const o = new WorldObjects({ field: island.field, habitatAt: island.habitatAt, seed: WORLD_SEED, detail, radius: objectRadius(detail) });
  o.prime(p, island.baseHeight(p) + 3);
  // As the game does it: the plants are there before the bumps are known.
  o.layOn(groundAt);
  // A frame, so the group is stood where its instances are measured from.
  o.update(p, island.baseHeight(p) + 3);
  return o;
};
const newPlants = (): PlantSolids => new PlantSolids({ seed: WORLD_SEED, habitatAt: island.habitatAt, baseHeight: island.baseHeight, groundAt, shapes: plantShapes() });
const detailAt = (p: WorldPoint): GroundDetail => {
  setOrigin(p);
  return new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
};

describe('a three-cornered plate', () => {
  const plate: SlabSolid = {
    shape: 'slab', kind: 'rock', x: 0, y: 0, z: 0, hx: 1, hy: 0.1, hz: 1, up: v3(0, 1, 0), side: v3(1, 0, 0), round: 0,
    // Side × up is +z here, so local z is world z.
    corners: [0, 0, 1, 0, 0, 1],
  };
  it('is measured from above, below, beside and past its corners', () => {
    const out = v3();
    expect(solidDistance(plate, 0.2, 0.5, 0.2, out)).toBeCloseTo(0.4);
    expect(out.y).toBeCloseTo(1);
    expect(solidDistance(plate, 0.2, -0.5, 0.2, out)).toBeCloseTo(0.4);
    expect(out.y).toBeCloseTo(-1);
    expect(solidDistance(plate, -0.3, 0, 0.5, out)).toBeCloseTo(0.3);
    expect(out.x).toBeCloseTo(-1);
    // The empty half of the box it would have been.
    expect(solidDistance(plate, 1, 0, 1, out)).toBeCloseTo(Math.SQRT1_2);
    expect(out.x).toBeCloseTo(Math.SQRT1_2);
    expect(solidDistance(plate, 2, 0.1, 0, out)).toBeCloseTo(1);
    expect(solidDistance(plate, 0.2, 0.05, 0.2, out)).toBeCloseTo(-0.05);
    expect(out.y).toBeCloseTo(1);
  });
});

describe('the ground she is drawn on', () => {
  /** How far the drawn ground is from the one she stands on, at the worst within half a centimetre of her, cm. */
  const off = (detail: GroundDetail, p: WorldPoint): number => {
    const { mesh } = detail as unknown as { mesh: { drawnAt(wx: number, wz: number, at: WorldPoint): number } };
    let worst = 0;
    for (let i = 0; i < 40; i += 1) {
      const wx = p.wx + 0.5 * Math.cos(i * 2.4) * Math.sqrt(i / 40), wz = p.wz + 0.5 * Math.sin(i * 2.4) * Math.sqrt(i / 40);
      worst = Math.max(worst, Math.abs(mesh.drawnAt(wx, wz, p) - detail.heightAt(world(wx, wz))));
    }
    return worst;
  };
  const go = (detail: GroundDetail, p: WorldPoint, above = 0): void => detail.update(p, detail.heightAt(p) + above, 1 / 60, 0.25);
  it('is the fine one from the first frame after she was put somewhere else, waking up at home for one', () => {
    const [from] = Object.values(PLACES), detail = detailAt(from), to = world(from.wx + 100, from.wz + 60);
    for (let i = 0; i < 30; i += 1) go(detail, from);
    go(detail, to);
    // As many squares as there are come one a frame.
    for (let i = 0; i < 8; i += 1) go(detail, to);
    expect(off(detail, to)).toBeLessThan(0.02);
  });
  it('is there again a quarter of a second after she came down at a Flyer’s speed', () => {
    let worst = 0;
    for (const from of Object.values(PLACES)) {
      const detail = detailAt(from);
      let at = from;
      for (let i = 0; i < 60; i += 1) {
        at = world(from.wx + (i * 150) / 60, from.wz);
        go(detail, at, 1);
      }
      for (let i = 0; i < 15; i += 1) go(detail, at);
      worst = Math.max(worst, off(detail, at));
    }
    expect(worst).toBeLessThan(0.02);
  });
});

describe('standing on the ground', () => {
  it('leaves no plant, leaf, twig or stone floating, from an ant’s eye', () => {
    const seen = new Map<string, number>();
    const m = new THREE.Matrix4(), q = new THREE.Vector3();
    for (const p of Object.values(PLACES)) {
      setOrigin(p);
      const o = drawnBy('medium', p), stood = o.group.position, at = toLocal(p);
      for (const mesh of o.group.children as THREE.InstancedMesh[]) {
        const pos = mesh.geometry.getAttribute('position');
        for (let i = 0; i < mesh.count; i += 1) {
          mesh.getMatrixAt(i, m);
          if (Math.hypot(m.elements[12] - at.lx + stood.x, m.elements[14] - at.lz + stood.z) > 700) continue;
          let gap = Infinity;
          for (let k = 0; k < pos.count; k += 1) {
            q.fromBufferAttribute(pos, k).applyMatrix4(m);
            const w = toWorld(local(q.x + stood.x, q.z + stood.z));
            gap = Math.min(gap, q.y - groundAt(w.wx, w.wz));
          }
          expect(gap, `${mesh.name} at ${m.elements[12]}, ${m.elements[14]}`).toBeLessThan(0.02);
          // Lying on it, not lost in it.
          if (mesh.name === 'leaf' || mesh.name === 'twig') expect(gap, mesh.name).toBeGreaterThan(-3);
          seen.set(mesh.name, (seen.get(mesh.name) ?? 0) + 1);
        }
      }
      o.dispose();
    }
    for (const family of ['fern', 'broadleaf', 'leaf', 'twig', 'grass', 'stone']) expect(seen.get(family) ?? 0, family).toBeGreaterThan(5);
  }, 60_000);
});

describe("climbing the engine's plants and stones", () => {
  it('finds a surface under every point of every drawn blade, twig, stone, leaf and trunk', () => {
    const worst = new Map<string, number>();
    let points = 0;
    for (const quality of ['low', 'high'] as const) {
      for (const p of Object.values(PLACES)) {
        setOrigin(p);
        const o = drawnBy(quality, p), plants = newPlants();
        const base = island.baseHeight(p), stood = o.group.position, R = 90;
        const at = toLocal(p), here = { lx: at.lx - stood.x, lz: at.lz - stood.z };
        const solids: Solid[] = [];
        plants.gather(p.wx - R - 1, base - 200, p.wz - R - 1, p.wx + R + 1, base + 300, p.wz + R + 1, solids);
        const m = new THREE.Matrix4(), out = v3(), q = new THREE.Vector3();
        const c = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
        let trees = 0;
        for (const mesh of o.group.children as THREE.InstancedMesh[]) {
          const pos = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex();
          // A tree's leaves are left out: its wood comes first in the list. Near and far trees take turns.
          const count = mesh.name === 'tree' ? plantShapes().tree[trees++ >> 1].corners.length / 3 : index === null ? pos.count : index.count;
          for (let i = 0; i < mesh.count; i += 1) {
            mesh.getMatrixAt(i, m);
            const e = m.elements;
            const away = Math.hypot(e[12] - here.lx, e[14] - here.lz);
            if (away > (mesh.name === 'tree' ? 300 : 50)) continue;
            for (let t = 0; t < count; t += 3) {
              for (let k = 0; k < 3; k += 1) c[k].fromBufferAttribute(pos, index === null ? t + k : index.getX(t + k)).applyMatrix4(m);
              for (const [u, v] of [[1 / 3, 1 / 3], [0.06, 0.06], [0.88, 0.06], [0.06, 0.88]]) {
                q.copy(c[0]).multiplyScalar(1 - u - v).addScaledVector(c[1], u).addScaledVector(c[2], v);
                if (Math.hypot(q.x - here.lx, q.z - here.lz) > R || q.y > base + 290) continue;
                const w = toWorld(local(q.x + stood.x, q.z + stood.z));
                let best = Infinity;
                for (const s of solids) best = Math.min(best, Math.abs(solidDistance(s, w.wx, q.y, w.wz, out)));
                worst.set(mesh.name, Math.max(worst.get(mesh.name) ?? 0, best));
                points += 1;
              }
            }
          }
        }
        o.dispose();
      }
    }
    expect(points).toBeGreaterThan(3000);
    expect(worst.has('tree')).toBe(true);
    expect(worst.has('stone')).toBe(true);
    for (const [name, off] of worst) expect(off, name).toBeLessThan(0.04);
  }, 60_000);

  it('has no stem that is open at its top, not a flower’s, a shrub’s or a coastal bush’s', () => {
    // Joshua, 2026-12-27: she got into a flower's stem at its top, and there was room under its head.
    const plants = newPlants();
    for (const [family, long, lean] of [['flower', 0.95, 0.0326 / 0.955], ['shrub', 0.38, 0], ['coastal', 0.13, 0]] as const) {
      let n = 0;
      for (const p of Object.values(PLACES)) for (const g of plants.growing(p, 200, new Set([family])).slice(0, 6)) {
        const t = plantTransformOf(g.source, g.normals), solids: Solid[] = [], { wx, wz } = g.source.at, R = g.source.size * 1.2 + 2;
        plants.gather(wx - R, g.foot - 5, wz - R, wx + R, g.foot + R, wz + R, solids);
        for (const y of [long, long * 0.97, long * 0.94]) {
          const q = plantPointOf(t, { x: y * lean, y, z: 0 }), out = v3(), seat = seatOf(family, t, wx, wz, g.foot, groundAt), room = Math.min(...solids.map((s) => solidDistance(s, wx + q.x, g.foot + seat + q.y, wz + q.z, out)));
          // Lower down, where it is thicker, there may be some room, but there is no way in.
          expect(room, `${family} ${y}`).toBeLessThan(0.12);
        }
        n += 1;
      }
      expect(n, family).toBeGreaterThan(0);
    }
  }, 60_000);

  it('gives nothing to climb that is not drawn', () => {
    // The renderer draws at most so many blades; which ones go is worked out here from how thick they stand.
    for (const quality of ['low', 'medium', 'high'] as const) {
      for (const [name, p] of Object.entries(PLACES)) {
        setOrigin(p);
        const o = drawnBy(quality, p), plants = newPlants();
        const at = toLocal(p), here = { lx: at.lx - o.group.position.x, lz: at.lz - o.group.position.z }, drawn = new Set<string>();
        for (const mesh of o.group.children as THREE.InstancedMesh[]) {
          if (mesh.name !== 'grass') continue;
          const a = mesh.instanceMatrix.array;
          for (let i = 0; i < mesh.count; i += 1) if (Math.hypot(a[i * 16 + 12] - here.lx, a[i * 16 + 14] - here.lz) < 150) drawn.add(`${a[i * 16 + 12].toFixed(0)},${a[i * 16 + 14].toFixed(0)}`);
        }
        const mine = new Set<string>();
        for (const blade of plants.standing(p, 150, 'grass')) {
          const l = toLocal(blade);
          mine.add(`${(l.lx - o.group.position.x).toFixed(0)},${(l.lz - o.group.position.z).toFixed(0)}`);
        }
        const only = [...mine].filter((k) => !drawn.has(k)).length, missing = [...drawn].filter((k) => !mine.has(k)).length;
        expect(only, `${quality} ${name}: climbable but not drawn`).toBeLessThanOrEqual(1 + drawn.size * 0.03);
        expect(missing, `${quality} ${name}: drawn but not climbable`).toBeLessThanOrEqual(1 + drawn.size * 0.1);
        if (name === 'grass') expect(mine.size).toBeGreaterThan(40);
        o.dispose();
      }
    }
  }, 60_000);
});

describe('solidsNear', () => {
  it('never misses a solid in reach, wherever and however far it is asked', () => {
    let pebbles = 0;
    for (const p of Object.values(PLACES)) {
      const g = detailAt(p);
      const all: Solid[] = [...g.solidsNear(p, g.heightAt(p), 24)];
      const out = v3();
      let near = 0;
      for (let i = 0; i < 500; i += 1) {
        const a = i * 2.399963, r = 14 * Math.sqrt(i / 500);
        const at = world(p.wx + Math.cos(a) * r, p.wz + Math.sin(a) * r);
        const h = g.heightAt(at) + (i % 7) * 0.8 - 0.4;
        const reach = 0.5 + (i % 6) * 0.5;
        const got = new Set(g.solidsNear(at, h, reach).map(name));
        for (const s of all) {
          // A pebble's distance is an estimate; the ball that fits inside it is not.
          const away = s.shape === 'ellipsoid' ? Math.hypot(at.wx - s.x, h - s.y, at.wz - s.z) - Math.min(s.rx, s.ry, s.rz) : solidDistance(s, at.wx, h, at.wz, out);
          if (away > reach) continue;
          if (s.shape === 'ellipsoid') pebbles += 1;
          near += 1;
          expect(got.has(name(s))).toBe(true);
        }
      }
      if (p === PLACES.forest) expect(near).toBeGreaterThan(1000);
      g.dispose();
    }
    expect(pebbles).toBeGreaterThan(100);
  }, 60_000);

  it('answers the same place with the same list, in microseconds', () => {
    const p = PLACES.forest;
    const g = detailAt(p);
    const h = g.heightAt(p);
    expect(g.solidsNear(p, h, 3)).toBe(g.solidsNear(world(p.wx + 0.01, p.wz), h, 3));
    const surface = new CombinedSurface(g, g), hit = newHit();
    for (let i = 0; i < 4000; i += 1) surface.nearest(world(p.wx + (i % 200) * 0.02, p.wz), h + 0.2, hit);
    const began = performance.now();
    for (let i = 0; i < 20_000; i += 1) g.solidsNear(world(p.wx + (i % 400) * 0.01, p.wz), h, 3);
    // A tenth of the frame would be 80 of these; allow a slow, shared test machine ten times the target.
    expect((performance.now() - began) / 20_000).toBeLessThan(0.05);
    g.dispose();
  });

  it('leaves no way through where a pebble or a stick meets the ground', () => {
    for (const p of [PLACES.start, PLACES.forest]) {
      const g = detailAt(p);
      const surface = new CombinedSurface(g, g), hit = newHit();
      // Walk a grid just under the ground: everywhere the answer must be "inside something".
      for (let i = 0; i < 3000; i += 1) {
        const at = world(p.wx + (i % 60) * 0.21, p.wz + Math.floor(i / 60) * 0.23);
        expect(surface.nearest(at, g.heightAt(at) - 0.02, hit).distance).toBeLessThan(0);
      }
      g.dispose();
    }
  });
});

function name(s: Solid): string {
  return s.shape === 'capsule' ? `c${s.ax.toFixed(3)},${s.ay.toFixed(3)},${s.az.toFixed(3)}` : `${s.shape}${s.x.toFixed(3)},${s.y.toFixed(3)},${s.z.toFixed(3)}`;
}
