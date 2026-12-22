/**
 * SQUARES ARRIVING. An arrival may cost only what it lands under, and nobody may
 * be able to tell: what is drawn has to be, number for number, what refilling and
 * re-seating everything would have drawn.
 */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { objectRadius } from '../../src/engine/assets/detailQuality';
import { WorldObjects } from '../../src/engine/flora/WorldObjects';
import { TerrainView } from '../../src/engine/terrain/TerrainView';
import { translate, world, type WorldPoint } from '../../src/engine/world/coords';
import { HD_TILE_SPAN, hdTileAt, hdTileOrigin } from '../../src/engine/world/dem';
import { HabitatMap } from '../../src/engine/world/habitat';
import { Heightfield } from '../../src/engine/world/heightfield';
import { decodeVeg } from '../../src/engine/world/landcover';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { rebaseFor, setOrigin, toLocal } from '../../src/engine/world/origin';
import { START } from '../../src/game/world/start';
import { blunt, coarseGrid, fileBytes, INLAND, squareGrid, squaresNear } from './survey';

const WANTED = 5 * HD_TILE_SPAN;
afterEach(() => setOrigin(world(0, 0)));

/** Nearest first, the way they stream. */
function arrivals(at: WorldPoint): ReturnType<typeof squaresNear> {
  const here = hdTileAt(at);
  return squaresNear(translate(hdTileOrigin(here), HD_TILE_SPAN / 2, HD_TILE_SPAN / 2), WANTED)
    .sort((a, b) => Math.hypot(a.col - here.col, a.row - here.row) - Math.hypot(b.col - here.col, b.row - here.row));
}

const rings = (view: TerrainView): THREE.Mesh[] => view.group.children as THREE.Mesh[];
const settled = (view: TerrainView, at: WorldPoint): number => {
  let filled = 0;
  for (let i = 0; i < 12; i += 1) {
    view.update(at);
    filled += view.lastRebuilt;
    if (view.lastDeferred === 0) return filled;
  }
  throw new Error('the rings never caught up');
};

function expectSameSheet(a: TerrainView, b: TerrainView): void {
  rings(a).forEach((mesh, i) => {
    const other = rings(b)[i];
    expect(mesh.position.equals(other.position)).toBe(true);
    for (const name of ['position', 'normal', 'color']) {
      const mine = mesh.geometry.getAttribute(name).array as Float32Array;
      const theirs = other.geometry.getAttribute(name).array as Float32Array;
      if (Buffer.compare(Buffer.from(mine.buffer), Buffer.from(theirs.buffer)) !== 0) throw new Error(`ring ${i}: ${name} differs`);
    }
    expect(mesh.geometry.getIndex()).toBe(other.geometry.getIndex());
  });
}

describe('where the ground changed', () => {
  it('is known for any patch of ground: a height that moved is never missed, a patch that did not is never blamed', () => {
    const field = new Heightfield(coarseGrid());
    const around = arrivals(INLAND).slice(0, 25);
    let moved = 0;
    let still = 0;
    for (const id of around) {
      const spots = Array.from({ length: 60 }, (_, i) => translate(INLAND, Math.cos(i * 2.4) * i * 4_000, Math.sin(i * 2.4) * i * 4_000));
      const before = spots.map((p) => field.heightAt(p));
      const rev = field.revision();
      field.addTile(id, squareGrid(id));
      const corner = hdTileOrigin(id);
      spots.forEach((p, i) => {
        const told = field.revisionNear(p, 0) > rev;
        if (field.heightAt(p) !== before[i]) { expect(told).toBe(true); moved += 1; }
        const inside = p.wx >= corner.wx && p.wx < corner.wx + HD_TILE_SPAN && p.wz >= corner.wz && p.wz < corner.wz + HD_TILE_SPAN;
        expect(told).toBe(inside);
        // Just out of reach of the square, and just inside it.
        const gap = Math.max(corner.wx - p.wx, p.wx - corner.wx - HD_TILE_SPAN, corner.wz - p.wz, p.wz - corner.wz - HD_TILE_SPAN);
        if (gap > 1) {
          expect(field.revisionNear(p, gap - 0.5) > rev).toBe(false);
          expect(field.revisionNear(p, gap + 0.5) > rev).toBe(true);
          still += 1;
        }
      });
    }
    expect(moved).toBeGreaterThan(20);
    expect(still).toBeGreaterThan(1000);
  });

  it('counts a square leaving as a change too', () => {
    const field = new Heightfield(coarseGrid());
    const [id] = arrivals(INLAND);
    field.addTile(id, squareGrid(id));
    const rev = field.revision();
    field.dropTile(id);
    expect(field.revisionNear(INLAND, 0)).toBeGreaterThan(rev);
    expect(field.revisionNear(translate(INLAND, 3 * HD_TILE_SPAN, 0), 100)).toBe(0);
  });
});

