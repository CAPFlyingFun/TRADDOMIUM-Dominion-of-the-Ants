/**
 * WHAT REACHES HER EAR. A sound is wanted somewhere; here it is worked out how loud it is from where she is, on which side of her it is, and which of all that
 * is wanted at once is played, for there are only so many voices (`VOICES`): the nearest first, and what is hers before anything else.
 *
 * Softer with distance as it is in the open, by the square, but at an ant's scale: what is a hand's width off is far away. Left and right go by the camera, since
 * that is where the player sits.
 *
 * Pure.
 */
import table from '../data/sfx.json';
import { SFX, type SfxId } from './sfx';

const { near: NEAR, wide: WIDE, side: SIDE, faint: FAINT } = table.hears;

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A sound that is wanted. `at`: where, world cm (x = wx, y = height, z = wz); left out, it is her own. `gain` and `rate`: on top of what it is by itself. */
export interface Cue {
  readonly id: SfxId;
  readonly gain: number;
  readonly rate: number;
  readonly at?: Spot;
}

/** Where she is, and the camera's right hand, flat. */
export interface Ear {
  readonly at: Spot;
  readonly right: { readonly x: number; readonly z: number };
}

/** A sound as it arrives: so loud, so far to one side (−1 left .. 1 right), from so far off, cm. */
export interface Heard {
  readonly id: SfxId;
  readonly gain: number;
  readonly rate: number;
  readonly pan: number;
  readonly far: number;
}

/** How much is left of a sound from so far off that carries to `reach`, cm: all of it right beside her, a half at a good fifth of the way, nothing at the end. */
export function fades(far: number, reach: number): number {
  if (reach <= 0 || far >= reach) return 0;
  return (1 - (far / reach) ** 2) / (1 + (far / (reach * NEAR)) ** 2);
}

/** A cue as she hears it, or null: too far, or too faint to be worth a voice. */
export function hear(cue: Cue, ear: Ear): Heard | null {
  const { id, rate, at } = cue;
  if (at === undefined) return cue.gain < FAINT ? null : { id, gain: cue.gain, rate, pan: 0, far: 0 };
  const x = at.x - ear.at.x, y = at.y - ear.at.y, z = at.z - ear.at.z, far = Math.hypot(x, y, z), gain = cue.gain * fades(far, SFX[id].reach);
  if (gain < FAINT) return null;
  // Right beside her it is on neither side.
  const flat = Math.hypot(x, z), pan = flat < 1e-6 ? 0 : ((x * ear.right.x + z * ear.right.z) / flat) * Math.min(1, flat / WIDE) * SIDE;
  return { id, gain, rate, pan: Math.max(-1, Math.min(1, pan)), far };
}

/** The nearest of them, as many as there is room for. Of two that are as near, the one that was said first. */
export function choose(all: readonly Heard[], room: number): readonly Heard[] {
  if (all.length <= room) return all;
  return all.map((h, i) => ({ h, i })).sort((a, b) => a.h.far - b.h.far || a.i - b.i).slice(0, Math.max(0, room)).map(({ h }) => h);
}

/** A voice as the player keeps it: is it free, does it go round and round, and how far off is what it plays. */
export interface Taken {
  readonly free: boolean;
  readonly loop: boolean;
  readonly far: number;
}

/**
 * Which voice a new sound gets: a free one; or, with all of them taken, the one that plays what is farthest off, if that is farther than the new one. A loop is
 * never taken away. −1: there is no room for it, and it isn't heard.
 */
export function placeFor(voices: readonly Taken[], far: number): number {
  let farthest = -1;
  for (let i = 0; i < voices.length; i += 1) {
    const v = voices[i];
    if (v.free) return i;
    if (!v.loop && v.far > far && (farthest < 0 || v.far > voices[farthest].far)) farthest = i;
  }
  return farthest;
}
