/** ONE BAR for everything that tires her. The times are in `feel.ts`. A young ant's is shorter. Pure. */
import { shareAt } from '../life/growth';
import type { AntBody } from './body';
import { CLIMB_COST, FLY_SECONDS, REST_REFILL_SECONDS, SPRINT_SECONDS, WALK_REFILL_SECONDS } from './feel';
import { ANT_KINDS } from './kinds';

export type Effort = 'sprint' | 'fly' | 'climb' | 'walk' | 'rest' | 'none';

const stayingOf = ({ kind, growth }: AntBody): number => ANT_KINDS[kind].stamina * shareAt(growth, 'stamina');

/** Taken at once, for a single effort. */
export function spend(body: AntBody, share: number): void {
  body.stamina = Math.max(0, body.stamina - share / stayingOf(body));
  if (body.stamina === 0) body.spent = true;
}

export function tire(body: AntBody, effort: Effort, dt: number): void {
  const staying = stayingOf(body);
  const perSecond = effort === 'sprint' ? -1 / (SPRINT_SECONDS * staying)
    : effort === 'fly' ? -1 / (FLY_SECONDS * staying)
      : effort === 'climb' ? -CLIMB_COST / (FLY_SECONDS * staying)
        : effort === 'walk' ? 1 / WALK_REFILL_SECONDS
          : effort === 'rest' ? 1 / REST_REFILL_SECONDS
            : 0;
  const now = body.stamina + perSecond * dt;
  if (now <= 0) body.spent = true;
  if (now >= 1) body.spent = false;
  body.stamina = Math.min(1, Math.max(0, now));
}
