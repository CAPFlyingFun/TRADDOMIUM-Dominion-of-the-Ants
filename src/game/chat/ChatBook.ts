/**
 * WHAT WAS SAID IN A ROOM LATELY: the host's book of it. Each line gets its number here, whoever comes in is told the last of them, and they are written down with the room.
 *
 * Of who came and went only the last few are kept (`CHAT.comings`), or a room that many look into would soon remember nothing else.
 *
 * Pure. The server runs this file.
 */
import { MAX_TEXT } from '../net/protocol';
import { CHAT } from '../settings';
import { readChatLine, type ChatLine } from './contract';

/** As it is written down: how many lines there ever were, and the last of them. */
export interface ChatSave {
  readonly no: number;
  readonly lines: readonly ChatLine[];
}

/** What a message weighs without its lines, letters, with room to spare. */
const HEAD = 100;
/** A clock may run ahead by so much, ms. A line from any later than that is rubbish. */
const AHEAD = 60_000;

const isComing = ({ from }: ChatLine): boolean => from === 'room';

/** In the same order, and never more at once than fit into one message. */
export function inParts(lines: readonly ChatLine[]): readonly (readonly ChatLine[])[] {
  const parts: ChatLine[][] = [];
  let left = 0;
  for (const line of lines) {
    const long = JSON.stringify(line).length + 1;
    if (long > left) {
      parts.push([]);
      left = MAX_TEXT - HEAD;
    }
    parts[parts.length - 1].push(line);
    left -= long;
  }
  return parts;
}

export class ChatBook {
  private readonly lines: ChatLine[] = [];
  private no = 0;

  /** One more. What comes back has its number, and is what everybody is told. */
  add(line: Omit<ChatLine, 'no'>): ChatLine {
    this.no += 1;
    const said = { no: this.no, ...line };
    this.keep(said);
    return said;
  }

  private keep(line: ChatLine): void {
    const { lines } = this;
    lines.push(line);
    if (isComing(line) && lines.filter(isComing).length > CHAT.comings) lines.splice(lines.findIndex(isComing), 1);
    if (lines.length > CHAT.kept) lines.shift();
  }

  /** The last of them, the oldest first, and none from more than a day ago. */
  list(nowMs: number): readonly ChatLine[] {
    return this.lines.filter(({ at }) => nowMs - at <= CHAT.lasts);
  }

  /** Null as long as nothing was ever said. */
  save(nowMs: number): ChatSave | null {
    return this.no === 0 ? null : { no: this.no, lines: this.list(nowMs) };
  }

  /** What was written down. A room from before there was a chat has none of it, and what makes no sense in it is left out. */
  open(raw: unknown, nowMs: number): void {
    const { no, lines } = (typeof raw === 'object' && raw !== null ? raw : {}) as { readonly no?: unknown; readonly lines?: unknown };
    for (const one of Array.isArray(lines) ? lines.slice(-CHAT.kept) as unknown[] : []) {
      const line = readChatLine(one);
      if (line === null || line.no <= this.no || line.at > nowMs + AHEAD || nowMs - line.at > CHAT.lasts) continue;
      this.no = line.no;
      this.keep(line);
    }
    if (Number.isSafeInteger(no)) this.no = Math.max(this.no, no as number);
  }
}
