/**
 * THE HOTBAR ON THE SCREEN: her slots in a row, and over them the name of the page they are on, which turns it. What lies in them is `hotbar/Hotbar.ts`; what
 * each of them says of it is `UseButton.ts`. It is only a picture: `Controls.ts` hears the taps, as it does every button's.
 */
import { PAGE_IDS, SLOTS, type HotbarBox, type PageId } from '../hotbar/contract';
import type { ActionId, KeysBox } from '../keys/contract';
import type { Look } from './design';
import { INSIDE_SLOT, UseButton } from './UseButton';

export const PAGE_WORDS: Readonly<Record<PageId, string>> = { combat: 'Combat', survival: 'Survival', colony: 'Colony' };

export class HotbarView {
  readonly element = document.createElement('div');
  private readonly page = document.createElement('button');
  private readonly slots: UseButton[] = [];
  private slotsShown = 0;
  private named: PageId | null = null;

  constructor(private readonly bar: HotbarBox, private readonly keys: KeysBox) {
    const { element, page } = this;
    element.className = 'hotbar';
    page.type = 'button';
    page.className = 'hotbar-page';
    page.tabIndex = -1;
    page.dataset.button = 'page';
    page.innerHTML = `<span></span>${PAGE_IDS.map(() => '<i></i>').join('')}<kbd hidden></kbd>`;
    element.append(page);
    for (let i = 1; i <= SLOTS; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot';
      b.tabIndex = -1;
      b.dataset.button = `slot-${i}`;
      b.innerHTML = INSIDE_SLOT;
      element.append(b);
      this.slots.push(new UseButton(b));
    }
  }

  /** Once a frame. `shown`: how many slots there are to see, with their keys when they are pressed with those. */
  show(shown: number, byKeys: boolean, editing: boolean): void {
    const { page, pages } = this.bar.now;
    if (shown !== this.slotsShown) {
      this.slotsShown = shown;
      this.slots.forEach(({ element }, i) => { element.hidden = i >= shown; });
    }
    if (page !== this.named) {
      this.named = page;
      (this.page.querySelector('span') as HTMLElement).textContent = PAGE_WORDS[page];
      this.page.setAttribute('aria-label', `${PAGE_WORDS[page]}. Turn the page`);
      this.page.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('is-on', PAGE_IDS[i] === page));
    }
    for (let i = 0; i < shown; i++) this.slots[i].show(pages[page][i], editing);
    this.label(byKeys);
  }

  /** How she wants it to look (`design.ts`). */
  dress({ upright, bare }: Look): void {
    this.element.classList.toggle('is-upright', upright === true);
    this.element.classList.toggle('is-bare', bare === true);
  }

  /** What is written on their keys. Asked for again only when it can have changed. */
  private label(byKeys: boolean): void {
    const { keys } = this, now = byKeys ? keys.now : null;
    if (this.wrote === now) return;
    this.wrote = now;
    const say = (b: HTMLElement, action: ActionId): void => {
      const key = b.querySelector('kbd') as HTMLElement, words = byKeys ? keys.wordsFor(action) : '';
      key.textContent = words;
      key.hidden = words === '';
    };
    say(this.page, 'page');
    this.slots.forEach(({ element }, i) => say(element, `slot-${i + 1}` as ActionId));
  }
  private wrote: KeysBox['now'] | null = null;
}
