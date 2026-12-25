/**
 * THE STICK WHILE THE PHONE IS THE YOKE (Joshua, 2026-12-25). In tilt flight turning, climbing and diving are the phone's,
 * so all that is left for the stick is how fast, and it becomes a slider for that: at the bottom she hovers, at the top
 * she flies as fast as she can. As in a real plane it stays where it is left. That it looks like nothing else on the
 * screen is how the player can tell he is flying by tilt.
 *
 * A thumb takes hold of it wherever it lands and moves it by as much as it moves, so it never jumps to the thumb.
 *
 * Pure.
 */

/** So near the bottom is the bottom: hovering mustn't take a steady hand. */
const HOVERS = 0.05;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

export class Throttle {
  on = false;
  /** Where the slider is, 0 the bottom .. 1 the top. */
  at = 0;
  /** Where the thumb was last, points down the screen, or null with none on it. */
  private held: number | null = null;

  /** She is flying by tilt from now on, at this share of her speed. */
  begin(at: number): void {
    this.on = true;
    this.at = clamp(at);
    this.held = null;
  }

  end(): void {
    this.on = false;
    this.at = 0;
    this.held = null;
  }

  /** Where the thumb on it is and where it landed, points down the screen, or null. `travel`: how many it is from the bottom to the top. */
  feel(thumb: { readonly y: number; readonly fromY: number } | null, travel: number): void {
    if (thumb === null) {
      this.held = null;
      return;
    }
    // What went past an end is forgotten: coming back moves it at once.
    this.at = clamp(this.at + ((this.held ?? thumb.fromY) - thumb.y) / travel);
    this.held = thumb.y;
  }

  /** The share of her flying speed it asks for. */
  get share(): number {
    return this.at <= HOVERS ? 0 : (this.at - HOVERS) / (1 - HOVERS);
  }
}
