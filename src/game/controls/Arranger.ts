/**
 * WHAT LIES IN HER SLOTS, to be arranged while she plays (Joshua and ChatGPT, 2026-12-31: “Let players drag compatible abilities, items and shortcuts into any slot. Support swapping, clearing and replacing slots”). It opens when a slot is held for a moment,
 * from the little menu and from Edit controls, and shows a tray with all that could lie in one.
 *
 *   BY DRAGGING   from the tray into a slot; from one slot to another, and the two change places; out of the bar, and the slot is empty
 *   BY TAPS       for whoever can't drag: one thing in the tray and then a slot, or the other way round; or two slots, and they change places
 *
 * `hotbar/Hotbar.ts` says what may be changed, and when not: never in the middle of a fight. What a finger does is heard by `Controls.ts` and told here (`down`, `move`, `lift`).
 */
import type { HotbarBox, NoChange, SlotUse } from '../hotbar/contract';
import { laidOver } from './popup';
import { INSIDE_SLOT, UseButton, writeWord } from './UseButton';
import { isHushed, pictureOfUse, slotWordOf } from './uses';

/** What a thing in the tray is pressed as, before its own name; and the buttons it has. */
export const PICK = 'pick-', CLEAR = 'slots-clear', AFRESH = 'slots-standard', DONE = 'slots-done';
const SLOT = 'slot-';
const NO: Readonly<Record<NoChange, string>> = { fight: 'Not in the middle of a fight', locked: 'She can’t do that yet', unequipped: 'Equip that first', strange: 'That doesn’t go in here' };
const HOW = 'Drag something into a slot, or tap it and then a slot';
/** Points a finger may move until it drags. And with more than so many things in the tray they are smaller. */
const SLIPS = 9, MANY = 22;

/** What is taken hold of: a slot by its number from 0, or something in the tray. */
type Held = number | SlotUse;

export class Arranger {
  readonly element = document.createElement('div');
  /** What follows the finger. */
  readonly ghost = document.createElement('div');
  isOpen = false;
  private readonly words = document.createElement('p');
  private readonly row = document.createElement('div');
  private armed: Held | null = null;
  private drag: { readonly finger: number; readonly what: Held; readonly x: number; readonly y: number; moves: boolean } | null = null;
  /** One of its buttons, and the finger on it. */
  private pressed: { readonly finger: number; readonly button: string; readonly x: number; readonly y: number } | null = null;
  private over: HTMLElement | null = null;

  constructor(private readonly bar: HotbarBox, private readonly slots: HTMLElement, private readonly onOpen: (tray: DOMRect | null) => void) {
    const { element, words, row, ghost } = this;
    element.className = 'arranger';
    element.hidden = true;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-label', 'Your hotbar');
    const head = document.createElement('div');
    head.className = 'arranger-head';
    words.setAttribute('role', 'status');
    head.append(words, ...[[CLEAR, 'Empty it'], [AFRESH, 'Standard'], [DONE, 'Done']].map(([id, says]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.dataset.button = id;
      b.textContent = says;
      return b;
    }));
    row.className = 'arranger-row';
    element.append(head, row);
    ghost.className = 'slot arranger-ghost';
    ghost.hidden = true;
  }

  /** `at`: the slot it was opened from, which is taken hold of already. */
  open(at: number | null = null): void {
    this.isOpen = true;
    this.element.hidden = false;
    this.slots.classList.add('is-arranged');
    this.fill();
    this.arm(at);
    this.say(at === null ? HOW : 'What goes in this slot? Tap it, or drag it there');
    laidOver(this.element, this.slots.getBoundingClientRect());
    this.onOpen(this.element.getBoundingClientRect());
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.element.hidden = true;
    this.slots.classList.remove('is-arranged');
    this.arm(null);
    this.letGo();
    this.onOpen(null);
  }

  /** Is this button one of its own, or a slot while it is open? */
  owns(button: string): boolean {
    return this.isOpen && (button.startsWith(PICK) || button.startsWith(SLOT) || button === CLEAR || button === AFRESH || button === DONE);
  }

  /** Once a frame while it is open: what comes into her inventory comes into the tray. */
  show(): void {
    if (this.isOpen && this.drag === null && this.choices.join() !== this.filled) this.fill();
  }
  private filled = '';
  /** Of her inventory there is no word before its lesson. */
  private get choices(): readonly SlotUse[] {
    return this.bar.choices.filter((use) => !isHushed(use));
  }

