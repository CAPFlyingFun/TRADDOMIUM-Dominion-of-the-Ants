/**
 * WHAT HER PHONE HAS HEARD of what is said in the room, in the order the host has told it, and the way back: she says something, and like everybody else she sees it when the host has it.
 *
 * After a broken connection the host tells the last of it once more. What she knows already is left out, and what was said meanwhile goes on under it.
 *
 * Pure.
 */
import type { PhoneMessage } from '../net/protocol';
import { CHAT } from '../settings';
import { Chatter, safeWords, TOO_FAST, type ChatLine } from './contract';

/** `now`: said just now. `missed`: while she was cut off. `before`: before she came in. */
export type When = 'now' | 'missed' | 'before';

export interface TalkOptions {
  readonly send: (message: PhoneMessage) => void;
  /** ms, steady. */
  readonly now: () => number;
  /** She is in the room, and isn't looking for the way back into it. */
  readonly isIn: () => boolean;
}

export const NO_WAY = 'No connection just now. Try again in a moment.';
/** So much more strictly than the host her phone counts, ms: messages don't all take the same time to get there. */
const SPARE = 700;

const NONE: readonly ChatLine[] = Object.freeze([]);

export class Talk {
  /** The oldest first. Another list whenever something has come. */
  lines: readonly ChatLine[] = NONE;
  private welcomes = 0;
  private readonly chatter = new Chatter(SPARE);
  private readonly ears = new Set<(line: ChatLine, when: When) => void>();
  private readonly refusals = new Set<(words: string, text: string) => void>();

  constructor(private readonly options: TalkOptions) {}

  /** Let in, for the first time or again: the host is about to tell what was said before. */
  welcomed(): void {
    this.welcomes += 1;
  }

  /** `before`: it was said before she came in. */
  hear(lines: readonly ChatLine[], before: boolean): void {
    const news = lines.filter(({ no, at }) => !this.lines.some((l) => l.no === no && l.at === at));
    if (news.length === 0) return;
    this.lines = [...this.lines, ...news].slice(-CHAT.shown);
    for (const line of news) for (const cb of [...this.ears]) cb(line, !before ? 'now' : this.welcomes > 1 ? 'missed' : 'before');
  }

  /** The host has not said it to anybody, and why. */
  refused(words: string, text: string): void {
    for (const cb of [...this.refusals]) cb(words, text);
  }

  /** To everybody in the room. '': it is on its way. Else why it isn't, in words a player can read. */
  say(raw: string): string {
    const text = safeWords(raw), { send, now, isIn } = this.options;
    if (text === '') return '';
    if (!isIn()) return NO_WAY;
    if (!this.chatter.takes(now())) return TOO_FAST;
    send({ kind: 'say', text });
    return '';
  }

  onLine(cb: (line: ChatLine, when: When) => void): () => void {
    this.ears.add(cb);
    return () => {
      this.ears.delete(cb);
    };
  }

  /** What she wrote comes back with it, so that it isn't lost. */
  onRefused(cb: (words: string, text: string) => void): () => void {
    this.refusals.add(cb);
    return () => {
      this.refusals.delete(cb);
    };
  }
}
