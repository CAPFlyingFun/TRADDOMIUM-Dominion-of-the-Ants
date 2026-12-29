/**
 * WHAT OF A WEB ISN'T AS IT WAS BUILT. How a web is built follows from its place and its seed, on every phone the same (`plan.ts`). All that has to be remembered is which of its threads are torn, and that is written down only for webs that aren't
 * whole: by the host, in the save, and told to the phones, as with the wild animals (`wild/Wilds.ts`).
 *
 *   MENDED BY TIME   its spider mends it one thread after another, mostly by night. Nobody has to run anything for that: which are whole again at any moment follows from when they tore (`mendedBy`), for a web nobody looks at as well as for the
 *                    one she is seen at work on. In which order she does it is settled when they tear (`inOrder`), so that whoever only keeps the book needs no web for it, for a server knows no stones to hang one on
 *   NOBODY'S         while nobody lives there none is mended, and it falls to pieces over some days (`fallen`). Whoever comes after her builds it anew: by the time she is there it is whole
 *
 * WHOEVER WALKS IN IT says what has torn (`ask: 'web'`), all of it that is torn by then and not only what is new, and the host puts the time to it. So far that is only in a world of one's own, like everything about wild animals.
 *
 * Pure. The server runs this file.
 */
import { stableHash } from '../../engine/world/random';
import data from '../data/webs.json';
import { insectParts } from '../life/names';
import type { WorldSettings } from '../settings';
import { plain } from '../told';
import { habitsNamed } from '../wildlife/habits';
import { FIRST_HOUR } from '../world/time';
import { sortOf, threadsIn, type Sort, type Web } from './contract';

export interface WebState {
  /** The seat of its spider: `i:black-widow:12.-7.3`. */
  readonly name: string;
  /** The threads that were torn at that moment, in the order in which she mends them. */
  readonly torn: readonly number[];
  /** ms of the world. */
  readonly at: number;
  /** Since when nobody has lived there, ms of the world. Left out: somebody does. */
  readonly left?: number;
}

/** How far she is with it. */
export interface Mending {
  /** What is still torn, in the order in which she mends it. */
  readonly torn: readonly number[];
  /** The thread she is at, and until when that takes her, ms of the world. Null, and never: it is whole, or nobody lives there. */
  readonly next: number | null;
  readonly until: number;
}

interface Numbers {
  readonly night: number;
  readonly day: number;
  readonly dark: readonly [number, number];
  readonly order: readonly Sort[];
  readonly whole: number;
  readonly falls: number;
}
export const MENDS = plain(data.mends) as Numbers;
/** No more torn threads than so many are remembered of one web, of the 800 to 3,000 it has: the ones she sees to first. And no more webs. That is 2,600 letters for one at the most. */
export const MOST_TORN = 500, MOST_WEBS = 150;

const MINUTE = 60_000, DAY = 24;
/** The questions of the web's own seed: which of one sort comes first, and which falls when. They stand for good. */
const ASK = { first: 0x5_a120, falls: 0x5_a121 };

/** Does whoever sits in that seat hunt with a web? */
export const spins = (name: string): boolean => habitsNamed(insectParts(name)?.species ?? '')?.hunts === 'web';

// ---- Mending -------------------------------------------------------------------------------------

/** The order in which she mends them: what carries it first, and among the like by lot. */
export function inOrder(web: Web, torn: Iterable<number>): number[] {
  const { order } = MENDS, all = [...new Set(torn)].filter((i) => Number.isInteger(i) && i >= 0 && i < threadsIn(web)).map((thread) => ({ thread, first: order.indexOf(sortOf(web, thread)) + stableHash(thread, web.seed, ASK.first) }));
  return all.sort((a, b) => a.first - b.first || a.thread - b.thread).slice(0, MOST_TORN).map(({ thread }) => thread);
}

/** How many threads she would have mended by that hour of a day, 0..24, in one that lasts so many minutes. */
function doneBy(hour: number, dayMinutes: number): number {
  const { night, day, dark: [from, until] } = MENDS, minutes = dayMinutes / DAY, dawn = Math.min(hour, until), noon = Math.max(0, Math.min(hour, from) - until), dusk = Math.max(0, hour - from);
  return ((dawn + dusk) / night + noon / day) * minutes;
}
/** And since the world began, reckoned from the midnight before. */
function workBy(worldMs: number, dayMinutes: number): number {
  const days = worldMs / (dayMinutes * MINUTE) + FIRST_HOUR / DAY, whole = Math.floor(days);
  return whole * doneBy(DAY, dayMinutes) + doneBy((days - whole) * DAY, dayMinutes);
}
/** When it comes to that, ms of the world. */
function whenDone(work: number, dayMinutes: number): number {
  const { night, day, dark: [from, until] } = MENDS, a = doneBy(DAY, dayMinutes), minutes = dayMinutes / DAY, whole = Math.floor(work / a);
  let left = work - whole * a, hour = 0;
  for (const [to, each] of [[until, night], [from, day], [DAY, night]] as const) {
    const all = ((to - hour) * minutes) / each;
    if (left <= all) {
      hour += (left * each) / minutes;
      break;
    }
    left -= all;
    hour = to;
  }
  return (whole + (hour - FIRST_HOUR) / DAY) * dayMinutes * MINUTE;
}

