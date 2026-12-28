/**
 * HER SECOND STOMACH. An ant has two: her own, and before it the crop, the "social stomach", in which she carries sweet
 * liquid and water home and shares it out from mouth to mouth. Here it is her store on the way, like a bag in ARK: it
 * fills once she has had enough herself, and she can have from it wherever she is. That part is GAME TUNING: a real ant
 * lets some of it through to her own stomach by herself, and here nothing leaves it unless she asks.
 *
 * What is in it is a list of kinds with amounts, all in points, as in her own stomach, so another kind needs no new format.
 * All kinds share one capacity: as much again as her own stomach holds, so it grows with her.
 *
 * `give` is the one way from one ant to another. Nobody does so yet: nestmates, allies and the nest's store will.
 *
 * Pure. The server runs this file.
 */
import needs from '../data/needs.json';
import type { Life } from './life';
import { mostOf } from './stats';

/** `honeydew` is all food that she carries, whatever it was: that is what the saved worlds call it. */
export const CROP_KINDS = ['honeydew', 'water'] as const;
export type CropKind = (typeof CROP_KINDS)[number];

export interface InCrop {
  readonly kind: CropKind;
  /** Points of food or water. */
  amount: number;
}

/** Which of her bars a kind fills. */
export const BAR_OF: Readonly<Record<CropKind, 'food' | 'water'>> = { honeydew: 'food', water: 'water' };
/** Less than this isn't worth a word: rounding. */
const NOTHING = 1e-6;

type Space = Pick<Life, 'caste' | 'speciesId' | 'growth' | 'points'>;
type Holder = Space & Pick<Life, 'crop'>;

/** The most it holds, all kinds together, points. */
export const cropSpace = (her: Space): number => needs.crop.holds * mostOf(her, 'food');
export const inCrop = ({ crop }: Pick<Life, 'crop'>, kind?: CropKind): number => crop.reduce((sum, c) => sum + (kind === undefined || c.kind === kind ? c.amount : 0), 0);
export const cropRoom = (her: Holder): number => Math.max(0, cropSpace(her) - inCrop(her));

/** Puts in as much of it as there is room for. Returns how much that was. */
export function putIn(her: Holder, kind: CropKind, amount: number): number {
  const goes = Math.min(cropRoom(her), Math.max(0, amount));
  if (!(goes > NOTHING)) return 0;
  const there = her.crop.find((c) => c.kind === kind);
  if (there === undefined) her.crop.push({ kind, amount: goes });
  else there.amount += goes;
  return goes;
}

/** Takes out as much of it as there is. Returns how much that was. */
export function takeOut(her: Pick<Life, 'crop'>, kind: CropKind, amount: number): number {
  const at = her.crop.findIndex((c) => c.kind === kind);
  if (at < 0 || !(amount > 0)) return 0;
  const there = her.crop[at], goes = Math.min(there.amount, amount);
  there.amount -= goes;
  if (there.amount <= NOTHING) her.crop.splice(at, 1);
  return goes;
}

/** There is less room in it than there was: what doesn't fit any more is gone, of each kind as large a share. */
export function fitCrop(her: Holder): void {
  const had = inCrop(her), space = cropSpace(her);
  if (had > space) for (const c of her.crop) c.amount *= space / had;
}

/** From one ant's crop into another's: no more than the one has, and no more than the other has room for. Returns how much that was. */
export function give(from: Holder, to: Holder, kind: CropKind, amount: number): number {
  const goes = Math.min(amount, inCrop(from, kind), cropRoom(to));
  return goes > NOTHING ? putIn(to, kind, takeOut(from, kind, goes)) : 0;
}

/** What she would have from it now: of what she carries, whatever she is shorter of herself. Null: nothing there, or she is full of it. */
export function wants(her: Pick<Life, 'crop' | 'food' | 'water'>): CropKind | null {
  let best: CropKind | null = null, least = 1 - 0.02;
  for (const kind of CROP_KINDS) {
    const has = her[BAR_OF[kind]];
    if (has >= least || inCrop(her, kind) <= 0) continue;
    best = kind;
    least = has;
  }
  return best;
}

/** Out of a save or off the wire: known kinds only, once each, and never more than she can hold. */
export function readCrop(raw: unknown, { caste, speciesId, growth, points }: Space): InCrop[] {
  const her: Holder = { caste, speciesId, growth, points, crop: [] };
  for (const one of Array.isArray(raw) ? (raw as unknown[]) : []) {
    const { kind, amount } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>;
    if (typeof amount === 'number' && Number.isFinite(amount) && (CROP_KINDS as readonly unknown[]).includes(kind)) putIn(her, kind as CropKind, amount);
  }
  return her.crop;
}
