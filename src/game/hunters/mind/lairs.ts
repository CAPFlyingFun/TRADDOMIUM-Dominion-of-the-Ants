/**
 * WHERE THEY LIVE: how many of either on which kind of land (`lives` in `data/hunters.json`), and the middle of the place each of them keeps to. It is worked out from the world's seed and the square of land (16 m, as with every wild insect),
 * so it is the same on every phone, and nothing of it is written down.
 *
 * BY THE LAND AND THE REGION, after Joshua's and ChatGPT's workbook (v0.4): the spider mostly in grass, among shrubs and in the woods, the beetle in the woods and most of all up at Kōkeʻe, and nowhere on the dry coast in the
 * south and west. Its own numbers, for `times` is 1. That is how a region is: OF THOSE THAT HUNT there are half as many in an easy one and twice as many in a hard one, and levels are higher there (`wild/levels.ts`). A NEST KEEPS
 * NOBODY AWAY (Joshua, 2026-12-28): they live and hunt right up to its mound. What one is capable of is one thing, and whether it goes for somebody another (`aggression`).
 *
 * A LAIR HAS THE NAME OF A SEAT (`life/names.ts`), like a worm's: `i:jumping-spider:12.-7.3`. So who sits there, how strong that one is and how big, and what has happened to it since is `wild/`'s to say already. `seatsBy` joins the two, and is
 * what `Minds` asks.
 *
 * The questions to the seed (`ASK`) and their salts STAND FOR GOOD: with others everybody would live somewhere else.
 *
 * Pure. The server runs this file.
 */
import type { Habitat } from '../../../engine/world/habitat';
import { world, type WorldPoint } from '../../../engine/world/coords';
import { CELL_SPAN, cellCentre, cellOrigin, cellsWithin, type ObjectCellId } from '../../../engine/world/objects/cells';
import { stableHash, stableSeed } from '../../../engine/world/random';
import { insectName } from '../../life/names';
import { beingOf } from '../../wild/being';
import type { LevelSettings } from '../../wild/contract';
import { metresFromNest } from '../../wild/levels';
import { statsOf } from '../../wild/numbers';
import { regionAt } from '../../world/regions';
import { HUNTER_KEYS } from '../acts';
import type { HunterKey } from '../contract';
import type { HunterSeat } from './contract';
import { MINDS } from './numbers';

/** The land, as far as it matters to them. */
export interface Land {
  readonly habitatAt: (at: WorldPoint) => Habitat;
  readonly groundAt: (at: WorldPoint) => number;
}

/** One place one of them lives at. */
export interface Lair {
  readonly name: string;
  readonly species: HunterKey;
  readonly at: WorldPoint;
}

const SALT: Readonly<Record<HunterKey, number>> = { 'jumping-spider': 0x6_1d01, 'stag-beetle': 0x6_1d02 };
const ASK = Object.freeze({ many: 0, x: 1, z: 2 });
const HECTARES = (CELL_SPAN / 10_000) ** 2;
/** cm over the sea: lower than this a wave gets there. And with more of it open water than this, 0..1, it is a pond. */
const DRY = 40, POND = 0.4;

/** Those of one kind in one square. `many`: so many times as many as in the table. Who is there at 1 is there at 2 as well. */
export function lairsIn(cell: ObjectCellId, species: HunterKey, seed: number, { habitatAt, groundAt }: Land, many = 1): readonly Lair[] {
  const { perHectare, times, regions, byDifficulty, fromNest, steepest } = MINDS[species].lives, { cx, cz } = cell, { wx, wz } = cellOrigin(cell), own = stableSeed(cx, cz, seed ^ SALT[species]);
  // The land is looked at in the middle and in the four quarters, so that a square on a border is as much of either as it is.
  let dense = 0;
  for (const [x, z] of [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) dense += (perHectare[habitatAt(world(wx + x * CELL_SPAN, wz + z * CELL_SPAN)).kind] ?? 0) / 5;
  // A region is some kilometres wide and a square 16 m, so the whole square is of the one its middle is in.
  const { id, difficulty } = regionAt(cellCentre(cell)), here = times * (regions[id] ?? 1) * byDifficulty[difficulty - 1];
  const expected = dense * HECTARES * here * many, whole = Math.floor(expected), count = whole + (stableHash(own, ASK.many, 0) < expected - whole ? 1 : 0), out: Lair[] = [];
  for (let n = 0; n < count; n += 1) {
    const at = world(wx + stableHash(own, ASK.x, n) * CELL_SPAN, wz + stableHash(own, ASK.z, n) * CELL_SPAN), ground = groundAt(at), land = habitatAt(at);
    // One that would live there doesn't, and the others keep their numbers.
    if (!(ground > DRY) || land.kind === 'sea' || land.lake > POND || land.slopeDegrees > steepest || metresFromNest(at) < fromNest) continue;
    out.push({ name: insectName(species, cx, cz, n), species, at });
  }
  return out;
}

/** Who sits in a seat, and whether it is about: what `wild/Wilds.ts` knows. */
export interface Sitters {
  generationOf(name: string): number;
  isIn(name: string): boolean;
}

export interface SeatsOptions extends Land {
  readonly seed: number;
  readonly sitters: Sitters;
  readonly settings: () => LevelSettings;
  /** So many times as many of either as in the table. Left out: 1. */
  readonly many?: (species: HunterKey) => number;
}

/** So many squares are remembered. */
const KEPT = 64;

/** Everybody who lives that near to a place and is about just now, as `Minds` wants it. Those of a square are worked out once. */
export function seatsBy({ seed, sitters, settings, many = () => 1, ...land }: SeatsOptions): (at: WorldPoint, within: number) => readonly HunterSeat[] {
  const squares = new Map<string, readonly Lair[]>(), times = new Map<HunterKey, number>();
  return (at, within) => {
    if (HUNTER_KEYS.some((species) => times.get(species) !== many(species))) {
      squares.clear();
      for (const species of HUNTER_KEYS) times.set(species, many(species));
    }
    const out: HunterSeat[] = [];
    for (const cell of cellsWithin(at, within)) {
      const key = `${cell.cx},${cell.cz}`;
      let lairs = squares.get(key);
      if (lairs === undefined) {
        if (squares.size >= KEPT) squares.clear();
        squares.set(key, lairs = HUNTER_KEYS.flatMap((species) => lairsIn(cell, species, seed, land, many(species))));
      }
      for (const { name, species, at: home } of lairs) {
        if (Math.hypot(home.wx - at.wx, home.wz - at.wz) > within || !sitters.isIn(name)) continue;
        const who = beingOf(seed, name, sitters.generationOf(name), settings());
        if (who === null) continue;
        const { health = 1, stamina = 1, bite = 1 } = statsOf(who);
        out.push({ name, species, size: who.size, at: home, stats: { health, stamina, bite } });
      }
    }
    return out;
  };
}
