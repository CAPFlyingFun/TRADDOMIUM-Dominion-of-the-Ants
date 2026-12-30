/**
 * The sea in pieces, and less of it the farther off: nothing drawn that isn't
 * there or can't be seen, and nothing missing that is and can.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OceanView, SHEET_VERTICES, verticesTo, type SeaSheet } from '../../src/engine/sea/OceanView';
import type { SeaTextures } from '../../src/engine/sea/SeaTextures';
import { makeWaterLook, rippleChunk } from '../../src/engine/sea/waterLook';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import type { Heightfield } from '../../src/engine/world/heightfield';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { SeaSwell } from '../../src/engine/world/sea/swell';
import { SEA_LEVELS } from '../../src/game/settings';

const slot = (): { value: THREE.Texture } => ({ value: new THREE.Texture() });
const HERE = world(2_553_700, -914_700);

/** A sea over some ground. */
function sea(heightAt: (at: WorldPoint) => number, detail: 'low' | 'medium' | 'high' = 'low'): OceanView {
  setOrigin(HERE);
  const swell = new SeaSwell({ groundAt: heightAt });
  return new OceanView({ field: { heightAt, revision: () => 1 } as unknown as Heightfield, swell, textures: { ripple: slot(), foam: slot() } as unknown as SeaTextures, detail, levels: SEA_LEVELS });
}
/** Land to the west, eight centimetres down for every metre east: the beach by the start. */
const beach = (at: WorldPoint): number => (HERE.wx - at.wx) * 0.08;
const seen = (s: SeaSheet): number => s.pieces.filter((p) => p.visible).length;

