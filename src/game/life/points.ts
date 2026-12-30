/**
 * POINTS IN STATS, the same for everything alive: a player's ant, a wild animal, and one that somebody has won over one day (approved by Joshua and ChatGPT, 2026-12-28).
 *
 * WHERE THEY CAME FROM IS KEPT APART, for good (`PointPools`):
 *
 *   wild     dealt by chance when it came into the world, one for each level above 1
 *   bonus    dealt by chance when it was won over, for how well that went
 *   earned   one for each level gained since, put where its player wants them. A player's own ant has only these (`Life.points`)
 *
 * In a save one sort is never added to another. What they come to together is worked out where it is needed (`sumOf`), and only there.
 *
 * WHAT A POINT IS WORTH is a curve (`grownBy`), and there are two of them:
 *
 *   less     each is worth less than the one before, and none goes past `most`. A player's own (`data/growth.json`)
 *   line     each is worth as much as the first. Wild animals, and those who were won over
 *
 * GROWTH, BODY SIZE, WEIGHT AND LEVEL ARE FOUR THINGS. Points come from levels and from nothing else. How a player spends hers is `spending.ts`.
 *
 * Pure. The server runs this file.
 */

/** What points can go into. The names stand in saves and never change. `carry` is what she lifts in her jaws, `pack` what she bears in her inventory (`bag/`): neither is any of the other's. */
export const STAT_IDS = ['health', 'stamina', 'food', 'water', 'carry', 'bite', 'pack'] as const;
export type StatId = (typeof STAT_IDS)[number];

export const isStatId = (v: unknown): v is StatId => (STAT_IDS as readonly unknown[]).includes(v);

/** How many went into what. Left out: none. */
export type Points = Partial<Record<StatId, number>>;

export interface PointPools {
  readonly wild: Points;
  readonly bonus: Points;
  readonly earned: Points;
}

export const countOf = (points: Points): number => STAT_IDS.reduce((sum, id) => sum + (points[id] ?? 0), 0);

/** All of them together, stat by stat, for whoever works out what it can do. */
export function sumOf(...pools: readonly Points[]): Points {
  const out: Points = {};
  for (const pool of pools) for (const id of STAT_IDS) if ((pool[id] ?? 0) > 0) out[id] = (out[id] ?? 0) + (pool[id] as number);
  return out;
}

/** What so many points make of a stat, as a multiple of what it is without any. */
export type Curve =
  | { readonly kind: 'less'; readonly each: number; readonly most: number }
  | { readonly kind: 'line'; readonly each: number };

export function grownBy(points: number, curve: Curve): number {
  const n = Math.max(0, points);
  if (curve.kind === 'line') return 1 + curve.each * n;
  const room = curve.most - 1;
  return room <= 0 ? 1 : 1 + room * (1 - Math.exp((-curve.each * n) / room));
}

/** Out of a save or off the wire, never more than `most` in all, whatever it says. What stands first in `STAT_IDS` is kept first. */
export function readPoints(raw: unknown, most = Infinity): Points {
  const from = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>, out: Points = {};
  let left = most;
  for (const id of STAT_IDS) {
    const v = from[id], n = typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? Math.min(v, left) : 0;
    if (n <= 0) continue;
    out[id] = n;
    left -= n;
  }
  return out;
}
