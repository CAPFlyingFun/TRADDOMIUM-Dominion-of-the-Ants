/**
 * WHAT IS SAID IN THE ROOM, and a line to write in. It lies see-through over the left of the game, which goes on behind it: her other thumb still turns, hops and bites, and with room enough under it she walks on as well.
 *
 * THE KEYBOARD OF A PHONE HELD SIDEWAYS COVERS MORE THAN HALF OF IT. While she writes, only the line she writes and the last ones before it are left, right over the keys (`visualViewport` says where those begin). An iPhone pushes the whole page up
 * when what is written in would be under the keys, and doesn't always put it back. So the line goes up first, to where no phone's keys reach, and only then is it told that she writes.
 *
 * A name, a word, a number: all of it is written into the page as text, and nothing anybody says can ever be anything else there.
 */
import type { ChatLine } from '../chat/contract';
import { nameBegun, namesFor, partsOf, withName } from '../chat/mentions';
import type { Talk } from '../chat/Talk';
import { isForHer, type Company } from '../chat/Unread';
import { CHAT } from '../settings';
import { overKeys } from './chatRoom';
import { cockpit } from './cockpit';
import { measureGlass } from './glass';
import { ICONS } from './icons';
import type { Room } from './room';

/** What covers less of the glass than this, points, is no keyboard. */
const KEYS = 90;
/** No phone's keys reach higher than this share of the glass, held sideways, and by then they are up, ms. */
const CLEAR = 0.33, COMES = 900;
/** This near to the end, points, she reads what comes. */
const NEAR_END = 24;
/** Milliseconds a word about what she wrote stays. */
const SAYS = 4500;

/** As the phone writes the time of day, with twelve hours or with twenty-four. */
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
export const timeWords = (at: number): string => clock.format(at);

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text = ''): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = name;
  if (text !== '') element.textContent = text;
  return element;
};

export interface ChatPanelOptions {
  readonly talk: Talk;
  readonly company: Company;
  /** Where it may stand, just now. */
  readonly room: () => Room;
  /** Where it stands from now on. Null: it is gone. */
  readonly onPlaced: (room: Room | null) => void;
  readonly onClose: () => void;
}

export class ChatPanel {
  readonly element = make('section', 'chat');
  private readonly here: HTMLElement;
  private readonly list: HTMLElement;
  private readonly none: HTMLElement;
  private readonly down: HTMLButtonElement;
  private readonly offers: HTMLElement;
  private readonly note: HTMLElement;
  private readonly field: HTMLInputElement;
  /** What is on the page of it, the oldest first. */
  private shown: readonly ChatLine[] = [];
  /** She sees the last of it. As long as she does it goes on by itself. And how far down she was when that was looked at last. */
  private atEnd = true;
  private wasAt = 0;
  /** So much has come that she hasn't seen, farther down. */
  private below = 0;
  private writing = false;
  /** The keys are on their way, until then, `performance.now()`. And where they began when they were up, points from the top, or null: nobody knows yet. */
  private comesUntil = -Infinity;
  private keysAt: number | null = null;
  private saysUntil = -Infinity;
  private people = 0;
  private readonly off: (() => void)[] = [];

