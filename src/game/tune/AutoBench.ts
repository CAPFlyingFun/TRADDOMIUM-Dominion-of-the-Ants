/**
 * AUTOMATIC SETTINGS, FROM THE BUTTON TO THE ANSWER. She stands still and the camera with her while settings come and go
 * in the picture. What is tried and what comes of it is in `autoRun.ts`.
 *
 * WHERE SHE STANDS is what is measured: a nest or outside (`places.ts`). What she is shown and may keep is what comes of both.
 *
 * NOTHING IS WRITTEN DOWN UNTIL SHE KEEPS IT. What is tried is only worn (`MineBox.attempt`), so a game that is stopped,
 * put away or shut in the middle comes back with the settings it had. So does one who opens the menu, dies, or is moved out of
 * the nest she is measured in.
 */
import { cockpit } from '../controls/cockpit';
import { RunCard, runName } from '../dev/RunCard';
import type { MineBox } from '../mine';
import { AutoRun, triedOf, tuneHeadline, tuneWords, TUNED, wordOf, type Tried, type TuneResult } from './autoRun';
import { measuredOf, sharperIn, tableText, tunedTable, tunedWords, UNSEEN, withMeasured, type Spot, type Tuned, type TunePlace } from './places';

export interface AutoBenchOptions {
  readonly ui: HTMLElement;
  readonly version: string;
  readonly mine: MineBox;
  /** Dots a point the screen has. */
  readonly most: () => number;
  /** Where she is now: she can only be measured where she stays. */
  readonly spot: () => Spot;
  /** Has everything that was asked for come, and is it in the picture? */
  readonly ready: () => boolean;
  /** Where she is and how all is set as it begins, for the report. */
  readonly conditions: () => readonly (readonly [string, string])[];
  /** A word to the player, when there is no answer to show. */
  readonly say: (words: string) => void;
}

/** A frame longer than this, s, is the game having been put away. */
const AWAY = 2;

export class AutoBench {
  private readonly card: RunCard;
  private run: AutoRun | null = null;
  /** What she had, for as long as something else is worn. */
  private before: Tried | null = null;
  private place: TunePlace = 'outside';
  /** All that is known now, and what comes of it, for as long as she hasn't said whether to keep it. */
  private found: Tuned | null = null;
  private worn: Tried | null = null;
  private conditions: readonly (readonly [string, string])[] = [];
  private said = '';

  constructor(private readonly options: AutoBenchOptions) {
    this.card = new RunCard({ label: 'Automatic settings', again: 'Put back', done: 'Keep', onStop: () => this.giveUp(), onAgain: () => this.close(), onDone: () => this.keep() });
    this.card.element.classList.add('is-recorder', 'is-auto');
    document.addEventListener('visibilitychange', this.onAway);
  }

  get on(): boolean {
    return this.run !== null;
  }

  start(): void {
    this.close();
    const { mine, most, spot, say } = this.options, before = triedOf(mine.now), { place, why } = spot();
    if (place === null) {
      say(why);
      return;
    }
    cockpit.testing = true;
    this.place = place;
    this.before = before;
    this.run = new AutoRun({ start: before, goal: mine.now.holdFps, keep: mine.now.autoLocks, unseen: UNSEEN[place], most: most() });
    this.said = '';
    this.conditions = this.options.conditions();
    this.options.ui.append(this.card.element);
    this.wear();
  }

  /** Once a frame, before the next picture: what the last one took, s. */
  frame(rawDt: number): void {
    const { run } = this;
    if (run === null) return;
    if (rawDt > AWAY || cockpit.panelOpen || this.options.spot().place !== this.place) {
      this.giveUp();
      return;
    }
    run.frame(rawDt, this.options.ready());
    if (run.result === null) this.wear();
    else this.show(run, run.result);
  }

  private wear(): void {
    const ask = this.run?.ask;
    if (ask == null) return;
    this.put(ask.set);
    // The page is written to as seldom as can be: it mustn't be what is timed.
    const words = `Measuring ${this.place === 'nest' ? 'the nest' : 'outside'} · ${ask.words}`;
    if (words === this.said) return;
    this.said = words;
    this.card.say(words);
  }

  private put(set: Tried): void {
    if (set === this.worn) return;
    this.worn = set;
    this.options.mine.attempt(set);
  }

  private show(run: AutoRun, result: TuneResult): void {
    const { version, mine } = this.options, had = this.before as Tried, tuned = withMeasured(mine.tuned.now, this.place, measuredOf(result, Date.now(), version.split(' ')[0]), had, mine.now.autoLocks), used = tuned.used as Tried;
    this.run = null;
    this.found = tuned;
    this.put(used);
    // What was found here isn't always what she gets: the other place may need less.
    const same = TUNED.every(({ id }) => wordOf(id, used) === wordOf(id, result.settings));
    const note = tunedWords(tuned, result.goal), words = `${tableText(tunedTable(tuned, sharperIn(tuned, mine.now)))}\n\n${tuneWords(result, this.conditions, same ? 'CHANGED' : 'FOUND HERE')}`, title = `AUTOMATIC SETTINGS\nTRADDOMIUM: Dominion of the Ants ${version}\n\n${tuneHeadline(result)}\n${note}\n\n`;
    const log = run.log.map((l) => `${l.ms.toFixed(1).padStart(6)} ms  ${l.words}`).join('\n');
    this.card.show(tuneHeadline(result), words, { name: `${runName('auto-settings', version)}.txt`, text: `${title}${words}\n\nEVERY TIMING\n${log}\n`, type: 'text/plain' }, note);
  }

  private keep(): void {
    const { found, before } = this, { mine } = this.options;
    if (found !== null && before !== null) {
      const { holdFps, maxFps } = mine.now;
      mine.tuned.keep(found);
      // Fewer than she asked for just now can't be what she wants there to be at most.
      mine.keepTried({ ...found.used, ...(maxFps !== 'none' && Number(maxFps) < holdFps ? { maxFps: 'none' } : {}) }, before);
      this.before = null;
    }
    this.close();
  }

  private giveUp(): void {
    if (this.run === null) return;
    this.close();
    this.options.say('Stopped. Your settings are as they were');
  }

  private readonly onAway = (): void => this.giveUp();

  /** Gone, with her settings as they were unless she has kept the new ones. */
  close(): void {
    const { before } = this;
    if (before !== null) this.options.mine.attempt(before);
    else if (this.found === null && this.run === null) return;
    this.run = this.before = this.found = this.worn = null;
    this.card.element.remove();
    cockpit.testing = false;
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.onAway);
    this.close();
    this.card.dispose();
  }
}
