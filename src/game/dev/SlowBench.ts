/**
 * "WHAT'S SLOW?", FROM THE BUTTON TO THE REPORT. She stands still and the camera with her while parts of the picture
 * come and go for about a minute. What is timed and how is in `slowRun.ts`.
 */
import { cockpit } from '../controls/cockpit';
import { RunCard, runName } from './RunCard';
import { slowHeadline, SlowRun, slowWords } from './slowRun';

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
  readonly parts: () => readonly SlowPart[];
  /** Where she is and how everything is set, for the report. */
  readonly conditions: () => readonly (readonly [string, string])[];
}

/** A frame longer than this, s, is the game having been put away. */
const AWAY = 2;

export class SlowBench {
  private readonly card = new RunCard({ label: 'What’s slow?', again: 'Run again', onStop: () => this.finish(), onAgain: () => this.start(), onDone: () => this.close() });
  private run: SlowRun | null = null;
  private parts: readonly SlowPart[] = [];
  private conditions: readonly (readonly [string, string])[] = [];
  private out: number | null = null;
  private putBack: (() => void) | null = null;
  private said = -1;

  constructor(private readonly options: SlowBenchOptions) {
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
    this.run = new SlowRun(this.parts.map((p) => p.label));
    this.said = -1;
    this.options.ui.append(this.card.element);
    this.tell(this.run);
  }

  /** Once a frame, before the next picture: what the last one took, s, and the game's own code in it, ms. */
  frame(rawDt: number, codeMs: number): void {
    const { run } = this;
    if (run === null) return;
    if (rawDt > AWAY) {
      this.finish();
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
  private tell(run: SlowRun): void {
    const tenths = Math.floor(run.done * 10);
    if (tenths === this.said) return;
    this.said = tenths;
    this.card.say(`What’s slow? · ${tenths * 10}%`);
  }

  private stop(): void {
    this.leaveOut(null);
    this.run = null;
  }

  private finish(): void {
    const { run } = this;
    this.stop();
    if (run === null) return;
    const words = slowWords(run, this.conditions, new Set(this.parts.filter((p) => p.swap === true).map((p) => p.label))), title = `WHAT’S SLOW?\nTRADDOMIUM: Dominion of the Ants ${this.options.version}\n\n`;
    this.card.show(slowHeadline(run, new Set(this.parts.filter((p) => p.way !== true && p.swap !== true).map((p) => p.label))), words, { name: `${runName('slow', this.options.version)}.txt`, text: title + words, type: 'text/plain' });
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