describe('the sea in pieces', () => {
  it('has every triangle of a sheet in one piece and no more', () => {
    const o = sea(() => -400, 'high');
    for (const which of ['near', 'far'] as const) {
      const n = which === 'far' ? SHEET_VERTICES.high.far : verticesTo(SEA_LEVELS.waves.high[1]), once = new Set<number>();
      let count = 0;
      for (const { geometry } of o.sheets[which].pieces) {
        const index = geometry.getIndex() as THREE.BufferAttribute;
        for (let i = 0; i < index.count; i += 6) once.add(index.getX(i));
        count += index.count / 3;
      }
      expect(count).toBe((n - 1) ** 2 * 2);
      expect(once.size).toBe((n - 1) ** 2);
    }
  });


  it('says whether any of its pieces is in a picture, which is where asking whether any sea is seen begins', () => {
    const eye = new THREE.PerspectiveCamera(60, 932 / 430, 1, 6_000_000), sight = new THREE.Frustum(), { lx, lz } = (setOrigin(HERE), toLocal(HERE));
    const looking = (o: OceanView, x: number, y: number, z: number): boolean => {
      eye.position.set(lx, 3, lz);
      eye.lookAt(lx + x, 3 + y, lz + z);
      eye.updateMatrixWorld(true);
      return o.seenIn(sight.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)));
    };
    const o = sea(beach);
    o.update(HERE, 0);
    o.place();
    // Its pieces are wide, so near the sea it says yes whichever way she looks: never no where there is sea.
    expect([looking(o, 1, 0, 0), looking(o, 0.3, -0.1, 1)]).toEqual([true, true]);
    // Over an island with no sea anywhere, never.
    const dry = sea(() => 500);
    dry.update(HERE, 0);
    dry.place();
    expect([looking(dry, 1, 0, 0), looking(dry, -1, 0, 0), looking(dry, 0, -1, 0.01)]).toEqual([false, false, false]);
  });

  it('has every piece inside the ball it is judged by, also after the far sheet has grown', () => {
    const o = sea(() => -400), at = new THREE.Vector3();
    for (const reach of [0, 3_000_000]) {
      o.update(HERE, reach);
      for (const { geometry } of [...o.sheets.near.pieces, ...o.sheets.far.pieces]) {
        const ball = geometry.boundingSphere as THREE.Sphere, index = geometry.getIndex() as THREE.BufferAttribute, flat = geometry.getAttribute('position');
        let out = -Infinity;
        for (let i = 0; i < index.count; i += 1) {
          at.fromBufferAttribute(flat, index.getX(i)).setY(48);
          out = Math.max(out, at.distanceTo(ball.center) - ball.radius);
        }
        expect(out).toBeLessThan(ball.radius * 1e-6);
      }
    }
  });

  it('draws none of it inland, all that is wet on a beach, and nothing that is dry', () => {
    const inland = sea(() => 2_000);
    inland.update(HERE);
    expect(seen(inland.sheets.near) + seen(inland.sheets.far)).toBe(0);

    // On high: on medium the near sheet is so small that it is one piece.
    const o = sea(beach, 'high');
    o.update(HERE);
    expect(seen(o.sheets.near)).toBeGreaterThan(0);
    expect(seen(o.sheets.near)).toBeLessThan(o.sheets.near.pieces.length);
    for (const [sheet, edge] of [[o.sheets.near, 0.2], [o.sheets.far, -300]] as const) {
      for (const p of sheet.pieces) {
        const index = p.geometry.getIndex() as THREE.BufferAttribute, depth = p.geometry.getAttribute('depth');
        let deepest = -Infinity;
        for (let i = 0; i < index.count; i += 1) deepest = Math.max(deepest, depth.getX(index.getX(i)));
        // A wet piece of the near sheet may still be past where its waves have handed over.
        if (deepest <= edge) expect(p.visible).toBe(false);
        else if (sheet === o.sheets.far) expect(p.visible).toBe(true);
      }
    }
  });

  it('draws the nearest piece first', () => {
    const o = sea(() => -400, 'high');
    const eye = world(HERE.wx + 900, HERE.wz - 700);
    o.update(eye);
    const pieces = [...o.sheets.near.pieces].sort((a, b) => a.renderOrder - b.renderOrder);
    expect(pieces.length).toBeGreaterThan(1);
    const { lx, lz } = toLocal(eye);
    const off = (p: THREE.Mesh): number => { const c = (p.geometry.boundingSphere as THREE.Sphere).center; return Math.hypot(c.x + p.parent!.position.x - lx, c.z + p.parent!.position.z - lz); };
    for (let i = 1; i < pieces.length; i += 1) expect(off(pieces[i])).toBeGreaterThanOrEqual(off(pieces[i - 1]) - 1);
    expect(Math.min(...pieces.map((p) => p.renderOrder))).toBeGreaterThan(o.sheets.far.pieces[0].renderOrder);
  });
});

describe('less of the sea farther off', () => {
  it('loses the finest ripple first and reads no picture past the last', () => {
    const { ripples } = SEA_LEVELS;
    for (let i = 1; i < ripples.length; i += 1) expect(ripples[i][1]).toBeLessThanOrEqual(ripples[i - 1][1]);
    const glsl = rippleChunk(4, false, SEA_LEVELS);
    // Each one opens inside the one before and none is looked up outside.
    const opens = [...glsl.matchAll(/if \(seen < ([\d.]+)\) \{/g)].map((m) => Number(m[1]));
    expect(opens).toEqual(ripples.map((r) => r[1]));
    expect(glsl.indexOf('texture2D')).toBeGreaterThan(glsl.indexOf('if (seen <'));
    expect(glsl.split('{').length).toBe(glsl.split('}').length);
    expect(glsl.match(/\* still;/g)).toHaveLength(4);
  });

  it('is a program of its own, and leaves other water as it was', () => {
    const opts = { swell: new SeaSwell({ groundAt: () => -400 }), ripple: slot(), foam: slot(), green: 0, surf: 1, sink: true, edgeLo: 1, edgeHi: 2, midAt: 700, deepAt: 2600, texAmp: 0.4, shore: true };
    expect(makeWaterLook(opts).material.customProgramCacheKey()).not.toBe(makeWaterLook({ ...opts, levels: SEA_LEVELS }).material.customProgramCacheKey());
    expect(rippleChunk(4, false)).not.toContain('seen');
  });
});
