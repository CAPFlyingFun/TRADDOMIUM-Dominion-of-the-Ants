/**
 * ONE BAR for everything that tires her: 100 points for everybody, whatever she is and however young. What differs is how
 * fast a rush uses it up and how fast it comes back (`life/stats.ts`), and a young one is soon fresh again. `body.stamina` is
 * the share of it she has.
 *
 * Pure.
 */
import { numberOf, quicker, SECOND_WIND, STAMINA } from '../life/stats';
import type { AntBody } from './body';
import { CLIMB_COST, FLY_SECONDS } from './feel';

/** `ease`: nothing that costs her. How quickly she gets her breath back then depends on whether she stands, lies or sleeps. */
export type Effort = 'sprint' | 'fly' | 'climb' | 'ease' | 'none';

/** Taken at once, for a single effort. */
export function spend(body: AntBody, share: number): void {
  body.stamina = Math.max(0, body.stamina - share);
  if (body.stamina === 0) body.spent = true;
}

/** What it does to her bar in a second, as a share of it. */
export function rateOf({ kind, growth, repose }: AntBody, effort: Effort): number {
  return effort === 'sprint' ? -numberOf(kind, 'rush', growth) / STAMINA
    : effort === 'fly' ? -1 / FLY_SECONDS
      : effort === 'climb' ? -CLIMB_COST / FLY_SECONDS
        : effort === 'ease' ? (numberOf(kind, 'recovers', growth) * quicker(repose, 'recovers')) / STAMINA
          : 0;
}

export function tire(body: AntBody, effort: Effort, dt: number): void {
  const now = body.stamina + rateOf(body, effort) * dt;
  if (now <= 0) body.spent = true;
  // With her second wind she can go again. Waiting for all of it would keep her on the ground for minutes.
  else if (now >= SECOND_WIND) body.spent = false;
  body.stamina = Math.min(1, Math.max(0, now));
}
