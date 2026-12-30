/**
 * THE LITTLE MENU behind the button with the three dots: what she does now and then and needs no button for all the time. Lying down, travelling, and what is
 * saved in her second stomach. Each looks as it does in a slot, because it is the same thing.
 *
 * It is only a picture: `Controls.ts` hears the taps.
 */
import { DEED_IDS, type DeedId } from '../hotbar/contract';
import type { KeysBox } from '../keys/contract';
import { cockpit } from './cockpit';
import { ICONS } from './icons';
import { laidOver } from './popup';
import { INSIDE_SLOT, UseButton } from './UseButton';

/** What a line of it is pressed as, before its own name. */
export const DO = 'do-';
const ORDER: readonly DeedId[] = ['bag', 'rest', 'reserve', 'travel'];

export class MoreMenu {
  readonly element = document.createElement('button');
  readonly tray = document.createElement('div');
  isOpen = false;
  private readonly lines = new Map<DeedId, UseButton>();

  constructor(private readonly keys: KeysBox, private readonly onOpen: (tray: DOMRect | null) => void) {
    const { element, tray } = this;
    element.type = 'button';
    element.className = 'more';
    element.tabIndex = -1;
    element.dataset.button = 'more';
    element.innerHTML = ICONS.more;
    element.setAttribute('aria-label', 'More');
    element.setAttribute('aria-expanded', 'false');
    tray.className = 'more-tray';
    tray.hidden = true;
    for (const id of ORDER.filter((d) => DEED_IDS.includes(d))) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot';
      b.tabIndex = -1;
      b.dataset.button = DO + id;
      b.innerHTML = INSIDE_SLOT;
      tray.append(b);
      this.lines.set(id, new UseButton(b));
    }
  }

  /** `byKeys`: with what is written on the keys that do the same. */
  open(on: boolean, byKeys = false): void {
    if (on === this.isOpen) return;
    this.isOpen = on;
    this.tray.hidden = !on;
    this.element.classList.toggle('is-on', on);
    this.element.setAttribute('aria-expanded', String(on));
    if (on) {
      this.show();
      for (const [id, { element }] of this.lines) {
        const key = element.querySelector('kbd') as HTMLElement, words = byKeys && id !== 'reserve' ? this.keys.wordsFor(id) : '';
        key.textContent = words;
        key.hidden = words === '';
      }
      laidOver(this.tray, this.element.getBoundingClientRect());
    }
    this.onOpen(on ? this.tray.getBoundingClientRect() : null);
  }

  /** Once a frame. */
  show(): void {
    if (!this.isOpen) return;
    for (const [id, line] of this.lines) line.show(id);
    const bag = this.lines.get('bag');
    if (bag !== undefined) bag.element.hidden = !cockpit.hasBag;
  }
}
