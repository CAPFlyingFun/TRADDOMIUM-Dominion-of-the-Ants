/**
 * THE BELL: her food or her water is getting low, and the nearest she could get at is a long way off (Joshua, 2026-12-30: “a popup alert 🔔 … the distance and estimated time to it, plus time to your empty”). As long as something is near
 * nothing is said: then the map shows it, and that is enough.
 *
 * WHAT IS RECKONED WITH: what is in her own stomach and in her reserve, and how fast she goes just now with all she bears and with the breath she has. Nobody walks as straight as a line, so the way counts as somewhat longer
 * (`round`). It is an estimate, and says so.
 *
 * Pure.
 */
import { BAG } from '../bag/bag';
import { farWords } from '../aim/words';
import { inCrop } from '../life/crop';
import type { Life } from '../life/life';
import { lastsFull } from '../life/needs';
import { mostOf } from '../life/stats';

export type Bar = 'food' | 'water';
export interface Nearest {
  readonly what: string;
  /** cm */
  readonly far: number;
}

/** How much she has of it, her reserve with it, in full stomachs. And how many seconds that lasts. */
export function hasOf(life: Life, bar: Bar): { readonly share: number; readonly lasts: number } {
  const share = life[bar] + inCrop(life, bar === 'food' ? 'honeydew' : 'water') / mostOf(life, bar);
  return { share, lasts: share * lastsFull(life, bar) };
}

/** `0:40`, `12:05`, `1:02:00`. */
export function spanWords(s: number): string {
  const all = Math.max(0, Math.round(s)), h = Math.floor(all / 3600), m = Math.floor(all / 60) % 60, two = (n: number): string => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(all % 60)}` : `${m}:${two(all % 60)}`;
}

/** What the bell says, or '': it is near enough. `speed`: cm/s. */
export function farOffWords(bar: Bar, lasts: number, nearest: Nearest | null, speed: number): string {
  const { round, walk, left } = BAG.far, name = bar === 'food' ? 'Food' : 'Water';
  if (nearest === null) return `🔔 ${name} is low, and none is known near here. You have enough for ${spanWords(lasts)}`;
  const takes = speed > 0.1 ? (nearest.far * round) / speed : Infinity;
  if (!Number.isFinite(takes) || takes < Math.min(walk, left * lasts)) return '';
  const there = `${nearest.what} · ${farWords(nearest.far)} · about ${spanWords(takes)}`;
  return takes >= lasts ? `🔔 You may run out of ${bar} before you reach the nearest: ${there}. Yours lasts ${spanWords(lasts)}` : `🔔 ${name} is far away: ${there}. Yours lasts ${spanWords(lasts)}`;
}

/** s: so often it is looked. */
const EVERY = 2;

export class FarOff {
  private age = 0;
  /** What has rung already, and s until it may again. */
  private readonly rung = new Map<Bar, number>();

  /** Once a frame. Returns what the bell says now, once, or ''. `nearest` is only asked when she is low. */
  update(life: Life, speed: number, dt: number, nearest: (bar: Bar) => Nearest | null): string {
    for (const [bar, left] of this.rung) this.rung.set(bar, left - dt);
    if ((this.age += dt) < EVERY) return '';
    this.age = 0;
    // The one that runs out sooner comes first.
    const bars = (['food', 'water'] as const).map((bar) => ({ bar, ...hasOf(life, bar) })).sort((a, b) => a.lasts - b.lasts);
    for (const { bar, share, lasts } of bars) {
      if (share >= BAG.far.again) this.rung.delete(bar);
      if (share >= BAG.far.below || (this.rung.get(bar) ?? 0) > 0) continue;
      const words = farOffWords(bar, lasts, nearest(bar), speed);
      if (words === '') continue;
      this.rung.set(bar, BAG.far.rests);
      return words;
    }
    return '';
  }
}
