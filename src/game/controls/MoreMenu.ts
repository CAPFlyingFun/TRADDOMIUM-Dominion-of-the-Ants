/**
 * THE LITTLE MENU behind the button with the three dots: all that she could have in her hotbar and hasn't, to be used from here, and the way to arrange what lies where. Each looks as it does in a slot, because it is the same thing.
 *
 * It is only a picture: `Controls.ts` hears the taps.
 */
import { isAbilityId } from '../abilities/table';
import type { HotbarBox, SlotUse } from '../hotbar/contract';
import type { KeysBox } from '../keys/contract';
import { isAction } from '../keys/keys';
import { ICONS } from './icons';
import { laidOver } from './popup';
import { INSIDE_SLOT, UseButton } from './UseButton';
import { isThere } from './uses';

/** What a line of it is pressed as, before its own name. And the one that opens the tray her slots are filled from. */
export const DO = 'do-', EDIT = 'edit-slots';

export class MoreMenu {
  readonly element = document.createElement('button');
  readonly tray = document.createElement('div');
  isOpen = false;
  private lines: { readonly use: SlotUse; readonly view: UseButton }[] = [];
  private byKeys = false;

  constructor(private readonly bar: HotbarBox, private readonly keys: KeysBox, private readonly onOpen: (tray: DOMRect | null) => void) {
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
  }

  /** `byKeys`: with what is written on the keys that do the same. */
  open(on: boolean, byKeys = false): void {
    if (on === this.isOpen) return;
    this.isOpen = on;
    this.byKeys = byKeys;
    this.tray.hidden = !on;
    this.element.classList.toggle('is-on', on);
    this.element.setAttribute('aria-expanded', String(on));
    if (on) this.fill();
    else this.onOpen(null);
  }

  /** Once a frame. */
  show(): void {
    if (!this.isOpen) return;
    const uses = this.uses;
    // Something has come into her inventory or gone out of it.
    if (uses.length !== this.lines.length || uses.some((use, i) => use !== this.lines[i].use)) this.fill();
    for (const { use, view } of this.lines) view.show(use);
  }

  private get uses(): readonly SlotUse[] {
    return this.bar.spare.filter(isThere);
  }

  private fill(): void {
    const { tray, keys, byKeys } = this, slot = (button: string): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot';
      b.tabIndex = -1;
      b.dataset.button = button;
      b.innerHTML = INSIDE_SLOT;
      return b;
    };
    this.lines = this.uses.map((use) => {
      const b = slot(DO + use), key = b.querySelector('kbd') as HTMLElement, words = byKeys && !isAbilityId(use) && isAction(use) ? keys.wordsFor(use) : '', view = new UseButton(b);
      key.textContent = words;
      key.hidden = words === '';
      view.show(use);
      return { use, view };
    });
    const edit = slot(EDIT);
    edit.classList.add('is-edit');
    (edit.querySelector('.use-icon') as HTMLElement).innerHTML = ICONS.empty;
    (edit.querySelector('span') as HTMLElement).textContent = 'Edit slots';
    edit.setAttribute('aria-label', 'Choose what is in your hotbar');
    tray.replaceChildren(...this.lines.map(({ view }) => view.element), edit);
    laidOver(tray, this.element.getBoundingClientRect());
    this.onOpen(tray.getBoundingClientRect());
  }
}
