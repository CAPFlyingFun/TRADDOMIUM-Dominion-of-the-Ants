/**
 * OTHER ANTS, BY HOW FAR OFF THEY ARE.
 *
 * Joshua, 2026-12-23: past so many body lengths another ant fades, and then she
 * isn't drawn at all, as the crowds in Anthill Airways. In body lengths and not
 * centimetres, so that it goes for any insect: the lengths of whichever of the
 * two is bigger. By the smaller one's, ants would vanish at the feet of a beetle.
 *
 * It is measured from her and not from the camera: zooming out hides nobody.
 *
 * What each is drawn as is `engine/fauna/detailLevel.ts`. On a slow phone the
 * others get simpler sooner, those farthest off first. They
 * never fade sooner: a player with a slow phone must see an enemy coming from as
 * far as anybody.
 *
 * Pure.
 */
import { OTHERS } from '../settings';

/** Where one fades from and is gone, cm, for two insects so long. */
export function fadeReach(theirs: number, mine: number): { readonly from: number; readonly gone: number } {
  const length = Math.max(theirs, mine);
  return { from: OTHERS.fadeFrom * length, gone: OTHERS.goneAt * length };
}

/** How much detail the others get just now: 1 all of it, less on a phone that can't keep up. */
export class CrowdDetail {
  now = 1;
  private wait = 0;

  /** Once a frame. `fps` is the live count, 0 while there is none; `others` how many are drawn. */
  update(fps: number, others: number, dt: number): void {
    if (others === 0) {
      this.now = 1;
      this.wait = 0;
      return;
    }
    this.wait += dt;
    if (this.wait < OTHERS.every || fps <= 0) return;
    this.wait = 0;
    if (fps < OTHERS.slow) this.now = Math.max(OTHERS.least, this.now * 0.85);
    else if (fps > OTHERS.quick) this.now = Math.min(1, this.now * 1.08);
  }
}
