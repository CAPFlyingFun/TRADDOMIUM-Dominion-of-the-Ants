/**
 * PARTS OF ONE THING, ALL TIMED WHILE THE PHONE RUNS AT ONE SPEED.
 *
 * Joshua's phone draws the same picture in 28 ms or in 77, and changes over by itself after some 11 to 15 seconds of
 * drawing without a rest (his "What's slow?" of 2026-12-24). While it is quick, leaving a thing out hardly shows: the
 * phone slows itself to match. Once it is slow, the same picture takes the same time to the millisecond, and so does each
 * thing in it. So this waits until the phone has settled, times every part between two whole pictures, and when the
 * phone has changed its speed in the middle of one it waits again and does that one over.
 *
 * Pure. `SlowBench.ts` runs it.
 */
import { COUNTS, FEWEST, middle, ROUNDS, SCREEN, SETTLES, type SlowResult, type TimedRun } from './slowRun';

/** Seconds of drawing after which the phone runs as it will go on running, whether it changed over or not. */
export const WAITS = 20;
/** Two times are the same speed when they are no farther apart than this share. */
const SAME = 0.15;
/** Slower than its quickest by this much, twice running, is the change-over. */
const JUMP = 1.5;
/** How often a part is done over, at most. */
const AGAIN = 2;

const same = (a: number, b: number): boolean => Math.abs(a - b) <= SAME * Math.max(a, b);

export class SteadyRun implements TimedRun {
  readonly log: { readonly part: number | null; readonly ms: number }[] = [];
  private readonly took: number[][];
  private readonly orMore: boolean[];
  private readonly counted: number[] = [];
  private readonly code: number[] = [];
  private readonly steps: number;
  private doing: 'waiting' | 'part' | 'whole' = 'waiting';
  private step = 0;
  private again = 0;
  /** What the whole picture takes at the speed all is timed at, ms; 0 until that is known. */
  private level = 0;
  private quickest = Infinity;
  private last = Infinity;
  private waited = 0;
  private before = 0;
  private partMs = 0;
  private spent = 0;
  private frames: number[] = [];

  constructor(readonly labels: readonly string[], rounds = ROUNDS) {
    this.steps = labels.length * rounds;
    this.took = labels.map(() => []);
    this.orMore = labels.map(() => false);
  }

  get over(): boolean {
    return this.step >= this.steps;
  }

  get part(): number | null {
    return this.doing === 'part' ? this.step % this.labels.length : null;
  }

  /** Drawing until the phone has settled. */
  get waiting(): boolean {
    return !this.over && this.doing === 'waiting';
  }

  get done(): number {
    return Math.min(1, this.step / this.steps);
  }

  frame(seconds: number, codeMs: number): void {
    if (this.over) return;
    if (this.spent >= SETTLES) {
      this.frames.push(seconds * 1000);
      if (this.doing === 'whole') this.code.push(codeMs);
    }
    this.spent += seconds;
    if (this.spent < SETTLES + COUNTS || this.frames.length < FEWEST) return;
    const ms = middle(this.frames), { part } = this;
    this.log.push({ part, ms });
    if (this.doing === 'waiting') this.settle(ms);
    else if (this.doing === 'part') {
      this.partMs = ms;
      this.doing = 'whole';
    } else this.weigh(ms);
    this.spent = 0;
    this.frames = [];
  }

  private settle(ms: number): void {
    this.waited += this.spent;
    this.quickest = Math.min(this.quickest, ms);
    const changed = ms > (this.level > 0 ? this.level : this.quickest) * JUMP && same(ms, this.last), back = this.level > 0 && same(ms, this.level);
    this.last = ms;
    if (!changed && !back && this.waited < WAITS) return;
    if (changed && this.level > 0) this.startOver();
    this.level = this.before = ms;
    this.waited = 0;
    this.doing = 'part';
  }

  /** It changed over after all, later than it was waited for: what was timed while it was quick says little. */
  private startOver(): void {
    this.step = this.again = this.counted.length = 0;
    this.took.forEach((t, i) => {
      t.length = 0;
      this.orMore[i] = false;
    });
  }

  /** A whole picture after a part: is it still the phone it was before? */
  private weigh(ms: number): void {
    const i = this.step % this.labels.length;
    this.doing = 'part';
    if (!same(ms, this.level)) {
      // Once more when it has settled. What it won't be timed at one speed for is left out of the report.
      this.doing = 'waiting';
      this.again += 1;
      if (this.again <= AGAIN) return;
    } else {
      this.took[i].push((this.before + ms) / 2 - this.partMs);
      this.orMore[i] ||= this.partMs < SCREEN;
      this.counted.push(ms);
      // It may be getting warmer by and by.
      this.level = this.before = ms;
    }
    this.again = 0;
    this.step += 1;
  }

  get whole(): { readonly usual: number; readonly best: number; readonly worst: number; readonly code: number } {
    const all = this.log.filter((l) => l.part === null).map((l) => l.ms);
    return { usual: middle(this.counted.length > 0 ? this.counted : all), best: Math.min(...all), worst: Math.max(...all), code: middle(this.code) };
  }

  get results(): readonly SlowResult[] {
    return this.labels.map((label, i) => ({ label, took: this.took[i], orMore: this.orMore[i] }));
  }
}
