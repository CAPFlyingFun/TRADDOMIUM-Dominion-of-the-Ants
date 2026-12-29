/**
 * ONE CALL THAT ANYBODY CAN USE. Whoever knows that something is to be heard says so here, and needs to know nothing of the world, the player or the phone's sound:
 *
 *   `sounds('lesson')`                                   a sound of her own, right now
 *   `landed({ what, grams, speed, at, height })`         something that fell has come to lie there: what it is, how heavy, how fast
 *
 * The open world listens (`Hearing.ts`). With no world open, or with her sounds turned down, the call comes to nothing.
 *
 * Pure.
 */
import type { SfxId } from './sfx';

/** Something that comes to lie: what it is called, its weight in grams, how fast it was when it touched, cm/s, and where. */
export interface Fall {
  readonly what: string;
  readonly grams: number;
  readonly speed: number;
  readonly at: { readonly wx: number; readonly wz: number };
  readonly height: number;
}

export interface Listener {
  sounds(id: SfxId): void;
  landed(fall: Fall): void;
}

let ear: Listener | null = null;

/** The open world hands itself in, and takes itself away again with null. */
export function listenTo(to: Listener | null): void {
  ear = to;
}

export const sounds = (id: SfxId): void => ear?.sounds(id);
export const landed = (fall: Fall): void => ear?.landed(fall);
