/**
 * HOW MUCH IS LEFT where somebody has eaten or drunk. A source nobody has touched is full and is never spoken of, as a
 * pebble in its own place isn't. What was taken comes back bit by bit, by the world's own clock, and once a source is full
 * again it is forgotten.
 *
 * What was brought down (`lastsMinutes`) is the other way about: there is none until somebody says so, none comes back, and
 * when it is eaten or spoiled it is forgotten. With it goes how what is left is spread along its body (`harvest/parts.ts`).
 *
 * And what there is in the tutorial anthill never gets less at all, so that nobody there can take it from the others.
 *
 * The host keeps the one that counts, so two who ask for the same thing are served one after the other and can never both
 * have it. A phone keeps a copy to know what there is to be had.
 *
 * Pure. The server runs this file.
 */
import { evenParts, readParts, takeParts } from '../harvest/parts';
import { DREGS, FOODS, foodOf, isEndless } from './foods';

export interface SourceState {
  readonly name: string;
  /** How much was left, points, and how old the world was then, ms. What spoils: when it was brought down. */
  readonly left: number;
  readonly at: number;
  /** Of an animal: where along it that is, `left` in all. Left out: it is spread evenly. */
  readonly parts?: readonly number[];
}

/** The most sources that are remembered. Then the fullest is taken to be full. */
export const MOST_SOURCES = 400;
/** How many are said at once to somebody who has just come in. */
export const SOURCES_AT_ONCE = 40;

const spoils = (name: string): boolean => FOODS[foodOf(name) ?? 'dew'].lastsMinutes !== undefined;
const holds = (name: string): number => FOODS[foodOf(name) ?? 'dew'].holds;

/** What there is by now. */
export function leftIn({ name, left, at }: SourceState, worldMs: number): number {
  const food = foodOf(name);
  if (food === null) return 0;
  const { holds: most, refillMinutes, lastsMinutes } = FOODS[food];
  if (lastsMinutes !== undefined) return worldMs - at > lastsMinutes * 60_000 ? 0 : Math.min(most, left);
  return Math.min(most, left + (most * Math.max(0, worldMs - at)) / (refillMinutes * 60_000));
}

export class Stock {
  private readonly touched = new Map<string, SourceState>();

  /** How much there is at a source now, points. */
  left(name: string, worldMs: number): number {
    const was = this.touched.get(name);
    return was === undefined ? (foodOf(name) === null || spoils(name) ? 0 : holds(name)) : leftIn(was, worldMs);
  }

  /** Is there anything to be had? */
  has(name: string, worldMs: number): boolean {
    return this.left(name, worldMs) >= DREGS;
  }

  /** How it was when it was last heard of, or undefined: it is full, or there is none. */
  known(name: string): SourceState | undefined {
    return this.touched.get(name);
  }

  /** So much of it is gone. `along`: where on an animal, 0 the head .. 1 the end. Returns how it is now, for telling everybody. */
  take(name: string, amount: number, worldMs: number, along = 1): SourceState {
    if (isEndless(name)) return this.now(name, worldMs);
    const had = this.left(name, worldMs), left = Math.max(0, had - Math.max(0, amount)), was = this.touched.get(name);
    const now = spoils(name) && was !== undefined ? { name, left, at: was.at, parts: readParts(takeParts(was.parts ?? evenParts(had), had - left, along), left) ?? evenParts(left) } : { name, left, at: Math.round(worldMs) };
    this.put(now);
    this.tidy(worldMs);
    return now;
  }

  /** So much more is there, but never more than it holds. */
  add(name: string, amount: number, worldMs: number): SourceState {
    const now = { name, left: Math.min(holds(name), this.left(name, worldMs) + Math.max(0, amount)), at: Math.round(worldMs) };
    this.put(now);
    return now;
  }

  /** How it is with a source, whatever that is: known from earlier or heard from the host. */
  put(state: SourceState): void {
    if (isEndless(state.name)) return;
    this.touched.delete(state.name);
    this.touched.set(state.name, state);
  }

  /** How it is, for somebody who may have got it wrong. */
  now(name: string, worldMs: number): SourceState {
    const was = this.touched.get(name), left = this.left(name, worldMs);
    return spoils(name) && was !== undefined && left > 0 ? was : { name, left, at: Math.round(worldMs) };
  }

  private tidy(worldMs: number): void {
    if (this.touched.size <= MOST_SOURCES) return;
    let fullest = '', most = -1;
    for (const s of this.touched.values()) {
      const share = leftIn(s, worldMs) / holds(s.name);
      if (spoils(s.name) ? share <= 0 : share >= 1) this.touched.delete(s.name);
      // What spoils is there only because it is remembered.
      else if (share > most && !spoils(s.name)) {
        most = share;
        fullest = s.name;
      }
    }
    if (this.touched.size > MOST_SOURCES) this.touched.delete(fullest);
  }

  /** All that isn't full. */
  list(worldMs: number): SourceState[] {
    return [...this.touched.values()].filter((s) => (spoils(s.name) ? leftIn(s, worldMs) > 0 : leftIn(s, worldMs) < holds(s.name)));
  }

  clear(): void {
    this.touched.clear();
  }
}

export function readSource(raw: unknown): SourceState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, left, at, parts } = raw as Record<string, unknown>;
  if (typeof name !== 'string' || typeof left !== 'number' || typeof at !== 'number' || !Number.isFinite(at) || !Number.isFinite(left)) return null;
  const food = foodOf(name);
  if (food === null) return null;
  const now = Math.min(FOODS[food].holds, Math.max(0, left)), spread = spoils(name) ? readParts(parts, now) : null;
  return { name, left: now, at, ...(spread === null ? {} : { parts: spread }) };
}
