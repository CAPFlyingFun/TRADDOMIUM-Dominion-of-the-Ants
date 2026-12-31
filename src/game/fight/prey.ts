/**
 * WHAT A BITTEN ANIMAL DOES: how much of it is left, and what it is at. First it throws itself about, then it gets away
 * underground if it can, and at the end of its tunnel it lies and gets its strength back. Left alone long enough it is gone.
 *
 * It says only what the animal wants to do. Where it goes is `Fight.ts`, how it looks `insects/worm/`.
 *
 * What it does is in `data/fight.json`, what it is and how much it can take in `data/creatures.json`, and what her bite does with her other abilities, in `data/abilities.json`. GAME TUNING, all of them: a real worm is no match for one ant. What is real is how it
 * answers: the earthworms under Kauaʻi's leaves (Amynthas) whip from side to side like a snake when they are touched.
 *
 * Pure.
 */
import { HEARD } from './shares';
import { ABILITIES } from '../abilities/table';
import fight from '../data/fight.json';
import type { Living } from '../ants/kinds';
import { HUNTER_KEYS, HUNTERS, isHunter } from '../hunters/acts';
import type { HunterKey } from '../hunters/contract';
import { PLACES_ON, zoneOf } from '../hunters/places';
import { statOf } from '../life/stats';
import { WORM } from '../settings';
import { CREATURES } from '../wild/species';
import type { TorporSpec } from './torpor';

export type PreyId = keyof typeof fight.prey;

export interface PreySpec {
  readonly name: string;
  /** Points, for one of level 1 as big as in the species table. What this very one has is `statsOf` (`wild/numbers.ts`). */
  readonly health: number;
  /** What it teaches her to bring such a one down. */
  readonly xp: number;
  /** Points a second it gets back while nobody bites it. */
  readonly heals: number;
  /** Seconds it throws itself about once it is bitten, how many more with each bite, and the most. */
  readonly thrashes: readonly number[];
  readonly more: number;
  readonly most: number;
  /** cm/s, on its way to the ground and through a tunnel that is there, and where it has to dig. */
  readonly flees: number;
  readonly digs: number;
  /** Seconds nothing has hurt it, before it stops on its way. */
  readonly calms: number;
  /** Seconds it lies in its tunnel before it digs on and is gone for a while (`wild/Wilds.ts`). How long there is something to eat of one that was brought down is its food's to say (`data/foods.json`). */
  readonly rests: number;
  /** Not used yet (`torpor.ts`). */
  readonly torpor: TorporSpec;
}

export const PREY = Object.freeze(Object.fromEntries((Object.keys(fight.prey) as PreyId[]).map((id) => {
  const { name, xp, torpor, stats: { health } } = CREATURES[id];
  return [id, { ...fight.prey[id], name, health: health?.base ?? 0, xp: xp ?? 0, torpor }];
}))) as unknown as Readonly<Record<PreyId, PreySpec>>;
export const isPrey = (species: string): species is PreyId => Object.hasOwn(PREY, species);
/** Can one of these be bitten, held on to and brought down at all: one that gets away (`PREY`), or one that fights back (`hunters/`)? */
export const canBeFought = (species: string): species is PreyId | HunterKey => isPrey(species) || isHunter(species);

/** How many places there are on one of them to bite and to hold on to (`quarry.ts`), by its species. */
export const PLACES: Readonly<Record<string, number>> = Object.freeze({ earthworm: WORM.joints, ...Object.fromEntries(HUNTER_KEYS.map((key) => [key, PLACES_ON[key]])) });

/** What so many points of a bite come to at that place of it. One that fights back has shell, legs that feel little, and one weak spot (`zones` in `data/hunters.json`). At a worm every place is as good as any other. The phone and the host both ask here. */
export const feltAt = (species: string, place: number, points: number): number => (isHunter(species) ? points * HUNTERS[species].zones[zoneOf(species, place)] : points);

/** Nestmates who come when she calls (`colony/calls.ts`): seconds from one of their bites to the next, how much one does of what hers would, and what holding on takes of their stamina a second while the animal is at its wildest. */
export const HELP = Object.freeze({ every: fight.help.every, share: fight.help.share, tires: fight.help.tires });

/** How strong her jaws are, a grown worker's being 1: by her kind and how grown she is, her species and the points she has put there. Her grip goes by it as well (`grip.ts`). */
export const jawsOf = (who: Living): number => statOf(who, 'bite');

/** What one bite does, points. */
export const biteOf = (who: Living): number => (ABILITIES.bite.damage ?? 0) * jawsOf(who);

/** `thrashes`: it throws itself about. `flees`: it is on its way into the ground, and on from there for as long as it is hurt. `rests`: it lies in its tunnel. `dead`, and `away`: it has got away for good. */
export type Mood = 'thrashes' | 'flees' | 'rests' | 'dead' | 'away';

