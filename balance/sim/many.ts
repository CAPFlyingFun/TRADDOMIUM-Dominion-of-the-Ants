/** THE SAME BATTLE MANY TIMES, each with chance of its own, and what it comes to. Pure. */
import { battle, type Fighter, type Result, type Rules, type SideResult } from './battle';
import { rngOf, seedOf } from './rng';

export interface SideSum {
  /** % of battles, and how far off that may be, 95 times of 100 (Wilson). */
  readonly wins: number;
  readonly from: number;
  readonly to: number;
  /** Means over ALL battles, won or lost, shares 0..1, and of those it won. */
  readonly health: number;
  readonly healthWon: number;
  readonly stamina: number;
  readonly dealt: number;
  readonly byEffects: number;
  readonly attacks: number;
  readonly hits: number;
  /** Means per battle: how many of the side died, were lying senseless or had got away as it ended. */
  readonly dead: number;
  readonly asleep: number;
  readonly fled: number;
  /** % of battles in which somebody of the side was knocked out, after how many seconds, and with how much health left. */
  readonly knockedOut: number;
  readonly asleepAfter: number | null;
  readonly healthAsleep: number | null;
  readonly secondsAsleep: number;
  readonly timesAsleep: number;
  readonly diedAsleep: number;
  readonly torporMost: number;
  readonly hurt: number;
  readonly crippled: number;
}
export interface Sum {
  readonly battles: number;
  /** % won by nobody. */
  readonly draws: number;
  /** % that ended so. */
  readonly by: Readonly<Record<Result['by'], number>>;
  readonly seconds: { readonly mean: number; readonly median: number; readonly p10: number; readonly p90: number };
  readonly sides: readonly [SideSum, SideSum];
}

export const BATTLES = 1000;
const round = (v: number, n = 3): number => Number(v.toFixed(n));

export function wilson(wins: number, n: number): readonly [number, number] {
  const z = 1.96, p = wins / n, mid = (p + (z * z) / (2 * n)) / (1 + (z * z) / n), off = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  return [Math.max(0, mid - off), Math.min(1, mid + off)];
}

/** `name`: what the battle is called. Its chance follows from that, so one more matchup never changes another's result. */
export function many(name: string, a: readonly Fighter[], b: readonly Fighter[], rules: Partial<Rules> = {}, battles = BATTLES): Sum {
  const from = seedOf(name), results: Result[] = [];
  for (let i = 0; i < battles; i++) results.push(battle(a, b, rngOf(from + Math.imul(i, 2654435761)), rules));
  const n = battles, times = results.map((r) => r.seconds).sort((x, y) => x - y), mean = (of: (r: Result) => number, all: readonly Result[] = results): number => (all.length === 0 ? 0 : all.reduce((sum, r) => sum + of(r), 0) / all.length);
  const side = (i: 0 | 1): SideSum => {
    const won = results.filter((r) => r.won === i), slept = results.filter((r) => r.sides[i].firstAsleep !== null), [lo, hi] = wilson(won.length, n), of = (k: keyof SideResult): number => mean((r) => r.sides[i][k] as number);
    return {
      wins: round((100 * won.length) / n, 1), from: round(100 * lo, 1), to: round(100 * hi, 1), health: round(of('health')), healthWon: round(mean((r) => r.sides[i].health, won)), stamina: round(of('stamina')), dealt: round(of('dealt'), 1), byEffects: round(of('byEffects'), 1),
      attacks: round(of('attacks'), 1), hits: round(of('hits'), 1), dead: round(of('dead'), 2), asleep: round(of('asleep'), 2), fled: round(of('fled'), 2), knockedOut: round((100 * slept.length) / n, 1),
      asleepAfter: slept.length === 0 ? null : round(mean((r) => r.sides[i].firstAsleep as number, slept), 1), healthAsleep: slept.length === 0 ? null : round(mean((r) => r.sides[i].healthAsleep as number, slept)),
      secondsAsleep: round(of('secondsAsleep'), 1), timesAsleep: round(of('timesAsleep'), 2), diedAsleep: round(of('diedAsleep'), 3), torporMost: round(of('torporMost')), hurt: round(of('hurt'), 2), crippled: round(of('crippled'), 2),
    };
  };
  const by = (what: Result['by']): number => round((100 * results.filter((r) => r.by === what).length) / n, 1);
  return {
    battles: n, draws: round((100 * results.filter((r) => r.won === null).length) / n, 1), by: { death: by('death'), knockout: by('knockout'), flight: by('flight'), time: by('time'), both: by('both') },
    seconds: { mean: round(mean((r) => r.seconds), 1), median: round(times[Math.floor(n / 2)], 1), p10: round(times[Math.floor(n * 0.1)], 1), p90: round(times[Math.floor(n * 0.9)], 1) }, sides: [side(0), side(1)],
  };
}
