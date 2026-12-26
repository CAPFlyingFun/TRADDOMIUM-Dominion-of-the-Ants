/**
 * FRAMES A SECOND, LIVE: how many pictures were really drawn in the last half
 * second, counted, as Motherlands does it. Not an average that creeps after the
 * truth. Beside it the slowest moment of the last few seconds, which is what a
 * player feels as a hitch and a count hides. Pure.
 */
/** How often there is a new count, s. */
const EVERY = 0.5;
/** For how many counts the slowest moment is remembered: three seconds. */
const REMEMBERED = 6;
/** A frame longer than this, s, is the game having been put away, not a slow picture. */
const AWAY = 2;

export class FrameCount {
  /** Frames a second, and what it would be if every frame took as long as the slowest one did. 0 until there is something to say. */
  now = 0;
  slowest = 0;
  private frames = 0;
  private time = 0;
  private longest = 0;
  private skips = false;
  private readonly longestOnes: number[] = [];

  /** From the beginning: what was before doesn't count. */
  clear(): void {
    this.now = this.slowest = this.frames = this.time = this.longest = 0;
    this.longestOnes.length = 0;
  }

  /** The page went out of sight, or is back: the next frame reaches over that, however short it was, and is none. */
  away(): void {
    this.skips = true;
  }

  /** Once a frame, with what it really took, s. */
  add(rawDt: number): void {
    if (!(rawDt > 0)) return;
    const { skips } = this;
    this.skips = false;
    if (skips || rawDt > AWAY) return;
    this.frames += 1;
    this.time += rawDt;
    this.longest = Math.max(this.longest, rawDt);
    if (this.time < EVERY) return;
    this.now = this.frames / this.time;
    this.longestOnes.push(this.longest);
    if (this.longestOnes.length > REMEMBERED) this.longestOnes.shift();
    this.slowest = 1 / Math.max(...this.longestOnes);
    this.frames = this.time = this.longest = 0;
  }
}
