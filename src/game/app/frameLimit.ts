/**
 * NO MORE FRAMES THAN SHE ASKED FOR, so a phone stays cooler and lasts longer. A
 * screen shows a new picture only on its own beat, sixty times a second on most
 * phones, so a limit is kept by letting beats go by: every other one for thirty.
 *
 * Beats come a little early or late. If the time for the next picture fell just
 * where a beat is due, some of them would be let go by for a millisecond and the
 * one after be late: 17 ms, then 50, on Joshua's phone for seconds on end, and thirty
 * frames a second that look like twenty. So a beat counts when it is the nearest one,
 * and that time moves along with the beats, until it lies in their middle.
 * Pure.
 */
/** How much of a beat's being late is taken over into when the next one is due. */
const FOLLOWS = 0.1;

export class FrameLimit {
  private due = -Infinity;
  private last = NaN;
  /** From one beat of the screen to the next, ms. */
  private beat = 1000 / 60;

  /** Is it time for the next one? `now` in ms, and frames a second, or `null` for every beat. Asked on every beat. */
  take(now: number, limit: number | null): boolean {
    const gap = now - this.last;
    this.last = now;
    // A long gap is mostly a picture that took long, and only a screen's own beat if it stays.
    if (gap > 0) this.beat = Math.max(4, this.beat + (gap - this.beat) * (gap < this.beat ? 0.3 : 0.03));
    if (limit === null) return true;
    const apart = 1000 / limit, late = now - this.due;
    if (late < -Math.min(this.beat, apart) / 2) return false;
    // Far behind, it starts afresh: no rush of frames to make up for lost ones.
    this.due = late > apart ? now + apart : this.due + apart + late * FOLLOWS;
    return true;
  }
}
