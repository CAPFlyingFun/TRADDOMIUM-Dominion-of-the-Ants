/**
 * "WHAT'S SLOW?", FROM THE BUTTON TO THE REPORT. She stands still and the camera with her while parts of the picture
 * come and go for about a minute. What is timed and how is in `slowRun.ts`.
 *
 * BEFORE IT TIMES ANYTHING every part is left out once, one to a picture. The chip builds a shader the first time it is drawn with, and that is long for a phone. All of them at once was a standstill of some seconds, which was then
 * taken for the game having been put away: the first try always failed (Joshua, 2026-12-30).
 */
import { cockpit } from '../controls/cockpit';
import { RunCard, runName } from './RunCard';
import { slowHeadline, SlowRun, slowWords, type TimedRun } from './slowRun';
import { SteadyRun } from './steadyRun';

export interface SlowPart {
  readonly label: string;
  /** Leaves it out from now on, and returns how to put it back. */
  readonly without: () => () => void;
  /** Not a thing in the picture, but a way of drawing all of it. It isn't named as the slowest part. */
  readonly way?: boolean;
  /** Not left out but drawn another way, which may be quicker or slower. */
  readonly swap?: boolean;
}

export interface SlowBenchOptions {
  readonly ui: HTMLElement;
  readonly version: string;
  /** What it is called, and its files. */
  readonly name: string;
  readonly file: string;
  /** All of it at one speed of the phone's: worth the wait where the parts are small (`steadyRun.ts`). */
  readonly steady: boolean;
  readonly parts: () => readonly SlowPart[];
  /** Everything is as it was, however it ended. What was only made for it can go. */
  readonly onOver?: () => void;
  /** Where she is and how everything is set, for the report. */
  readonly conditions: () => readonly (readonly [string, string])[];
}

/** A frame longer than this, s, was no picture of this game's but the phone being busy with something else, and isn't counted. That the game has been put away the page says itself (`onAway`). */
const AWAY = 2;

export class SlowBench {
  private readonly card: RunCard;
  private run: TimedRun | null = null;
  private parts: readonly SlowPart[] = [];
  private conditions: readonly (readonly [string, string])[] = [];
  private out: number | null = null;
  private putBack: (() => void) | null = null;
  /** Which part is being got ready, and null once all of them are. */
  private readying: number | null = null;
  private skips = false;
  private said = '';

  constructor(private readonly options: SlowBenchOptions) {
    this.card = new RunCard({ label: options.name, again: 'Run again', onStop: () => this.finish(), onAgain: () => this.start(), onDone: () => this.close() });
    // Its line stands where the recorder's does, under the compass, which stays: it is one of the parts.
    this.card.element.classList.add('is-recorder');
    document.addEventListener('visibilitychange', this.onAway);
  }

  get on(): boolean {
    return this.run !== null;
  }

  start(): void {
    this.stop();
    cockpit.testing = true;
    this.parts = this.options.parts();
    this.conditions = this.options.conditions();
    const labels = this.parts.map((p) => p.label);
    this.run = this.options.steady ? new SteadyRun(labels) : new SlowRun(labels);
    this.said = '';
    this.readying = 0;
    this.options.ui.append(this.card.element);
    this.tell(this.run);
  }

  /** Once a frame, before the next picture: what the last one took, s, and the game's own code in it, ms. */
  frame(rawDt: number, codeMs: number): void {
    const { run } = this;
    if (run === null) return;
    if (this.readying !== null) {
      // The picture after the last of them is still long, and it is the first that would count.
      const next = this.readying < this.parts.length ? this.readying : null;
      this.leaveOut(next);
      this.readying = next === null ? null : next + 1;
      this.tell(run);
      this.skips = next === null;
      return;
    }
    if (this.skips || rawDt > AWAY) {
      this.skips = false;
      return;
    }
    run.frame(rawDt, codeMs);
    if (run.over) {
      this.finish();
      return;
    }
    if (run.part !== this.out) this.leaveOut(run.part);
    this.tell(run);
  }

  private leaveOut(part: number | null): void {
    this.putBack?.();
    this.out = part;
    this.putBack = part === null ? null : this.parts[part].without();
  }

  /** The page is written to as seldom as can be: it mustn't be what is measured. */
  private tell(run: TimedRun): void {
    const { readying } = this, words = `${this.options.name} · ${readying !== null ? `getting ready, ${Math.max(1, readying)} of ${this.parts.length}` : `${Math.floor(run.done * 10) * 10}%${run.waiting ? ' · letting your phone settle' : ''}`}`;
    if (words === this.said) return;
    this.said = words;
    this.card.say(words);
  }

  private stop(): void {
    this.leaveOut(null);
    if (this.run !== null) this.options.onOver?.();
    this.run = null;
  }

  private finish(): void {
    const { run } = this;
    this.stop();
    if (run === null) return;
    const words = slowWords(run, this.conditions, new Set(this.parts.filter((p) => p.swap === true).map((p) => p.label))), title = `${this.options.name.toUpperCase()}\nTRADDOMIUM: Dominion of the Ants ${this.options.version}\n\n`;
    this.card.show(slowHeadline(run, new Set(this.parts.filter((p) => p.way !== true && p.swap !== true).map((p) => p.label))), words, { name: `${runName(this.options.file, this.options.version)}.txt`, text: title + words, type: 'text/plain' });
  }

  private readonly onAway = (): void => this.finish();

  close(): void {
    this.stop();
    this.card.element.remove();
    cockpit.testing = false;
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.onAway);
    this.close();
    this.card.dispose();
  }
}
