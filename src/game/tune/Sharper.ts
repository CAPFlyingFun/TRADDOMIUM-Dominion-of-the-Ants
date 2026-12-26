/**
 * A LITTLE SHARPER DEEP IN THE NEST, where a phone has less to do, and never so that it is seen to change. Only once she has
 * been in there for a while, a twentieth of a dot at a time, and on her way out it is back before anything outside can be seen
 * (numbers: `SHARPER_INSIDE`). How far it may go was measured in there (`places.ts`). Auto sharpness finds that by itself, and
 * is left alone. Pure.
 */
import type { MySettings } from '../mine';
import { SHARPER_INSIDE } from '../settings';
import { sharperIn, type Tuned } from './places';

const { after, up, back } = SHARPER_INSIDE;

export class Sharper {
  /** Dots a point on top of what she has set. */
  more = 0;
  private room = 0;
  private within = 0;
  private since = 0;
  private mine: MySettings | null = null;
  private tuned: Tuned | null = null;

  /** Once a frame. `deep`: nothing outside is drawn, nor soon will be. Is `more` another now? */
  update(dt: number, deep: boolean, mine: MySettings, tuned: Tuned): boolean {
    const was = this.more;
    if (mine !== this.mine || tuned !== this.tuned) {
      this.mine = mine;
      this.tuned = tuned;
      const sharp = sharperIn(tuned, mine);
      this.room = sharp === null ? 0 : Number.parseFloat(sharp) - Number.parseFloat(mine.sharpness);
      // She has set something herself. That is to be seen at once.
      if (this.room === 0) this.more = 0;
    }
    this.within = deep ? this.within + dt : 0;
    this.since += dt;
    const to = this.within >= after ? this.room : 0, { step, every } = to > this.more ? up : back;
    if (to !== this.more && this.since >= every) {
      this.since = 0;
      this.more = Number((to > this.more ? Math.min(to, this.more + step) : Math.max(to, this.more - step)).toFixed(2));
    }
    return this.more !== was;
  }

  /** At once: something is going to be timed. */
  rest(): void {
    this.more = this.within = this.since = 0;
  }
}
