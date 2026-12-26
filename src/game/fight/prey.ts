/**
 * WHAT A BITTEN ANIMAL DOES: how much of it is left, and what it is at. First it throws itself about, then it gets away
 * underground if it can, and at the end of its tunnel it lies and gets its strength back. Left alone long enough it is gone.
 *
 * It says only what the animal wants to do. Where it goes is `Fight.ts`, how it looks `insects/worm/`.
 *
 * The numbers are in `data/fight.json`. GAME TUNING, all of them: a real worm is no match for one ant. What is real is how it
 * answers: the earthworms under Kauaʻi's leaves (Amynthas) whip from side to side like a snake when they are touched.
 *
 * Pure.
 */
import fight from '../data/fight.json';
import type { AntKindId } from '../ants/kinds';
import { ANT_KINDS, type Living } from '../ants/kinds';

export type PreyId = keyof typeof fight.prey;

export interface PreySpec {
  readonly name: string;
  /** Points, for one as big as in the species table. */
  readonly health: number;
  /** What it teaches her to bring one of that size down. */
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
  /** Seconds it lies at the end of its tunnel before it digs on; and minutes until one that got away or was brought down is there again. How long there is something to eat of it is its food's to say (`data/foods.json`). */
  readonly rests: number;
  readonly away: number;
}

export const PREY = fight.prey as Readonly<Record<PreyId, PreySpec>>;
export const isPrey = (species: string): species is PreyId => Object.hasOwn(PREY, species);

/** Seconds from one bite to the next, what one costs her of her stamina, 0..1, and how near her jaws have to be: body lengths, and the least, cm. */
export const BITES = Object.freeze({ every: fight.bite.every, tires: fight.bite.tires, reach: fight.bite.reach, least: fight.bite.least });

/** Nestmates who come when she calls: what they are, seconds from one of their bites to the next, how much one does of what hers would, and how many seconds they stay on when it is over. */
export const HELP = Object.freeze({ kinds: fight.help.kinds as readonly AntKindId[], every: fight.help.every, share: fight.help.share, stays: fight.help.stays });

/** How strong her jaws are, a grown worker's being 1: by her kind, and by how grown she is. */
export const jawsOf = ({ kind, growth }: Living): number => ANT_KINDS[kind].bite * (fight.bite.young + (1 - fight.bite.young) * Math.min(1, Math.max(0, growth)));

/** What one bite does, points. */
export const biteOf = (who: Living): number => fight.bite.damage * jawsOf(who);

/** `thrashes`: it throws itself about. `flees`: it is on its way into the ground. `rests`: it lies at the end of its tunnel. `dead`, and `away`: it has got away for good. */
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
  /** 0..1, right after a bite. */
  private pain = 0;
  private until: number;

  /** `size`: how many times the one in the species table. `own`: 0..1, so that no two are alike. */
  constructor(readonly spec: PreySpec, readonly size: number, own: number) {
    this.most = Math.round(spec.health * size);
    this.health = this.most;
    this.until = spec.thrashes[0] + (spec.thrashes[1] - spec.thrashes[0]) * own;
  }

  /** What it teaches her to bring it down. */
  get xp(): number {
    return Math.round(this.spec.xp * this.size);
  }

  bite(points: number): void {
    if (this.mood === 'dead' || this.mood === 'away') return;
    this.health = Math.max(0, this.health - points);
    this.pain = 1;
    this.unhurt = 0;
    if (this.health <= 0) this.turn('dead');
    else if (this.mood === 'thrashes') this.until = Math.min(this.spec.most, this.until + this.spec.more);
  }

  /** `open`: its way into the ground is ready. `there`: it has come to the end of it. `reacts`: how quickly it goes from one thing to the next, 1 being as it was made (`wormReaction` in the world's settings). */
  step(dt: number, { open, there, reacts }: { readonly open: boolean; readonly there: boolean; readonly reacts: number }): void {
    this.since += this.mood === 'thrashes' ? dt * reacts : dt;
    this.unhurt += dt;
    this.pain = Math.max(0, this.pain - EASES * reacts * dt);
    if (this.mood === 'thrashes' && this.since >= this.until && open) this.turn('flees');
    else if (this.mood === 'flees' && there) this.turn('rests');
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
    if (this.mood === 'thrashes') return Math.min(1, this.since * 6);
    return this.mood === 'flees' || this.mood === 'rests' ? SQUIRMS * this.pain : 0;
  }
}
