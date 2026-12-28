/**
 * WHAT EACH ANT CAN CARRY, and what it costs her. From Thronemound's strength
 * table: a crumb is nothing to her, and at the most she can lift she goes at half
 * her speed. What is heavier stays where it is, until there are enough of them. A
 * young ant lifts less, and some species and whoever has put points into it more
 * (`life/stats.ts`).
 *
 * WHO LIFTS MOST ISN'T WHO HAULS BEST. A Soldier has hold of things a Worker can't
 * budge. But a load is only half as heavy to a Worker's legs (`hauls` in
 * `data/ants.json`), so whatever she can lift she brings home sooner (Joshua and
 * ChatGPT, 2026-12-28; played out in `balance/studies/work.ts`).
 *
 * Pure.
 */
import { ANT_KINDS, kindOf, type Ant } from '../ants/kinds';
import { statOf } from '../life/stats';
import { CARRY, type WorldSettings } from '../settings';

/** The heaviest she can lift, mg. Strength goes by how thick a muscle is, so a bigger world ant's by the square of her size. */
export const mostFor = (ant: Ant, settings: WorldSettings): number => CARRY.most * settings.antSize ** 2 * statOf(ant, 'carry');

/** The share of her speed she has left with it, on foot and on her wings. */
export const speedWith = (mg: number, ant: Ant, settings: WorldSettings): number => speedOf(mg, [ant], settings);

/** The same for as many as have hold of it. Each bears as large a part of it as she has of their strength, and is slowed by that as she would be alone. */
export function speedOf(mg: number, ants: readonly Ant[], settings: WorldSettings): number {
  let most = 0, felt = 0;
  for (const ant of ants) {
    const own = mostFor(ant, settings);
    most += own;
    felt += own * ANT_KINDS[kindOf(ant)].hauls;
  }
  return most > 0 ? 1 - ((1 - CARRY.slowest) * Math.min(1, Math.max(0, mg / most)) * felt) / most : 1;
}

export const strengthOf = (ants: readonly Ant[], settings: WorldSettings): number => ants.reduce((sum, ant) => sum + mostFor(ant, settings), 0);
