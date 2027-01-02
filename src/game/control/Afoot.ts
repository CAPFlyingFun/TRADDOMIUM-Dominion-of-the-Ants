/**
 * WHICH ANIMAL SHE HAS HER FEET ON, and not only for a moment (Joshua, 2026-12-31: “Brief accidental contact should not initiate riding”). Once a frame it is told what she stands on. To step from one part of it to the next, or over a hair, is no break.
 *
 * Pure.
 */
import { RIDE } from './ride';

const { stands: STANDS, slips: SLIPS } = RIDE.rides;

export class Afoot {
  private name: string | null = null;
  private stood = 0;
  private missed = 0;

  sees(on: string | null, dt: number): void {
    if (on !== null && on === this.name) {
      this.stood += dt;
      this.missed = 0;
    } else if (on !== null) {
      this.name = on;
      this.stood = this.missed = 0;
    } else if ((this.missed += dt) > SLIPS) this.name = null;
  }

  /** The one her feet are on just now, for however short a while, or null. */
  get touches(): string | null {
    return this.missed <= SLIPS ? this.name : null;
  }

  /** The one she has stood on for long enough, or null. */
  get on(): string | null {
    return this.stood >= STANDS && this.missed <= SLIPS ? this.name : null;
  }
}
