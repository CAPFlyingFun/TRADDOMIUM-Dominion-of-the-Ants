/**
 * WHAT ELSE A BIG BUTTON CAN DO (Joshua and ChatGPT, 2026-12-31): held for a moment (`HOLD` in `settings.ts`), one that can be set to several things opens them beside it. They stay when the finger lifts. A tap on one of them sets the button to that and puts them
 * away, and so does a tap on the button itself, which does nothing else then, or anywhere else. What it is set to is kept for this creature (`hotbar/Hotbar.ts`).
 *
 * It is only a picture: `Controls.ts` hears the taps.
 */
import type { BigId, Choice } from '../hotbar/sets';
import { ICONS } from './icons';
import { laidOver } from './popup';

/** What a choice is pressed as, before its own name. */
export const SET = 'set-';
const PICTURES: Readonly<Record<string, string>> = { carry: ICONS.box, collect: ICONS.bag };

export class Submenu {
  readonly element = document.createElement('div');
  /** The button it is open for, or null. */
  at: BigId | null = null;

  constructor(private readonly onOpen: (tray: DOMRect | null) => void) {
    this.element.className = 'submenu';
    this.element.setAttribute('role', 'menu');
    this.element.hidden = true;
  }

  /** `now`: what the button is set to. `over`: where that is. */
  open(button: BigId, choices: readonly Choice[], now: string, over: DOMRect): void {
    const { element } = this;
    this.at = button;
    element.dataset.of = button;
    element.replaceChildren(...choices.map(({ id, word, says, icon, tint }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `slot${id === now ? ' is-there' : ''}`;
      b.tabIndex = -1;
      b.dataset.button = SET + id;
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', String(id === now));
      b.setAttribute('aria-label', `${word}. ${says}`);
      // Each sting has a sign and a colour of its own (`data/stings.json`).
      b.innerHTML = `<i class="use-icon"${tint === undefined ? '' : ` style="color:${tint}"`}>${(icon === undefined ? undefined : ICONS[icon as keyof typeof ICONS]) ?? PICTURES[id] ?? ICONS.hexagon}</i><span>${word}</span>`;
      return b;
    }));
    element.hidden = false;
    laidOver(element, over, 'aside');
    this.onOpen(element.getBoundingClientRect());
  }

  close(): void {
    if (this.at === null) return;
    this.at = null;
    this.element.hidden = true;
    this.onOpen(null);
  }
}
