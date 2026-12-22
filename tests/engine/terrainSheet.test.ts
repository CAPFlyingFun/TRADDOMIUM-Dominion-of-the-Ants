/**
 * THE DRAWN GROUND AGAINST THE REAL ONE. The sheet is triangles, the ground an
 * ant stands on is the curved patch between four survey points, and she is
 * 0.45 cm long. Measured on the shipped survey.
 */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { RING_LEVELS, TerrainView } from '../../src/engine/terrain/TerrainView';
import { translate, world, type WorldPoint } from '../../src/engine/world/coords';
import { Heightfield } from '../../src/engine/world/heightfield';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { START } from '../../src/game/world/start';
import { CANYON_WALL, coarseGrid, fillAround, STEEP_NEAR_START } from './survey';

afterEach(() => setOrigin(world(0, 0)));

/** Height of the triangle drawn over a point, from the innermost ring that covers it. */
function drawnAt(view: TerrainView, at: WorldPoint): number {
  for (const mesh of view.group.children as THREE.Mesh[]) {
    const p = mesh.geometry.getAttribute('position');
    const quads = mesh.geometry.userData.quads as number;
    const quad = p.getX(1) - p.getX(0);
    const here = toLocal(at);
    const x = (here.lx - mesh.position.x - p.getX(0)) / quad;
    const z = (here.lz - mesh.position.z - p.getZ(0)) / quad;
    if (x < 0 || z < 0 || x >= quads || z >= quads) continue;
    const a = Math.floor(z) * (quads + 1) + Math.floor(x);
    const u = x % 1;
    const v = z % 1;
    const [ha, hb, hc, hd] = [a, a + 1, a + quads + 1, a + quads + 2].map((i) => p.getY(i));
    return u + v <= 1 ? ha + u * (hb - ha) + v * (hc - ha) : hd + (1 - u) * (hc - hd) + (1 - v) * (hb - hd);
  }
  throw new Error('no ring covers it');
}

/** The largest gap in a band around `at`, from 4,000 spots, wherever in a quad the ant happens to stand. */
function worstGap(field: Heightfield, at: WorldPoint, from: number, to: number): number {
  const view = new TerrainView({ field });
  let worst = 0;
  for (const nudge of [0, 37, 71]) {
    const eye = translate(at, nudge, -nudge * 0.6);
    setOrigin(eye);
    for (let i = 0; i < 8; i += 1) view.update(eye);
    for (let i = 0; i < 4000; i += 1) {
      const d = Math.sqrt(from * from + (to * to - from * from) * ((i + 0.5) / 4000));
      const p = translate(eye, Math.cos(i * 2.399963) * d, Math.sin(i * 2.399963) * d);
      worst = Math.max(worst, Math.abs(drawnAt(view, p) - field.heightAt(p)));
    }
  }
  return worst;
}

describe('the sheet around an ant', () => {
  const field = new Heightfield(coarseGrid());
  for (const at of [START, STEEP_NEAR_START, CANYON_WALL]) fillAround(field, at, 90_000);

  it('lies on the ground within 0.3 cm from one metre out to ten, on the beach and on the steepest ground', () => {
    expect(worstGap(field, START, 100, 1000)).toBeLessThan(0.01);
    expect(worstGap(field, STEEP_NEAR_START, 100, 1000)).toBeLessThan(0.3);
    expect(worstGap(field, CANYON_WALL, 100, 1000)).toBeLessThan(0.3);
  });

  it('is within a centimetre and a bit out to twenty-five metres, a third of a pixel there', () => {
    for (const at of [START, STEEP_NEAR_START, CANYON_WALL]) expect(worstGap(field, at, 1000, 2500)).toBeLessThan(1.3);
  });

  it('costs no more than sixty thousand vertices and a draw call a ring, however big the island is', () => {
    const view = new TerrainView({ field });
    expect(view.vertexCount()).toBeLessThan(60_000);
    expect(view.group.children).toHaveLength(RING_LEVELS);
    expect(view.reach()).toBeGreaterThan(2 * 5_600_000 * 0.99);
  });

  it('shares its triangle lists, so walking sends the GPU heights and never a new list', () => {
    const view = new TerrainView({ field });
    const lists = new Set<unknown>();
    for (let i = 0; i < 400; i += 1) {
      view.update(translate(START, -i * 33, i * 21));
      for (const mesh of view.group.children as THREE.Mesh[]) lists.add(mesh.geometry.getIndex());
    }
    // One for the middle, nine for the places a finer ring can sit in a coarser one.
    expect(lists.size).toBeLessThanOrEqual(10);
    expect(lists.size).toBeGreaterThan(4);
  });
});
