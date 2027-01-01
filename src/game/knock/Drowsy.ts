/**
 * WHO IS DROWSY OR ASLEEP, by name: the host's book of it, and each phone's copy, as with what has happened to the wild ones (`wild/Wilds.ts`). Who that is and how much it takes follows from its seat, so it is asked there.
 *
 * Pure. The server runs this file.
 */
import type { WorldSettings } from '../settings';
import type { Being } from '../wild/contract';
import type { Wilds } from '../wild/Wilds';
import type { Living } from '../ants/kinds';
import type { Claim } from './claim';
import { stingOf, takesOf, TORPOR, type KnockSettings, type Takes } from './numbers';
import { SIGNATURE } from './stings';
import type { AbilityId } from '../abilities/table';
import { ailOf, atMs, comingOn, isKnocked, type Ail, type Drowsing } from './state';
import type { AilId } from './stings';

/** How it is with one of them right now. */
export interface Now {
  readonly who: Being;
  readonly takes: Takes;
  readonly d: Drowsing;
  readonly asleep: boolean;
}

/** So many more stings of hers it takes until it sleeps, with what is coming on already. `id`: which of her stings she means (`stings.ts`), or her signature. */
export const stingsLeft = ({ d, takes: { most } }: Pick<Now, 'd' | 'takes'>, her: Living, settings: KnockSettings, worldMs: number, id: AbilityId = SIGNATURE): number =>
  Math.max(0, Math.ceil((most - d.torpor - comingOn(d, worldMs)) / Math.max(1e-6, stingOf(her, settings, id)) - 1e-6));

/** So many are remembered in a world. */
export const MOST_DROWSY = 60;

/** What somebody is told of whose that one is. */
export const UNCLAIMED = 'Tamed · Unclaimed';
/** Nobody puts one to sleep that is tamed already. */
const NOTHING: Takes = Object.freeze({ most: 0, awake: 0, asleep: 0 });

export class Drowsy {
  /** Goes up whenever anything is written. */
  changes = 0;
  private readonly all = new Map<string, Drowsing>();

  constructor(private readonly wild: Pick<Wilds, 'who' | 'generationOf'>) {}

  get size(): number {
    return this.all.size;
  }

  names(): string[] {
    return [...this.all.keys()];
  }

  /** As it was written down last, whatever time it is. */
  written(name: string): Drowsing | null {
    return this.all.get(name) ?? null;
  }

  /** Null: it is wide awake, or somebody else sits there by now. */
  of(name: string, worldMs: number, settings: WorldSettings): Now | null {
    const d = this.all.get(name);
    if (d === undefined || d.generation !== this.wild.generationOf(name)) return null;
    const who = this.wild.who(name, settings), takes = who === null ? null : d.claim !== undefined ? NOTHING : takesOf(who, settings), now = takes === null ? null : atMs(d, takes, worldMs).now;
    return who === null || takes === null || now === null ? null : { who, takes, d: now, asleep: now.slept !== undefined };
  }

  /** 0: wide awake, 1: drowsy, and slower for it, 2: asleep. */
  depth(name: string, worldMs: number, settings: WorldSettings): 0 | 1 | 2 {
    if (this.all.size === 0) return 0;
    const now = this.of(name, worldMs, settings);
    return now === null || now.d.claim !== undefined ? 0 : now.asleep ? 2 : now.d.torpor >= TORPOR.drowsy.from * now.takes.most ? 1 : 0;
  }

  /** It is tamed, and nobody has claimed it yet: it stays where it is and does nobody anything, and nobody does it anything. */
  isUnclaimed(name: string): boolean {
    return this.claimOf(name) !== null;
  }

  claimOf(name: string): Claim | null {
    const d = this.all.size === 0 ? undefined : this.all.get(name);
    return d?.claim === undefined || d.generation !== this.wild.generationOf(name) ? null : d.claim;
  }

  /** What a sting has left in it just now (`Ail` in `state.ts`), or null: nothing of that kind. Cheap: a fight asks in every frame. */
  ailAt(name: string, of: AilId, worldMs: number): Ail | null {
    const d = this.all.size === 0 ? undefined : this.all.get(name);
    return d === undefined || d.generation !== this.wild.generationOf(name) ? null : ailOf(d, of, worldMs);
  }

  /** It does everything as slowly as a drowsy one does: a Southern ant's Fatigue Sting. */
  isTired(name: string, worldMs: number): boolean {
    return this.ailAt(name, 'tired', worldMs) !== null;
  }

  /** All that are tired just now, for whoever has to take their breath once (`hunters/Beasts.ts`). */
  tiring(worldMs: number): readonly { readonly name: string; readonly ail: Ail }[] {
    if (this.all.size === 0) return [];
    return [...this.all.keys()].flatMap((name) => {
      const ail = this.ailAt(name, 'tired', worldMs);
      return ail === null ? [] : [{ name, ail }];
    });
  }

  /** Those who help put this one to sleep. And as soon as it sleeps they have nothing more to do with it. */
  isKnocked(name: string, worldMs: number): boolean {
    const d = this.all.get(name);
    return d !== undefined && d.generation === this.wild.generationOf(name) && isKnocked(d, worldMs);
  }

  put(d: Drowsing): void {
    this.changes += 1;
    this.all.delete(d.name);
    this.all.set(d.name, d);
    if (this.all.size > MOST_DROWSY) for (const [name, { slept, claim }] of this.all) if (slept === undefined && claim === undefined && this.all.size > MOST_DROWSY) this.all.delete(name);
  }

  over(name: string): boolean {
    if (!this.all.delete(name)) return false;
    this.changes += 1;
    return true;
  }

  clear(): void {
    this.all.clear();
    this.changes += 1;
  }
}
