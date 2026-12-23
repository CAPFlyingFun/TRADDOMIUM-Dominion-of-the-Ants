/**
 * THE ANTS YOU CAN BE. Adding one is adding a row here and a model file.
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
  /** The setting that says how high she hops, or null for one that doesn't. */
  readonly hop: 'hopWorker' | 'hopSoldier' | 'hopFlyer' | null;
}

export const ANT_KINDS: Readonly<Record<AntKindId, AntKind>> = Object.freeze({
  worker: Object.freeze({
    id: 'worker', name: 'Worker', blurb: 'Fast and tireless. Gathers, heals and builds.',
    model: 'models/worker.glb', lengthMm: 4.5, run: 'sprintSpeed', health: 1, bite: 1, stamina: 1, carry: 1, flies: false, hop: 'hopWorker',
  }),
  soldier: Object.freeze({
    id: 'soldier', name: 'Soldier', blurb: 'Big jaws, thick armor. Blocks, stuns and guards.',
    model: 'models/major.glb', lengthMm: 6, run: 'soldierSpeed', health: 2, bite: 1.6, stamina: 0.7, carry: 1.5, flies: false, hop: 'hopSoldier',
  }),
  flyer: Object.freeze({
    id: 'flyer', name: 'Flyer', blurb: 'A young winged queen. Scouts, dives and gets away.',
    model: 'models/queen-winged.glb', lengthMm: 8, run: 'flyerSpeed', health: 1, bite: 0.7, stamina: 1, carry: 0.3, flies: true, hop: 'hopFlyer',
  }),
});

export const ANT_KIND_IDS: readonly AntKindId[] = Object.freeze(['worker', 'soldier', 'flyer']);

export function isAntKindId(value: unknown): value is AntKindId {
  return typeof value === 'string' && (ANT_KIND_IDS as readonly string[]).includes(value);
}

/** Body length in world units (cm) for this world. */
export function bodyLength(kind: AntKindId, settings: WorldSettings): number {
  return (ANT_KINDS[kind].lengthMm / 10) * settings.antSize;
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
