/**
 * WHERE THEY LIVE, AND WHO THAT IS. How many of either there are in a square of land and where each of them keeps to is `wildlife/`'s to say, as for every wild animal (`homes.ts`): by the land, the region, the ground and the world's
 * settings, and worked out from the world's seed, so that it is the same on every phone and nothing of it is written down.
 *
 * A LAIR HAS THE NAME OF A SEAT (`life/names.ts`), like a worm's: `i:jumping-spider:12.-7.3`. So who sits there, how strong that one is and how big, and what has happened to it since is `wild/`'s to say already. `seatsBy` joins the two, and is
 * what `Minds` asks.
 *
 * WHOEVER LIVES IN A WEB is where that hangs, and it may hang some metres off her home (`webs/Spinners.ts`). So she is asked for by the webs that are awake, never by how far off her home is.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../../engine/world/coords';
import { cellsWithin, type ObjectCellId } from '../../../engine/world/objects/cells';
import { insectName, insectParts } from '../../life/names';
import { beingOf } from '../../wild/being';
import type { LevelSettings } from '../../wild/contract';
import { statsOf } from '../../wild/numbers';
import { habitsFor } from '../../wildlife/habits';
import { homesIn, type Land } from '../../wildlife/homes';
import { kindFor } from '../../wildlife/kinds';
import type { Wildlife } from '../../wildlife/Wildlife';
import { HUNTER_KEYS, isHunter } from '../acts';
import type { HunterKey } from '../contract';
import type { HunterSeat, SeatNow } from './contract';

/** One place one of them lives at. */
export interface Lair {
  readonly name: string;
  readonly species: HunterKey;
  readonly at: WorldPoint;
}

/** Those of one kind in one square. */
export function lairsIn(cell: ObjectCellId, species: HunterKey, seed: number, wildlife: Pick<Wildlife, 'expected'>, land: Land): readonly Lair[] {
  const kind = kindFor(species);
  return homesIn(kind, cell, wildlife.expected(kind, cell), seed, land).map(({ n, at }) => ({ name: insectName(species, cell.cx, cell.cz, n), species, at }));
}

/** Who sits in a seat, and whether it is about: what `wild/Wilds.ts` knows. */
export interface Sitters {
  generationOf(name: string): number;
  isIn(name: string): boolean;
}

export interface SeatsOptions extends Land {
  readonly seed: number;
  readonly sitters: Sitters;
  /** The world's settings: the same object until one of them changes. */
  readonly settings: () => LevelSettings;
  readonly wildlife: Pick<Wildlife, 'expected'>;
  /** Where one of them is and what it is at while nobody looks (`wildlife/clock.ts`): it goes on from there. Left out, or null: nobody knows, and it begins at its own place. */
  readonly told?: (name: string) => SeatNow | null;
  /** The webs that are awake just now, by the seats of their spiders. Left out: whoever lives in one is looked for round her home, as all others are. */
  readonly webs?: () => Iterable<string>;
}

/** So many squares are remembered. */
const KEPT = 64;

/** Everybody who lives that near to a place and is about just now, as `Minds` wants it. Those of a square are worked out once, and anew when a setting has changed. */
export function seatsBy({ seed, sitters, settings, wildlife, told, webs, ...land }: SeatsOptions): (at: WorldPoint, within: number) => readonly HunterSeat[] {
  const squares = new Map<string, readonly Lair[]>(), onFoot = webs === undefined ? HUNTER_KEYS : HUNTER_KEYS.filter((species) => habitsFor(species)?.hunts !== 'web');
  let by: LevelSettings | null = null;
  return (at, within) => {
    const now = settings();
    if (by !== now) squares.clear();
    by = now;
    const out: HunterSeat[] = [];
    const lairsOf = (cell: ObjectCellId, kinds: readonly HunterKey[], what: string): readonly Lair[] => {
      const key = `${what} ${cell.cx},${cell.cz}`;
      let lairs = squares.get(key);
      if (lairs === undefined) {
        if (squares.size >= KEPT) squares.clear();
        squares.set(key, lairs = kinds.flatMap((species) => lairsIn(cell, species, seed, wildlife, land)));
      }
      return lairs;
    };
    const sits = ({ name, species, at: home }: Lair): void => {
      const who = sitters.isIn(name) ? beingOf(seed, name, sitters.generationOf(name), now) : null;
      if (who === null) return;
      const { health = 1, stamina = 1, bite = 1 } = statsOf(who);
      out.push({ name, species, size: who.size, at: home, stats: { health, stamina, bite }, now: told?.(name) ?? undefined });
    };
    for (const cell of cellsWithin(at, within)) for (const lair of lairsOf(cell, onFoot, '')) if (Math.hypot(lair.at.wx - at.wx, lair.at.wz - at.wz) <= within) sits(lair);
    for (const name of webs?.() ?? []) {
      const { species = '', cx = 0, cz = 0 } = insectParts(name) ?? {}, lair = isHunter(species) ? lairsOf({ cx, cz }, [species], species).find((l) => l.name === name) : undefined;
      if (lair !== undefined) sits(lair);
    }
    return out;
  };
}
