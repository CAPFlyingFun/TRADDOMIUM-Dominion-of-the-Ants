/**
 * A TEST WITH ANIMALS OF ITS OWN, FROM THE BUTTON TO THE REPORT: the stress test
 * (`StressRun.ts`) and the wildlife test (`WildlifeRun.ts`). It holds the thumbs
 * and the camera still, keeps the screen awake, runs the test, shows it
 * (`RunCard.ts`) and leaves the world as it found it.
 */
import type * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { cockpit } from '../controls/cockpit';
import { RunCard, runName } from './RunCard';

/** What it runs. */
export interface BenchRun {
  readonly group: THREE.Object3D;
  /** All it needs is here. */
  ready(): Promise<void>;
  begin(): void;
  /** Once a frame. `rawDt` is what the frame really took; `dt` is what the world was moved on by. */
  update(rawDt: number, dt: number, eye: WorldPoint, eyeHeight: number): void;
  /** No more of them. The report may take a moment yet. `note`: why, if it wasn't her. */
  stop(note?: string): void;
  /** How it is getting on, in a line, and whether there is still anything to stop. */
  readonly progress: string;
  readonly canStop: boolean;
  /** All of what came of it, once it is over, or ''. And that in one line. */
  readonly report: string;
  readonly headline: string;
  /** What it means, in a sentence or two, and what of the report is to be read under that. Left out: nothing more, and all of it. */
  readonly means?: string;
  readonly shown?: string;
  dispose(): void;
}

export interface StressBenchOptions {
  readonly scene: THREE.Scene;
  /** Where its line and its report go. */
  readonly ui: HTMLElement;
  readonly version: string;
  /** What it is called, and its files. And what stands there until the first of its animals can come. */
  readonly name: string;
  readonly file: string;
  readonly waits: string;
  /** A run, for where she stands now. */
  readonly setUp: () => BenchRun;
  /** Its animals are gone, however it ended. Whatever was set otherwise for it is put back here. */
  readonly onOver?: () => void;
}

/** A frame longer than this, s, is no measure of how fast the game is. */
const AWAY = 4;
/** Milliseconds between two writes to the page: the page must not be what is measured. */
const EVERY = 250;

export class StressBench {
  private readonly card: RunCard;
  private run: BenchRun | null = null;
  private begun = false;
  private toldAt = -Infinity;
  private awake: WakeLockSentinel | null = null;

  constructor(private readonly options: StressBenchOptions) {
    this.card = new RunCard({ label: options.name, again: 'Run again', onStop: () => this.stop(), onAgain: () => void this.start(), onDone: () => this.close() });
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
    this.card.say(this.options.waits);
    const run = this.options.setUp();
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
      const now = performance.now();
      if (now - this.toldAt < EVERY) return;
      this.toldAt = now;
      this.card.say(run.progress, run.canStop);
      return;
    }
    this.card.show(run.headline, run.shown ?? run.report, { name: `${runName(this.options.file, this.options.version)}.txt`, text: run.report, type: 'text/plain' }, run.means);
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

  /** The animals are gone and the screen may sleep. */
  private clear(): void {
    if (this.run !== null) {
      this.run.dispose();
      this.options.onOver?.();
    }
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
