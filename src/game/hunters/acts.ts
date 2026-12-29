/**
 * WHAT ONE OF THEM IS AT, and for how long: the lengths are in `data/hunters.json`, and whoever moves it goes by the same ones. A few little curves besides, which the postures are made of.
 *
 * Pure.
 */
import hunters from '../data/hunters.json';
import type { Act, HunterKey, Zone } from './contract';

export interface HunterNumbers {
  /** Seconds each act lasts. One that isn't here has no end by itself. */
  readonly acts: Readonly<Partial<Record<Act, number>>>;
  /** What a bite does there, against an ordinary one. */
  readonly zones: Readonly<Record<Zone, number>>;
}

export const HUNTERS = hunters as Readonly<Record<HunterKey, HunterNumbers>>;
export const HUNTER_KEYS = Object.keys(HUNTERS) as readonly HunterKey[];
export const isHunter = (species: string): species is HunterKey => Object.hasOwn(HUNTERS, species);

/** The acts that say what comes next. No player gets out of the way in less than this, s. */
export const SIGNS: Readonly<Record<HunterKey, Act>> = Object.freeze({ 'jumping-spider': 'crouches', 'stag-beetle': 'rears' });
export const LEAST_SIGN = 0.6;

/** 0 up to `from`, 1 from `to` on, and softly between. */
export const ramp = (from: number, to: number, t: number): number => {
  const s = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return s * s * (3 - 2 * s);
};
/** Up from `a` to `b`, there until `c`, and gone at `d`. */
export const hold = (a: number, b: number, c: number, d: number, t: number): number => ramp(a, b, t) * (1 - ramp(c, d, t));
/** To and fro, so many times a second. `own`: 0..1, so that no two go together. */
export const swing = (seconds: number, times: number, own = 0): number => Math.sin((seconds * times + own) * Math.PI * 2);
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
