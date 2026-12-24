/**
 * AS SHARP AS THE FRAME RATE ALLOWS. Joshua's idea (2026-12-23): she says how
 * many frames a second she wants held, and the picture gets a little softer
 * when there are fewer and a little sharper when there is room, 0.05 at a time.
 *
 * A step up is always a guess: a screen that shows sixty a second says sixty
 * whether the chip is half idle or just managing. So it is tried, and if the
 * frames drop it is taken back, and the next try waits longer. Pure.
 */
import { SHARPNESS_AUTO } from '../settings';

/** A frame longer than this, s, is something being loaded or the game having been put away, and says nothing about how sharp the picture may be. */
const HITCH = 0.5;
/** Unless there are so many of them one after another. */
const TOO_MANY = 3;
/** Frames left out after a change: the picture is being made anew in another size. */
const SETTLE = 2;
/** Fewest frames to judge by. */
const FEWEST = 6;

const { least, start, step, stride, every, slow, fair, quick, tries } = SHARPNESS_AUTO;
const round = (n: number): number => Math.round(n * 100) / 100;

export class HoldFps {
  /** Dots a point, along a side. */
  now: number;
  private skip = SETTLE;
  private frames = 0;
  private time = 0;
  private longest = 0;
  private hitches = 0;
  /** How long it has been as it is, s, and in how many counts. */
  private since = 0;
  private counts = 0;
  /** Counts in a row that were too slow. */
  private slowOnes = 0;
  /** The last step, up or down, whether one up has held, and how long the next one up waits. */
  private last = 0;
  private held = false;
  private wait: number = tries.first;
  /** As soft as it may get just now. */
  private floor: number = least;

  constructor(from: number = start) {
    this.now = round(Math.max(least, from));
  }

  /** Once a frame, with what it really took, s. `target`: frames a second to hold. `most`: dots a point the screen has. `fewest`: as soft as it may get. */
  add(rawDt: number, target: number, most: number, fewest: number = least): number {
    this.floor = Math.min(most, Math.max(least, fewest));
    if (this.now < this.floor) this.now = round(this.floor);
    if (this.now > most) this.now = round(Math.max(least, most));
    if (!(rawDt > 0)) return this.now;
    this.since += Math.min(rawDt, HITCH);
    this.hitches = rawDt > HITCH ? this.hitches + 1 : 0;
    if (this.hitches > 0) {
      this.clear();
      if (this.hitches >= TOO_MANY) {
        this.hitches = 0;
        this.change(-stride, most);
      }
      return this.now;
    }
    if (this.skip > 0) {
      this.skip -= 1;
      return this.now;
    }
    this.frames += 1;
    this.time += rawDt;
    this.longest = Math.max(this.longest, rawDt);
    if (this.time < every || this.frames < FEWEST) return this.now;
    // Without the slowest of them, or every hitch would soften the picture.
    this.judge((this.frames - 1) / (this.time - this.longest) / target, most);
    return this.now;
  }

  /** `rate`: how fast it is, 1 being just what she wants. */
  private judge(rate: number, most: number): void {
    this.clear(0);
    this.counts += 1;
    if (rate < slow) {
      this.slowOnes += 1;
      const failed = this.last > 0 && this.since < tries.proven;
      // One slow count may be chance, unless it is far too slow or a step up has just been tried.
      if (this.slowOnes < 2 && !failed && rate > slow * 0.9) return;
      if (failed) this.wait = Math.min(tries.longest, this.wait * 2);
      this.change(failed ? -this.last : rate < 0.75 ? -stride : -step, most);
      return;
    }
    this.slowOnes = 0;
    if (this.last > 0 && this.counts >= 2 && !this.held) {
      this.held = true;
      // One that held may have been luck. A few in a row, and it goes on as fast as at first.
      this.wait = Math.max(tries.first, this.wait / 4);
    }
    // While one step after another holds there is no need to wait long for the next.
    if (rate < fair || this.counts < 2 || this.since < (rate > quick || this.held ? this.wait : Math.max(this.wait, tries.unsure))) return;
    this.change(rate > 1.5 ? stride : step, most);
  }

  private change(by: number, most: number): void {
    const next = round(Math.min(Math.max(this.floor, most), Math.max(this.floor, this.now + by)));
    if (next === this.now) return;
    this.last = round(next - this.now);
    this.now = next;
    this.since = this.counts = this.slowOnes = 0;
    this.held = false;
    this.clear();
  }

  private clear(skip = SETTLE): void {
    this.skip = skip;
    this.frames = this.time = this.longest = 0;
  }
}
