/**
 * WHICH SHARE OF HER TOP SPEED SHE GOES AT.
 *
 * Normal is all of it and Slow a fixed share. ADAPTIVE begins at the precision
 * share. Once she has been travelling (sprinting, and really moving) for a
 * while without a break it eases up to the travel share, and back down when she
 * stops. A break shorter than `GRACE` is a slip of the thumb: the clock waits.
 *
 * Never more than 1, whatever the settings say: the world's top speeds stand.
 *
 * Pure.
 */
import type { MySettings } from '../mine';

/** Seconds a break may last without counting as one. */
export const GRACE = 0.33;
/** Slowing down again takes this share of the time speeding up does. */
export const BACK = 0.35;
const smooth = (t: number): number => t * t * (3 - 2 * t);

export class Gearbox {
  /** Seconds of travelling so far, and since it broke off. */
  private going = 0;
  private broken = 0;
  /** 0 at precision speed .. 1 at travel speed, before smoothing. */
  private up = 0;

  /** Once a frame, before she moves. The share of every top speed, for the movement code. */
  update(mine: MySettings, travelling: boolean, dt: number): number {
    if (mine.mode !== 'adaptive') {
      this.going = this.broken = this.up = 0;
      return mine.mode === 'slow' ? mine.slow / 100 : 1;
    }
    if (travelling) {
      this.broken = 0;
      this.going += dt;
    } else {
      this.broken += dt;
      if (this.broken > GRACE) this.going = 0;
    }
    // Setting off again on the way down doesn't stop the way down: the wait starts afresh.
    const waited = this.going >= mine.delay && this.broken <= GRACE;
    if (!waited) this.up = Math.max(0, this.up - dt / (mine.change * BACK));
    else if (travelling) this.up = Math.min(1, this.up + dt / mine.change);
    const low = mine.precision / 100, high = Math.max(low, mine.travel / 100);
    return Math.min(1, low + (high - low) * smooth(this.up));
  }

  /** 0..1: how far up from precision to travel speed she is. */
  get upToSpeed(): number {
    return smooth(this.up);
  }
}
