/**
 * THE ANTS YOU CAN BE. Adding one is a row in `data/ants.json`, its id here, and a model file.
 *
 * SIZES ARE REAL. Fire ant workers run 1.6 to 6.0 mm, the largest being the
 * soldier-like majors; a winged queen is 7 to 9.5 mm. The playable worker is a
 * big one so she reads on a phone, still inside the real range.
 *
 * MULTIPLIERS ARE OURS, all against the worker at 1. Path of Titans only told
 * us what a fast role and a heavy role should feel like. First guesses, to be
 * tuned on Joshua's phone.
 *
 * Pure.
 */
import ants from '../data/ants.json';
import type { WorldSettings } from '../settings';
import { DIVE_SHARE } from './feel';

export type AntKindId = 'worker' | 'soldier' | 'flyer';

export interface AntKind {
  readonly id: AntKindId;
  readonly name: string;
  readonly blurb: string;
  readonly model: string;
  /** Adult body, jaws to tail, millimetres. */
  readonly lengthMm: number;
  /** The setting that is her top speed on foot. */
  readonly run: 'sprintSpeed' | 'soldierSpeed' | 'flyerSpeed';
  readonly health: number;
  readonly bite: number;
  readonly stamina: number;
  readonly carry: number;
  readonly flies: boolean;
  /** Grown up, she can start a nest of her own and be its queen. */
  readonly foundsNests: boolean;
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

/** Body length in world units (cm) for this world. */
export function bodyLength(kind: AntLookId, settings: WorldSettings): number {
  return (ANT_LOOKS[kind].lengthMm / 10) * settings.antSize;
}

/** How far above what she stands on her hop goes, cm. 0 for one that doesn't hop. */
export function hopHeightOf(kind: AntKindId, settings: WorldSettings): number {
  const { hop } = ANT_KINDS[kind];
  return hop === null ? 0 : settings[hop] * bodyLength(kind, settings);
}

/** Top speed on foot, cm/s. */
export function sprintSpeedOf(kind: AntKindId, settings: WorldSettings): number {
  return settings[ANT_KINDS[kind].run];
}

/**
 * The fastest this ant can honestly go by her own effort: what the host checks
 * against. Falling is quicker, straight down, and comes out of `aero.ts`.
 */
export function topSpeedOf(kind: AntKindId, settings: WorldSettings): number {
  const foot = sprintSpeedOf(kind, settings);
  return ANT_KINDS[kind].flies ? Math.max(foot, settings.flightSpeed * DIVE_SHARE) : foot;
}
