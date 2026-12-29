/**
 * HOW THE WILDLIFE TEST GOES: without animals first, then with a quarter, a half and all of those the place asks for, then with twice as many and on from there, until the phone is under `LEAST` frames a second or there are five times
 * as many. Every number of them gets some seconds to settle, which don't count, and is timed after that. At the very end it is looked at once more without any: a phone gets slower by itself when it has drawn for a while (`slowRun.ts`),
 * and that isn't the animals' doing.
 *
 * Pure. `WildlifeRun.ts` has the animals and `wildlifeReport.ts` the words.
 */
import { FrameWindow, WINDOW } from '../scene/frameWindow';
import { middle } from './slowRun';

/** So many times as many as the place asks for, one after another. */
export const TIMES: readonly number[] = Object.freeze([0, 0.25, 0.5, 1, 2, 3, 4, 5]);
/** Seconds that don't count, and seconds that do. And the same for the last look without any. */
export const PACE = Object.freeze({ settles: 5, counts: 8 }), LAST_LOOK = Object.freeze({ settles: 3, counts: 5 });
/** More than the place asks for come only while there are at least so many frames a second. Under the second there is no use in going on at all. */
export const LEAST = 20, HOPELESS = 5;

/** What one frame took, ms but for `seconds`, and what was in it. */
export interface FrameTook {
  readonly seconds: number;
  /** All of the game's own code, and of that what it took to have the picture drawn. */
  readonly code: number;
  readonly draw: number;
  /** What the animals took to think, and to be moved. */
  readonly think: number;
  readonly move: number;
  /** Triangles seen and in shadows, and how often the chip was told to draw something. */
  readonly seen: number;
  readonly shade: number;
  readonly draws: number;
  /** How many of the animals are near enough to do anything, and how many are in the picture and big enough on it to be made out. */
  readonly active: number;
  readonly inView: number;
}

/** What came of one number of them. All but the first six are averages over the frames that counted. */
export interface Step extends Omit<FrameTook, 'seconds'> {
  readonly times: number;
  readonly animals: number;
  readonly frames: number;
  /** Frames a second over all of it; what the FPS display would have called the lowest, as it was mostly; and the longest frame, ms. */
  readonly fps: number;
  readonly low: number;
  readonly longest: number;
}

const ADDED = ['code', 'draw', 'think', 'move', 'seen', 'shade', 'draws', 'active', 'inView'] as const;
type Sums = Record<(typeof ADDED)[number], number>;
const nothing = (): Sums => ({ code: 0, draw: 0, think: 0, move: 0, seen: 0, shade: 0, draws: 0, active: 0, inView: 0 });

export class WildlifeSteps {
  /** One for each number of them that has been timed, and the last look without any. */
  readonly done: Step[] = [];
  again: Step | null = null;
  over = false;
  /** It was stopped, and didn't come to its end. */
  stopped = false;
  private at = 0;
  private looksAgain = false;
  private spent = 0;
  private counted = 0;
  private frames = 0;
  private longest = 0;
  private sums = nothing();
  private readonly pace = new FrameWindow();
  private readonly lows: number[] = [];

  /** `asks`: how many the place asks for. */
  constructor(readonly asks: number) {}

  /** So many times as many as the place asks for there are to be now, and how many that are. */
  get times(): number {
    return this.looksAgain ? 0 : TIMES[this.at];
  }

  get animals(): number {
    return this.of(this.times);
  }

  /** The most there will ever be. */
  get most(): number {
    return this.of(TIMES[TIMES.length - 1]);
  }

  /** What is drawn now is timed. */
  get counts(): boolean {
    return this.spent >= this.now.settles;
  }

  /** The last look without any. */
  get isLastLook(): boolean {
    return this.looksAgain;
  }

  /** Seconds it still goes on at the most. */
  get left(): number {
    if (this.over) return 0;
    const { settles, counts } = this.now, last = LAST_LOOK.settles + LAST_LOOK.counts;
    return Math.max(0, settles + counts - this.spent) + (this.looksAgain ? 0 : (TIMES.length - 1 - this.at) * (PACE.settles + PACE.counts) + last);
  }

  /** Frames a second over what has been timed of this step so far, or 0. */
  get fps(): number {
    return this.pace.average;
  }

  private get now(): { readonly settles: number; readonly counts: number } {
    return this.looksAgain ? LAST_LOOK : PACE;
  }

  private of(times: number): number {
    return Math.round(this.asks * times);
  }

  /** A frame with as many of them as there are to be. */
  frame(took: FrameTook): void {
    if (this.over) return;
    const { counts, sums, pace, lows } = this, { seconds } = took;
    this.spent += seconds;
    if (!counts) return;
    pace.add(seconds);
    this.frames += 1;
    this.counted += seconds;
    this.longest = Math.max(this.longest, seconds);
    for (const what of ADDED) sums[what] += took[what];
    // The display shows the longest frame of the last two seconds, and so does this, once for every two.
    if (this.counted >= WINDOW * (lows.length + 1)) lows.push(pace.lowest);
    if (this.counted >= this.now.counts) this.ends();
  }

  private ends(): void {
    const { frames, counted, longest, sums, lows, done } = this, n = Math.max(1, frames), mean = nothing();
    for (const what of ADDED) mean[what] = sums[what] / n;
    const step: Step = { ...mean, times: this.times, animals: this.animals, frames, fps: frames / counted, low: middle(lows.filter((l) => l > 0)) || 1 / longest, longest: longest * 1000 };
    this.spent = this.counted = this.frames = this.longest = 0;
    this.sums = nothing();
    lows.length = 0;
    this.pace.clear();
    if (this.looksAgain) {
      this.again = step;
      this.over = true;
      return;
    }
    done.push(step);
    const goesOn = this.at + 1 < TIMES.length && step.fps >= (TIMES[this.at + 1] > 1 ? LEAST : HOPELESS);
    if (goesOn) this.at += 1;
    else this.looksAgain = true;
  }

  /** No more. What has been timed so far stands. */
  stop(): void {
    if (this.over) return;
    this.over = this.stopped = true;
  }
}
