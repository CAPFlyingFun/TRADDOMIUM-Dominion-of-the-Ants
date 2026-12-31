/**
 * WHAT IS IN A BAG: hers, one of the animals' that are hers, or the store of a nest (Joshua, 2026-12-30: “add a collect button vs carry … a fictitious inventory of collecting items, but I would still keep the weights”).
 * A bag is no more than a list of things by their own names, each with what it weighs. A thing that is in one lies nowhere and is in nobody's jaws (`off` in `net/things.ts`).
 *
 *   A LIMIT OF ITS OWN   what it holds is a stat (`pack` in `life/stats.ts`), twice what she lifts to begin with, and has nothing to do with what is in her jaws (Joshua, 2026-12-30). Both slow and tire her together (`carry/weight.ts`)
 *   FOUR PLACES    are kept apart: her own stomach, her reserve stomach (`life/crop.ts`) for what is sweet and for water, her jaws, and this, for solid food and everything else
 *   NOT BULKY      what is much longer than she is goes in no bag, however little it weighs. It has to be carried. Not so food, nor a dead leaf: those are soft, and only their weight counts
 *
 * GAME TUNING: no ant has a bag.
 *
 * Pure. The server runs this file.
 */
import data from '../data/bag.json';
import { plain } from '../told';
import { bodyLength, type Living } from '../ants/kinds';
import { addressOf } from '../ground/thingName';
import { LOOK } from '../ground/things';
import { isPiece } from '../harvest/contract';
import { readPiece, type Piece } from '../harvest/piece';
import { trained } from '../life/stats';
import type { Points } from '../life/points';
import type { WorldSettings } from '../settings';

export interface Item {
  /** The thing's own name, as it had on the ground. */
  readonly name: string;
  readonly mg: number;
  /** What it is made of (`LOOK`), for its picture and its word. */
  readonly look: number;
  /** What it is, of a piece that was cut off an animal. */
  readonly piece?: Piece;
}

export interface BagNumbers {
  readonly most: number;
  readonly stored: number;
  readonly bulky: number;
  readonly reach: number;
  readonly near: number;
  readonly drops: number;
  readonly eats: number;
  readonly pack: number;
  readonly tires: number;
  /** What one of the mean size of each species lifts, mg. */
  readonly creatures: Readonly<Partial<Record<string, number>>>;
  readonly far: { readonly below: number; readonly again: number; readonly walk: number; readonly left: number; readonly round: number; readonly shows: number; readonly rests: number };
}
export const BAG = plain(data) as unknown as BagNumbers;

export const mgOf = (bag: readonly Item[] | undefined): number => (bag ?? []).reduce((sum, { mg }) => sum + mg, 0);

const FOOD: ReadonlySet<number> = new Set([LOOK.seed, LOOK.meat]), ROTS: ReadonlySet<number> = new Set([LOOK.leaf, LOOK.wood, LOOK.bark]);
/** Is that something to eat? */
export const isFood = (look: number): boolean => FOOD.has(look);
/** Does that rot on the ground: a dead leaf, a twig, a piece of bark? An ant has no use for it, but a beetle and an earthworm eat it (`litter` in `data/habits.json`). */
export const isRotting = (look: number): boolean => ROTS.has(look);

/** Why she can't put this in her bag, in words, or ''. `size`: from its middle to its farthest point, cm. `room`: how much more she can bear, mg. */
export function whyNotIn({ look, size, mg }: { readonly look: number; readonly size: number; readonly mg: number }, her: Living, room: number, has: number, settings: WorldSettings): string {
  if (look === LOOK.moss) return 'You can’t take that along';
  // Food is eaten small as it is put away, and a dead leaf folds up: of those only the weight counts. Nearly every leaf is longer than she is, and an earthworm wants ten of them.
  if (!isFood(look) && look !== LOOK.leaf && 2 * size > BAG.bulky * bodyLength(her, settings)) return 'Too bulky. Carry it';
  if (has >= BAG.most) return 'Your inventory is full';
  return mg > room + EDGE ? 'Too heavy for your inventory' : '';
}
/** mg: sums of many small weights are never quite even. */
export const EDGE = 1e-3;

interface Beast {
  readonly species: string;
  readonly size: number;
}
/** What one of its species and size lifts before any points, mg: by the square of its size, as with an ant (`mostFor`), for that is how thick its muscles are. */
const basisOf = ({ species, size }: Beast): number => (BAG.creatures[species] ?? 0) * size ** 2;
/**
 * How much one of the animals lifts, mg, with what its points in `carry` have made of it, each worth a little less than the one before as with an ant's. NONE OF THEM HOLDS ANYTHING IN ITS JAWS YET. What this does for them now: what is in its
 * inventory is held against it (`laden.ts`), so whoever lifts more is slowed less by the same load and tires later.
 */
export const liftsOf = (it: Beast, points: Points, { carryTimes }: Pick<WorldSettings, 'carryTimes'>): number => basisOf(it) * carryTimes * trained({ points }, 'carry');
/** And how much it has room for, mg: `pack` times what it lifts to begin with, and by its points in `pack`. A stat of its own: points in `carry` make no room. */
export const bearsOf = (it: Beast, points: Points, { packTimes }: Pick<WorldSettings, 'packTimes'>): number => basisOf(it) * BAG.pack * packTimes * trained({ points }, 'pack');

/** Those of these names, and the rest. */
export function parted(bag: readonly Item[], names: readonly string[]): { readonly out: Item[]; readonly stay: Item[] } {
  const wanted = new Set(names), out: Item[] = [], stay: Item[] = [];
  for (const item of bag) (wanted.has(item.name) ? out : stay).push(item);
  return { out, stay };
}

const isMg = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e5;
export const isLook = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= LOOK.meat;

/** Off the wire or out of a save: no name twice, and no more than there is room for. */
export function readBag(raw: unknown, most = BAG.most): Item[] {
  const out: Item[] = [], names = new Set<string>();
  for (const one of Array.isArray(raw) ? (raw as unknown[]) : []) {
    const { name, mg, look, piece } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>, cut = isPiece(name), what = cut ? readPiece(piece) : null;
    if (out.length >= most || typeof name !== 'string' || names.has(name) || !isMg(mg) || !isLook(look) || (cut ? what === null : addressOf(name) === null)) continue;
    names.add(name);
    out.push({ name, mg, look, ...(what === null ? {} : { piece: what }) });
  }
  return out;
}

/** What is in it, for the eye: things of one sort and about one weight on one heap, the heaviest heap first. */
export interface Heap {
  readonly look: number;
  /** Of meat: which animal it is of. */
  readonly of: string;
  readonly mg: number;
  readonly names: readonly string[];
}
export function heapsOf(bag: readonly Item[]): Heap[] {
  const heaps = new Map<string, { look: number; of: string; mg: number; names: string[] }>();
  for (const { name, look, mg, piece } of bag) {
    const of = piece?.of ?? '', key = `${look} ${of}`, heap = heaps.get(key) ?? { look, of, mg: 0, names: [] };
    heap.mg += mg;
    heap.names.push(name);
    heaps.set(key, heap);
  }
  return [...heaps.values()].sort((a, b) => b.mg - a.mg);
}
