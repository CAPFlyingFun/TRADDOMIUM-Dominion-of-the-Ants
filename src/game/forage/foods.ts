/**
 * WHAT CAN BE EATEN AND DRUNK, how much of it there is, and where, as far as that follows from a name.
 *
 * A grown ant lives on sweet liquid (Joshua's biology reference, 17 to 19): nectar, sap, the honeydew of aphids, and what
 * nestmates bring home of it, which is what the nest's store holds. Solid prey a real ant takes home for the larvae and only
 * licks the juice of. Here she may eat of what she has brought down herself, or there would be nothing in it for her. Which plant offers what is the engine's to say (`world/ecology`), and the
 * numbers are in `data/foods.json`. Amounts are points, as in her own stomach (`life/stats.ts`). GAME TUNING, all of them.
 *
 * EVERY SOURCE HAS A NAME that is the same on every phone:
 *
 *   s:flower:12.-7.31    the plant in that place of the 16 m square's own grid (`objects/populate.ts`)
 *   s:dew:42518.-15240.0 a drop of dew, by its place in the grid they are thrown on (`dew.ts`)
 *   n:0                  the store of a nest (`nest/catalog.ts`)
 *   s:spring:1.0.0       the spring in the tutorial anthill
 *   s:pool:0.0.0         the pool of water in the store of a nest, by the nest's number
 *   i:earthworm:9.-4.1   an animal that was brought down (`fight/`): only once it has been, and for a while
 *
 * From it the host knows about where it is without knowing the land: enough to say whether she can be at it. As with a
 * pebble (`net/things.ts`), it takes a phone's word that something really grows there.
 *
 * Pure. The server runs this file.
 */
import foods from '../data/foods.json';
import { CELL_SPAN } from '../../engine/world/objects/cells';
import type { ObjectFamily } from '../../engine/world/objects/families';
import { SITES_PER_SIDE } from '../../engine/world/objects/populate';
import type { ResourceKind } from '../../engine/world/ecology/resources';
import type { CropKind } from '../life/crop';
import { insectParts, nestName, sortOf, sourceName, sourceParts } from '../life/names';
import { roomOf } from '../nest/plan';
import { siteOf, type NestSite } from '../nest/catalog';
import { planOf, SCHOOL_SITE } from '../nest/site';
import { isSchool } from '../school/contract';
import { dewAt } from './dew';

export type FoodId = keyof typeof foods.foods;

export interface Food {
  /** In a word, for the screen. */
  readonly name: string;
  readonly kind: 'water' | 'sugar' | 'oil' | 'protein';
  /** The bar it fills. */
  readonly fills: 'food' | 'water';
  /** What it is kept as in her crop: of what is solid, the juices and the oil (Joshua, 2026-12-26: whatever fills her fills her reserve too). */
  readonly keeps: CropKind;
  /** How much a full source holds, and how long it takes to come back from nothing. */
  readonly holds: number;
  readonly refillMinutes: number;
  /** It is only there once somebody has brought it down, doesn't come back, and spoils after so long. Left out: it is always there. */
  readonly lastsMinutes?: number;
  /** The sort of site the ecology makes of it, and the plants it is on. */
  readonly site: ResourceKind | null;
  readonly plants: readonly string[];
}

export const FOODS = foods.foods as Readonly<Record<FoodId, Food>>;
export const FOOD_IDS = Object.keys(FOODS) as readonly FoodId[];

/** The most she takes at once, as a share of what her stomach holds, and seconds from one mouthful to the next. */
export const BITE = foods.bite, BITE_SECONDS = foods.biteSeconds;
/** With less than this left, points, there is nothing to be had until some has come back. */
export const DREGS = 5;

/** Where water comes out of the wall in the tutorial anthill. */
export const SPRING = sourceName('spring', 1, 0);
/** The pool in the store of this nest: a little water seeps in, and most of it its ants carry home. */
export const poolOf = (nest: string): string => sourceName('pool', Number(nest.slice(2)), 0);
const nestOf = ({ x, z, i }: { readonly x: number; readonly z: number; readonly i: number }): NestSite | null => (z === 0 && i === 0 && x >= 0 && !isSchool(nestName(x)) ? siteOf(nestName(x)) : null);
/** What there is for those who learn never gets less, however many of them there are. */
export const isEndless = (name: string): boolean => name === SPRING || isSchool(name);

/** What a plant of this family offers, or null. */
export const foodOfPlant = (family: string): FoodId | null => FOOD_IDS.find((id) => FOODS[id].plants.includes(family)) ?? null;

/** What there is at a source of this name, or null when it can't be one. */
export function foodOf(name: string): FoodId | null {
  if (siteOf(name) !== null) return 'store';
  if (sortOf(name) === 'insect') return 'meat';
  const parts = sourceParts(name);
  if (parts === null) return null;
  if (parts.of === 'spring') return name === SPRING ? 'spring' : null;
  if (parts.of === 'pool') return nestOf(parts) === null ? null : 'pool';
  if (parts.of === 'dew') return dewAt(parts.x, parts.z) !== null && parts.i === 0 ? 'dew' : null;
  const side = SITES_PER_SIDE[parts.of as ObjectFamily] as number | undefined;
  return side !== undefined && parts.i < side * side ? foodOfPlant(parts.of) : null;
}

/** About where that is: a middle, and how far round it, cm. `design`: the home nest's. */
export function placeOf(name: string, design: number): { readonly wx: number; readonly wz: number; readonly within: number } | null {
  const food = foodOf(name), parts = sourceParts(name);
  if (food === null) return null;
  const animal = insectParts(name);
  // Where it fell only a phone knows, but it isn't far from where it hatched.
  if (animal !== null) return { wx: (animal.cx + 0.5) * CELL_SPAN, wz: (animal.cz + 0.5) * CELL_SPAN, within: CELL_SPAN };
  const site = food === 'pool' && parts !== null ? nestOf(parts) : siteOf(name);
  if (site !== null || parts === null) {
    if (site === null) return null;
    const { at, wide } = roomOf(planOf(site, design), 'food');
    return { wx: site.at.wx + at.x, wz: site.at.wz + at.z, within: wide };
  }
  if (food === 'spring') {
    const { at, wide } = roomOf(planOf(SCHOOL_SITE, design), 'spring');
    return { wx: SCHOOL_SITE.at.wx + at.x, wz: SCHOOL_SITE.at.wz + at.z, within: wide };
  }
  if (food === 'dew') {
    const { at, wide } = dewAt(parts.x, parts.z) as NonNullable<ReturnType<typeof dewAt>>;
    return { wx: at.wx, wz: at.wz, within: wide };
  }
  const side = SITES_PER_SIDE[parts.of as ObjectFamily], step = CELL_SPAN / side;
  return { wx: parts.x * CELL_SPAN + ((parts.i % side) + 0.5) * step, wz: parts.z * CELL_SPAN + (Math.floor(parts.i / side) + 0.5) * step, within: step * 0.71 };
}