  private fill(): void {
    const { choices, bar: { now }, row } = this;
    this.filled = choices.join();
    row.classList.toggle('is-many', choices.length > MANY);
    row.replaceChildren(...choices.map((use) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `slot${now.slots.includes(use) ? ' is-in' : ''}`;
      b.tabIndex = -1;
      b.dataset.button = PICK + use;
      b.innerHTML = INSIDE_SLOT;
      new UseButton(b).show(use, true);
      return b;
    }));
    this.arm(this.armed);
  }

  // ---- A finger, or a mouse -----------------------------------------------------------------------------------------

  down(finger: number, button: string, x: number, y: number): void {
    if (this.drag !== null) return;
    const what = this.whatIs(button);
    if (what === null) this.pressed = { finger, button, x, y };
    else this.drag = { finger, what, x, y, moves: false };
  }

  /** Is this the finger that has hold of something? */
  has(finger: number): boolean {
    return this.drag?.finger === finger || this.pressed?.finger === finger;
  }

  move(finger: number, x: number, y: number): void {
    const { drag, ghost } = this;
    if (drag === null || drag.finger !== finger) return;
    if (!drag.moves) {
      if (Math.hypot(x - drag.x, y - drag.y) < SLIPS) return;
      const use = this.useOf(drag.what);
      // There is nothing in that slot to be taken anywhere.
      if (use === null) return;
      drag.moves = true;
      this.arm(null);
      ghost.innerHTML = `<i class="use-icon">${pictureOfUse(use)}</i><span></span>`;
      writeWord(ghost, ghost.querySelector('span') as HTMLElement, slotWordOf(use));
      ghost.hidden = false;
    }
    ghost.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    this.light(this.slotAt(x, y));
  }

  /** `lifted`: it wasn't the phone that took it away. */
  lift(finger: number, button: string, x: number, y: number, lifted: boolean): void {
    const { drag, bar, pressed } = this;
    if (pressed?.finger === finger) {
      this.pressed = null;
      if (lifted && Math.hypot(x - pressed.x, y - pressed.y) < 2 * SLIPS) this.press(pressed.button);
    }
    if (drag === null || drag.finger !== finger) return;
    this.letGo();
    if (!lifted) return;
    if (!drag.moves) {
      this.tap(this.whatIs(button) ?? drag.what);
      return;
    }
    const to = this.slotAt(x, y), slot = to === null ? null : Number(to.dataset.button?.slice(SLOT.length)) - 1;
    if (typeof drag.what === 'number') {
      if (slot !== null) this.done(slot === drag.what ? null : bar.swap(drag.what, slot));
      // Beside the bar it is out of it. Back into the tray too.
      else if (!this.isBy(x, y)) this.done(bar.put(drag.what, null));
    } else if (slot !== null) this.done(bar.put(slot, drag.what));
  }

  private press(button: string): void {
    const { armed, bar } = this;
    if (button === DONE) this.close();
    else if (button === AFRESH) this.done(bar.reset());
    else if (button === CLEAR) {
      if (typeof armed === 'number') this.done(bar.put(armed, null));
      else this.say('Tap a slot first');
    }
  }

  private tap(what: Held): void {
    const { armed, bar } = this;
    if (armed === null || (typeof armed !== 'number' && typeof what !== 'number')) {
      this.arm(what);
      this.say(typeof what === 'number' ? 'Now tap what goes there, or another slot to swap' : 'Now tap the slot it goes in');
    } else if (armed === what) {
      this.arm(null);
      this.say(HOW);
    } else if (typeof armed === 'number') this.done(typeof what === 'number' ? bar.swap(armed, what) : bar.put(armed, what));
    else this.done(bar.put(what as number, armed));
  }

  private done(no: NoChange | null): void {
    this.arm(null);
    this.say(no === null ? HOW : NO[no]);
    this.fill();
  }

  // --------------------------------------------------------------------------------------------------------------------

  private whatIs(button: string): Held | null {
    return button.startsWith(PICK) ? button.slice(PICK.length) as SlotUse : button.startsWith(SLOT) ? Number(button.slice(SLOT.length)) - 1 : null;
  }

  private useOf(what: Held): SlotUse | null {
    return typeof what === 'number' ? this.bar.now.slots[what] : what;
  }

  private slotAt(x: number, y: number): HTMLElement | null {
    // Between two slots it is the one nearer by.
    for (const b of this.slots.querySelectorAll<HTMLElement>('.slot')) {
      const { left, top, right, bottom } = b.getBoundingClientRect();
      if (x >= left - 4 && x <= right + 4 && y >= top - 10 && y <= bottom + 10) return b;
    }
    return null;
  }

  /** So near the bar that she has only missed a slot. */
  private isBy(x: number, y: number): boolean {
    const { left, top, right, bottom } = this.slots.getBoundingClientRect();
    return x > left - 12 && x < right + 12 && y > top - 14 && y < bottom + 14;
  }

  private light(slot: HTMLElement | null): void {
    if (slot === this.over) return;
    this.over?.classList.remove('is-over');
    this.over = slot;
    slot?.classList.add('is-over');
  }

  private letGo(): void {
    this.drag = this.pressed = null;
    this.ghost.hidden = true;
    this.light(null);
  }

  private arm(what: Held | null): void {
    this.armed = what;
    const button = what === null ? '' : typeof what === 'number' ? `${SLOT}${what + 1}` : PICK + what;
    for (const b of [...this.slots.children, ...this.row.children] as HTMLElement[]) b.classList.toggle('is-armed', b.dataset.button === button);
    (this.element.querySelector(`[data-button="${CLEAR}"]`) as HTMLElement).classList.toggle('is-dim', typeof what !== 'number');
  }

  private say(words: string): void {
    this.words.textContent = words;
  }
}
