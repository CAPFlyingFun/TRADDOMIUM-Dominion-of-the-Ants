/**
 * THE STRESS TEST, FROM THE BUTTON TO THE REPORT. It holds the thumbs and the
 * camera still, keeps the screen awake, runs the test (`StressRun.ts`), shows it
 * (`RunCard.ts`) and leaves the world as it found it.
 */
import type * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { cockpit } from '../controls/cockpit';
import { RunCard, runName } from './RunCard';
import { StressRun, type StressRunOptions } from './StressRun';
import { progressWords } from './stressWords';

export interface StressBenchOptions {
  readonly scene: THREE.Scene;
  /** Where its line and its report go. */
  readonly ui: HTMLElement;
  readonly version: string;
  /** What a run that starts now stands on. */
  readonly setUp: () => StressRunOptions;
}

/** A frame longer than this, s, is no measure of how fast the game is. */
const AWAY = 4;
/** Milliseconds between two writes to the page: the page must not be what is measured. */
const EVERY = 250;

export class StressBench {
  private readonly card = new RunCard({ label: 'Stress test', again: 'Run again', onStop: () => this.stop(), onAgain: () => void this.start(), onDone: () => this.close() });
  private run: StressRun | null = null;
  private begun = false;
  private toldAt = -Infinity;
  private awake: WakeLockSentinel | null = null;

  constructor(private readonly options: StressBenchOptions) {
    document.addEventListener('visibilitychange', this.onAway);
  }

  /** Whether there is one on, or about to be. */
  get on(): boolean {
    return this.run !== null;
  }

  async start(): Promise<void> {
    this.clear();
    cockpit.testing = true;
    this.options.ui.classList.add('is-testing');
    this.options.ui.append(this.card.element);
    this.card.say(progressWords(null));
    const run = new StressRun(this.options.setUp());
    this.run = run;
    void this.stayAwake();
    await run.ready();
    // Stopped, or the world was left, while the models were on their way.
    if (this.run !== run) return;
    this.options.scene.add(run.group);
    run.begin();
    this.begun = true;
  }

  update(rawDt: number, dt: number, eye: WorldPoint, eyeHeight: number): void {
    const { run } = this;
    if (run === null || !this.begun) return;
    if (rawDt > AWAY) run.stop(`One frame took ${rawDt.toFixed(0)} seconds: the game was put away, or it froze.`);
    else run.update(rawDt, dt, eye, eyeHeight);
    if (run.report === '') {
      const now = performance.now(), { readout } = run;
      if (now - this.toldAt < EVERY) return;
      this.toldAt = now;
      this.card.say(progressWords(readout), readout.phase !== 'recovery');
      return;
    }
    this.card.show(run.headline, run.report, { name: `${runName('stress', this.options.version)}.txt`, text: run.report, type: 'text/plain' });
    this.clear();
  }

  private stop(): void {
    if (this.begun) this.run?.stop();
    else this.close();
  }

  /** The game was put away, or the phone locked: whatever is measured from here on is not the game. */
  private readonly onAway = (): void => {
    if (this.begun) this.run?.stop('The game was put away in the middle of it.');
  };

  /** Several minutes without a touch, and a phone would go to sleep. */
  private async stayAwake(): Promise<void> {
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (this.run === null) await lock.release();
      else this.awake = lock;
    } catch {
      // Not every browser can. It says so in the report if the phone does go to sleep.
    }
  }

  /** The insects are gone and the screen may sleep. */
  private clear(): void {
    this.run?.dispose();
    this.run = null;
    this.begun = false;
    void this.awake?.release();
    this.awake = null;
  }

  /** Back to the game. */
  private close(): void {
    this.clear();
    this.card.element.remove();
    this.options.ui.classList.remove('is-testing');
    cockpit.testing = false;
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.onAway);
    this.close();
    this.card.dispose();
  }
}
