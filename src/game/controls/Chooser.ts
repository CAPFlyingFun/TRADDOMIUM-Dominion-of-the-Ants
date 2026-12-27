/**
 * WHAT GOES IN THIS SLOT? It opens when a slot, or the big button, is held for a moment while there is nothing else for it to do, and shows what she could have
 * there. A tap puts it in, a tap on another slot lets the two change places. `hotbar/Hotbar.ts` says what may be changed, and when not.
 *
 * It is only a picture: `Controls.ts` hears the taps.
 */
import { isAbilityId } from '../abilities/table';
import type { HotbarBox, NoChange, SlotUse } from '../hotbar/contract';
import { ICONS } from './icons';
import { laidOver } from './popup';
import { INSIDE_SLOT, UseButton } from './UseButton';

/** What a choice is pressed as, before its own name; and what the one is called that empties the slot. */
export const PICK = 'pick-';
const EMPTY = 'nothing';

const NO: Readonly<Record<NoChange, string>> = { fight: 'Not in the middle of a fight', locked: 'She can’t do that yet', unequipped: 'Equip that first' };

/** Which slot of the page that shows, from 0, or the big button. */
export type Spot = number | 'main';

export class Chooser {
  readonly element = document.createElement('div');
  /** What it is open for, or null. */
  at: Spot | null = null;
  private readonly words = document.createElement('p');
  private readonly row = document.createElement('div');

  constructor(private readonly bar: HotbarBox, private readonly onOpen: (tray: DOMRect | null) => void) {
    const { element, words, row } = this;
    element.className = 'chooser';
    element.hidden = true;
    row.className = 'chooser-row';
    words.setAttribute('role', 'status');
    element.append(words, row);
  }

  /** `over`: the control it is for. */
  open(at: Spot, over: DOMRect): void {
    const { bar: { now, choices }, element, row } = this, there = at === 'main' ? now.main : now.pages[now.page][at];
    this.at = at;
    this.say(at === 'main' ? 'Your main attack' : 'What goes in this slot? Tap another slot to swap');
    const make = (use: SlotUse | null): HTMLElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `slot${use === there ? ' is-there' : ''}`;
      b.tabIndex = -1;
      b.dataset.button = PICK + (use ?? EMPTY);
      b.innerHTML = INSIDE_SLOT;
      if (use === null) {
        (b.querySelector('.use-icon') as HTMLElement).innerHTML = ICONS.empty;
        (b.querySelector('span') as HTMLElement).textContent = 'Empty';
      } else new UseButton(b).show(use, true);
      return b;
    };
    row.replaceChildren(...choices.filter((use) => at !== 'main' || isAbilityId(use)).map(make), ...(at === 'main' || there === null ? [] : [make(null)]));
    element.hidden = false;
    laidOver(element, over);
    this.onOpen(element.getBoundingClientRect());
  }

  close(): void {
    if (this.at === null) return;
    this.at = null;
    this.element.hidden = true;
    this.onOpen(null);
  }

  /** One of its own was tapped: `pick-bite`. */
  pick(name: string): void {
    const { at, bar } = this, use = name.slice(PICK.length);
    if (at === null) return;
    if (at === 'main') this.done(isAbilityId(use) ? bar.setMain(use) : null);
    else this.done(bar.put(bar.now.page, at, use === EMPTY ? null : use as SlotUse));
  }

  /** Another slot was tapped: the two change places. The same one again: never mind. */
  swap(slot: number): void {
    const { at, bar } = this;
    if (typeof at === 'number' && at !== slot) this.done(bar.swap(bar.now.page, at, slot));
    else this.close();
  }

  private done(no: NoChange | null): void {
    if (no === null) this.close();
    else this.say(NO[no]);
  }

  private say(words: string): void {
    this.words.textContent = words;
  }
}