describe('the drawn sheet while squares arrive', () => {
  it('is exactly what refilling every ring would draw, standing still and on the move, for a fraction of the refills', () => {
    const field = new Heightfield(coarseGrid());
    const local = new TerrainView({ field });
    const full = new TerrainView({ field: blunt(field) });
    let eye = translate(hdTileOrigin(hdTileAt(INLAND)), 1_500, HD_TILE_SPAN - 900); // near a corner: four squares meet under the rings
    let cheap = 0;
    let dear = 0;
    setOrigin(eye);
    settled(local, eye);
    settled(full, eye);
    arrivals(eye).forEach((id, i) => {
      field.addTile(id, squareGrid(id));
      // Travel for a while, then stand.
      const travelling = i > 40 && i < 80;
      if (travelling) eye = translate(eye, -310, 170);
      rebaseFor(eye);
      const [a, b] = [settled(local, eye), settled(full, eye)];
      if (!travelling) { cheap += a; dear += b; }
      if (i % 5 === 0 || i < 30) expectSameSheet(local, full);
    });
    expectSameSheet(local, full);
    // Every ring below the coarse step, every time, while standing: 7 x 82.
    expect(dear).toBe(574);
    expect(cheap).toBeLessThan(60);
  });

  it('refills nothing at all once the squares around the ant are in, though a hundred more land', () => {
    const field = new Heightfield(coarseGrid());
    const view = new TerrainView({ field });
    const all = arrivals(INLAND);
    // `Island.settle` waits for the square she is in and its eight neighbours.
    for (const id of all.slice(0, 9)) field.addTile(id, squareGrid(id));
    settled(view, INLAND);
    let refilled = 0;
    for (const id of all.slice(9)) {
      field.addTile(id, squareGrid(id));
      refilled += settled(view, INLAND);
    }
    expect(all).toHaveLength(121);
    expect(refilled).toBeLessThanOrEqual(3);
  });

  it('never needs the rings that use the coarse points refilled: a square changes nothing they draw', () => {
    const field = new Heightfield(coarseGrid());
    const before = new TerrainView({ field });
    settled(before, INLAND);
    for (const id of arrivals(INLAND)) field.addTile(id, squareGrid(id));
    const after = new TerrainView({ field });
    settled(after, INLAND);
    const quadOf = (m: THREE.Mesh): number => {
      const p = m.geometry.getAttribute('position');
      return p.getX(1) - p.getX(0);
    };
    let checked = 0;
    rings(before).forEach((mesh, i) => {
      if (quadOf(mesh) < 5_468) return;
      for (const name of ['position', 'normal', 'color']) {
        expect(Array.from(mesh.geometry.getAttribute(name).array)).toEqual(Array.from(rings(after)[i].geometry.getAttribute(name).array));
      }
      checked += 1;
    });
    expect(checked).toBe(6);
  });
});

