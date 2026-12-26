/**
 * THE RECORDER, FROM THE BUTTON TO THE FILE. She plays on as ever while it runs: all there is to see is a small line at the
 * top with the seconds left. What it writes down is in `recording.ts`.
 */
import { cockpit } from '../controls/cockpit';
import type { PartTriangles, Moment } from './recording';
import { Recording, recordingFile, recordingHeadline, recordingWords } from './recording';
import { RunCard, runName } from './RunCard';

export interface RecorderOptions {
  /** Where its line and what came of it go. */
  readonly ui: HTMLElement;
  readonly version: string;
  /** How things are now, and how everything that doesn't change was set. */
  readonly moment: () => Moment;
  readonly setup: () => Readonly<Record<string, unknown>>;
}

/** A frame longer than this, s, is the game having been put away. */
const AWAY = 4;

export class Recorder {
  private readonly card = new RunCard({ label: 'Recording', again: 'Record again', onStop: () => this.now?.stop('Stopped by hand.'), onAgain: () => this.start(), onDone: () => this.close() });
  private now: Recording | null = null;
  private setup: Readonly<Record<string, unknown>> = {};

  constructor(private readonly options: RecorderOptions) {
    this.card.element.classList.add('is-recorder');
    document.addEventListener('visibilitychange', this.onAway);
  }

  start(): void {
    const { ui, version, setup, moment } = this.options;
    this.setup = { version, when: new Date().toString(), ...setup() };
    this.now = new Recording();
    const { rewrites, minimap } = moment();
    this.now.begin(rewrites, minimap);
    ui.append(this.card.element);
    cockpit.testing = false;
    this.tell();
  }

  /** Once a frame, with what it really took, s, and what the game's own code took in the one before, ms. */
  frame(rawDt: number, updateMs: number, drawMs: number): void {
    const { now } = this;
    if (now === null) return;
    if (rawDt > AWAY) this.onAway();
    else if (now.frame(rawDt, updateMs, drawMs)) now.take(this.options.moment());
    if (now.over) this.finish(now);
    else this.tell();
  }

  /** Whether the triangles of the next picture are to be counted by what they belong to. */
  get wantsTriangles(): boolean {
    return this.now?.wantsTriangles === true;
  }

  drawn(by: ReadonlyMap<string, PartTriangles>): void {
    this.now?.drawn(by);
  }

  private tell(): void {
    this.card.say(`Recording · ${this.now?.secondsLeft ?? 0}`);
  }

  private finish(recording: Recording): void {
    this.now = null;
    // She waits while the card is up, or she would fly on behind it.
    cockpit.testing = true;
    this.card.show(recordingHeadline(recording), recordingWords(recording), { name: `${runName('recording', this.options.version)}.json`, text: recordingFile(recording, this.setup), type: 'application/json' });
  }

  private readonly onAway = (): void => this.now?.stop('The game was put away in the middle of it.');

  /** Back to the game. What was recorded is let go. */
  close(): void {
    this.now = null;
    this.card.element.remove();
    cockpit.testing = false;
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.onAway);
    this.close();
    this.card.dispose();
  }
}