/** How it is with it by then. The more is torn, the quicker she is at each. */
export function mendedBy({ torn, at, left }: WebState, worldMs: number, { dayMinutes }: Pick<WorldSettings, 'dayMinutes'>): Mending {
  const from = workBy(at, dayMinutes), each = Math.min(1, MENDS.whole / (MENDS.night * Math.max(1, torn.length))), done = Math.max(0, Math.floor((workBy(Math.min(worldMs, left ?? Infinity), dayMinutes) - from) / each + 1e-9)), rest = torn.slice(done);
  return rest.length === 0 || left !== undefined ? { torn: rest, next: null, until: Infinity } : { torn: rest, next: rest[0], until: whenDone(from + (done + 1) * each, dayMinutes) };
}

/** The threads that have come down by themselves since nobody lives there. */
export function fallen(web: Web, left: number, worldMs: number, { dayMinutes }: Pick<WorldSettings, 'dayMinutes'>): number[] {
  const share = Math.max(0, worldMs - left) / (MENDS.falls * dayMinutes * MINUTE), out: number[] = [];
  for (let i = 0; i < threadsIn(web); i += 1) if (stableHash(i, web.seed, ASK.falls) < share) out.push(i);
  return out;
}

/** All that is torn of it at that moment. */
export function tornBy(web: Web, state: WebState | undefined, worldMs: number, settings: Pick<WorldSettings, 'dayMinutes'>): readonly number[] {
  if (state === undefined) return [];
  const { torn } = mendedBy(state, worldMs, settings);
  return state.left === undefined ? torn : [...new Set([...torn, ...fallen(web, state.left, worldMs, settings)])];
}

// ---- The book ------------------------------------------------------------------------------------

/** The host's, and each phone's copy of it. */
export class WebBook {
  /** Goes up whenever anything is written. */
  changes = 0;
  private readonly all = new Map<string, WebState>();

  of(name: string): WebState | undefined {
    return this.all.get(name);
  }

  /** Whoever walks there says that these are torn by now, in the order in which they will be mended. */
  tears(name: string, torn: readonly number[], worldMs: number): WebState {
    const left = this.all.get(name)?.left;
    return this.put({ name, torn: torn.slice(0, MOST_TORN), at: Math.round(worldMs), ...(left === undefined ? {} : { left }) });
  }

  /** Its spider is dead (`lives` false), or another has come. Null: nothing is any different for that. */
  sits(name: string, lives: boolean, worldMs: number, settings: Pick<WorldSettings, 'dayMinutes'>): WebState | null {
    const was = this.all.get(name), at = Math.round(worldMs);
    if (lives === (was?.left === undefined)) return null;
    return this.put(lives ? { name, torn: [], at } : { name, torn: was === undefined ? [] : mendedBy(was, worldMs, settings).torn, at, left: at });
  }

  put(state: WebState): WebState {
    const { all } = this;
    // The latest is the last. When there are too many the one nobody has touched for longest is whole again.
    all.delete(state.name);
    if (state.torn.length > 0 || state.left !== undefined) all.set(state.name, state);
    if (all.size > MOST_WEBS) all.delete(all.keys().next().value as string);
    this.changes += 1;
    return state;
  }

  /** All that aren't whole by now: for a save, and for a phone that comes in. Whatever is whole is forgotten. */
  list(worldMs: number, settings: Pick<WorldSettings, 'dayMinutes'>): WebState[] {
    for (const [name, state] of this.all) if (state.left === undefined && mendedBy(state, worldMs, settings).torn.length === 0) this.all.delete(name);
    return [...this.all.values()];
  }

  clear(): void {
    this.all.clear();
    this.changes += 1;
  }
}

const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** A list of threads out of a save or off the wire, each once, or null: it is none. */
export function readTorn(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const torn = [...new Set(raw.slice(0, MOST_TORN))];
  return torn.every((i): i is number => Number.isSafeInteger(i) && (i as number) >= 0 && (i as number) < 65_536) ? torn : null;
}

/** How it is with a web, out of a save or off the wire, or null: that is none. One of a spider only a newer version knows is kept as it is. */
export function readWebState(raw: unknown): WebState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, torn, at, left } = raw as Record<string, unknown>, threads = readTorn(torn);
  if (typeof name !== 'string' || insectParts(name) === null || threads === null || !isTime(at)) return null;
  return { name, torn: threads, at, ...(isTime(left) ? { left } : {}) };
}
