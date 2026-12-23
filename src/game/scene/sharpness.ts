/**
 * HOW SHARP THE PICTURE IS: how many dots are drawn for each point of the screen,
 * along a side. A phone's screen has three to a point, so 3x is nine dots where 1x
 * is one, and nearly all of a frame's work is done dot by dot.
 *
 * "By distance" is Joshua's: every dot close to her, fewer farther off
 * (`SHARPNESS_LEVELS` in `settings.ts`). `TwoPass.ts` draws it in layers. Pure.
 */
import { SHARPNESS_LEVELS } from '../settings';

export type Sharpness = 'distance' | '3x' | '2x' | '1x';

export const SHARPNESS_CHOICES: readonly { readonly id: Sharpness; readonly label: string }[] = Object.freeze([
  { id: 'distance', label: 'By distance' },
  { id: '3x', label: '3x' },
  { id: '2x', label: '2x' },
  { id: '1x', label: '1x' },
]);

export const isSharpness = (v: unknown): v is Sharpness => SHARPNESS_CHOICES.some((c) => c.id === v);

/** Dots a point, never more than the screen has. `screen` is what the picture is put together at. */
export interface Dots {
  readonly screen: number;
  /** Null: all of it is drawn at `screen`. */
  readonly layers: { readonly middle: number; readonly beyond: number; readonly sky: number } | null;
}

export function dotsFor(choice: Sharpness, has: number, phone: boolean): Dots {
  const most = Number.isFinite(has) && has > 0 ? has : 1;
  const { close, middle, beyond, sky } = SHARPNESS_LEVELS;
  const upTo = (n: number): number => Math.min(most, n);
  if (choice !== 'distance') return { screen: upTo(Number(choice[0])), layers: null };
  const screen = upTo(close.dots);
  // A screen with one dot to a point has nothing to leave out.
  if (screen <= upTo(beyond.dots)) return { screen, layers: null };
  return { screen, layers: { middle: upTo(middle.dots), beyond: upTo(beyond.dots), sky: upTo(phone ? sky.phone : sky.computer) } };
}

/** For the settings and the stress test's report. */
export function sharpnessWords(choice: Sharpness, dots: Dots): string {
  const { close, middle } = SHARPNESS_LEVELS, { screen, layers } = dots;
  if (choice !== 'distance') return `${screen}x`;
  if (layers === null) return `by distance, but this screen has only ${screen}x`;
  return `${screen}x to ${close.to} cm, ${layers.middle}x to ${middle.to} cm, then ${layers.beyond}x; sky ${layers.sky}x`;
}
