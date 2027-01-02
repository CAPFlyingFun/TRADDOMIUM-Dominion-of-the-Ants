/**
 * THE HOP, as a curve against time rather than a push against weight.
 *
 * How high, how long up, how long down and how far along are four separate
 * numbers of the world's (`settings.ts`), so each can be tuned without moving the
 * others, and the top is the same at any frame rate. It rises quickly and comes
 * down a little slower. Once she is back at the height she left, it is over, and
 * whatever is still under her is ordinary falling (`air.ts`).
 *
 * HOW FAR. A longer hop would carry a sprinting ant right across the screen. She
 * leaves at the speed she was going and the air slows her just enough to come
 * down within `reach`. A short or slow hop isn't slowed at all.
 *
 * OFF AN ANIMAL THAT GOES she goes on as fast as that did, and hops from there (Joshua, 2027-01-01: “preserving the host's movement momentum”).
 *
 * Pure.
 */
import { set, v3, type Vec3 } from '../vec';

export interface Hop {
  on: boolean;
  /** Seconds since she left, going up, and coming down. */
  t: number;
  up: number;
  down: number;
  /** cm above where she left. */
  height: number;
  /** How quickly she slows down along the way, per second. */
  slow: number;
  /** How fast what she hopped off was going, cm/s: that stays with her as long as she is up, and nothing slows it. */
  readonly taken: Vec3;
  /** The share of her top speed she came off at, and goes on paying for: 0 .. 1. */
  strain: number;
}

export const newHop = (): Hop => ({ on: false, t: 0, up: 0.1, down: 0.1, height: 0, slow: 0, taken: v3(), strain: 0 });

/** Leave the ground at `speed` cm/s along it, to come down no farther than `reach` cm away. */
export function beginHop(h: Hop, height: number, up: number, down: number, speed: number, reach: number, strain: number): void {
  h.on = true;
  h.t = 0;
  h.up = up;
  h.down = down;
  h.height = height;
  h.strain = strain;
  set(h.taken, 0, 0, 0);
  h.slow = slowing(speed, up + down, reach);
}

/** The slowing, per second, that turns `speed` kept for `seconds` into `reach`. 0 when it wouldn't get that far anyway. */
export function slowing(speed: number, seconds: number, reach: number): number {
  const share = reach / Math.max(1e-6, speed * seconds);
  if (share >= 1) return 0;
  // The distance covered is speed × (1 − e^−kT) / k. Halve the gap until k is right.
  let low = 0, high = 1 / share;
  for (let i = 0; i < 30; i++) {
    const x = (low + high) / 2;
    if ((1 - Math.exp(-x)) / x > share) low = x;
    else high = x;
  }
  return high / seconds;
}

/** cm above where she left, `t` seconds in. */
export function hopRise(h: Hop, t: number): number {
  if (t <= 0 || t >= h.up + h.down) return 0;
  const from = t < h.up ? (h.up - t) / h.up : (t - h.up) / h.down;
  return h.height * (1 - from * from);
}
