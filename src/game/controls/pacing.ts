/**
 * THE FIVE RINGS OF THE STICK, as in Galaxy Defenders: Motherlands (its
 * `input/pace.ts`), with this game's five paces in place of its four.
 *
 * How far the stick is pushed, whichever way, says what happens to her pace:
 *
 *   ring 0  the middle        she stops, as when the stick is let go
 *   ring 1  the inner ring    she eases DOWN a pace at a time, never below a creep
 *   ring 2  the middle ring   she HOLDS the pace she has
 *   ring 3  the next          she builds UP slowly
 *   ring 4  the outer ring    she builds UP quickly
 *
 * She builds up to the pace the player picked and never past it.
 * That choice is the player's: nothing here changes it. Choosing a slower one
 * while she is faster eases her down to it.
 *
 * The seconds are Motherlands' own, but for building up: an ant is quicker off
 * the mark than a person, so that takes her half as long.
 *
 * Pure.
 */
import { ringOf } from './thumbs';

export const PACING = Object.freeze({
  /** Seconds to change by one whole pace: easing down, building slowly, building quickly. */
  down: 0.7,
  slowUp: 0.75,
  fastUp: 0.3,
  /** Faster than she may be (a slower pace was chosen, or her breath ran out), she drops a pace in this many seconds. */
  tooFast: 1,
  /** The stick swung round by more than this (a cosine; 120 degrees) costs her a pace: nobody turns back at a full run. */
  turned: -0.5,
});

export class Pacing {
  /** 0 standing, 1 a creep .. 5 a rush, and anything between while she builds up or eases down. */
  level = 0;
  /** The ring the stick is in, 0 to 4. */
  ring = 0;
  private x = 0;
  private y = 0;

  /**
   * One frame. `x`, `y`: where the stick is, the rim at 1. `most`: the pace she
   * may build up to. Returns the pace she is asked for now.
   */
  step(x: number, y: number, most: number, dt: number): number {
    const reach = Math.hypot(x, y);
    this.ring = ringOf(reach);
    if (this.ring === 0) {
      this.level = 0;
      return 0;
    }
    const ux = x / reach, uy = y / reach;
    if (this.level > 1 && ux * this.x + uy * this.y < PACING.turned) this.level = Math.max(1, this.level - 1);
    this.x = ux;
    this.y = uy;
    // Any push at all sets her off at once.
    if (this.level < 1) this.level = 1;
    const was = this.level;
    if (this.ring === 1) this.level = Math.max(1, this.level - dt / PACING.down);
    else if (this.ring === 3) this.level += dt / PACING.slowUp;
    else if (this.ring === 4) this.level += dt / PACING.fastUp;
    // Too fast already: down from where she was, never building up meanwhile. Otherwise up to the most and no further.
    if (this.level > most) this.level = was > most ? Math.max(most, was - dt / PACING.tooFast) : most;
    return this.level;
  }

  /** She was carried along by something other than her feet (her wings): go on from there. */
  carryOn(level: number): void {
    this.level = level;
    this.ring = 0;
  }
}
