import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { GroundShape, MAX_RISE, newSpot } from '../../src/game/ground/shape';
import { PLACES, testIsland, type TestIsland } from './groundIsland';

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

describe('the shape of the ground', () => {
  it('stays between the survey and 0.6 cm above it, and is never flat', () => {
    for (const [name, p] of Object.entries(PLACES)) {
      const g = new GroundShape(island.habitatAt);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < 6000; i += 1) {
        const r = g.rise(p.wx + (i % 80) * 1.7, p.wz + Math.floor(i / 80) * 2.3);
        lo = Math.min(lo, r);
        hi = Math.max(hi, r);
      }
      expect(lo, name).toBeGreaterThanOrEqual(0);
      expect(hi, name).toBeLessThanOrEqual(MAX_RISE);
      expect(hi - lo, name).toBeGreaterThan(0.15);
    }
  });

  it('is the same on two phones that came by different roads', () => {
    const a = new GroundShape(island.habitatAt), b = new GroundShape(island.habitatAt);
    // One of them has been a kilometre away and back, so it has forgotten and relearned the place.
    for (let i = 0; i < 400; i += 1) b.rise(PLACES.start.wx + i * 250, PLACES.start.wz - i * 90);
    for (let i = 0; i < 500; i += 1) {
      const wx = PLACES.start.wx + i * 0.77, wz = PLACES.start.wz + (i % 37) * 1.31;
      expect(b.rise(wx, wz)).toBe(a.rise(wx, wz));
    }
  });

  it('has no steps, and slopes an ant can walk', () => {
    for (const [name, p] of Object.entries(PLACES)) {
      const g = new GroundShape(island.habitatAt);
      const slopes: number[] = [];
      let jump = 0;
      for (let i = 0; i < 12_000; i += 1) {
        const wx = p.wx + (i % 120) * 0.31, wz = p.wz + Math.floor(i / 120) * 0.37;
        const h = g.rise(wx, wz);
        jump = Math.max(jump, Math.abs(g.rise(wx + 0.001, wz) - h), Math.abs(g.rise(wx, wz + 0.001) - h));
        slopes.push((Math.atan(Math.hypot(g.rise(wx + 0.1, wz) - g.rise(wx - 0.1, wz), g.rise(wx, wz + 0.1) - g.rise(wx, wz - 0.1)) / 0.2) * 180) / Math.PI);
      }
      slopes.sort((a, b) => a - b);
      expect(jump, name).toBeLessThan(0.003);
      expect(slopes[Math.floor(slopes.length * 0.99)], name).toBeLessThan(35);
      expect(slopes[slopes.length - 1], name).toBeLessThan(60);
    }
  });

  it('knows sand from rock from forest floor', () => {
    const g = new GroundShape(island.habitatAt), s = newSpot();
    const share = (p: { wx: number; wz: number }, pick: 'soil' | 'sand' | 'rock' | 'litter'): number => {
      let sum = 0;
      for (let i = 0; i < 400; i += 1) sum += g.spot(p.wx + (i % 20) * 40, p.wz + Math.floor(i / 20) * 40, s)[pick];
      return sum / 400;
    };
    expect(share(PLACES.beach, 'sand')).toBeGreaterThan(0.7);
    expect(share(PLACES.rocky, 'rock')).toBeGreaterThan(0.5);
    expect(share(PLACES.forest, 'litter')).toBeGreaterThan(0.7);
    expect(share(PLACES.grass, 'soil')).toBeGreaterThan(0.5);
    expect(g.kindAt(world(PLACES.beach.wx, PLACES.beach.wz).wx, PLACES.beach.wz)).toBe('sand');
  });
});
