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
 * On a slow phone the others get simpler sooner, those farthest off first. They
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

/** 0 the whole model, 1 the same with fewer triangles, 2 a still shape, 3 the plainest one. */
export type Level = 0 | 1 | 2 | 3;

/** How tall one so many of her lengths away is, as a share of a picture seen at 60 degrees. */
export const shareAt = (lengths: number): number => 0.866 / lengths;

/** The share below which each level gives way to the next. */
const ENDS: readonly number[] = [shareAt(OTHERS.whole), shareAt(OTHERS.lighter), shareAt(OTHERS.simple)];
/** So much bigger again before she goes back, or she would flicker between the two. */
const BACK = 1.18;

/** What to draw one as, from what she was drawn as and how tall she came out. `detail` is `CrowdDetail.now`. */
export function levelOf(was: Level, share: number, detail = 1): Level {
  let level: number = was;
  while (level < 3 && share * detail < ENDS[level]) level += 1;
  while (level > 0 && share * detail > ENDS[level - 1] * BACK) level -= 1;
  return level as Level;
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
