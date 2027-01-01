/**
 * THE ANTS YOU CAN BE. Adding one is a row in `data/ants.json`, its id here, and a model file.
 *
 * SIZES ARE REAL. Fire ant workers run 1.6 to 6.0 mm, the largest being the
 * soldier-like majors; a winged queen is 7 to 9.5 mm. The playable worker is a
 * big one so she reads on a phone, still inside the real range.
 *
 * THESE ARE CASTES. What species she is of is another matter, and stands in `species.ts`: the same three are there in each.
 *
 * MULTIPLIERS ARE OURS, all against the worker at 1: what she carries and how
 * hard she bites. Health, food, water and stamina are points. What all six come
 * to for somebody, with her species and her own points, is `life/stats.ts`. How
 * fast she is, is here: her caste, her stage and her species, and no points.
 *
 * Pure.
 */
import ants from '../data/ants.json';
import { shareAt, sizeAt, startOf, type StageId } from '../life/growth';
import type { Points } from '../life/points';
import type { WorldSettings } from '../settings';
import { FLYER, type Flight, type Mover } from './flight';
import { timesOf, type SpeciesId } from './species';

export type AntKindId = 'worker' | 'soldier' | 'flyer';

export interface AntKind {
  readonly id: AntKindId;
  readonly name: string;
  /** What else those who study ants call her. */
  readonly also?: string;
  readonly blurb: string;
  readonly model: string;
  /** Adult body, jaws to tail, millimetres. */
  readonly lengthMm: number;
  /** The setting that is her top speed on foot. */
  readonly run: 'sprintSpeed' | 'soldierSpeed' | 'flyerSpeed';
  readonly bite: number;
  readonly carry: number;
  /** And how much she bears in her inventory (`bag/`), in the same measure: to begin with twice what she lifts (Joshua, 2026-12-30). */
  readonly pack: number;
  /** How heavy a load is to her legs, against what it weighs: how much it slows her. What she can lift is `carry`. */
  readonly hauls: number;
  /** How much food there is in what she cuts off a dead animal and in a seed she hands in, against what there would be. */
  readonly harvests: number;
  /** The stage from which her wings carry her, or null: she has none. */
  readonly fliesFrom: StageId | null;
  /** Grown up, she can start a nest of her own and be its queen. */
  readonly foundsNests: boolean;
  /** She has a stinger: workers do, and winged queens (`abilities/table.ts`). */
  readonly stinger?: boolean;
  /** The setting that says how high she hops, or null for one that doesn't. */
  readonly hop: 'hopWorker' | 'hopSoldier' | 'hopFlyer' | null;
}

export const ANT_KINDS: Readonly<Record<AntKindId, AntKind>> = Object.freeze({
  worker: Object.freeze({ id: 'worker', ...ants.worker } as AntKind),
  soldier: Object.freeze({ id: 'soldier', ...ants.soldier } as AntKind),
  flyer: Object.freeze({ id: 'flyer', ...ants.flyer } as AntKind),
});

export const ANT_KIND_IDS: readonly AntKindId[] = Object.freeze(['worker', 'soldier', 'flyer']);

export function isAntKindId(value: unknown): value is AntKindId {
  return typeof value === 'string' && (ANT_KIND_IDS as readonly string[]).includes(value);
}

/** Everybody who looks like an ant: those you can be, and the queen of a nest, who has shed her wings. */
export type AntLookId = AntKindId | 'queen';

export const ANT_LOOKS: Readonly<Record<AntLookId, Pick<AntKind, 'model' | 'lengthMm'>>> = Object.freeze({
  ...ANT_KINDS,
  // Heavy with eggs she is longer than she was when she flew.
  queen: Object.freeze({ model: 'models/queen.glb', lengthMm: 9.5 }),
});

/** Somebody alive: what she is and how grown, 0 just hatched .. 1. An `AntBody` is one. */
export interface Living<K extends AntLookId = AntKindId> {
  readonly kind: K;
  readonly growth: number;
  /** Left out: nobody has said, and nothing is particular about her. */
  readonly speciesId?: SpeciesId;
  /** What she has put her points into (`life/points.ts`). Left out: nothing. What they make of her is `life/stats.ts`. */
  readonly points?: Points;
  /** So many times as fast on her feet as she is by herself, for as long as she has to keep up with somebody (`guard/Guards.ts`). Left out: just as fast. */
  readonly quick?: number;
  /** What is in her inventory (`bag/`), mg. Left out: nothing. */
  readonly bag?: number;
  /** An animal that is moved as an ant is (`flight.ts`). Left out: she is one. */
  readonly as?: Mover;
}
/** Whoever is asked about. A bare kind stands for a grown one of it. */
export type Ant = AntKindId | Living;

export const kindOf = (ant: Ant): AntKindId => (typeof ant === 'string' ? ant : ant.kind);
export const speciesIdOf = (ant: Ant): SpeciesId | undefined => (typeof ant === 'string' ? undefined : ant.speciesId);
const asOf = (ant: AntLookId | Living<AntLookId>): Mover | undefined => (typeof ant === 'string' ? undefined : ant.as);
export const grownOf = (ant: AntLookId | Living<AntLookId>): number => (typeof ant === 'string' ? 1 : ant.growth);

/**
 * HOW LONG SHE IS NOW, in world units (cm) for this world. The one answer to that: her model, her stride, what she bumps
 * into, the camera and everything measured in body lengths go by it, so all of her grows, and all of it together.
 */
export function bodyLength(who: AntLookId | Living<AntLookId>, settings: WorldSettings): number {
  return asOf(who)?.length ?? (ANT_LOOKS[typeof who === 'string' ? who : who.kind].lengthMm / 10) * settings.antSize * sizeAt(grownOf(who));
}

/** How she flies, or whoever is moved in her place (`flight.ts`). */
export const flightOf = (ant: Ant): Flight => asOf(ant)?.flight ?? FLYER;

/** Do her wings carry her yet? */
export function canFly(ant: Ant): boolean {
  if (asOf(ant) !== undefined) return true;
  const { fliesFrom } = ANT_KINDS[kindOf(ant)];
  return fliesFrom !== null && grownOf(ant) >= startOf(fliesFrom);
}

/** How far above what she stands on her hop goes, cm. 0 for one that doesn't hop. */
export function hopHeightOf(ant: Ant, settings: WorldSettings): number {
  const { hop } = ANT_KINDS[kindOf(ant)];
  return hop === null ? 0 : settings[hop] * bodyLength(ant, settings);
}

/** Top speed on foot, cm/s. */
export function sprintSpeedOf(ant: Ant, settings: WorldSettings): number {
  return asOf(ant)?.flight.walks ?? settings[ANT_KINDS[kindOf(ant)].run] * shareAt(grownOf(ant), 'speed') * timesOf(speciesIdOf(ant), 'speed') * (typeof ant === 'string' ? 1 : ant.quick ?? 1);
}

/** Her speed in the air, cm/s. */
export const flightSpeedOf = (ant: Ant, settings: WorldSettings): number => asOf(ant)?.flight.speed ?? settings.flightSpeed * shareAt(grownOf(ant), 'speed') * timesOf(speciesIdOf(ant), 'speed');

/**
 * The fastest this ant can honestly go by her own effort: what the host checks
 * against. Falling is quicker, straight down, and comes out of `aero.ts`.
 */
export function topSpeedOf(ant: Ant, settings: WorldSettings): number {
  const foot = sprintSpeedOf(ant, settings);
  return canFly(ant) ? Math.max(foot, flightSpeedOf(ant, settings) * flightOf(ant).dives) : foot;
}
