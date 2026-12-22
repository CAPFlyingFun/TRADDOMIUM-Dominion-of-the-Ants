/**
 * LINING UP SOMEBODY ELSE'S CLOCK with ours, from messages that each arrive a
 * different amount late.
 *
 * The message that was held up least in the last few seconds is the best guide,
 * so that is the one we go by. The line then moves toward it gently: a jump here
 * would be seen as an ant that jumps.
 *
 * Pure.
 */

/** Long enough to hold a few well-behaved messages, short enough to follow a change of network. */
const WINDOW_MS = 3000;
/** How much faster or slower than real time the line may run while it catches up. */
const LEAN = 0.05;
/** Further out than this and leaning would take too long. */
const JUMP_MS = 300;

export class ClockLine {
  /** Our clock minus theirs, as used. */
  private lag = Number.NaN;
  private best = Infinity;
  private bestBefore = Infinity;
  private windowAt = 0;
  private movedAt = 0;

  /** A message stamped `theirs` arrived at `ours`. */
  hear(theirs: number, ours: number): void {
    const lag = ours - theirs;
    if (Number.isNaN(this.lag)) {
      this.lag = lag;
      this.best = lag;
      this.windowAt = ours;
      this.movedAt = ours;
      return;
    }
    if (ours - this.windowAt > WINDOW_MS) {
      this.bestBefore = this.best;
      this.best = lag;
      this.windowAt = ours;
    } else if (lag < this.best) this.best = lag;
    const off = Math.min(this.best, this.bestBefore) - this.lag;
    const step = Math.max(0, ours - this.movedAt) * LEAN;
    this.movedAt = ours;
    this.lag += Math.abs(off) > JUMP_MS ? off : Math.min(step, Math.max(-step, off));
  }

  get known(): boolean {
    return !Number.isNaN(this.lag);
  }

  /** What our clock said when theirs said this, had the message taken no extra time. */
  toOurs(theirs: number): number {
    return theirs + this.lag;
  }

  /** What their clock says now, running behind by the quickest trip we've seen. */
  toTheirs(ours: number): number {
    return ours - this.lag;
  }

  reset(): void {
    this.lag = Number.NaN;
    this.best = Infinity;
    this.bestBefore = Infinity;
  }
}
