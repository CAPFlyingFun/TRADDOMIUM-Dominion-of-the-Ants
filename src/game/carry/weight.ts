/**
 * WHAT EACH ANT CAN CARRY, and what it costs her. From Thronemound's strength
 * table: a crumb is nothing to her, and at the most she can lift she goes at half
 * her speed. What is heavier stays where it is, until there are enough of them. A
 * young ant lifts less, and some species and whoever has put points into it more
 * (`life/stats.ts`).
 *
 * Pure.
 */
import type { Ant } from '../ants/kinds';
import { statOf } from '../life/stats';
import { CARRY, type WorldSettings } from '../settings';

/** The heaviest she can lift, mg. Strength goes by how thick a muscle is, so a bigger world ant's by the square of her size. */
export const mostFor = (ant: Ant, settings: WorldSettings): number => CARRY.most * settings.antSize ** 2 * statOf(ant, 'carry');

/** The share of her speed she has left with it, on foot and on her wings. */
export const speedWith = (mg: number, ant: Ant, settings: WorldSettings): number => speedOf(mg, mostFor(ant, settings));

/** The same for as many as have hold of it: `most` is what they can lift between them. */
export const speedOf = (mg: number, most: number): number => 1 - (1 - CARRY.slowest) * Math.min(1, Math.max(0, mg / most));

export const strengthOf = (ants: readonly Ant[], settings: WorldSettings): number => ants.reduce((sum, ant) => sum + mostFor(ant, settings), 0);
