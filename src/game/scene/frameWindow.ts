/**
 * THE LAST TWO SECONDS OF FRAMES: the average and the slowest frames a second in them, from how long each frame really took.
 * The average is frames by the time they took, not an average of rates, which a few quick frames would flatter. Time the game
 * was put away isn't in it. Pure.
 */
/** s. */
export const WINDOW = 2;
/** A frame longer than this, s, is the game having been put away: whatever was before it no longer counts. */
const AWAY = 1;

export class FrameWindow {
  private readonly took: number[] = [];
  private sum = 0;
  private skips = false;

  /** Once a frame, with what it really took, s. */
  add(rawDt: number): void {
    if (!(rawDt > 0)) return;
    if (this.skips || rawDt > AWAY) {
      this.skips = false;
      this.clear();
      return;
    }
    this.took.push(rawDt);
    this.sum += rawDt;
    while (this.took.length > 1 && this.sum - this.took[0] >= WINDOW) this.sum -= this.took.shift() as number;
  }

  /** The page went out of sight, or is back: the next frame reaches over that, however short it was, and is none. */
  away(): void {
    this.clear();
    this.skips = true;
  }

  clear(): void {
    this.took.length = 0;
    this.sum = 0;
  }

  /** Seconds there are in it: under `WINDOW` right after the start. */
  get filled(): number {
    return this.sum;
  }

  /** Frames a second over all of it, or 0 while it is empty. */
  get average(): number {
    return this.took.length === 0 ? 0 : this.took.length / this.sum;
  }

  /** What it would be if every frame took as long as the longest in it. */
  get lowest(): number {
    return this.took.length === 0 ? 0 : 1 / Math.max(...this.took);
  }
}
