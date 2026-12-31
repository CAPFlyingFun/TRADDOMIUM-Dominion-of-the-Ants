/**
 * WHOM SHE COULD PUT TO SLEEP AND WIN OVER, as far as the lesson about that goes (`how-to-tame` in `data/quests.json`; Joshua, 2026-12-31: “we need some sort of ‘How to Tame’ … interactive tutorial in the island”, after he had put a black
 * widow to sleep and had nothing with him that she eats). The lines of the lesson go by it (`lessons/list.ts`), and so does the trail (`guide/Guide.ts`).
 *
 *   ONE THAT SLEEPS and that she may feed goes before everything else, for it wakes up: she is led back to it from wherever she gets its food
 *   ONE THAT IS AWAKE has to be of a kind that is fed asleep, and one that a few stings of hers put to sleep and that isn't far above her own level (`PUPILS`): nobody is sent up to one that is far too strong for her. Those that sit in a web she is never led to, but it
 *   counts when her crosshair is on one
 *   HAS SHE FOOD   anything in her jaws or her inventory that this one eats, or enough in her second stomach for one that drinks it
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Living } from '../ants/kinds';
import type { Moved } from '../hunters/contract';
import { insectParts } from '../life/names';
import type { WorldSettings } from '../settings';
import { needOf } from '../tame/trust';
import { habitsFor } from '../wildlife/habits';
import { CREATURE_KEYS, CREATURES, isCreature, type CreatureKey } from '../wild/species';
import type { Wilds } from '../wild/Wilds';
import { portionsFor } from './cards';
import { stingsLeft, type Drowsy } from './Drowsy';
import { isFedAsleep, reachTo, takesFood, takesOf } from './numbers';
import { portionsIn } from './state';

/** How things stand between her and the one the lesson is about just now. */
export interface TameSight {
  /** `awake`: one she could put to sleep is before her. `asleep`: one that is hers to feed sleeps, and `by`: she is right beside it. */
  readonly awake: boolean;
  readonly asleep: boolean;
  readonly by: boolean;
  /** What lies before that one is enough until it is hers. And it wakes up before long. */
  readonly fed: boolean;
  readonly stirs: boolean;
  /** She has something with her that it eats. */
  readonly food: boolean;
  /** That is what rots on the ground, and no meat (Joshua, 2026-12-31: earthworms). */
  readonly leaves: boolean;
}
export const NO_TAMING: TameSight = Object.freeze({ awake: false, asleep: false, by: false, fed: false, stirs: false, food: false, leaves: false });

export interface Pupil {
  readonly name: string;
  readonly at: WorldPoint;
  readonly height: number;
  readonly asleep: boolean;
}

/** So many stings of hers at the most, and so many levels above hers. cm: so near it is before her, so far off she is led to one that is awake, and to one that sleeps. s: with less left than this it wakes up before long. */
export const PUPILS = Object.freeze({ stings: 15, above: 30, near: 30, awake: 300, asleep: 1500, soon: 60 });

export interface PupilsFrame {
  readonly me: string;
  readonly her: { readonly at: WorldPoint; readonly height: number } & Living;
  readonly about: Iterable<Pick<Moved, 'name' | 'at' | 'height' | 'act'> & { readonly species: CreatureKey }>;
  /** Whom her crosshair is on, by name. */
  readonly on: string | null;
  readonly level: number;
  /** Has she anything with her that one of these eats? */
  readonly hasFood: (species: CreatureKey) => boolean;
  readonly worldMs: number;
  readonly settings: WorldSettings;
}

export class Pupils {
  now: TameSight = NO_TAMING;
  /** Where she is to go for the lesson, or null. */
  to: Pupil | null = null;

  constructor(private readonly options: { readonly wild: Pick<Wilds, 'who' | 'isIn'>; readonly drowsy: Drowsy }) {}

  /** Is that one of a kind that is won over asleep? */
  isOne(name: string): boolean {
    const species = insectParts(name)?.species ?? '';
    return isCreature(species) && isFedAsleep(species);
  }

  /** Now and then. */
  update({ me, her, about, on, level, hasFood, worldMs, settings }: PupilsFrame): void {
    const { wild, drowsy } = this.options, farTo = (at: WorldPoint, height: number): number => Math.hypot(at.wx - her.at.wx, height - her.height, at.wz - her.at.wz);
    let best: Pupil | null = null, least: number = PUPILS.asleep, fed = false, stirs = false, isBy = false, kind: CreatureKey | null = null;
    if (drowsy.size > 0) for (const name of drowsy.names()) {
      const now = drowsy.of(name, worldMs, settings), attempt = now?.d.attempt, spot = now?.d.spot;
      if (now?.asleep !== true || attempt === undefined || spot === undefined || !wild.isIn(name, worldMs) || !(attempt.mine === true || attempt.by === me || (attempt.by === undefined && attempt.helps !== true && attempt.ate === 0))) continue;
      const at = world(spot.x, spot.z), far = farTo(at, spot.y);
      if (far >= least) continue;
      least = far;
      kind = now.who.species;
      isBy = far <= reachTo(now.who);
      best = { name, at, height: spot.y, asleep: true };
      fed = attempt.trust >= needOf(now.who.species, now.who.level) || (attempt.bag.length > 0 && portionsIn(attempt.bag) >= portionsFor(now.who, attempt));
      stirs = now.d.torpor / Math.max(1e-6, now.takes.asleep) < PUPILS.soon;
    }
    if (best !== null) {
      this.to = best;
      this.now = { awake: false, asleep: true, by: isBy, fed, stirs, ...foodFor(kind, hasFood) };
      return;
    }
    let isNear = false;
    least = PUPILS.awake;
    for (const { name, species, at, height, act } of about) {
      if (act === 'dies' || act === 'lies' || act === 'sleeps' || !isFedAsleep(species) || !CREATURES[species].ready) continue;
      const far = farTo(at, height), isAimed = name === on;
      if (!isAimed && (far >= least || habitsFor(species)?.hunts === 'web')) continue;
      const who = wild.who(name, settings), takes = who === null ? null : takesOf(who, settings);
      if (who === null || takes === null || who.level > level + PUPILS.above || stingsLeft({ takes, d: { name, generation: who.generation, torpor: 0, at: worldMs, doses: [] } }, her, settings, worldMs) > PUPILS.stings) continue;
      isNear ||= isAimed || far <= PUPILS.near;
      least = isAimed ? 0 : far;
      kind = species;
      best = { name, at, height, asleep: false };
    }
    this.to = best;
    this.now = { awake: isNear, asleep: false, by: false, fed: false, stirs: false, ...foodFor(kind, hasFood) };
  }
}

const FED = CREATURE_KEYS.filter(isFedAsleep);
/** Has she something for one of these, and what is it that it wants? With nobody near anything will do that any of them eats. */
const foodFor = (kind: CreatureKey | null, has: PupilsFrame['hasFood']): Pick<TameSight, 'food' | 'leaves'> => (kind === null ? { food: FED.some(has), leaves: false } : { food: has(kind), leaves: !takesFood(kind, 'meat') });
