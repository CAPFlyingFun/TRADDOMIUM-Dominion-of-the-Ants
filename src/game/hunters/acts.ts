/**
 * WHAT ONE OF THEM IS AT, and for how long: the lengths are in `data/hunters.json`, and whoever moves it goes by the same ones. A few little curves besides, which the postures are made of.
 *
 * Pure.
 */
import hunters from '../data/hunters.json';
import type { Act, BodyKey, HunterKey, Zone } from './contract';

export interface BodyNumbers {
  /** Seconds each act lasts. One that isn't here has no end by itself. */
  readonly acts: Readonly<Partial<Record<Act, number>>>;
  /** What a bite does there, against an ordinary one. */
  readonly zones: Readonly<Record<Zone, number>>;
}

/** All there is a body for. */
export const BODIES = hunters as Readonly<Record<BodyKey, BodyNumbers>>;
export const BODY_KEYS = Object.keys(BODIES) as readonly BodyKey[];
export const hasBody = (species: string): species is BodyKey => Object.hasOwn(BODIES, species);
/** Those of them that have a mind too (`mind/`): only they live out there and can be fought. */
export const HUNTERS: Readonly<Record<HunterKey, BodyNumbers>> = BODIES;
export const HUNTER_KEYS = BODY_KEYS.filter((key) => 'mind' in hunters[key]) as readonly HunterKey[];
export const isHunter = (species: string): species is HunterKey => (HUNTER_KEYS as readonly string[]).includes(species);

/** The acts that say what comes next. No player gets out of the way in less than this, s. */
export const SIGNS: Readonly<Record<BodyKey, Act>> = Object.freeze({ 'jumping-spider': 'crouches', 'stag-beetle': 'rears', 'wolf-spider': 'rears', 'cane-spider': 'flattens', 'ant-mimic': 'crouches', 'black-widow': 'drums', 'orb-weaver': 'rocks', 'cellar-spider': 'whirls', 'grass-spider': 'drums' });
export const LEAST_SIGN = 0.6;
/** And what comes then. */
export const RUSHES: Readonly<Record<BodyKey, Act>> = Object.freeze({ 'jumping-spider': 'leaps', 'stag-beetle': 'charges', 'wolf-spider': 'charges', 'cane-spider': 'darts', 'ant-mimic': 'lunges', 'black-widow': 'lunges', 'orb-weaver': 'runs', 'cellar-spider': 'throws', 'grass-spider': 'darts' });

/** So wild it is while it does this, 0..1, and otherwise not at all. Always less than what throws somebody off by itself (`FIGHT.throws`): when it throws them it says so (`blows`), and until then whoever sees the sign can let go. */
const WILD: Readonly<Partial<Record<Act, number>>> = { shakes: 0.45, leaps: 0.4, charges: 0.3, darts: 0.4, lunges: 0.3, grabs: 0.15, tosses: 0.4, bites: 0.15, clamps: 0.15, dies: 0.1, rocks: 0.45, whirls: 0.45 };
export const wildAt = (act: Act): number => WILD[act] ?? 0;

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