  constructor(private readonly options: ChatPanelOptions) {
    const { element } = this, find = <E extends HTMLElement>(what: string): E => element.querySelector(what) as E;
    element.hidden = true;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-label', 'Chat');
    element.innerHTML = `
      <header><h2>Chat</h2><small></small><button type="button" class="chat-close" aria-label="Close the chat">${ICONS.close}</button></header>
      <div class="chat-said"><p class="chat-none">Say hello. Everybody in this room can read it.</p><ol role="log" aria-live="polite" aria-label="What was said"></ol><button type="button" class="chat-down" hidden></button>
        <div class="chat-over"><p class="chat-note" role="status" hidden></p><div class="chat-offers" role="group" aria-label="Who is meant" hidden></div></div></div>
      <form autocomplete="off"><input type="text" name="chat-line" maxlength="${CHAT.letters}" placeholder="Say something" aria-label="Say something to the room" autocomplete="off" autocapitalize="sentences" enterkeyhint="send"><button type="submit" class="chat-send">Send</button></form>`;
    this.here = find('small');
    this.list = find('ol');
    this.none = find('.chat-none');
    this.down = find('.chat-down');
    this.offers = find('.chat-offers');
    this.note = find('.chat-note');
    this.field = find('input');
    find('.chat-close').addEventListener('click', () => options.onClose());
    this.down.addEventListener('click', () => this.toEnd());
    this.list.addEventListener('scroll', () => this.scrolled(), { passive: true });
    this.listen();
    const news = (): void => {
      if (this.isOpen) this.draw();
    };
    this.off.push(options.talk.onLine(news), options.talk.onRefused((words, text) => {
      if (this.field.value.trim() === '') this.field.value = text;
      this.says(words);
    }));
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  /** She sees whatever comes. */
  get reads(): boolean {
    return this.isOpen && this.atEnd;
  }

  /** `writes`: and into the line she writes in at once. */
  open(writes: boolean): void {
    this.element.hidden = false;
    this.fit();
    this.draw();
    this.toEnd();
    if (writes) this.write();
  }

  close(): void {
    this.element.hidden = true;
    this.field.blur();
    this.offers.hidden = this.note.hidden = true;
    this.options.onPlaced(null);
  }

  /** The keyboard goes, and what she has written stays. */
  rest(): void {
    this.field.blur();
  }

  /** Once a frame while it is open. */
  pass(): void {
    const { people } = this.options.company, many = people().length, now = performance.now();
    if (many !== this.people) {
      this.people = many;
      this.here.textContent = many < 2 ? 'Nobody else here yet' : `${many} players here`;
    }
    if (!this.note.hidden && now > this.saysUntil) this.note.hidden = true;
    if (this.comesUntil !== -Infinity && now > this.comesUntil) {
      this.comesUntil = -Infinity;
      this.fit();
    }
  }

  dispose(): void {
    for (const off of this.off) off();
    this.element.remove();
  }

  // ---- What was said --------------------------------------------------------------

  private draw(): void {
    const { list, options: { talk, company } } = this, { lines } = talk, known = this.shown, last = known.at(-1), from = last === undefined ? 0 : lines.lastIndexOf(last) + 1;
    if (lines === known) return;
    this.shown = lines;
    // What nobody could scroll back to any more goes, and what is on the screen stays where it is.
    const gone = from === 0 ? known.length : Math.max(0, known.length - from), high = list.scrollHeight;
    if (gone > 0) {
      for (let i = 0; i < gone; i += 1) list.firstElementChild?.remove();
      if (!this.atEnd) list.scrollTop -= high - list.scrollHeight;
    }
    const names = [...new Set([...company.people().map((p) => p.name), ...lines.map((l) => l.name)])], news = lines.slice(from);
    list.append(...news.map((line) => this.row(line, names)));
    this.none.hidden = lines.some((l) => l.from !== 'room');
    if (this.atEnd) list.scrollTop = list.scrollHeight;
    else this.below += news.filter((l) => l.from !== 'room').length;
    this.sayDown();
  }

  private row(line: ChatLine, names: readonly string[]): HTMLElement {
    const row = make('li', line.from === 'room' ? 'is-room' : isForHer(line, this.options.company) ? 'is-hers' : ''), time = make('time', '', timeWords(line.at)), said = make('span', '');
    time.dateTime = new Date(line.at).toISOString();
    row.append(time);
    if (line.from !== 'room') {
      const name = make('b', '', line.name);
      name.style.color = line.color;
      row.append(name);
      if (line.from === 'discord') row.append(make('i', '', 'Discord'));
    }
    for (const { text, name } of partsOf(line.text, names)) said.append(name === '' ? text : make('em', '', text));
    row.append(said);
    return row;
  }

  /** Only she goes away from the end of it, by scrolling up. When there is less room for it, or more of it, that is where she stays. */
  private scrolled(): void {
    const { list, wasAt } = this, at = list.scrollTop;
    this.wasAt = at;
    if (list.scrollHeight - at - list.clientHeight < NEAR_END) this.atEnd = true;
    else if (at < wasAt) this.atEnd = false;
    if (this.atEnd) this.below = 0;
    this.sayDown();
  }

  /** The way back down, as long as she isn't there. */
  private sayDown(): void {
    const { down, below } = this, words = below === 0 ? 'Latest' : below === 1 ? '1 new' : `${below} new`;
    down.hidden = this.atEnd;
    if (down.dataset.says === words) return;
    down.dataset.says = words;
    down.innerHTML = ICONS.down;
    down.prepend(words);
  }

  private toEnd(): void {
    this.atEnd = true;
    this.below = 0;
    this.list.scrollTop = this.list.scrollHeight;
    this.sayDown();
  }

  // ---- What she writes ------------------------------------------------------------

  private listen(): void {
    const { field, offers } = this, form = field.form as HTMLFormElement, send = form.querySelector('button') as HTMLElement;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.send();
    });
    // The keyboard stays: whoever says one thing often says another.
    for (const kept of [send, offers]) kept.addEventListener('pointerdown', (e) => e.preventDefault());
    for (const kept of [send, offers]) kept.addEventListener('mousedown', (e) => e.preventDefault());
    field.addEventListener('keydown', (e) => {
      // A letter is a letter: nothing in the game hears it.
      e.stopPropagation();
      if (e.key !== 'Escape' || e.isComposing) return;
      e.preventDefault();
      this.options.onClose();
    });
    field.addEventListener('touchend', (e) => {
      // Once she writes, a tap in there is for the phone itself: it moves the caret.
      if (this.writing || !e.cancelable) return;
      e.preventDefault();
      this.write(true);
    }, { passive: false });
    field.addEventListener('focus', () => {
      this.writing = true;
      this.element.classList.add('is-writing');
      this.fit();
    });
    field.addEventListener('blur', () => {
      this.writing = false;
      this.comesUntil = -Infinity;
      this.element.classList.remove('is-writing');
      this.offers.hidden = true;
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      if (this.isOpen) this.fit();
    });
    for (const type of ['input', 'click', 'keyup'] as const) field.addEventListener(type, () => this.offer());
    // A tap beside it, on the game: the keyboard goes.
    const aside = (e: Event): void => {
      if (this.writing && !this.element.contains(e.target as Node)) field.blur();
    }, moved = (): void => {
      if (this.isOpen) this.fit();
    }, { visualViewport: seen } = window;
    window.addEventListener('pointerdown', aside, true);
    window.addEventListener('resize', moved);
    seen?.addEventListener('resize', moved);
    seen?.addEventListener('scroll', moved);
    this.off.push(() => {
      window.removeEventListener('pointerdown', aside, true);
      window.removeEventListener('resize', moved);
      seen?.removeEventListener('resize', moved);
      seen?.removeEventListener('scroll', moved);
    });
  }

  /** `byFinger`: keys will come up on the glass. */
  write(byFinger = cockpit.hands === 'touch'): void {
    const { field } = this;
    if (byFinger && !this.writing) {
      this.comesUntil = performance.now() + COMES;
      this.writing = true;
      this.element.classList.add('is-writing');
      this.fit();
    }
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  }

  private send(): void {
    const { field, options: { talk, onClose } } = this;
    if (field.value.trim() === '') {
      // With a keyboard before her: once more, and she is back in the game.
      if (cockpit.hands === 'keys') onClose();
      return;
    }
    const no = talk.say(field.value);
    if (no !== '') {
      this.says(no);
      return;
    }
    field.value = '';
    this.offers.hidden = this.note.hidden = true;
    this.toEnd();
  }

  private says(words: string): void {
    this.note.textContent = words;
    this.note.hidden = false;
    this.saysUntil = performance.now() + SAYS;
  }

  /** While she writes an @, whom she may mean: a tap writes the rest of it. */
  private offer(): void {
    const { field, offers, options: { company } } = this, caret = field.selectionStart ?? 0, at = this.writing ? nameBegun(field.value, caret) : null;
    const names = at === null ? [] : namesFor(at.begun, company.people().filter((p) => p.id !== company.me()).map((p) => p.name));
    offers.hidden = names.length === 0;
    if (names.join('\n') === offers.dataset.names) return;
    offers.dataset.names = names.join('\n');
    offers.replaceChildren(...names.map((name) => {
      const button = make('button', '', `@${name}`);
      button.type = 'button';
      button.addEventListener('click', () => {
        const now = withName(field.value, field.selectionStart ?? field.value.length, name);
        field.value = now.text.slice(0, CHAT.letters);
        field.focus({ preventScroll: true });
        field.setSelectionRange(now.caret, now.caret);
        this.offer();
      });
      return button;
    }));
  }

  /** Put it where there is room for it now. */
  fit(): void {
    const { element, list } = this, { style } = element, room = this.options.room(), { high } = measureGlass(), seen = window.visualViewport, top = seen?.offsetTop ?? 0, end = seen === null || seen === undefined ? high : top + seen.height;
    const isCovered = this.writing && high - end > KEYS, isComing = this.writing && !isCovered && performance.now() <= this.comesUntil;
    if (isCovered) this.keysAt = seen?.height ?? null;
    const place = isCovered ? overKeys(room, top, end) : isComing ? overKeys(room, top, top + (this.keysAt ?? high * CLEAR)) : room, { left, right, top: from, bottom } = place, stays = this.atEnd;
    element.classList.toggle('is-lifted', isCovered || isComing);
    style.left = `${left.toFixed(1)}px`;
    style.top = `${from.toFixed(1)}px`;
    style.width = `${(right - left).toFixed(1)}px`;
    style.height = `${(bottom - from).toFixed(1)}px`;
    if (stays) list.scrollTop = list.scrollHeight;
    this.options.onPlaced(place);
  }
}
