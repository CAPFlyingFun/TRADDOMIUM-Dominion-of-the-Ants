/**
 * WHAT SHE HASN'T READ of what was said in the room: how many lines, and whether one of them is for her. What she said herself doesn't count, nor who came and went.
 *
 * How far she has read is kept on this phone with the rest that is hers in this room (`app/shelf.ts`). So what was said while she was away counts when she is back, and to somebody who comes in for the first time nothing of what was said before is news.
 *
 * Pure.
 */
import { looseShelf, type Shelf } from '../app/shelf';
import type { ChatNotice } from '../mine';
import type { ChatLine } from './contract';
import { isFor } from './mentions';
import type { Talk, When } from './Talk';

const KEPT_AS = 'chat';

/** Who she is in this room, and who is in it. */
export interface Company {
  readonly me: () => string;
  readonly people: () => readonly { readonly id: string; readonly name: string }[];
}

/** Up to here she has read: the number of the last line, and the latest time that stood on any. */
interface Mark {
  readonly no: number;
  readonly at: number;
}

const readMark = (raw: unknown): Mark | null => {
  const { no, at } = (raw ?? {}) as Partial<Mark>;
  return Number.isSafeInteger(no) && Number.isSafeInteger(at) ? { no: no as number, at: at as number } : null;
};

export const isMine = ({ who }: ChatLine, { me }: Company): boolean => who !== '' && who === me();

/** Is this line for her? Not what she wrote herself, and not what the room says. */
export function isForHer(line: ChatLine, company: Company): boolean {
  if (line.from === 'room' || !line.text.includes('@') || isMine(line, company)) return false;
  const people = company.people(), her = people.find(({ id }) => id === company.me())?.name;
  return her !== undefined && isFor(line.text, her, people.map(({ name }) => name));
}

/** Does this line come up as a small message at the top, with what she wishes? */
export const isTold = (line: ChatLine, wish: ChatNotice, company: Company): boolean => wish !== 'off' && line.from !== 'room' && !isMine(line, company) && (wish === 'all' || isForHer(line, company));

export class Unread {
  count = 0;
  /** One of them is for her. */
  isForHer = false;
  private mark: Mark | null;
  /** She has never been in this room on this phone. */
  private readonly isNew: boolean;
  private readonly off: () => void;

  constructor(private readonly talk: Talk, private readonly company: Company, private readonly shelf: Shelf = looseShelf()) {
    this.mark = readMark(shelf.read(KEPT_AS));
    this.isNew = this.mark === null;
    this.off = talk.onLine((line, when) => this.hear(line, when));
    this.look();
  }

  private hear(line: ChatLine, when: When): void {
    if (when === 'before' && this.isNew) this.read();
    else if (this.isNews(line)) this.adds(line);
  }

  private adds(line: ChatLine): void {
    if (line.from === 'room' || isMine(line, this.company)) return;
    this.count += 1;
    this.isForHer ||= isForHer(line, this.company);
  }

  private isNews({ no, at }: ChatLine): boolean {
    return this.mark === null || no > this.mark.no || at > this.mark.at;
  }

  /** What was told before anybody asked. */
  private look(): void {
    if (this.isNew) {
      // She has been here from now on, also where nothing was ever said.
      this.goesTo({ no: 0, at: 0 });
      this.read();
    } else for (const line of this.talk.lines) if (this.isNews(line)) this.adds(line);
  }

  /** All there is has been before her eyes. */
  read(): void {
    const { lines } = this.talk, last = lines.at(-1);
    this.count = 0;
    this.isForHer = false;
    if (last === undefined) return;
    this.goesTo({ no: last.no, at: Math.max(...lines.map(({ at }) => at)) });
  }

  private goesTo(mark: Mark): void {
    if (mark.no === this.mark?.no && mark.at === this.mark.at) return;
    this.mark = mark;
    this.shelf.write(KEPT_AS, mark);
  }

  dispose(): void {
    this.off();
  }
}