/** How quickly the pain of a bite goes, a second, and how much it squirms for it once it is on its way. */
const EASES = 1.4, SQUIRMS = 0.32;

export class Prey {
  readonly most: number;
  health: number;
  mood: Mood = 'thrashes';
  /** Seconds it has been at that, and since it was bitten last. */
  since = 0;
  unhurt = 0;
  /** What it has had to take, points, by the place of its body. Every place feels the same so far. */
  readonly wounds = new Map<number, number>();
  /** Somebody has put it to sleep (`knock/`): it lies still, whatever it was at, and goes on with that when it wakes up. */
  asleep = false;
  /** Others are at it on phones of their own, and the host counts all their bites (`shares`). */
  isShared = false;
  /** 0..1, right after a bite. */
  private pain = 0;
  private until: number;

  /** `size`: how many times the one in the species table. `own`: 0..1, so that no two are alike. `health`: the most it can have, points. Left out: that of one of level 1. `left`: how much of that it has, 0..1: somebody may have been at it before. */
  constructor(readonly spec: PreySpec, readonly size: number, own: number, health = spec.health * size, left = 1) {
    this.most = Math.round(health);
    this.health = Math.max(1, this.most * Math.min(1, left));
    this.until = spec.thrashes[0] + (spec.thrashes[1] - spec.thrashes[0]) * own;
  }

  /** `place`: which part of its body that is, by the number it has there (`quarry.ts`). */
  bite(points: number, place: number): void {
    if (this.mood === 'dead' || this.mood === 'away') return;
    // In a room it is the host who says that it is dead.
    this.health = Math.max(this.isShared ? 1 : 0, this.health - points);
    this.wounds.set(place, (this.wounds.get(place) ?? 0) + points);
    this.pain = 1;
    this.unhurt = 0;
    if (this.health <= 0) this.turn('dead');
    else if (this.mood === 'thrashes') this.until = Math.min(this.spec.most, this.until + this.spec.more);
  }

  /** In a room: so much of its health is left, 0..1, as the host has it. 0: it is dead. */
  shares(left: number): void {
    if (this.mood === 'dead' || this.mood === 'away') return;
    this.health = left <= 0 ? 0 : Math.max(1, this.unhurt > HEARD ? this.most * left : Math.min(this.health, this.most * left));
    if (left <= 0) this.turn('dead');
  }

  /** Somebody else has bitten it, on another phone. */
  hears(): void {
    this.pain = 1;
    this.unhurt = Math.min(this.unhurt, HEARD);
    if (this.mood === 'thrashes') this.until = Math.min(this.spec.most, this.until + this.spec.more);
  }

  /** That bite can't have been: the host says so. */
  unbite(points: number, place: number): void {
    if (this.mood === 'dead' || this.mood === 'away') return;
    this.health = Math.min(this.most, this.health + points);
    this.wounds.set(place, Math.max(0, (this.wounds.get(place) ?? 0) - points));
  }

  /** `open`: its way into the ground is ready. `there`: it has come to the end of it. `safe`: all of it is in there, and it may stop where it is once nothing has hurt it for a while. `reacts`: how quickly it goes from one thing to the next, 1 being as it was made (`wormReaction` in the world's settings). */
  step(dt: number, { open, there, safe = false, reacts }: { readonly open: boolean; readonly there: boolean; readonly safe?: boolean; readonly reacts: number }): void {
    this.unhurt += dt;
    if (this.asleep) return;
    this.since += this.mood === 'thrashes' ? dt * reacts : dt;
    this.pain = Math.max(0, this.pain - EASES * reacts * dt);
    if (this.mood === 'thrashes' && this.since >= this.until && open) this.turn('flees');
    else if (this.mood === 'flees' && (there || (safe && this.unhurt >= this.spec.calms))) this.turn('rests');
    // Hurt again, it digs on, as long as there is any way on.
    else if (this.mood === 'rests' && !there && this.pain > 0) this.turn('flees');
    else if (this.mood === 'rests') {
      if (this.unhurt > 3) this.health = Math.min(this.most, this.health + this.spec.heals * dt);
      if (this.unhurt >= this.spec.rests) this.turn('away');
    }
  }

  private turn(mood: Mood): void {
    this.mood = mood;
    this.since = 0;
  }

  /** How wildly it throws itself about, 0..1. */
  get wild(): number {
    if (this.asleep) return 0;
    if (this.mood === 'thrashes') return Math.min(1, this.since * 6);
    return this.mood === 'flees' || this.mood === 'rests' ? SQUIRMS * this.pain : 0;
  }
}
