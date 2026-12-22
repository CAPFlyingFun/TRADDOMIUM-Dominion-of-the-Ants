import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { CombinedSurface, newHit, solidDistance, type Solid } from '../../src/game/ground/surface';
import { v3 } from '../../src/game/vec';

const flat = { heightAt: () => 0 };
const near = (s: Solid[]) => new CombinedSurface(flat, { solidsNear: () => s });

describe('surfaces', () => {
  it('measures a twig, a pebble and a leaf from outside and inside', () => {
    const out = v3();
    const twig: Solid = { shape: 'capsule', kind: 'wood', ax: 0, ay: 1, az: 0, bx: 10, by: 1, bz: 0, ra: 0.2, rb: 0.2 };
    expect(solidDistance(twig, 5, 2, 0, out)).toBeCloseTo(0.8);
    expect(out.y).toBeCloseTo(1);
    expect(solidDistance(twig, 5, 1.1, 0, out)).toBeCloseTo(-0.1);
    const pebble: Solid = { shape: 'ellipsoid', kind: 'rock', x: 0, y: 0, z: 0, rx: 2, ry: 1, rz: 2, up: v3(0, 1, 0), side: v3(1, 0, 0) };
    expect(solidDistance(pebble, 0, 1, 0, out)).toBeCloseTo(0);
    expect(out.y).toBeCloseTo(1);
    const leaf: Solid = { shape: 'slab', kind: 'leaf', x: 0, y: 1, z: 0, hx: 2, hy: 0.01, hz: 1, up: v3(0, 1, 0), side: v3(1, 0, 0), round: 0.01 };
    expect(solidDistance(leaf, 0, 0.5, 0, out)).toBeCloseTo(0.48);
    expect(out.y).toBeCloseTo(-1);
  });

  it('answers with whichever surface is nearest', () => {
    const wall: Solid = { shape: 'slab', kind: 'wood', x: 5, y: 0, z: 0, hx: 1, hy: 20, hz: 20, up: v3(0, 1, 0), side: v3(1, 0, 0), round: 0 };
    const hit = newHit();
    near([wall]).nearest(world(3.9, 0), 3, hit);
    expect(hit.kind).toBe('wood');
    expect(hit.distance).toBeCloseTo(0.1);
    expect(hit.normal.x).toBeCloseTo(-1);
    near([wall]).nearest(world(0, 0), 0.2, hit);
    expect(hit.kind).toBe('soil');
    expect(hit.normal.y).toBeCloseTo(1);
  });
});
