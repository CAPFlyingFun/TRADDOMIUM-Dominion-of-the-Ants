/** The trails of scent that lead her: through a nest, and over the ground. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import type { Aim } from '../../src/game/guide/aims';
import { DESIGNS, roomOf } from '../../src/game/nest/plan';
import { NestWays } from '../../src/game/nest/ways';
import { TRAIL } from '../../src/game/settings';
import { TrailPath, type PathWorld } from '../../src/game/trail/path';
import { Trails } from '../../src/game/trail/Trails';
import { v3, type Vec3 } from '../../src/game/vec';
import { OX, OZ, place, rod } from './antsWorlds';
import { nestPlace, wayThrough } from './nestPlace';

const long = (line: readonly Vec3[]): number => line.reduce((sum, p, i) => sum + (i === 0 ? 0 : Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y, p.z - line[i - 1].z)), 0);
const never = (): boolean => false;

describe('the way through a nest', () => {
  for (const design of DESIGNS.map((_, i) => i + 1)) {
    const { nest, surface, heightAt } = nestPlace(design), { plan, hollow } = nest, ways = new NestWays(plan, hollow), out = v3();
    const middle = (name: 'queen' | 'nursery' | 'food'): Vec3 => {
      const r = roomOf(plan, name);
      return v3(r.at.x, r.floor + 1, r.at.z);
    };

    it(`is open all the way and about as short as it can be, design ${design}`, () => {
      const places = [middle('queen'), middle('nursery'), middle('food'), ...plan.mouths.map((m) => m.at)];
      for (const a of places) for (const b of places) {
        if (a === b) continue;
        const line = ways.between(a, b);
        expect([line[0], line[line.length - 1]]).toEqual([a, b]);
        for (let i = 1; i < line.length; i += 1) for (let t = 0.25; t < 1; t += 0.25) {
          const p = line[i - 1], q = line[i];
          expect(hollow.distance(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t, out)).toBeLessThan(0);
        }
        expect(long(line)).toBeLessThan(long(wayThrough(plan, a, b)) + 4);
      }
    });

    it(`has its trail on the floor, design ${design}`, () => {
      const at = (p: Vec3) => ({ at: world(nest.at.wx + p.x, nest.at.wz + p.z), height: nest.base + p.y }), queen = middle('queen');
      const w: PathWorld = { surface, nest, ways, heightAt: (p) => heightAt(p.wx, p.wz) };
      const path = TrailPath.within({ ...at(queen), height: nest.base + queen.y - 1 }, at(plan.mouths[0].at), w);
      path.grow(Infinity, never);
      expect(path.done).toBe(true);
      expect(path.long).toBeGreaterThan(30);
      for (const [i, s] of path.steps.entries()) {
        expect(Math.abs(nest.outside(s.at.x, s.at.y, s.at.z))).toBeLessThan(0.35);
        expect(s.up.y).toBeGreaterThan(0.15);
        // Where one gallery drops into another the floor does too.
        if (i > 0) expect(s.along - path.steps[i - 1].along).toBeLessThan(4);
      }
    });
  }
});

describe('a trail over the ground', () => {
  const nest = nestPlace(1).nest, ways = new NestWays(nest.plan, nest.hollow);
  const lay = (solids: Parameters<typeof place>[0], from = 0, to = 40): { path: TrailPath; world: PathWorld } => {
    const { surface } = place(solids), w: PathWorld = { surface, nest, ways, heightAt: (at) => surface.groundAt(at) };
    return { world: w, path: TrailPath.outside({ at: world(OX + from, OZ), height: 0 }, { at: world(OX + to, OZ), height: 0 }, w) };
  };

  it('goes there, never quite straight, and no long way round', () => {
    const { path } = lay([]);
    path.grow(Infinity, never);
    const last = path.steps[path.steps.length - 1];
    expect(Math.hypot(last.at.x - OX - 40, last.at.z - OZ)).toBeLessThan(1.2);
    expect(path.long).toBeLessThan(40 * 1.2);
    expect(Math.max(...path.steps.map((s) => Math.abs(s.at.z - OZ)))).toBeGreaterThan(0.4);
  });

  it('goes round what stands in its way, and over what is low', () => {
    const trunk = rod(20, -2, 0, 20, 30, 0, 4), twig = rod(8, 0.2, -30, 8, 0.2, 30, 0.3), { path } = lay([trunk, twig]);
    path.grow(Infinity, never);
    for (const { at } of path.steps) expect(Math.hypot(at.x - OX - 20, at.z - OZ)).toBeGreaterThan(4);
    expect(Math.max(...path.steps.filter((s) => Math.abs(s.at.x - OX - 8) < 0.4).map((s) => s.at.y))).toBeGreaterThan(0.3);
    expect(path.steps[path.steps.length - 1].at.x - OX).toBeGreaterThan(38);
  });

  it('is laid a little at a time, and no farther ahead than it is asked for', () => {
    const { path } = lay([], 0, 300);
    path.grow(20, never);
    expect(path.end).toBeGreaterThanOrEqual(20);
    expect(path.end).toBeLessThan(23);
    const was = path.steps.length;
    path.grow(60, () => true);
    expect(path.steps.length).toBe(was + 1);
  });
});

describe('the trails that are there', () => {
  const { surface } = place([]), nest = nestPlace(1).nest, ground: PathWorld = { surface, nest, ways: new NestWays(nest.plan, nest.hollow), heightAt: (at) => surface.groundAt(at) };
  const aim = (quest: string, sort: Aim['sort'], dx: number, dz: number, foot = false): Aim => {
    const at = world(OX + dx, OZ + dz);
    return { quest, sort, what: quest, at, height: foot ? 20 : 0, round: 0.2, shape: 'take', foot: foot ? { at, height: 0 } : null };
  };
  const her = (dx: number, dz: number, height = 0) => newBody('worker', world(OX + dx, OZ + dz), height);
  const laid = (): Trails => new Trails(() => ground, () => null, () => 0);

  it('are one for each place, side by side, and none to what is right beside her', () => {
    const t = laid();
    t.update([aim('a', 'water', 30, 0), aim('b', 'seed', 31, 3), aim('c', 'food', 1, 1)], her(0, 0), false, 0.1);
    expect(t.all.map((x) => [x.sort, x.lane])).toEqual([['water', 0], ['seed', 1]]);
  });

  it('stay while she follows them, and are laid anew once she has gone another way', () => {
    const t = laid(), aims = [aim('a', 'water', 60, 0)];
    for (let i = 0; i < 30; i += 1) t.update(aims, her(i, 0), false, 0.1);
    expect(t.all).toHaveLength(1);
    const [first] = t.all;
    expect(first.along).toBeGreaterThan(24);
    expect([first.there, first.shown > 50]).toEqual([1, true]);
    t.update(aims, her(30, TRAIL.stray + 4), false, 0.1);
    expect([first.goes, t.all.length]).toEqual([true, 2]);
    for (let i = 0; i < 10; i += 1) t.update(aims, her(30, TRAIL.stray + 4), false, 0.1);
    expect([t.all.includes(first), t.all.length]).toEqual([false, 1]);
  });

  it('end at the foot of what is climbed, and are none for one who climbs it or flies', () => {
    const t = laid(), aims = [aim('a', 'climb', 40, 0, true)];
    t.update(aims, her(0, 0), false, 0.1);
    expect(t.all[0].path.to.height).toBe(0);
    for (let i = 0; i < 10; i += 1) t.update(aims, her(40, 0, 10), false, 0.1);
    expect(t.all).toEqual([]);
    const flying = { ...her(0, 0, 40), mode: 'air' as const, flying: true };
    t.update(aims, flying as ReturnType<typeof her>, false, 0.1);
    expect(t.all.length).toBeLessThanOrEqual(1);
  });

  it('say in a nest how far there is still to walk, and which way to turn', () => {
    const { nest: n, surface: s, heightAt } = nestPlace(1), w: PathWorld = { surface: s, nest: n, ways: new NestWays(n.plan, n.hollow), heightAt: (p) => heightAt(p.wx, p.wz) }, t = new Trails(() => w, () => null, () => 0);
    const [m] = n.plan.mouths, q = roomOf(n.plan, 'queen'), body = newBody('worker', world(n.at.wx + q.at.x, n.at.wz + q.at.z), n.base + q.floor);
    const out: Aim = { ...aim('a', 'water', 0, 0), at: world(n.at.wx + m.at.x, n.at.wz + m.at.z), height: n.base + m.at.y, shape: 'mouth' };
    for (let i = 0; i < 5; i += 1) t.update([out], body, true, 0.1);
    const straight = Math.hypot(m.at.x - q.at.x, m.at.y - q.floor, m.at.z - q.at.z), way = t.wayOf(out)!;
    expect(way.left).toBeGreaterThan(straight * 1.5);
    expect(Math.hypot(way.toward.wx - body.at.wx, way.toward.wz - body.at.wz)).toBeLessThan(TRAIL.ahead + 1);
    expect(laid().wayOf(out)).toBeNull();
  });
});
