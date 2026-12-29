/**
 * THE CHAT ON THE SCREEN (Joshua, 2026-12-29): a round button that counts what she hasn't read, the panel it opens (`ChatPanel.ts`), and, if she wants that, a small message at the top when somebody says something.
 *
 * The button is a piece of the layout like the others and is there in rooms alone, for in a world of one's own there is nobody to talk to. Only Edit controls shows it everywhere, so that it can be put where it is to be.
 *
 * What she wants of it is her own (`mine.ts`), and the number counts whatever that is. Nothing is written to the page unless it has changed.
 */
import type { Shelf } from '../app/shelf';
import type { ChatLine } from '../chat/contract';
import type { Talk, When } from '../chat/Talk';
import { isForHer, isTold, Unread, type Company } from '../chat/Unread';
import type { MineBox } from '../mine';
import { CHAT } from '../settings';
import './chat.css';
import { ChatPanel } from './ChatPanel';
import { ICONS } from './icons';
import type { Room } from './room';

/** Seconds a small message takes to go. */
const GOING = 0.25;
/** What the number is while the controls are arranged with something in all of them. */
const SAMPLE = 3;

/** What is said in the room she is in, and who is in it. */
export interface RoomChat extends Company {
  readonly talk: Talk;
}

export interface ChatViewOptions {
  /** Left out: she is in a world of her own. */
  readonly chat?: RoomChat;
  readonly mine: MineBox;
  readonly shelf?: Shelf;
  /** Where the panel may stand, just now, and where it stands from now on, or null: it is gone. */
  readonly room: () => Room;
  readonly onPlaced: (room: Room | null) => void;
}

interface Toast {
  readonly element: HTMLElement;
  left: number;
}

/** `7`, or `99+`. */
export const countWords = (many: number): string => (many > 99 ? '99+' : String(many));

export class ChatView {
  readonly button = document.createElement('button');
  /** For the middle of the upper edge, with what else is said there. */
  readonly toasts = document.createElement('div');
  /** Null: there is nobody to talk to. */
  readonly panel: ChatPanel | null;
  readonly unread: Unread | null;
  private readonly badge = document.createElement('b');
  private readonly up: Toast[] = [];
  private shown = '';
  private arranged: 'no' | 'plain' | 'examples' = 'no';
  private readonly off: (() => void)[] = [];

  constructor(private readonly options: ChatViewOptions) {
    const { button, badge, toasts } = this, { chat, mine, shelf } = options;
    button.type = 'button';
    button.className = 'hud-chat';
    button.innerHTML = ICONS.chat;
    button.append(badge);
    button.addEventListener('click', () => {
      // Or a later press of Space on a keyboard would press it again.
      button.blur();
      this.turn();
    });
    toasts.className = 'hud-says';
    toasts.setAttribute('role', 'status');
    this.panel = chat === undefined ? null : new ChatPanel({ talk: chat.talk, company: chat, room: options.room, onPlaced: options.onPlaced, onClose: () => this.close() });
    this.unread = chat === undefined ? null : new Unread(chat.talk, chat, shelf);
    if (chat !== undefined) this.off.push(chat.talk.onLine((line, when) => this.hear(line, when)));
    const wish = (): void => {
      const { chatTimes, chatComings } = mine.now;
      this.panel?.element.classList.toggle('is-timeless', !chatTimes);
      this.panel?.element.classList.toggle('is-quiet', !chatComings);
      this.show();
    };
    wish();
    this.off.push(mine.onChange(wish));
  }

  get isOpen(): boolean {
    return this.panel?.isOpen === true;
  }

  /** `writes`: and into the line she writes in at once. It is there also for whoever has put the button away. */
  open(writes = false): void {
    const { panel } = this;
    if (panel === null) return;
    if (panel.isOpen) {
      if (writes) panel.write();
      return;
    }
    this.clear();
    panel.open(writes);
    this.show();
  }

  close(): void {
    const { panel } = this;
    if (panel === null || !panel.isOpen) return;
    panel.close();
    this.show();
  }

  /** The screen has changed under it. */
  fit(): void {
    if (this.isOpen) this.panel?.fit();
  }

  /** The menu lies over it: the keyboard goes. */
  rest(): void {
    this.panel?.rest();
  }

  private turn(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  /** While the controls are arranged: it is there everywhere, as it is just now or with an example in it. */
  arrange(on: boolean, examples: boolean): void {
    this.arranged = !on ? 'no' : examples ? 'examples' : 'plain';
    if (on) this.close();
    this.show();
  }

  /** Once a frame. `waits`: something else is in front of all this, and nobody sees it. */
  pass(seconds: number, waits: boolean): void {
    const { panel, unread, up } = this;
    if (panel === null || unread === null) return;
    if (panel.isOpen && !waits) {
      panel.pass();
      if (panel.reads && unread.count > 0) unread.read();
    }
    this.show();
    if (waits) return;
    for (const toast of [...up]) {
      toast.left -= seconds;
      if (toast.left <= 0) this.drop(toast);
      else if (toast.left <= GOING) toast.element.classList.add('is-going');
    }
  }

  dispose(): void {
    for (const off of this.off) off();
    this.unread?.dispose();
    this.panel?.dispose();
  }

  /** The button, and the number on it. */
  private show(): void {
    const { button, badge, arranged, unread, isOpen, options: { mine, chat } } = this, isThere = chat !== undefined, count = arranged === 'examples' ? SAMPLE : unread?.count ?? 0, isForMe = arranged !== 'examples' && unread?.isForHer === true;
    const now = `${mine.now.chatButton} ${arranged} ${count} ${isForMe} ${isOpen}`;
    if (now === this.shown) return;
    this.shown = now;
    button.hidden = !mine.now.chatButton || (!isThere && arranged === 'no');
    button.classList.toggle('is-absent', !isThere && arranged === 'plain');
    button.classList.toggle('is-on', isOpen);
    button.setAttribute('aria-expanded', String(isOpen));
    button.setAttribute('aria-label', count === 0 ? 'Chat' : `Chat, ${countWords(count)} unread${isForMe ? ', one of them for you' : ''}`);
    badge.hidden = count === 0;
    badge.textContent = countWords(count);
    badge.classList.toggle('is-hers', isForMe);
  }

  // ---- The small messages at the top -----------------------------------------------

  private hear(line: ChatLine, when: When): void {
    const { chat, mine } = this.options;
    if (chat === undefined || when !== 'now' || this.isOpen || !isTold(line, mine.now.chatNotice, chat)) return;
    const element = document.createElement('button'), said = document.createElement('span'), name = document.createElement('b');
    element.type = 'button';
    element.className = `chat-toast${isForHer(line, chat) ? ' is-hers' : ''}`;
    name.textContent = line.name;
    name.style.color = line.color;
    said.append(name, line.text);
    element.append(said);
    element.addEventListener('click', () => this.open());
    const { up, toasts } = this;
    // The newest are what she wants to know.
    while (up.length >= CHAT.toasts) this.drop(up[0]);
    up.push({ element, left: CHAT.stays + GOING });
    toasts.append(element);
  }

  private drop(toast: Toast): void {
    this.up.splice(this.up.indexOf(toast), 1);
    toast.element.remove();
  }

  private clear(): void {
    for (const toast of [...this.up]) this.drop(toast);
  }
}
