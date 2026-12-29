/**
 * WHICH KINDS ARE ABOUT IN A PART OF THE ISLAND, for the day there are more of them than a phone can have round somebody. As it is delivered nobody is left out (`cast.most` is 0 in `data/wildlife-ours.json`): whoever lives in a place by the
 * workbook is there, for Joshua wants to see its own numbers first (2026-12-28). With a number there the island lies in patches of some 160 m, and each has a cast of so many kinds: a meadow another than a wet wood, and this meadow another
 * than the next. How many of one there are is still up to land and region (`density.ts`); whoever isn't in the cast isn't there at all.
 *
 *   BY LOT, AND BY WEIGHT   every kind draws one number in every patch, for good, and that counts for the more the more of it would live there: by the root of how many, or the few that swarm would leave no room for anybody else.
 *                           Whoever can't live there has no place in it. With another number of places, or one kind more, the others keep their number and mostly their place
 *   NOBODY GOES HUNGRY      whoever lives on other animals comes only with one of those in the cast, and brings it along if there is room
 *
 * NOTHING COMES OR GOES BEFORE ANYBODY'S EYES. A cast is not hers, wherever she is: it belongs to the square of 16 m somebody lives in, for good. And a patch has no edge one could see: near it each square goes with this one or with the next
 * by lot, so that the two run into each other over some hundred metres.
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Habitat } from '../../engine/world/habitat';
import { CELL_SPAN, type ObjectCellId } from '../../engine/world/objects/cells';
import { stableHash, stableSeed } from '../../engine/world/random';
import { CAST, couldEat, needsPrey, type Kind } from './kinds';
import { blended, regionShares } from './shares';

export interface Patch {
  readonly px: number;
  readonly pz: number;
}

/** The questions to the seed. THEY STAND FOR GOOD: with others every place would have another cast. */
const SALT = 0x6_1d10, ASK = Object.freeze({ frayX: 0, frayZ: 1, kind: 2 });
/** Squares of 16 m to a side of a patch, and how many of them its edge frays by, either way. */
const SIDE = (CAST.patch * 100) / CELL_SPAN, FRAYS = (CAST.frays * 100) / CELL_SPAN;
/** The land of a patch is looked at in three rows of three places. */
const LOOKS = [1 / 6, 1 / 2, 5 / 6] as const;

/** Which patch goes with a square of 16 m. */
export function patchOf({ cx, cz }: ObjectCellId, seed: number): Patch {
  const own = stableSeed(cx, cz, seed ^ SALT), off = (ask: number): number => (2 * stableHash(own, ask, 0) - 1) * FRAYS;
  return { px: Math.floor((cx + 0.5 + off(ASK.frayX)) / SIDE), pz: Math.floor((cz + 0.5 + off(ASK.frayZ)) / SIDE) };
}

const at = ({ px, pz }: Patch, x: number, z: number): WorldPoint => world((px + x) * SIDE * CELL_SPAN, (pz + z) * SIDE * CELL_SPAN);
export const middleOf = (patch: Patch): WorldPoint => at(patch, 0.5, 0.5);

/** A number for a word, so that what a kind draws goes by its own name and not by where it stands in a list. */
export function wordOf(word: string): number {
  let h = 0x811c_9dc5;
  for (let i = 0; i < word.length; i += 1) h = Math.imul(h ^ word.charCodeAt(i), 0x0100_0193);
  return h | 0;
}

/** Who of these is in, when they stand in the order they drew: `most` at the most, and nobody who would find nothing to eat. */
export function chosen(inOrder: readonly Kind[], most: number): readonly Kind[] {
  const cast: Kind[] = [], isFed = (k: Kind): boolean => !needsPrey(k) || cast.some((o) => couldEat(k, o));
  for (const kind of inOrder) {
    if (cast.length >= most) break;
    if (cast.includes(kind)) continue;
    if (!isFed(kind)) {
      const prey = inOrder.find((o) => !cast.includes(o) && couldEat(kind, o) && isFed(o));
      if (prey === undefined || cast.length + 2 > most) continue;
      cast.push(prey);
    }
    cast.push(kind);
  }
  return cast;
}

/** The cast of a patch, out of these kinds: `most` of them at the most. 0, or no more kinds than that: all of them. */
export function castOf(patch: Patch, kinds: readonly Kind[], most: number, seed: number, habitatAt: (at: WorldPoint) => Habitat): readonly Kind[] {
  if (most <= 0 || kinds.length <= most) return kinds;
  const own = stableSeed(patch.px, patch.pz, seed ^ SALT), shares = regionShares(middleOf(patch)), lands = LOOKS.flatMap((x) => LOOKS.map((z) => habitatAt(at(patch, x, z)).kind)), drew = new Map<Kind, number>();
  for (const kind of kinds) {
    let dense = 0;
    for (const land of lands) dense += kind.perHectare[land];
    const weighs = Math.sqrt((dense / lands.length) * blended(shares, ({ id }) => kind.regions[id] ?? 1));
    if (weighs > 0) drew.set(kind, stableHash(own, ASK.kind, wordOf(kind.id)) / weighs);
  }
  return chosen([...drew.keys()].sort((a, b) => (drew.get(a) as number) - (drew.get(b) as number) || (a.id < b.id ? -1 : 1)), most);
}
