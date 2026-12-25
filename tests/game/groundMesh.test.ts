import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { FINEST_QUAD } from '../../src/engine/terrain/TerrainView';
import { setOrigin } from '../../src/engine/world/origin';
import { GroundMesh, MESH_SIZES } from '../../src/game/ground/GroundMesh';
import { GroundPaint } from '../../src/game/ground/paint';
import { GroundShape } from '../../src/game/ground/shape';
import { PLACES, testIsland, type TestIsland } from './groundIsland';

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

function build(quality: 'low' | 'medium' | 'high'): { mesh: GroundMesh; heightAt: (wx: number, wz: number) => number } {
  const shape = new GroundShape(island.habitatAt);
  const heightAt = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz);
  return { mesh: new GroundMesh(MESH_SIZES[quality], new GroundPaint(shape), heightAt, island.baseHeight), heightAt };
}

/** Walk at 18 cm/s for a while, turning. */
function walk(mesh: GroundMesh, from: WorldPoint, frames: number): WorldPoint {
  let at = from;
  for (let i = 0; i < frames; i += 1) {
    const turn = Math.sin(i / 90) * 2.5;
    at = world(at.wx + Math.sin(turn) * 0.3, at.wz + Math.cos(turn) * 0.3);
    mesh.update(at, 0, 18);
  }
  return at;
}

