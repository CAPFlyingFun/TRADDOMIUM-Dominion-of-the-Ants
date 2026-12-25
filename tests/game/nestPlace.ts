/** The home nest on the real island, for tests, and the way from one part of it to another. */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { GroundShape } from '../../src/game/ground/shape';
import { CombinedSurface } from '../../src/game/ground/surface';
import { Nest } from '../../src/game/nest/Nest';
import { HOME, HOME_FACES, HOME_SEED } from '../../src/game/nest/site';
import type { NestPlan } from '../../src/game/nest/plan';
import type { Vec3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';

export interface NestPlace {
  readonly nest: Nest;
  readonly surface: CombinedSurface;
  readonly heightAt: (wx: number, wz: number) => number;
}

export function nestPlace(design: number, seed = HOME_SEED, at: WorldPoint = HOME): NestPlace {
  const island = testIsland(), shape = new GroundShape(island.habitatAt), nest = new Nest(at, design, seed, HOME_FACES);
  nest.base = island.baseHeight(at);
  const heightAt = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz) + nest.mound(wx, wz);
  return { nest, heightAt, surface: new CombinedSurface({ heightAt: (p) => heightAt(p.wx, p.wz), nest }, null) };
}

/** The shortest way through the tunnels between two places, as points along their middles. */
export function wayThrough(plan: NestPlan, from: Vec3, to: Vec3): Vec3[] {
  const spots: Vec3[] = [from, to], links: number[][] = [[], []];
  const join = (a: number, b: number): void => {
    links[a].push(b);
    links[b].push(a);
  };
  for (const { points } of plan.tunnels) {
    const first = spots.length;
    points.forEach((p, i) => {
      spots.push(p);
      links.push([]);
      if (i > 0) join(first + i - 1, first + i);
    });
  }
  for (const r of plan.rooms) {
    const inside = spots.map((p, i) => [p, i] as const).filter(([p]) => Math.hypot(p.x - r.at.x, p.z - r.at.z) < r.wide * 0.8 && Math.abs(p.y - r.at.y) < r.high);
    for (const [, i] of inside) for (const [, j] of inside) if (i < j) join(i, j);
  }
  const far = (a: number, b: number): number => Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y, spots[a].z - spots[b].z);
  for (let a = 0; a < spots.length; a += 1) for (let b = a + 1; b < spots.length; b += 1) if (far(a, b) < 2.6 && !links[a].includes(b)) join(a, b);
  const cost = spots.map(() => Infinity), before = spots.map(() => -1), done = new Set<number>();
  cost[0] = 0;
  for (;;) {
    let next = -1;
    cost.forEach((c, i) => { if (!done.has(i) && c < Infinity && (next < 0 || c < cost[next])) next = i; });
    if (next < 0) return [];
    if (next === 1) break;
    done.add(next);
    for (const l of links[next]) {
      const c = cost[next] + far(next, l);
      if (c < cost[l]) {
        cost[l] = c;
        before[l] = next;
      }
    }
  }
  const way: Vec3[] = [];
  for (let i = 1; i >= 0; i = before[i]) way.unshift(spots[i]);
  return way;
}

export const lengthOf = (way: readonly Vec3[]): number => way.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p.x - way[i - 1].x, p.y - way[i - 1].y, p.z - way[i - 1].z)), 0);
