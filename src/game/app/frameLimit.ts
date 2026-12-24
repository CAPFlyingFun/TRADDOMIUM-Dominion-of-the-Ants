/**
 * NO MORE FRAMES THAN SHE ASKED FOR, so a phone stays cooler and lasts longer. A
 * screen shows a new picture only on its own beat, sixty times a second on most
 * phones, so a limit is kept by letting beats go by: every other one for thirty.
 *
 * What is due is counted from when the last one was due and not from when it
 * came, or a beat that is a little early would be let go and the next be late.
 * Pure.
 */
/** A beat this much too early still counts, ms: beats are not that even. */
const EARLY = 3;

export class FrameLimit {
  private due = -Infinity;

  /** Is it time for the next one? `now` in ms, and frames a second, or `null` for every beat. */
  take(now: number, limit: number | null): boolean {
    if (limit === null) return true;
    const apart = 1000 / limit;
    if (now < this.due - EARLY) return false;
    // Far behind, it starts afresh: no rush of frames to make up for lost ones.
    this.due = now - this.due > apart ? now + apart : this.due + apart;
    return true;
  }
}