describe('the fine ground', () => {
  it('is drawn where feet are put, to a fiftieth of a centimetre, after any amount of walking', () => {
    for (const quality of ['medium', 'low'] as const) {
      for (const [name, p] of Object.entries(PLACES)) {
        setOrigin(p);
        const { mesh, heightAt } = build(quality);
        const at = walk(mesh, p, 700);
        let worst = 0, sum = 0, n = 0;
        for (let i = 0; i < 1500; i += 1) {
          const r = 1.6 * Math.sqrt((i + 0.5) / 1500), a = i * 2.399963;
          const wx = at.wx + Math.cos(a) * r, wz = at.wz + Math.sin(a) * r;
          const off = Math.abs(mesh.drawnAt(wx, wz, at) - heightAt(wx, wz));
          worst = Math.max(worst, off);
          sum += off;
          n += 1;
        }
        expect(worst, `${quality} ${name}`).toBeLessThan(0.021);
        expect(sum / n, `${quality} ${name}`).toBeLessThan(0.003);
      }
    }
  });

  it('is the same ground whether she walked there or just arrived', () => {
    setOrigin(PLACES.start);
    const walked = build('medium'), fresh = build('medium');
    const at = walk(walked.mesh, PLACES.start, 900);
    fresh.mesh.update(at, 0, 18);
    for (let i = 0; i < 3000; i += 1) {
      const r = 180 * ((i + 0.5) / 3000), a = i * 2.399963;
      const wx = at.wx + Math.cos(a) * r, wz = at.wz + Math.sin(a) * r;
      expect(walked.mesh.drawnAt(wx, wz, at)).toBeCloseTo(fresh.mesh.drawnAt(wx, wz, at), 4);
    }
  });

  it('has no step anywhere from her feet to where the big sheet takes over', () => {
    setOrigin(PLACES.start);
    const { mesh } = build('medium');
    const at = walk(mesh, PLACES.start, 300);
    for (let k = 0; k < 24; k += 1) {
      const a = (k / 24) * Math.PI * 2;
      let was = mesh.drawnAt(at.wx, at.wz, at);
      for (let r = 0.02; r < mesh.radius; r += 0.02) {
        const now = mesh.drawnAt(at.wx + Math.cos(a) * r, at.wz + Math.sin(a) * r, at);
        // Two hundredths along, the ground can't rise more than its steepest slope allows.
        expect(Math.abs(now - was)).toBeLessThan(0.05);
        was = now;
      }
    }
  });

  it('lands exactly on the big sheet at its rim', () => {
    const p = PLACES.forest;
    setOrigin(p);
    const { mesh } = build('medium');
    mesh.update(p, 0, 0);
    const q = FINEST_QUAD;
    for (let k = 0; k < 40; k += 1) {
      const a = (k / 40) * Math.PI * 2;
      const wx = p.wx + Math.cos(a) * mesh.radius * 0.999, wz = p.wz + Math.sin(a) * mesh.radius * 0.999;
      // The sheet: two flat triangles between survey readings q apart, split from (1, 0) to (0, 1).
      const ix = Math.floor(wx / q), iz = Math.floor(wz / q), u = wx / q - ix, v = wz / q - iz;
      const h = (x: number, z: number): number => island.baseHeight(world((ix + x) * q, (iz + z) * q));
      const sheet = u + v <= 1 ? h(0, 0) + (h(1, 0) - h(0, 0)) * u + (h(0, 1) - h(0, 0)) * v : h(1, 1) + (h(0, 1) - h(1, 1)) * (1 - u) + (h(1, 0) - h(1, 1)) * (1 - v);
      expect(Math.abs(mesh.drawnAt(wx, wz, p) - sheet)).toBeLessThan(0.03);
    }
  });

  it('goes on under the edge of the next finer square, so no light shines through where they meet', () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      setOrigin(PLACES.start);
      const { mesh } = build(quality), { steps, levels } = MESH_SIZES[quality];
      const at = walk(mesh, PLACES.start, 137), squares = mesh.group.children as THREE.Mesh[];
      expect(squares).toHaveLength(levels);
      squares.slice(1).forEach((square, i) => {
        const inner = squares[i], step = square.scale.x, half = (steps / 4) * step, grid = square.geometry.getAttribute('position'), index = square.geometry.getIndex() as THREE.BufferAttribute, { start, count } = square.geometry.drawRange, cells = new Set<string>();
        square.updateMatrixWorld(true);
        const p = new THREE.Vector3();
        for (let t = start; t < start + count; t += 3) {
          let x = Infinity, z = Infinity;
          for (let k = 0; k < 3; k += 1) {
            p.fromBufferAttribute(grid, index.getX(t + k)).applyMatrix4(square.matrixWorld).sub(inner.position);
            x = Math.min(x, p.x);
            z = Math.min(z, p.z);
          }
          cells.add(`${Math.round(x / step)},${Math.round(z / step)}`);
        }
        // Its cells, counted from the middle of the finer square: the outermost ring of that one's place is there, the next isn't.
        const edge = Math.round(half / step);
        for (let k = -edge; k < edge; k += 1) for (const cell of [`${k},${-edge}`, `${k},${edge - 1}`, `${-edge},${k}`, `${edge - 1},${k}`]) expect(cells.has(cell), `${quality} ${square.name} ${cell}`).toBe(true);
        for (let k = -edge + 1; k < edge - 1; k += 1) expect(cells.has(`${k},${-edge + 1}`), `${quality} ${square.name}`).toBe(false);
      });
      expect(at).toBeDefined();
    }
  });

  it('cuts nothing out but where a nest has a mouth and past its own rim', () => {
    setOrigin(PLACES.start);
    const shape = new GroundShape(island.habitatAt), paint = new GroundPaint(shape), mesh = new GroundMesh(MESH_SIZES.high, paint, (wx, wz) => island.baseHeight(world(wx, wz)), island.baseHeight);
    const cuts = (): string[] => (mesh.group.children as THREE.Mesh[]).map((m) => (m.material as THREE.Material).customProgramCacheKey().split(':')[4]);
    const shaderOf = (m: THREE.Mesh): string => {
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
      (m.material as THREE.Material).onBeforeCompile(shader as never, undefined as never);
      return shader.fragmentShader;
    };
    mesh.update(PLACES.start, 0, 0);
    expect(cuts()).toEqual([...Array<string>(7).fill('none'), 'rim']);
    // Nothing in it that leaves a dot out: only then does the chip skip what lies behind a pebble.
    expect(shaderOf(mesh.group.children[0] as THREE.Mesh)).not.toContain('discard');
    // A mouth 40 cm off lies on the squares that reach there.
    paint.dug(40, 0, 30, [{ from: { x: 40, y: 0, z: 0 }, along: { x: 0, y: -6, z: 3 }, radius: 2.2 }]);
    mesh.update(PLACES.start, 0, 0);
    const [near, far] = [cuts().indexOf('mouths'), cuts().lastIndexOf('mouths')];
    expect(cuts().slice(0, 3)).toEqual(['none', 'none', 'none']);
    expect(near).toBeGreaterThan(2);
    expect(far).toBeLessThan(7);
    for (const i of [near, 7]) expect(shaderOf(mesh.group.children[i] as THREE.Mesh)).toContain('uHoleFrom[i].w');
    // Right by it, all round her.
    paint.dug(2, 0, 30, [{ from: { x: 2, y: 0, z: 0 }, along: { x: 0, y: -6, z: 3 }, radius: 2.2 }]);
    mesh.update(PLACES.start, 0, 0);
    expect(cuts().slice(0, 2)).toEqual(['mouths', 'mouths']);
    paint.dug(0, 0, 0, []);
    mesh.update(PLACES.start, 0, 0);
    expect(cuts()).toEqual([...Array<string>(7).fill('none'), 'rim']);
    mesh.dispose();
  });

  it('wears what it is told to, also after her next step', () => {
    setOrigin(PLACES.start);
    const paint = new GroundPaint(new GroundShape(island.habitatAt)), mesh = new GroundMesh(MESH_SIZES.high, paint, (wx, wz) => island.baseHeight(world(wx, wz)), island.baseHeight);
    const worn = (): Set<THREE.Material> => new Set((mesh.group.children as THREE.Mesh[]).map((m) => m.material as THREE.Material));
    const styles = (): string => [...new Set([...worn()].map((m) => m.customProgramCacheKey().split(':')[5]))].join();
    const go = (): void => { mesh.update(PLACES.start, 0, 0); };
    go();
    expect(styles()).toBe('each');
    // All of it plain, to time the rest: on every square, and for as long as it takes.
    const plain = new THREE.MeshBasicMaterial();
    mesh.wearInstead(plain);
    go();
    expect([...worn()]).toEqual([plain]);
    mesh.wearInstead(null);
    expect(worn().has(plain)).toBe(false);
    for (const style of paint.styles) {
      mesh.tryOn({ cuts: 'mouths', style });
      expect(styles()).toBe(style);
    }
    mesh.tryOn(null);
    paint.use('original');
    go();
    expect(styles()).toBe('original');
    // Meshes of other sizes bend elsewhere, so they never share a shader.
    const other = new GroundMesh(MESH_SIZES.low, paint, () => 0, () => 0);
    expect((other.group.children[0] as THREE.Mesh & { material: THREE.Material }).material.customProgramCacheKey()).not.toBe((mesh.group.children[0] as THREE.Mesh & { material: THREE.Material }).material.customProgramCacheKey());
    other.dispose();
    mesh.dispose();
    paint.dispose();
  });

  it('has every square inside the ball it is judged by, however far down she has come since it was begun', () => {
    setOrigin(PLACES.start);
    const { mesh } = build('medium');
    const corner = new THREE.Vector3(), ball = new THREE.Sphere();
    let at: WorldPoint = PLACES.start;
    // From the start to the sea: 27 metres east and two down (Joshua's v3.0.19 pictures).
    for (let i = 0; i <= 230; i += 1) {
      at = world(PLACES.start.wx + i * 12, PLACES.start.wz);
      mesh.update(at, 6, 40);
      if (i % 46 !== 0) continue;
      mesh.group.updateMatrixWorld(true);
      for (const o of mesh.group.children as THREE.Mesh[]) {
        if (!o.visible) continue;
        ball.copy(o.geometry.boundingSphere as THREE.Sphere).applyMatrix4(o.matrixWorld);
        const flat = o.geometry.getAttribute('position'), high = o.geometry.getAttribute('aHeight');
        let out = 0;
        for (let k = 0; k < flat.count; k += 1) {
          corner.set(flat.getX(k), high.getX(k), flat.getZ(k)).applyMatrix4(o.matrixWorld);
          out = Math.max(out, corner.distanceTo(ball.center) - ball.radius);
        }
        expect(out, `${o.name}, ${i * 0.12} m on`).toBeLessThanOrEqual(0);
      }
    }
    expect(island.baseHeight(PLACES.start) - island.baseHeight(at)).toBeGreaterThan(150);
  });

  it('costs little to walk and rests its finest squares in the air', () => {
    setOrigin(PLACES.start);
    const { mesh } = build('medium');
    mesh.update(PLACES.start, 0, 0);
    const standing = mesh.triangles;
    let at = PLACES.start, asked = 0;
    for (let i = 0; i < 300; i += 1) {
      at = world(at.wx + 0.24, at.wz + 0.18);
      mesh.update(at, 0, 18);
      asked += mesh.asked;
    }
    expect(asked / 300).toBeLessThan(900);
    expect(standing).toBeLessThan(50_000);
    mesh.update(at, 250, 70);
    expect(mesh.triangles).toBeLessThan(standing * 0.4);
  });
});
