/**
 * WHAT EACH ANT CAN CARRY, and what it costs her. From Thronemound's strength
 * table: a crumb is nothing to her, and at the most she can lift she goes at half
 * her speed. What is heavier stays where it is, until there are enough of them.
 *
 * Pure.
 */
import { ANT_KINDS, type AntKindId } from '../ants/kinds';
import { CARRY, type WorldSettings } from '../settings';

/** The heaviest she can lift, mg. Strength goes by how thick a muscle is, so a bigger world ant's by the square of her size. */
export const mostFor = (kind: AntKindId, settings: WorldSettings): number => CARRY.most * ANT_KINDS[kind].carry * settings.antSize ** 2;

/** The share of her speed she has left with it, on foot and on her wings. */
export const speedWith = (mg: number, kind: AntKindId, settings: WorldSettings): number => speedOf(mg, mostFor(kind, settings));

/** The same for as many as have hold of it: `most` is what they can lift between them. */
export const speedOf = (mg: number, most: number): number => 1 - (1 - CARRY.slowest) * Math.min(1, Math.max(0, mg / most));

export const strengthOf = (kinds: readonly AntKindId[], settings: WorldSettings): number => kinds.reduce((sum, kind) => sum + mostFor(kind, settings), 0);
