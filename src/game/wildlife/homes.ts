/**
 * WHERE EACH OF THEM LIVES, of all whom the game itself puts on the island: the jumping spider and the stag beetle so far, and every kind that is still to come. Aphids, earthworms and flies are placed by the engine
 * (`engine/creatures/population.ts`).
 *
 * A HOME IS THE MIDDLE OF SOMEBODY'S OWN PLACE, and has the number of a seat: the 3rd in this square of 16 m is `i:jumping-spider:12.-7.3` (`life/names.ts`), for good, in every save. It follows from the seed, the square and the number, and
 * from nothing else. SO MORE OF THEM ARE ONLY MORE SEATS BEHIND THE OTHERS, and fewer leave out the last: whoever sits in a seat is the same one at the same spot, whatever the region, the workbook or the world's settings make of how many
 * there are. The questions to the seed (`ASK`) and their salts stand for good, or everybody would live somewhere else.
 *
 * SOME LIVE TOGETHER (`together` in the workbook: the least, the usual, the most), and there are no more of them for it: where eight termites are met in one spot there are eight times fewer such spots. The first of a group has a spot of its
 * own and the others live beside it. Half of all groups are no bigger than the usual and half no smaller. With other sizes some would live beside somebody else, so of a kind that is in the game they are better left as they are.
 *
 * NOBODY LIVES in the water or where a wave gets to, where it is too steep for them, or on the mound of a nest, whose shape and mouth stay clear. Right beside it they do. Their number stays empty then, and the others keep theirs.
 *
 * ON GROUND THEY LIKE, as far as anybody can say what ground there is (`grounds.ts`). Whoever's spot isn't of that sort looks round it for a few metres, and stays where it is if there is none.
 *
 * Pure. The server runs this file, though nothing there asks it so far.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Habitat } from '../../engine/world/habitat';
import { CELL_SPAN, cellOrigin, type ObjectCellId } from '../../engine/world/objects/cells';
import { stableHash, stableSeed } from '../../engine/world/random';
import { nestAround } from '../nest/catalog';
import { wordOf } from './cast';
import { isChoosy } from './grounds';
import { MOUND, type Kind, type Span } from './kinds';

/** The land, as far as it matters to them. */
export interface Land {
  readonly habitatAt: (at: WorldPoint) => Habitat;
  readonly groundAt: (at: WorldPoint) => number;
  /** How well the ground there suits a kind, 0..1 (`Grounds`). Left out: nobody is choosy. */
  readonly suits?: (kind: Kind, at: WorldPoint) => number;
}

export interface Home {
  /** Which seat of its square. */
  readonly n: number;
  readonly at: WorldPoint;
  /** The first of those it lives together with. Its own number: it is that one, or lives by itself. */
  readonly beside: number;
}

/** The questions, a dozen for each seat, and the ones for a group and for all of a square. */
const ASK = Object.freeze({ many: 0, x: 1, z: 2, size: 3, odd: 4, besideX: 5, besideZ: 6, tryX: 7, tryZ: 8 });
/** The two that were there before there was anything to go by for the others. */
const SALTS: Readonly<Partial<Record<string, number>>> = { 'spider.jumping': 0x6_1d01, 'beetle.stag': 0x6_1d02 };
/** cm over the sea: lower than this a wave gets there. And with more of it open water than this, 0..1, it is a pond. */
const DRY = 40, POND = 0.4;
/** Those who live together lie so many of their own lengths to either side of the first of them, and so many cm at the least and at the most. */
const APART = 8, LEAST = 4, FARTHEST = 60;
/** Ground that is at least so much to its liking will do. For that it looks at so many more places, no farther off than so many cm either way. */
const GOOD = 0.5, TRIES = 8, LOOKS = 400;

/** A whole number for one that isn't: one more in so many out of a hundred, by this roll, 0..1. Of more it never makes fewer. */
export function wholeOf(expected: number, roll: number): number {
  const whole = Math.floor(expected);
  return whole + (roll < expected - whole ? 1 : 0);
}

/** How many are in a group when these two rolls fall. And how many that is on the whole. */
export function groupOf([least, usual, most]: Span, roll: number, odd: number): number {
  const size = roll < 0.5 ? least + (usual - least) * 2 * roll : usual + (most - usual) * (2 * roll - 1);
  return Math.floor(size + odd);
}
export const meanOf = ([least, usual, most]: Span): number => (least + 2 * usual + most) / 4;

/** Can one of this kind be there at all? Not in the water or where a wave gets to, not where it is too steep for it, and not on the mound of a nest. */
export function canLive(kind: Pick<Kind, 'steepest'>, at: WorldPoint, { habitatAt, groundAt }: Pick<Land, 'habitatAt' | 'groundAt'>): boolean {
  if (!(groundAt(at) > DRY) || nestAround(at.wx, at.wz, MOUND * 100) !== null) return false;
  const land = habitatAt(at);
  return land.kind !== 'sea' && land.lake <= POND && land.slopeDegrees <= kind.steepest;
}

/** All homes of a kind in a square, when so many of it are to live there (`Wildlife.expected`). */
export function homesIn(kind: Kind, cell: ObjectCellId, expected: number, seed: number, land: Land): readonly Home[] {
  const { cx, cz } = cell, { wx, wz } = cellOrigin(cell), own = stableSeed(cx, cz, seed ^ (SALTS[kind.id] ?? wordOf(kind.id))), out: Home[] = [];
  if (!(expected > 0)) return out;
  const within = (from: number, w: number): number => Math.min(from + CELL_SPAN - 1e-6, Math.max(from, w)), spot = (x: number, z: number): WorldPoint => world(within(wx, x), within(wz, z));
  const { suits } = land, isGood = (at: WorldPoint): boolean => suits === undefined || suits(kind, at) >= GOOD, looksAbout = suits !== undefined && isChoosy(kind);
  /** That spot, or the first about it whose ground is more to its liking. */
  const settled = (at: WorldPoint, n: number): WorldPoint => {
    if (!looksAbout || isGood(at) || !canLive(kind, at, land)) return at;
    for (let i = 0; i < TRIES; i += 1) {
      const there = spot(at.wx + (2 * stableHash(own, ASK.tryX, n * TRIES + i) - 1) * LOOKS, at.wz + (2 * stableHash(own, ASK.tryZ, n * TRIES + i) - 1) * LOOKS);
      if (isGood(there) && canLive(kind, there, land)) return there;
    }
    return at;
  };
  const groups = wholeOf(expected / meanOf(kind.together), stableHash(own, ASK.many, 0)), apart = Math.min(FARTHEST, Math.max(LEAST, (kind.lengthMm[1] / 10) * APART));
  let n = 0;
  for (let g = 0; g < groups; g += 1) {
    const first = n, middle = settled(spot(wx + stableHash(own, ASK.x, first) * CELL_SPAN, wz + stableHash(own, ASK.z, first) * CELL_SPAN), first);
    for (const last = first + groupOf(kind.together, stableHash(own, ASK.size, g), stableHash(own, ASK.odd, g)); n < last; n += 1) {
      const at = n === first ? middle : spot(middle.wx + (2 * stableHash(own, ASK.besideX, n) - 1) * apart, middle.wz + (2 * stableHash(own, ASK.besideZ, n) - 1) * apart);
      if (canLive(kind, at, land)) out.push({ n, at, beside: first });
    }
  }
  return out;
}
