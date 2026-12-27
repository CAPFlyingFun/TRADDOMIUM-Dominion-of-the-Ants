/**
 * HOW FAST THOSE WHO AREN'T PLAYED GO: at the same five paces as she is (`ants/paces.ts`), and so by their kind, how grown they are and what they carry, and
 * their breath goes and comes back as hers does (Joshua, 2026-12-27: they shot about like little missiles).
 *
 *   Creep    looks about, and the last bit to a place
 *   Forage   a day in the colony: looking for food, bringing it home, tending, patrolling
 *   Scout    something is up: to have a look at it, or to catch up with somebody who is a little ahead
 *   March    help is needed, and it isn't far any more
 *   Rush     help is needed far off, somebody gets away, or she whom they guard is far ahead
 *
 * Who hurries slows down again as she comes near, and nobody is at once as fast as she wants to be. Out of breath she takes it easy until she has got a good part
 * of it back, and doesn't run herself dry again and again.
 *
 * Numbers in `data/colony.json`. Pure.
 */
import colony from '../data/colony.json';
import { isPaceId, levelOf } from '../ants/paces';

const { paces } = colony;
const named = (name: string): number => {
  if (!isPaceId(name)) throw new Error(`No pace is called ${name}`);
  return levelOf(name);
};

/** What a day in the colony goes at, what has a look at something, what helps, and what runs. */
export const DAILY = named(paces.daily), ALERT = named(paces.alert), URGENT = named(paces.urgent), FASTEST = named(paces.fastest);
/** How far off, cm, whoever hurries runs, and how near she begins to walk. */
export const HASTE = Object.freeze({ runs: paces.runsFrom, walks: paces.walksIn });

/** The pace of one who hurries to something so far off, cm. */
export function hastes(far: number, winded: boolean): number {
  if (far < HASTE.walks) return ALERT;
  return far > HASTE.runs && !winded ? FASTEST : winded ? ALERT : URGENT;
}

/** Each a little slower or faster than the next, or they would go like clockwork. */
export const dailyOf = (n: number): number => DAILY * (0.9 + 0.2 * ((n * 0.37) % 1));

/** How her pace comes to what she wants, in paces a second. Whoever stands begins with a slow step. */
export function eased(now: number, wants: number, stands: boolean, dt: number): number {
  const from = stands ? Math.min(now, 1) : now;
  return wants > from ? Math.min(wants, from + paces.quickens * dt) : Math.max(wants, from - paces.slows * dt);
}

/** Has she to take it easy? She had to, `was`, until this much of her breath is back. */
export const isWinded = (stamina: number, was: boolean): boolean => stamina < (was ? paces.rested : paces.tired);
