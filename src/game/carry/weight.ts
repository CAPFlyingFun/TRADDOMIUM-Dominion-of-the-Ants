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
 * HER INVENTORY (`bag/`) has a limit of its own, and she can have both full. What is in it slows her as well, less than what is in her jaws (`packed`), and both together
 * make running cost more breath. What a load does to an animal that is hers: `bag/laden.ts`.
 *
 * Pure.
 */
import { ANT_KINDS, kindOf, type Ant } from '../ants/kinds';
import { statOf } from '../life/stats';
import { CARRY, type WorldSettings } from '../settings';

/** The heaviest she can lift in her jaws, mg. Strength goes by how thick a muscle is, so a bigger world ant's by the square of her size. */
export const mostFor = (ant: Ant, settings: WorldSettings): number => CARRY.most * settings.antSize ** 2 * settings.carryTimes * statOf(ant, 'carry');
/** And the most she can have in her inventory (`bag/`), mg. A stat of its own. */
export const packFor = (ant: Ant, settings: WorldSettings): number => CARRY.most * settings.antSize ** 2 * settings.packTimes * statOf(ant, 'pack');
/** What is in it, mg. */
const bagOf = (ant: Ant): number => (typeof ant === 'string' ? 0 : ant.bag ?? 0);
const share = (mg: number, most: number): number => (mg <= 0 ? 0 : most > 0 ? Math.min(1, mg / most) : 1);

/** The share of her speed she has left with it, on foot and on her wings. */
export const speedWith = (mg: number, ant: Ant, settings: WorldSettings): number => speedOf(mg, [ant], settings);

/** The same for as many as have hold of it. Each bears as large a part of it as she has of their strength, and is slowed by that as she would be alone. */
export function speedOf(mg: number, ants: readonly Ant[], settings: WorldSettings): number {
  let most = 0, felt = 0, bags = 0;
  for (const ant of ants) {
    const own = mostFor(ant, settings), { hauls } = ANT_KINDS[kindOf(ant)];
    most += own;
    felt += own * hauls;
    bags += own * hauls * share(bagOf(ant), packFor(ant, settings));
  }
  return most > 0 ? (1 - ((1 - CARRY.slowest) * share(mg, most) * felt) / most) * (1 - ((1 - CARRY.packed) * bags) / most) : 1;
}

/** Of all she could have on her, in her jaws and in her inventory, so much she has, 0..1: running costs her more breath by that (`ants/stamina.ts`). */
export const burdenOf = (mg: number, ant: Ant, settings: WorldSettings): number => share(mg + bagOf(ant), mostFor(ant, settings) + packFor(ant, settings));

/** So many ants like her have to have hold of it, who can lift `most`: 1, and she can by herself. */
export const antsFor = (mg: number, most: number): number => (most > 0 ? Math.max(1, Math.ceil(mg / most)) : Infinity);

export const strengthOf = (ants: readonly Ant[], settings: WorldSettings): number => ants.reduce((sum, ant) => sum + mostFor(ant, settings), 0);

/** What it takes to lift something: how many have hold of it, and how many there have to be. */
export interface Hands {
  readonly has: number;
  readonly needs: number;
}

/**
 * How many ants something so heavy takes. `have`: what each of those can lift who have hold of it already, mg. `next`: the same of those who would come, the first one first. `own`: and of anybody who comes after them.
 */
export function handsFor(mg: number, have: readonly number[], next: readonly number[], own: number): Hands {
  let left = mg - have.reduce((sum, one) => sum + one, 0);
  if (left <= 0) {
    // Enough already: as many of them as it takes, the strongest first.
    let needs = 0, sum = 0;
    for (const one of [...have].sort((a, b) => b - a)) {
      if (sum >= mg) break;
      sum += one;
      needs += 1;
    }
    return { has: have.length, needs: Math.max(1, needs) };
  }
  let more = 0;
  for (const one of next) {
    if (left <= 0) break;
    left -= one;
    more += 1;
  }
  return { has: have.length, needs: have.length + more + (left > 0 ? Math.ceil(left / Math.max(1e-6, own)) : 0) };
}

/** What she has hold of or could, for her orders (`orders/Signals.ts`). */
export interface Lifting extends Hands {
  readonly name: string;
  readonly mg: number;
  /** She has hold of it herself. */
  readonly held: boolean;
  /** It belongs in the store of a nest, and isn't in one. */
  readonly food: boolean;
  /** It is off the ground. */
  readonly up: boolean;
}

/** That in words, for the wheel: `2 of 3 ants`. */
export const handsWords = ({ has, needs }: Hands): string => (has >= needs ? some(has) : has === 0 ? `takes ${some(needs)}` : `${has} of ${needs} ants`);
/** And what is lacking, in a line. */
export const lackWords = ({ has, needs }: Hands): string => (has <= 1 ? `Too heavy alone: it takes ${needs} ants` : `${has} of ${needs} ants have it`);
const some = (n: number): string => `${n} ant${n === 1 ? '' : 's'}`;
