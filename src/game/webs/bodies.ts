/**
 * WHAT SOMEBODY IS TO A WEB: how hard she pulls, what she weighs, and whether she has wings that would carry her away (`snare.ts`).
 *
 * HOW HARD SHE PULLS is counted in grown Workers. For an ant what she can lift and how long she is count alike: so her caste, her stage, her species and her own points are all in it, and a Flyer, who lifts little but is long, isn't as weak in a
 * web as a hatchling. An animal is as strong as it is thick, by the square of how long it is, and a strong one by its level too, as its bite is. A fly and an aphid are weak for their size (`weak` in `data/webs.json`).
 *
 * WHAT SHE WEIGHS goes by how long she is, as with real ants: 1.6 mg for a grown Worker.
 *
 * Pure. The server runs this file.
 */
import { ANT_KINDS, bodyLength, canFly, type Living } from '../ants/kinds';
import { mostFor } from '../carry/weight';
import data from '../data/webs.json';
import { CARRY, type WorldSettings } from '../settings';
import { plain } from '../told';
import type { Vec3 } from '../vec';
import { insectParts } from '../life/names';
import type { Being } from '../wild/contract';
import type { Wilds } from '../wild/Wilds';
import { statsOf } from '../wild/numbers';
import { CREATURES } from '../wild/species';
import { kindFor } from '../wildlife/kinds';

export interface Body {
  /** A grown Worker with nothing of her own is 1. */
  readonly pulls: number;
  /** mg */
  readonly weighs: number;
  readonly wings: boolean;
  /** How far round her middle she reaches with her legs, cm: what is nearer than that she touches. */
  readonly round: number;
}

/** How somebody lies: where the middle of her is, x = wx, y = height, z = wz, which way her back and her head are, and how long she is, cm. */
export interface Lies {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly long: number;
}

/** mm, and mg for each mm³ of a cube as long as she is. And of how long she is so much is from her middle to where her feet are. */
const WORKER = ANT_KINDS.worker.lengthMm, DENSE = 0.018, LEGS = 0.55;
/** How long somebody is, cm, by how far round her she reaches. */
export const longOf = ({ round }: Pick<Body, 'round'>): number => round / LEGS;
const weighsOf = (mm: number): number => DENSE * mm * mm * mm;
/** What one of these animals weighs, mg. That is no combat weight. `size`: how many times as long as the mean of its kind. */
export const massOf = (species: string, size: number): number => (Object.hasOwn(CREATURES, species) ? weighsOf(kindFor(species as Being['species']).lengthMm[1] * size) : 0);

export function antBody(who: Living, settings: WorldSettings): Body {
  const mm = bodyLength(who, settings) * 10;
  return { pulls: Math.sqrt(mostFor(who, settings) / CARRY.most) * (mm / WORKER), weighs: weighsOf(mm), wings: canFly(who), round: (LEGS * mm) / 10 };
}

const WEAK = plain(data.snare.weak) as Readonly<Partial<Record<string, number>>>;
/** Of the animals only these are on their wings. */
const FLIES: ReadonlySet<string> = new Set(['housefly']);

/** What somebody has caught, by name or, for an ant of nobody's nest, by that word. Who it was, and so how big, follows from the seat. */
export function bodyOfPrey(what: string, wild: Pick<Wilds, 'who'>, settings: WorldSettings): Body {
  const who = insectParts(what) === null ? null : wild.who(what, settings);
  return who === null ? antBody({ kind: 'worker', growth: 1 }, settings) : animalBody(who);
}

/** `mm`: how long this very one is. Left out: as long as the usual one of its kind, times its size. */
export function animalBody(who: Pick<Being, 'species' | 'level' | 'size' | 'wild'>, mm = kindFor(who.species).lengthMm[1] * who.size): Body {
  const base = CREATURES[who.species].stats.bite?.base ?? 0, thick = mm / WORKER;
  return { pulls: thick * thick * (WEAK[who.species] ?? 1) * (base > 0 ? (statsOf(who).bite ?? base) / base : 1), weighs: weighsOf(mm), wings: FLIES.has(who.species), round: (LEGS * mm) / 10 };
}
