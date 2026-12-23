/**
 * HOW SHARP THE PICTURE IS: how many dots are drawn for each point of the screen,
 * along a side. A phone's screen has three to a point, so 3x is nine dots where 1x
 * is one, and nearly all of a frame's work is done dot by dot.
 *
 * "Auto" moves by itself to hold a frame rate (`holdFps.ts`). Pure.
 */
import { SHARPNESS_AUTO } from '../settings';

export type Sharpness = 'auto' | '1x' | '1.5x' | '2x' | '3x';

export const SHARPNESS_CHOICES: readonly { readonly id: Sharpness; readonly label: string }[] = Object.freeze([
  { id: 'auto', label: 'Auto' },
  { id: '1x', label: '1x' },
  { id: '1.5x', label: '1.5x' },
  { id: '2x', label: '2x' },
  { id: '3x', label: '3x' },
]);

export const isSharpness = (v: unknown): v is Sharpness => SHARPNESS_CHOICES.some((c) => c.id === v);

/** The most dots a point there is any use in, on a screen that `has` so many. */
export const mostDots = (has: number): number => Math.min(SHARPNESS_AUTO.most, Number.isFinite(has) && has > 0 ? has : 1);

/** Dots a point for a choice, never more than the screen has. `auto`: what Auto has come to. */
export const dotsFor = (choice: Sharpness, has: number, auto: number): number => Math.min(mostDots(has), choice === 'auto' ? auto : Number.parseFloat(choice));

/** For the test info and the stress test's report. */
export const sharpnessWords = (choice: Sharpness, dots: number, target: number): string => (choice === 'auto' ? `Auto for ${target} FPS, ${dots.toFixed(2)}x` : `${Number(dots.toFixed(2))}x`);
