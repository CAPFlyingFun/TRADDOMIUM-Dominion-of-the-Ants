/**
 * ONE THAT LIES IN WAIT: it sits quite still at its own place, hungry or not, and lets them come. Only who comes near enough for its rush has anything to fear, and gets the same sign as from one that runs (`RunnerMind.ts`), whose parts these
 * are. It goes after nobody. When it has missed, or eaten, or was driven off, it goes back to its place and sits there again.
 *
 * WHO WATCHES IT can't tell whether it has seen anybody: until somebody is within its reach it is after nobody (`after`), and nobody has to be kept from it.
 *
 * It has no body in the game yet, as the one that runs.
 *
 * Pure. The server runs this file.
 */
import type { Known } from './Mind';
import { RunnerMind } from './RunnerMind';

/** cm at its mean size: no farther than this from its own place it is there. */
const THERE = 1.5;

export class AmbushMind extends RunnerMind {
  protected override chases(k: Known, dt: number): boolean {
    this.hunting = 0;
    this.after = null;
    this.eyes = k;
    this.lurks(dt);
    return true;
  }

  protected override idles(dt: number): void {
    this.eyes = this.after = null;
    this.lurks(dt);
  }

  /** At its own place it sits, and from anywhere else it goes there. */
  private lurks(dt: number): void {
    const { seat: { at }, n, size, tread } = this;
    if (this.fromHome(tread.at) > THERE * size) {
      this.begins('walks');
      this.wants = n.walks * size;
      if (tread.walks(at, this.wants, n.turns, dt)) return;
    }
    this.begins('stands');
    this.stays(dt);
  }
}
