/**
 * CRUISE CONTROL MINDS HER BREATH (Joshua, 2026-12-26). A locked run at March or Rush would sooner or later leave her with nothing. So when little is left she
 * goes on at the easy pace (`ants/paces.ts`), at which it comes back, until there is a good deal of it again, and then builds up to the pace that was picked, bit
 * by bit. The two marks lie far apart (`CRUISE`), so she changes once in some minutes and never to and fro. The pace that was picked stays picked.
 *
 * With a thumb on the stick it is hers to decide: only when nothing is left has she to slow down.
 *
 * Pure.
 */
import { CRUISE } from '../ants/feel';
import type { Ant } from '../ants/kinds';
import { easyPace, RUSH } from '../ants/paces';
import type { WorldSettings } from '../settings';

type Runner = Ant & { readonly stamina: number; readonly spent: boolean };

export class Cruise {
  /** She is saving her breath. */
  eases = false;
  private limit = RUSH;

  /** One frame on her feet. The most she may go at now, as a pace: 1 a creep .. 5 a rush, or between two. */
  most(her: Runner, locked: boolean, settings: WorldSettings, dt: number): number {
    const easy = easyPace(her, settings);
    if (!locked) {
      this.off();
      return her.spent ? easy : RUSH;
    }
    if (her.spent || her.stamina <= CRUISE.low) this.eases = true;
    else if (her.stamina >= CRUISE.back) this.eases = false;
    this.limit = this.eases ? Math.min(this.limit, easy) : Math.min(RUSH, this.limit + dt / CRUISE.up);
    return this.limit;
  }

  /** Not locked, or not on her feet. */
  off(): void {
    this.eases = false;
    this.limit = RUSH;
  }
}
