/**
 * WHAT THE SMALL MAP COSTS, for the performance display and the reports (Joshua, 2026-12-26): how often it is drawn, how long that takes, and all the
 * time it takes in a second, with what is worked out for it: where everything is, the ground laid under it, and more of that ground made.
 *
 * Safari's clock goes by whole milliseconds, so a single reading says 0 or 1. Over a second and more they come to the right
 * sum, and only those are shown.
 *
 * Pure.
 */
export interface Spent {
  /** Since the game began: how often it was drawn, and ms. */
  readonly draws: number;
  readonly drawMs: number;
  readonly allMs: number;
}

/** So long is counted together, ms. */
const TOGETHER = 2_000;

export class MapCost implements Spent {
  draws = 0;
  drawMs = 0;
  allMs = 0;
  /** What the last two seconds in which it was seen came to: ms for a draw (the last there were, while she stands), draws a second, and ms a second for all of it. */
  lately = { each: 0, draws: 0, all: 0 };
  private from: Spent & { readonly at: number } | null = null;

  /** Once a frame. `seen`: it is there, and nothing lies over it. */
  pass(now: number, seen: boolean): void {
    const { from, draws, drawMs, allMs } = this;
    if (!seen || from === null) this.from = seen ? { at: now, draws, drawMs, allMs } : null;
    else if (now - from.at >= TOGETHER) {
      const n = draws - from.draws, seconds = (now - from.at) / 1000;
      this.lately = { each: n === 0 ? this.lately.each : (drawMs - from.drawMs) / n, draws: n / seconds, all: (allMs - from.allMs) / seconds };
      this.from = { at: now, draws, drawMs, allMs };
    }
  }

  /** `0.12 ms a draw, 8 draws and 3.1 ms a second`. */
  get words(): string {
    const { each, draws, all } = this.lately;
    return `${each.toFixed(2)} ms a draw, ${draws.toFixed(0)} draws and ${all.toFixed(1)} ms a second`;
  }
}
