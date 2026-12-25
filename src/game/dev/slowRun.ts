/**
 * WHAT TAKES THE TIME? Asking a phone's graphics chip gets no answer, so the picture is drawn again and again from the
 * same spot with one part of it left out, and how much quicker it goes is what that part takes.
 *
 * A phone runs faster and slower by itself: Joshua's went from 34 ms a frame to 17 from one moment to the next with
 * nothing changed (recording of 2026-12-24). So the whole picture is timed before and after every part, each part is held
 * against those two alone, and all of it is done twice.
 *
 * Pure. `SlowBench.ts` runs it.
 */

/** Seconds at the start of each step that don't count, while the chip gets used to it, and seconds that do. */
export const SETTLES = 0.35, COUNTS = 0.9;
/** The fewest frames a step is judged by. */
export const FEWEST = 6;
/** A screen that shows sixty a second can't tell anything quicker than this from this, ms. */
export const SCREEN = 17.5;
export const ROUNDS = 2;

export interface SlowResult {
  readonly label: string;
  /** ms it takes, in each round. */
  readonly took: readonly number[];
  /** It went as fast as the screen without it, so it may take more than that. */
  readonly orMore: boolean;
}

export const middle = (list: readonly number[]): number => {
  const s = [...list].sort((a, b) => a - b), n = s.length;
  return n === 0 ? 0 : (s[(n - 1) >> 1] + s[n >> 1]) / 2;
};
const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

/** What `SlowBench.ts` runs and what the report is made of. */
export interface TimedRun {
  readonly labels: readonly string[];
  readonly over: boolean;
  /** Which part is to be left out of the next picture, or null for none. */
  readonly part: number | null;
  /** 0..1 */
  readonly done: number;
  /** It is only drawing, until the phone has settled. */
  readonly waiting: boolean;
  /** Every timing in the order it was taken, ms, and what was left out then (null: nothing). */
  readonly log: readonly { readonly part: number | null; readonly ms: number }[];
  readonly whole: { readonly usual: number; readonly best: number; readonly worst: number; readonly code: number };
  readonly results: readonly SlowResult[];
  frame(seconds: number, codeMs: number): void;
}

export class SlowRun implements TimedRun {
  readonly waiting = false;
  /** One after another: the whole picture (null) and between two of those a part to be left out. */
  private readonly steps: readonly (number | null)[];
  private readonly times: number[] = [];
  private at = 0;
  private spent = 0;
  private frames: number[] = [];
  private readonly code: number[] = [];

  constructor(readonly labels: readonly string[], rounds = ROUNDS) {
    const round = labels.flatMap((_, i): (number | null)[] => [i, null]);
    this.steps = [null, ...Array.from({ length: rounds }, () => round).flat()];
  }

  get over(): boolean {
    return this.at >= this.steps.length;
  }

  /** Which part is to be left out of the next picture, or null for none. */
  get part(): number | null {
    return this.steps[this.at] ?? null;
  }

  /** 0..1 */
  get done(): number {
    return (this.at + Math.min(1, this.spent / (SETTLES + COUNTS))) / this.steps.length;
  }

  /** A frame took this long, s, and the game's own code this much of it, ms. */
  frame(seconds: number, codeMs: number): void {
    if (this.over) return;
    if (this.spent >= SETTLES) {
      this.frames.push(seconds * 1000);
      if (this.part === null) this.code.push(codeMs);
    }
    this.spent += seconds;
    if (this.spent < SETTLES + COUNTS || this.frames.length < FEWEST) return;
    this.times.push(middle(this.frames));
    this.at += 1;
    this.spent = 0;
    this.frames = [];
  }

  /** Every timing in the order it was taken, ms, and what was left out then (null: nothing). A phone that changes speed by itself shows in these. */
  get log(): readonly { readonly part: number | null; readonly ms: number }[] {
    return this.times.map((ms, i) => ({ part: this.steps[i], ms }));
  }

  /** The whole picture, ms: in the middle, and at its quickest and slowest. */
  get whole(): { readonly usual: number; readonly best: number; readonly worst: number; readonly code: number } {
    const all = this.times.filter((_, i) => this.steps[i] === null);
    return { usual: middle(all), best: Math.min(...all), worst: Math.max(...all), code: middle(this.code) };
  }

