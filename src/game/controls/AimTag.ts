/** THE WORDS OVER A THING OUT IN THE WORLD that she could use: `Seed · 8.4 mg` (`aim/Highlight.ts` says what and where). It is put there after the camera, in the same frame, so that it keeps to the thing. */
import type { Tag } from '../aim/Highlight';

/** Points: half a letter, how high it is, and how far from what it is about. */
const LETTER = 3.6, TALL = 20, APART = 6;

export class AimTag {
  readonly element = document.createElement('div');
  private words = '';

  constructor() {
    this.element.className = 'aim-tag';
    this.element.hidden = true;
  }

  /** `wide`, `high`: how big the screen is, in points. `cross`: how far down the crosshair stands, 0..1, and how big it is; it stays free. Null: there is none. */
  put(tag: Tag | null, { wide, high }: { readonly wide: number; readonly high: number }, cross: { readonly at: number; readonly round: number } | null): void {
    const { element } = this;
    if (element.hidden !== (tag === null)) element.hidden = tag === null;
    if (tag === null) return;
    if (tag.words !== this.words) element.textContent = this.words = tag.words;
    element.classList.toggle('is-strong', tag.strong);
    const x = tag.x * wide, y = tag.y * high;
    // Where its upper edge comes to lie. On the crosshair it would be in the way: then it is right over that or right under it, whichever is nearer.
    let top = tag.hangs ? y + APART : y - APART - TALL;
    if (cross !== null) {
      const over = cross.at * high - cross.round - TALL, under = cross.at * high + cross.round;
      if (Math.abs(x - wide / 2) < cross.round + tag.words.length * LETTER && top > over && top < under) top = top - over < under - top ? over : under;
    }
    element.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px) translateX(-50%)`;
  }
}
