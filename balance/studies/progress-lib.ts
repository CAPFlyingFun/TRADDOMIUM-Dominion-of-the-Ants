/**
 * WHAT ALL THE PROGRESS STUDIES SHARE: how points are spread, what levels make of a fighter, and the ways of making levels count for less between players.
 *
 * "EVEN" is points over all stats alike, the six of the game or the seven of the workbook, in fractions: whole points would make a stair of it, and it is the slope that is asked about.
 *
 * Pure.
 */
import type { Fighter, Rules } from '../sim/battle';
import { WORKBOOK, type AntCaste, type PointKey, type Rank, type SpeciesKey, type StageKey } from '../sim/master';
import { liveSheet, workbookSheet, type Points, type Sheet } from '../sim/sheet';
import { STAT_IDS } from '../../src/game/life/life';
import { trained } from '../../src/game/life/stats';

export const RED = 'ant.fire.red' as const;
export const BOOK_STATS = Object.keys(WORKBOOK.points) as readonly PointKey[];
export const LEVELS = [1, 10, 25, 50, 75, 100, 125, 150] as const;

export const round = (v: number, n = 2): number => Number(v.toFixed(n));
/** So many points, a share of them in each. */
export const spread = <K extends string>(points: number, shares: Readonly<Partial<Record<K, number>>>): Partial<Record<K, number>> =>
  Object.fromEntries(Object.entries(shares).map(([k, s]) => [k, points * (s as number)])) as Partial<Record<K, number>>;
/** Among those that were there when this was reckoned: how much she can collect came later, and does nothing in a fight. */
const EVEN = STAT_IDS.filter((id) => id !== 'pack');
export const evenly = (points: number): Points => spread(points, Object.fromEntries(EVEN.map((id) => [id, 1 / EVEN.length])));
export const evenlyBook = (points: number): Readonly<Partial<Record<PointKey, number>>> => spread(points, Object.fromEntries(BOOK_STATS.map((id) => [id, 1 / BOOK_STATS.length])));

/** What levels make of the three stats that count in a fight. */
export interface Raise { readonly health: number; readonly bite: number; readonly stamina: number }
export const NONE: Raise = Object.freeze({ health: 1, bite: 1, stamina: 1 });
export const liveRaise = (points: Points): Raise => ({ health: trained({ points }, 'health'), bite: trained({ points }, 'bite'), stamina: trained({ points }, 'stamina') });
/** The workbook's: so much for each point on a straight line, up to the cap. */
export function bookRaise(rank: Rank, points: Readonly<Partial<Record<PointKey, number>>>, earned: Readonly<Partial<Record<PointKey, number>>> = {}): Raise {
  const of = (what: PointKey): number => {
    const [each, most] = WORKBOOK.points[what][rank === 'recruited' ? 'wild' : rank], first = Math.min(most, 1 + (points[what] ?? 0) * each), [more, top] = WORKBOOK.points[what].recruited;
    return rank === 'recruited' ? first * Math.min(top, 1 + (earned[what] ?? 0) * more) : first;
  };
  return { health: of('health'), bite: of('attack'), stamina: of('stamina') };
}
/** Health times bite is how long she lasts times how fast she is done; its root is how many times as strong she is. */
export const strengthOf = ({ health, bite }: Raise): number => Math.sqrt(health * bite);

/** One of level 1, raised by these. That it comes to what the game's own points come to is looked at in `progress.ts`. */
export const raise = (sheet: Sheet, by: Raise, level = sheet.level): Sheet => ({ ...sheet, level, health: sheet.health * by.health, stamina: sheet.stamina * by.stamina, attacks: sheet.attacks.map((a) => ({ ...a, hit: a.hit * by.bite })) });

// ---- Levels that count for less between two players ------------------------------------

const each = (by: Raise, of: (m: number) => number): Raise => ({ health: of(by.health), bite: of(by.bite), stamina: of(by.stamina) });
export const FAIR = {
  'as they are': (by: Raise): Raise => by,
  'cap 1.35': (by: Raise): Raise => each(by, (m) => Math.min(1.35, m)),
  'cap 1.25': (by: Raise): Raise => each(by, (m) => Math.min(1.25, m)),
  'half counts': (by: Raise): Raise => each(by, (m) => 1 + (m - 1) / 2),
  'square root': (by: Raise): Raise => each(by, Math.sqrt),
} as const;
export type Fair = keyof typeof FAIR;

// ---- Fighters ----------------------------------------------------------------------

/** A player on the game's numbers, by what her levels make of her. */
export const livePlayer = (caste: AntCaste, by: Raise, level: number, stage: StageKey = 'adult'): Fighter => ({ sheet: raise(liveSheet({ species: RED, caste, stage }), by, level) });
export const bookPlayer = (caste: AntCaste, by: Raise, level: number, stage: StageKey = 'adult', species: SpeciesKey = RED): Fighter => ({ sheet: raise(workbookSheet({ species, caste, stage, level }), by, level) });
export const times = (n: number, f: Fighter): readonly Fighter[] => Array.from({ length: n }, () => f);

// ---- Players on either scale --------------------------------------------------------------

/** The workbook's players wake again. The game's have no torpor. */
export const WAKES: Partial<Rules> = { asleep: 'wakes', most: 600 };
export type Scale = 'live' | 'workbook';
export interface Kind { readonly scale: Scale; readonly caste: AntCaste }
export const KINDS: readonly Kind[] = [{ scale: 'live', caste: 'worker' }, { scale: 'live', caste: 'soldier' }, { scale: 'workbook', caste: 'worker' }];
export const evenOf = (scale: Scale, level: number): Raise => (scale === 'live' ? liveRaise(evenly(level - 1)) : bookRaise('player', evenlyBook(level - 1)));
/** All of them in what counts in a fight: so much of them in health, in bite and in stamina. */
export const fightOf = (scale: Scale, level: number, health: number, bite: number, stamina: number): Raise =>
  (scale === 'live' ? liveRaise(spread(level - 1, { health, bite, stamina })) : bookRaise('player', spread(level - 1, { health, attack: bite, stamina })));
export const player = ({ scale, caste }: Kind, by: Raise, level: number): Fighter => (scale === 'live' ? livePlayer(caste, by, level) : bookPlayer(caste, by, level));
export const rulesOf = (scale: Scale): Partial<Rules> => (scale === 'live' ? {} : WAKES);

/** A way of spending: so much of all her points in each. Null: even over everything. */
export interface Way { readonly health: number; readonly bite: number; readonly stamina: number }
export const byWay = (scale: Scale, level: number, way: Way | null): Raise => (way === null ? evenOf(scale, level) : fightOf(scale, level, way.health, way.bite, way.stamina));
/** The way of spending that wins most, as `progress-pvp.ts` finds it (`bestWays` says where these two come among the 28 tried): mixed on the game's curve, nearly all health on the workbook's straight line. */
export const GOOD: Readonly<Record<Scale, Way>> = { live: { health: 1 / 2, bite: 1 / 3, stamina: 1 / 6 }, workbook: { health: 5 / 6, bite: 1 / 6, stamina: 0 } };
export const goodOf = (scale: Scale, level: number): Raise => byWay(scale, level, GOOD[scale]);
