/**
 * THE HOTBAR ON THE SCREEN: her ten slots, in a row, in two, or in two columns (`rowsOf` in `places.ts`). What lies in them is `hotbar/Hotbar.ts`; what
 * each of them says of it is `UseButton.ts`. It is only a picture: `Controls.ts` hears the taps, as it does every button's.
 */
import { SLOTS, type HotbarBox } from '../hotbar/contract';
import type { ActionId, KeysBox } from '../keys/contract';
import type { Look } from './design';
import { rowsOf } from './places';
import { INSIDE_SLOT, UseButton } from './UseButton';
import { isHushed } from './uses';

export class HotbarView {
  readonly element = document.createElement('div');
  private readonly slots: UseButton[] = [];
  private wrote: KeysBox['now'] | null | undefined = undefined;

  constructor(private readonly bar: HotbarBox, private readonly keys: KeysBox) {
    const { element } = this;
    element.className = 'hotbar';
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

  /** Once a frame. `byKeys`: with what is written on their keys. `calm`: they are being arranged, and lie there as if all of it could be used. */
  show(byKeys: boolean, calm: boolean): void {
    const { slots } = this.bar.now;
    this.slots.forEach((view, i) => {
      const use = slots[i];
      view.show(use === null || (!calm && isHushed(use)) ? null : use, calm);
    });
    this.label(byKeys);
  }

  /** How she wants it to look (`design.ts`), and how they lie. */
  dress(look: Look): void {
    const { classList } = this.element, { across, down } = rowsOf({ looks: { hotbar: look } });
    classList.toggle('is-upright', across < down);
    classList.toggle('is-double', across === 5);
    classList.toggle('is-bare', look.bare === true);
  }

  /** What is written on their keys, or under a thumb only which one it is. Asked for again only when it can have changed. */
  private label(byKeys: boolean): void {
    const { keys } = this, now = byKeys ? keys.now : null;
    if (this.wrote === now) return;
    this.wrote = now;
    this.slots.forEach(({ element }, i) => {
      const key = element.querySelector('kbd') as HTMLElement, words = byKeys ? keys.wordsFor(`slot-${i + 1}` as ActionId) : String(i + 1);
      key.textContent = words;
      key.hidden = words === '';
      key.classList.toggle('is-number', !byKeys);
    });
  }
}
