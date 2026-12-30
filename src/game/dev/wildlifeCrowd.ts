/**
 * WHO IS IN THE WILDLIFE TEST: as many animals round her as the creature sheet asks for on the kind of land she stands on, and of each as large a share as the sheet has. Most of its 64 kinds aren't in the game yet. For each of them
 * stands the one the game has that costs a phone about as much: with as much to think about, as many legs, and to be seen from as far off.
 *
 * THE SHEET'S NUMBERS are animals to a hectare of that land, as the workbook has them (`wildlife/kinds.ts`): all of its kinds, whether the game has them yet or not. What it makes of a region isn't in it, nor what we have made of it.
 *
 * Pure.
 */
import type { HabitatKind } from '../../engine/world/habitat';
import { KINDS, MORE } from '../wildlife/kinds';

/** What the game has to show for all of them. The first four think and move by the engine, the other two by minds of their own (`hunters/`). */
export type StandIn = 'worker' | 'aphid' | 'housefly' | 'earthworm' | 'jumping-spider' | 'stag-beetle';

export interface Sort {
  readonly body: StandIn;
  /** How it is called when there is one of it, and when there are more. */
  readonly called: readonly [one: string, many: string];
  /** Whom it stands for, and how many of the sheet's kinds that are. */
  readonly stands: string;
  readonly kinds: number;
  readonly perHectare: Readonly<Record<HabitatKind, number>>;
}

const LANDS: readonly HabitatKind[] = ['beach', 'grassland', 'shrubland', 'forest', 'wetland', 'rocky', 'ridge', 'sea'];
/** Every kind in the workbook is of one of these groups. */
const sortOf = (body: StandIn, one: string, many: string, stands: string, groups: readonly string[]): Sort => {
  // A kind of our own, which the workbook hasn't got, isn't in its sheet.
  const all = KINDS.filter((k) => !k.isAlias && !MORE.some(({ id }) => id === k.id) && groups.includes(k.group));
  return { body, called: [one, many], stands, kinds: all.length, perHectare: Object.fromEntries(LANDS.map((land) => [land, all.reduce((sum, k) => sum + k.perHectare[land], 0)])) as Record<HabitatKind, number> };
};

export const SORTS: readonly Sort[] = Object.freeze([
  sortOf('worker', 'ant', 'ants', 'ants and termites', ['ant', 'termite']),
  sortOf('aphid', 'aphid', 'aphids', 'aphids', ['aphid']),
  sortOf('housefly', 'fly', 'flies', 'flies, bees, wasps, butterflies, dragonflies', ['fly', 'bee', 'wasp', 'butterfly', 'dragonfly']),
  sortOf('earthworm', 'worm', 'worms', 'worms, centipedes, millipedes', ['worm', 'centipede', 'millipede']),
  sortOf('jumping-spider', 'spider', 'spiders', 'spiders, mantises, scorpions, crickets', ['spider', 'mantis', 'scorpion', 'hopper']),
  sortOf('stag-beetle', 'beetle', 'beetles', 'beetles, ladybirds, roaches, snails', ['beetle', 'ladybug', 'roach', 'snail']),
]);

/** cm: they are all this near to her. No farther off than that the engine and the minds let anybody live. */
export const ROUND_HER = 500;
/** Square centimetres in a hectare. */
const HECTARE = 1e8;

/** How many animals the sheet has for as much of that land as lies that near to her. */
export const asksFor = (land: HabitatKind, radius = ROUND_HER): number => Math.round((SORTS.reduce((all, { perHectare }) => all + perHectare[land], 0) * Math.PI * radius * radius) / HECTARE);

/** So many of them, one after another. However many are taken from the beginning, there are as many of each sort among them as the sheet has: the next is always whoever is farthest behind. */
export function crowdOf(land: HabitatKind, many: number): readonly StandIn[] {
  const all = SORTS.reduce((sum, { perHectare }) => sum + perHectare[land], 0), has = SORTS.map(() => 0), out: StandIn[] = [];
  if (all === 0) return out;
  for (let n = 1; n <= many; n += 1) {
    let next = 0, most = -Infinity;
    SORTS.forEach(({ perHectare }, i) => {
      const behind = (perHectare[land] / all) * n - has[i];
      if (behind <= most) return;
      most = behind;
      next = i;
    });
    has[next] += 1;
    out.push(SORTS[next].body);
  }
  return out;
}
