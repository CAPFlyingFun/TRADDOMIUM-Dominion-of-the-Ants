/**
 * THE LITTLE MENU UNDER VIEW (Joshua, 2026-12-29: “Add Night Vision as a toggleable option under View, rather than adding another permanent HUD button”): how she sees. Through her own eyes or from behind her, and with Night Vision or
 * without. Each says whether it is on, and a tap changes it and leaves the menu open, so that one sees what it does and can take it back.
 *
 * It is only a picture: `Controls.ts` hears the taps. The key for View goes on changing the eyes at once.
 */
import { ICONS } from './icons';
import { laidOver } from './popup';

/** What a line of it is pressed as, before its own name. */
export const SEES = 'sees-';
export type SeesId = 'eyes' | 'night';
const LINES: readonly { readonly id: SeesId; readonly label: string; readonly icon: string }[] = [{ id: 'eyes', label: 'Her eyes', icon: ICONS.eye }, { id: 'night', label: 'Night Vision', icon: ICONS.night }];

export class ViewMenu {
  readonly tray = document.createElement('div');
  isOpen = false;
  private readonly lines = new Map<SeesId, HTMLButtonElement>();

  constructor(private readonly onOpen: (tray: DOMRect | null) => void) {
    const { tray } = this;
    tray.className = 'more-tray view-tray';
    tray.hidden = true;
    for (const { id, label, icon } of LINES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot view-line';
      b.tabIndex = -1;
      b.dataset.button = SEES + id;
      b.innerHTML = `${icon}<span>${label}</span>`;
      tray.append(b);
      this.lines.set(id, b);
    }
  }

  /** `over`: the button it belongs to. */
  open(on: boolean, over: DOMRect | null = null): void {
    if (on === this.isOpen) return;
    this.isOpen = on;
    this.tray.hidden = !on;
    if (on && over !== null) laidOver(this.tray, over);
    this.onOpen(on ? this.tray.getBoundingClientRect() : null);
  }

  show(now: Readonly<Record<SeesId, boolean>>): void {
    for (const [id, b] of this.lines) {
      if (b.getAttribute('aria-pressed') === String(now[id])) continue;
      b.setAttribute('aria-pressed', String(now[id]));
      b.classList.toggle('is-on', now[id]);
    }
  }
}
