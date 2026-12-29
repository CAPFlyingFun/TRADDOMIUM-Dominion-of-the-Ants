/**
 * WHO TRUSTS WHOM, and how much: the host's book of every wild animal that somebody has begun to win over, and each phone's copy of its own part of it, as with what has happened to them (`wild/Wilds.ts`). An animal can trust several players, and
 * each of them for herself.
 *
 * IT GOES WITH THE ANIMAL and not with its seat: when somebody new sits there it is over. Walking away changes nothing but that it forgets, by the time alone (`trustBy`), and once it has forgotten all of it nobody was ever there.
 *
 * Pure. The server runs this file.
 */
import { after, bitten, MEAL, readTrusting, trustBy } from './trust';
import type { Trusting } from './contract';

/** So many are remembered in a world, and so many are told of at once: 130 letters each. */
export const MOST_TRUSTING = 200;
export const TRUSTING_AT_ONCE = 25;

const keyOf = (name: string, by: string): string => `${name}|${by}`;

export class TrustBook {
  /** Goes up whenever anything is written. */
  changes = 0;
  private readonly all = new Map<string, Trusting>();

  /** How far this very one is with her, or null: she has never been near it, or it has forgotten her. `by`: on a phone there is only she. */
  of(name: string, generation: number, worldMs: number, by = ''): Trusting | null {
    const t = this.all.get(keyOf(name, by));
    return t === undefined || t.generation !== generation || isOver(t, worldMs) ? null : t;
  }

  /** A meal, worth so much when it went well. What there is to write down after it. */
  fed(name: string, generation: number, by: string, worth: number, went: boolean, worldMs: number): Trusting {
    return this.put(after(this.of(name, generation, worldMs, by), { name, generation, by }, worth, went, worldMs));
  }

  /** She or somebody who goes with her has bitten it. */
  hurt(name: string, generation: number, by: string, worldMs: number): Trusting {
    return this.put(bitten(this.of(name, generation, worldMs, by), { name, generation, by }, worldMs));
  }

  /** Everybody it trusts. */
  among(name: string): readonly Trusting[] {
    return [...this.all.values()].filter((t) => t.name === name);
  }

  /** It is hers, or dead: nobody has to do with it any more. Whom that was news to. */
  over(name: string): readonly Trusting[] {
    const gone = this.among(name);
    for (const { by = '' } of gone) this.all.delete(keyOf(name, by));
    if (gone.length > 0) this.changes += 1;
    return gone;
  }

  /** Now and then: those that have forgotten all of it, those in whose seat somebody else sits by now, and when there are too many whoever nobody has seen to for longest. */
  tidy(worldMs: number, generationOf: (name: string) => number): void {
    for (const [key, t] of this.all) if (isOver(t, worldMs) || generationOf(t.name) !== t.generation) this.all.delete(key);
    for (const key of [...this.all.keys()].slice(0, Math.max(0, this.all.size - MOST_TRUSTING))) this.all.delete(key);
  }

  /** All there is to say, for a save or for one player who comes in. */
  list(worldMs: number, by?: string): Trusting[] {
    return [...this.all.values()].filter((t) => !isOver(t, worldMs) && (by === undefined || t.by === by));
  }

  put(t: Trusting): Trusting {
    const key = keyOf(t.name, t.by ?? '');
    this.changes += 1;
    this.all.delete(key);
    if (t.meals > 0 || t.bitten !== undefined) this.all.set(key, t);
    return t;
  }

  clear(): void {
    this.changes += 1;
    this.all.clear();
  }
}

/** It has forgotten her: nothing is left of its trust, and what went wrong is long enough ago. */
const isOver = (t: Trusting, worldMs: number): boolean => trustBy(t, worldMs) <= 0 && worldMs - t.at > FORGOTTEN && worldMs - (t.bitten ?? -Infinity) > MEAL.peace * 1000;
/** ms of the world. So long it knows of a mistake when it has no trust in her at all. */
const FORGOTTEN = 600_000;

export const readAllTrusting = (raw: unknown): Trusting[] => (Array.isArray(raw) ? raw : []).slice(0, MOST_TRUSTING).flatMap((one) => readTrusting(one) ?? []);
