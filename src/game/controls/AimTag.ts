/** THE WORDS OVER A THING OUT IN THE WORLD that she could use: `Seed · 8.4 mg` (`aim/Highlight.ts` says what and where). It is put there after the camera, in the same frame, so that it keeps to the thing. */
import type { Tag } from '../aim/Highlight';
import type { Box } from './AnimalTags';
import type { Crosshair } from './Crosshair';

/** Points: half a letter, how high it is, how far from what it is about, what goes round the words aside, and what the words of the crosshair take beside it. */
const LETTER = 3.6, TALL = 20, APART = 6, ROUND = 9, SAID = 24;

/** Writes them, with the part of them in a colour of its own that says that something is too heavy for her alone. */
export function writeWords(into: HTMLElement, words: string, heavy = ''): void {
  const at = heavy === '' ? -1 : words.indexOf(heavy);
  if (at < 0) {
    into.textContent = words;
    return;
  }
  const part = document.createElement('em');
  part.textContent = heavy;
  into.replaceChildren(words.slice(0, at), part, words.slice(at + heavy.length));
}

export class AimTag {
  readonly element = document.createElement('div');
  /** What it takes of the glass just now, points, or null: there are no words. */
  box: Box | null = null;
  private words = '';

  constructor() {
    this.element.className = 'aim-tag';
    this.element.hidden = true;
  }

  /** `wide`, `high`: how big the screen is, in points. `cross`: how far down the crosshair stands, 0..1, how big it is, and what it says; all of that stays free. Null: there is none. */
  put(tag: Tag | null, { wide, high }: { readonly wide: number; readonly high: number }, cross: { readonly at: number; readonly round: number; readonly said?: Crosshair['said'] } | null): void {
    const { element } = this;
    if (element.hidden !== (tag === null)) element.hidden = tag === null;
    if (tag === null) {
      this.box = null;
      return;
    }
    if (tag.words !== this.words) writeWords(element, this.words = tag.words, tag.heavy);
    element.classList.toggle('is-strong', tag.strong);
    const x = tag.x * wide, y = tag.y * high;
    // Where its upper edge comes to lie. On the crosshair or its words it would be in the way: then it is right over that or right under it, whichever is nearer.
    let top = tag.hangs ? y + APART : y - APART - TALL;
    if (cross !== null) {
      const { at, round, said = null } = cross, over = at * high - round - TALL - (said?.over === true ? SAID : 0), under = at * high + round + (said?.over === false ? SAID : 0);
      if (Math.abs(x - wide / 2) < Math.max(round, (said?.wide ?? 0) / 2) + tag.words.length * LETTER && top > over && top < under) top = top - over < under - top ? over : under;
    }
    const half = tag.words.length * LETTER + ROUND;
    this.box = { left: x - half, right: x + half, top, bottom: top + TALL };
    element.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px) translateX(-50%)`;
  }
}