  get results(): readonly SlowResult[] {
    return this.labels.map((label, part) => {
      const took: number[] = [];
      let orMore = false;
      this.steps.forEach((step, i) => {
        if (step !== part || this.times[i + 1] === undefined) return;
        took.push((this.times[i - 1] + this.times[i + 1]) / 2 - this.times[i]);
        orMore ||= this.times[i] < SCREEN;
      });
      return { label, took, orMore };
    });
  }
}

const byCost = (run: TimedRun): SlowResult[] => run.results.filter((r) => r.took.length > 0).sort((a, b) => mean(b.took) - mean(a.took));

export function slowHeadline(run: TimedRun, parts: ReadonlySet<string>): string {
  const first = byCost(run).find((r) => parts.has(r.label));
  return first === undefined ? 'Stopped too early to say' : `${first.label}: ${Math.max(0, mean(first.took)).toFixed(0)} of ${run.whole.usual.toFixed(0)} ms`;
}

/** The whole picture's times one after another, a line for each round: where they jump, the phone itself changed speed. */
function inOrder(run: TimedRun): string[] {
  const whole = run.log.filter((l) => l.part === null).map((l) => l.ms.toFixed(0)), lines: string[] = [];
  for (let i = 0; i < whole.length; i += 15) lines.push(`  ${whole.slice(i, i + 15).join(' ')}`);
  return ['THE WHOLE PICTURE, EVERY TIME IT WAS TIMED, ms', ...lines, 'EACH PART LEFT OUT, IN ORDER, ms without it', ...run.labels.map((label, part) => `  ${label.padEnd(34)}${run.log.filter((l) => l.part === part).map((l) => l.ms.toFixed(0).padStart(5)).join('')}`)];
}

/**
 * `swaps`: the parts that aren't left out but drawn another way, which may be quicker or slower.
 *
 * Kept to 75 letters across: what a phone held sideways shows without scrolling.
 */
export function slowWords(run: TimedRun, conditions: readonly (readonly [string, string])[], swaps: ReadonlySet<string> = new Set()): string {
  const { usual, best, worst, code } = run.whole;
  if (!Number.isFinite(best)) return 'Stopped before anything was measured.';
  const row = (name: string, value: string): string => `  ${name.padEnd(34)}${value}`;
  const swapped = byCost(run).filter((r) => swaps.has(r.label)), lost = run.over ? run.results.filter((r) => r.took.length === 0) : [];
  return [
    'WITHOUT IT, A PICTURE IS QUICKER BY', ...byCost(run).filter((r) => !swaps.has(r.label)).map((r) => {
      const ms = Math.max(0, mean(r.took)), each = r.took.map((t) => Math.max(0, t).toFixed(0)).join(' and ');
      return row(r.label, `${ms.toFixed(1).padStart(5)} ms${r.orMore ? ' or more' : ''}   (${each})`);
    }), '',
    ...(swapped.length === 0 ? [] : ['DRAWN ANOTHER WAY, A PICTURE IS', ...swapped.map((r) => {
      const ms = mean(r.took), each = r.took.map((t) => (t > 0 ? `-${t.toFixed(0)}` : `+${(-t).toFixed(0)}`)).join(' and ');
      return row(r.label, `${Math.abs(ms).toFixed(1).padStart(5)} ms ${Math.abs(ms) < 0.05 ? 'either way' : ms > 0 ? 'quicker' : 'slower'}   (${each})`);
    }), '']),
    ...(lost.length === 0 ? [] : ['THE PHONE CHANGED ITS SPEED EVERY TIME DURING', ...lost.map((r) => `  ${r.label}`), '']),
    'THE WHOLE PICTURE', row('Usually', `${usual.toFixed(1).padStart(5)} ms, ${(1000 / usual).toFixed(0)} FPS`), row('At its quickest and slowest', `${best.toFixed(1)} and ${worst.toFixed(1)} ms`),
    row('Of that, the game’s own code', `${code.toFixed(1).padStart(5)} ms`), '',
    ...conditions.map(([name, value]) => row(name, value)), '', ...inOrder(run), '',
    'They don’t add up to the whole: with one part gone, more of what is', 'behind it shows.',
  ].join('\n');
}
