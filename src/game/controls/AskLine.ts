/**
 * TOO HEAVY FOR HER ALONE (Joshua, 2026-12-29): the line that says how many ants it takes, at the top of the screen for as long as what she has hold of lies there and can't be lifted, and right under it
 * the button that asks for them. One tap is the order `carry` for everybody near (`orders/Signals.ts`). Where the button was then stands what has come of it for a while: who is on the way, or that nobody
 * is near enough and where there are some. Still too few after that, and she can ask again.
 *
 * It is only a picture. While the wheel is open it makes way: there the same thing stands in the middle. It stands under the messages, and where she has put those, it is as well (`beside`).
 */
import { lackWords } from '../carry/weight';
import type { FarId } from '../orders/contract';
import type { Signals } from '../orders/Signals';

/** ms that what has come of it stays there. */
const STAYS = 7000;

export class AskLine {
  readonly element = document.createElement('div');
  private comes = '';
  private until = 0;
  private shown = '';
  /** What it was about, by name: about something else there is nothing to say yet. */
  private about = '';

  /** `far`: how far behind her they are to keep, as she has set it. `beside`: the line for messages. */
  constructor(private readonly signals: () => Signals, far: () => FarId, private readonly beside: HTMLElement | null = null) {
    const { element } = this;
    element.className = 'hud-heavy';
    element.hidden = true;
    element.innerHTML = '<span role="status"></span><em role="status" hidden></em><button type="button" class="ask-help" tabindex="-1">Ask for help</button>';
    element.querySelector('button')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      const signals = this.signals();
      signals.far = far();
      this.says(signals.asks());
    });
  }

  /** Once a frame. Writes to the page only when something has changed. `rests`: something else is on the screen. */
  show(rests: boolean, now = performance.now()): void {
    // Moved, there is room for one of the two.
    const signals = this.signals(), { beside } = this, isMoved = beside !== null && beside.style.position !== '', lacks = rests || signals.isOpen || (isMoved && beside?.hidden === false) ? null : signals.lacks;
    if (lacks !== null && lacks.name !== this.about) {
      this.about = lacks.name;
      this.comes = '';
    }
    if (signals.comes !== '') {
      this.says(signals.comes, now);
      signals.comes = '';
    }
    if (now > this.until) this.comes = '';
    const { comes, element } = this, shown = lacks === null ? '' : `${lackWords(lacks)}|${comes}`;
    if (shown === this.shown) return;
    this.shown = shown;
    element.hidden = lacks === null;
    if (lacks === null) return;
    element.style.cssText = beside?.style.cssText ?? '';
    const part = (tag: string): HTMLElement => element.querySelector(tag) as HTMLElement;
    part('span').textContent = lackWords(lacks);
    part('em').textContent = comes;
    part('em').hidden = comes === '';
    part('button').hidden = comes !== '';
  }

  private says(words: string, now = performance.now()): void {
    if (words === '') return;
    this.comes = words;
    this.until = now + STAYS;
  }
}