describe('plants while squares arrive', () => {
  const veg = decodeVeg(fileBytes('public/kauai-veg.bin'));
  const habitat = new HabitatMap({ landcover: veg, coarse: coarseGrid(), isChannel: () => false });
  const grow = (field: Heightfield, detail: 'low' | 'medium' = 'low'): WorldObjects =>
    new WorldObjects({ field, habitatAt: (at) => habitat.at(at), seed: WORLD_SEED, detail, radius: objectRadius(detail) });
  const stands = (o: WorldObjects): THREE.InstancedMesh[] => o.group.children as THREE.InstancedMesh[];
  /** Every drawn plant's place on the island and height, whatever the drawing origin is today. */
  const places = (o: WorldObjects): string[] => {
    const zero = toLocal(world(0, 0));
    const at = new THREE.Vector3();
    const m = new THREE.Matrix4();
    o.group.updateMatrixWorld(true);
    return stands(o).flatMap((s) => Array.from({ length: s.count }, (_, i) => {
      s.getMatrixAt(i, m);
      at.setFromMatrixPosition(m).applyMatrix4(s.matrixWorld);
      return `${s.name} ${(at.x - zero.lx).toFixed(1)} ${at.y.toFixed(1)} ${(at.z - zero.lz).toFixed(1)}`;
    })).sort();
  };
  /** Play frames until nothing is waiting. */
  const rest = (o: WorldObjects, eye: WorldPoint, height: number): void => {
    for (let i = 0; i < 400; i += 1) o.update(eye, height);
    expect(o.pendingCells).toBe(0);
  };

  it('end up seated exactly as if every cell had been re-seated every time', () => {
    const field = new Heightfield(coarseGrid());
    const near = arrivals(INLAND);
    // Forty metres from a border: the bubble lies across two squares.
    const eye = translate(hdTileOrigin(hdTileAt(INLAND)), 1_200, HD_TILE_SPAN / 2);
    setOrigin(eye);
    const height = field.heightAt(eye) + 5;
    const local = grow(field);
    const full = grow(blunt(field));
    local.prime(eye, height);
    full.prime(eye, height);
    const first = stands(local).map((s) => Float32Array.from(s.instanceMatrix.array.slice(0, s.count * 16)));
    for (const id of near) {
      field.addTile(id, squareGrid(id));
      local.update(eye, height);
      full.update(eye, height);
    }
    rest(local, eye, height);
    rest(full, eye, height);

    let drawn = 0;
    let moved = 0;
    stands(local).forEach((stand, i) => {
      const other = stands(full)[i];
      expect(stand.count).toBe(other.count);
      const mine = Array.from(stand.instanceMatrix.array.slice(0, stand.count * 16));
      expect(mine).toEqual(Array.from(other.instanceMatrix.array.slice(0, other.count * 16)));
      for (let k = 0; k < Math.min(stand.count, first[i].length / 16); k += 1) if (mine[k * 16 + 13] !== first[i][k * 16 + 13]) moved += 1;
      drawn += stand.count;
    });
    expect(local.group.position.equals(full.group.position)).toBe(true);
    // The test would say nothing if nothing were drawn, or nothing moved.
    expect(drawn).toBeGreaterThan(300);
    expect(moved).toBeGreaterThan(drawn / 2);
    // Two squares meet under the bubble; 121 arrived.
    expect(local.work.reseated).toBeGreaterThan(0);
    expect(local.work.reseated).toBeLessThan(full.work.reseated / 20);
    expect(local.work.refreshes).toBeLessThan(full.work.refreshes / 10);
  });

  it('stand where the island says when the drawing origin moves, with nothing rewritten', () => {
    const field = new Heightfield(coarseGrid());
    for (const id of arrivals(START).slice(0, 9)) field.addTile(id, squareGrid(id));
    const plants = grow(field);
    setOrigin(START);
    plants.prime(START, field.heightAt(START) + 5);
    const before = places(plants);
    const { refreshes } = plants.work;
    expect(before.length).toBeGreaterThan(300);
    setOrigin(translate(START, 40_000, -25_000));
    plants.update(START, field.heightAt(START) + 5);
    expect(plants.work.refreshes).toBe(refreshes);
    expect(places(plants)).toEqual(before);
  });

  it('are the same plants after a walk that moved the origin many times as for somebody who arrives there', () => {
    const field = new Heightfield(coarseGrid());
    for (const id of arrivals(START).slice(0, 9)) field.addTile(id, squareGrid(id));
    const plants = grow(field);
    let eye = START;
    let moves = 0;
    setOrigin(eye);
    plants.prime(eye, field.heightAt(eye) + 5);
    for (let i = 0; i < 1500; i += 1) {
      eye = translate(eye, -10, -4);
      if (rebaseFor(eye) !== null) moves += 1;
      plants.update(eye, field.heightAt(eye) + 5);
    }
    const fresh = grow(field);
    fresh.prime(eye, field.heightAt(eye) + 5);
    // The cells wanted are worked out every four metres: end on the same step.
    for (const o of [plants, fresh]) {
      rest(o, translate(eye, 800, 0), field.heightAt(eye) + 5);
      rest(o, eye, field.heightAt(eye) + 5);
    }
    expect(moves).toBeGreaterThan(2);
    expect(places(plants)).toEqual(places(fresh));
  });
});
