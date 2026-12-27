/**
 * WHICH KEY DOES WHAT, for the player to say: a second page of Settings → Controls. She taps what is on a key now, or the empty place beside it, and presses the
 * key it shall be, or a button of the mouse, or turns its wheel. If that did something else before, she is told what has lost it.
 *
 * While it waits for a key nothing else hears of one. Esc is how to leave it, and Delete how to have none.
 */
import type { ActionId, KeyCode, KeysBox } from '../keys/contract';
import { isKeyCode, keyWords } from '../keys/keys';
import { ACTION_GROUPS, ACTION_WORDS } from '../keys/words';
import { heading, saying } from './widgets';

const HOW = 'Tap a key and press the one you want instead. A mouse button or the wheel will do too.';
/** A wheel that is still turning from scrolling the page isn't an answer, ms. */
const WHEEL_AFTER = 500;
/** A click comes no later than so long after the press it belongs to, ms. */
const CLICK_AFTER = 700;

interface Place {
  readonly action: ActionId;
  readonly nth: 0 | 1;
  readonly button: HTMLButtonElement;
}

export class KeysPage {
  private readonly places: Place[] = [];
  private readonly note = saying(HOW);
  /** The one that waits for a key, and since when. */
  private waits: Place | null = null;
  private since = 0;
  /** When a press was the answer: the click that comes after it is no new question. */
  private answeredAt = -Infinity;
  private readonly off: () => void;

  constructor(into: HTMLElement, private readonly keys: KeysBox) {
    this.note.setAttribute('role', 'status');
    this.note.classList.add('keys-note');
    into.append(this.note);
    for (const { label, actions } of ACTION_GROUPS) {
      const all = document.createElement('div');
      all.className = 'keys-group';
      all.append(...actions.map((action) => this.row(action)));
      into.append(heading(label), all);
    }
    into.append(saying('With wings, the key to hop also takes you off and sets you down, as long as flying has none of its own.'));
    // The right button may be an answer, and brings nothing else up.
    into.addEventListener('contextmenu', stop);
    this.off = keys.onChange(() => this.show());
    this.show();
  }

  /** What was asked is forgotten: the page is left. */
  still(): void {
    this.wait(null);
    this.note.textContent = HOW;
  }

  reset(): void {
    this.wait(null);
    this.keys.reset();
    this.note.textContent = 'All keys are as they were to begin with.';
  }

  dispose(): void {
    this.wait(null);
    this.off();
  }

  private row(action: ActionId): HTMLElement {
    const row = document.createElement('div'), name = document.createElement('span');
    row.className = 'keys-row';
    row.dataset.action = action;
    name.textContent = ACTION_WORDS[action];
    row.append(name);
    for (const nth of [0, 1] as const) {
      const button = document.createElement('button'), place = { action, nth, button };
      button.type = 'button';
      button.className = 'keys-key';
      // That one is always there, or there would be no way back to here.
      button.disabled = action === 'menu' && nth === 0;
      button.addEventListener('click', () => {
        if (performance.now() - this.answeredAt > CLICK_AFTER) this.wait(this.waits === place ? null : place);
      });
      this.places.push(place);
      row.append(button);
    }
    return row;
  }

  private show(): void {
    for (const { action, nth, button } of this.places) {
      const key = this.keys.now[action][nth], asks = this.waits?.button === button, words = asks ? 'Press a key' : key === undefined ? '' : keyWords(key);
      button.textContent = words === '' ? '+' : words;
      button.classList.toggle('is-none', words === '');
      button.classList.toggle('is-waiting', asks);
      button.setAttribute('aria-label', `${ACTION_WORDS[action]}: ${words === '' ? 'add a key' : words}`);
    }
  }

  // ---- Waiting for one ------------------------------------------------------------

  private wait(place: Place | null): void {
    if ((this.waits === null) !== (place === null)) this.listen(place !== null);
    this.waits = place;
    this.since = performance.now();
    if (place !== null) this.note.textContent = `Press a key for “${ACTION_WORDS[place.action]}”. Esc leaves it as it is, Delete takes it away.`;
    else if (this.note.textContent?.startsWith('Press a key') === true) this.note.textContent = HOW;
    this.show();
  }

  private listen(on: boolean): void {
    const how = on ? 'addEventListener' : 'removeEventListener', first = { capture: true, passive: false };
    window[how]('keydown', this.onKey as EventListener, first);
    window[how]('pointerdown', this.onPointer as EventListener, first);
    window[how]('wheel', this.onWheel as EventListener, first);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    stop(e);
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'Escape') this.wait(null);
    else this.take(e.code === 'Delete' ? null : e.code);
  };

  private readonly onPointer = (e: PointerEvent): void => {
    const own = this.waits?.button.contains(e.target as Node) === true;
    // The left button answers only on the place that asks, for with it everything else is clicked. A finger there takes the question back.
    if (own && e.button === 0) this.answeredAt = performance.now();
    if (e.pointerType !== 'mouse' || (e.button === 0 && !own)) this.wait(null);
    else {
      stop(e);
      this.take(`Mouse${e.button}`);
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (performance.now() - this.since < WHEEL_AFTER) return;
    stop(e);
    this.take(e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
  };

  private take(key: KeyCode | null): void {
    const { waits, keys } = this;
    if (waits === null) return;
    const { action, nth } = waits;
    if (key !== null && !isKeyCode(key)) {
      this.note.textContent = 'The game can’t tell that key from others. Press another one.';
      return;
    }
    const lost = keys.bind(action, nth, key);
    this.wait(null);
    if (key === null) this.note.textContent = `Taken away from “${ACTION_WORDS[action]}”.`;
    else if (lost === null) this.note.textContent = `${keyWords(key)} is “${ACTION_WORDS[action]}” now.`;
    else {
      const left = keys.wordsFor(lost);
      this.note.textContent = `${keyWords(key)} is “${ACTION_WORDS[action]}” now. It was “${ACTION_WORDS[lost]}”, which ${left === '' ? 'has no key any more' : `is still on ${left}`}.`;
    }
  }
}

const stop = (e: Event): void => e.preventDefault();
