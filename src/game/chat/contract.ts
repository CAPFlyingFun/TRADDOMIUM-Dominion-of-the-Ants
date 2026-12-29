/**
 * THE CHAT IN A ROOM (Joshua, 2026-12-29: "setting up the chat and making a place to chat"), as the host, every phone and whoever joins it to Discord agree on it: what one line is, what may stand in it, and how much one player says.
 *
 * Everybody in the room hears all of it, however far apart they are, and in the tutorial anthill too. The host puts a number and the time on each line and keeps the last of them (`ChatBook.ts`), a phone has what it was told (`Talk.ts`).
 * In a world of one's own there is nobody to talk to, and none of this.
 *
 * WORDS ARE ONLY EVER WORDS. Whatever comes in is made safe to show here, and whoever shows it writes it as text, never as something the page would read.
 *
 * Pure. The server runs this file.
 */
import { NAME_LONG } from '../app/limits';
import { CHAT } from '../settings';

/** Who says it: a player in the room, somebody in Discord, or the room itself, about who comes and goes. */
export const SAID_BY = ['game', 'discord', 'room'] as const;
export type SaidBy = (typeof SAID_BY)[number];

export interface ChatLine {
  /** One more with each line of this room. Once the server was started again a number may come a second time, but never with the same time beside it. */
  readonly no: number;
  /** When it was said, ms since 1970. */
  readonly at: number;
  readonly from: SaidBy;
  /** Her id in this room, or '' for whoever isn't a player in it. */
  readonly who: string;
  /** '' for the room. */
  readonly name: string;
  /** The colour the others know her by, `#rrggbb`, or ''. */
  readonly color: string;
  readonly text: string;
}

/** What nobody gets to say: what steers a page and isn't seen on it, what turns all that follows the other way round, half a letter, and letters that only one maker's phones have. What holds an emoji together (U+200D) is none of it. */
const HIDDEN = /[\p{Cc}\p{Cs}\p{Co}\u00ad\u061c\u115f\u1160\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\uffff]/gu;
/** Accents piled on accents would reach into the lines above. */
const PILED = /([\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]{2})[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]+|(\p{M}{4})\p{M}+/gu;
/** Something there is to see. */
const SEEN = /[^\s\p{M}\p{Cf}\u2800]/u;
/** Nothing that is longer than this is read to its end, letters. */
const READ_TO = 4000;

/** Whatever it was, on one line, safe to show and no longer than `most` letters, or '' when nothing is left of it. What was cut off shows by its dots. */
export function safeWords(raw: unknown, most: number = CHAT.letters): string {
  const text = (typeof raw === 'string' ? raw.slice(0, READ_TO) : '').normalize('NFC').replace(/\s+/gu, ' ').replace(HIDDEN, '').replace(PILED, '$1$2').replace(/ {2,}/g, ' ').trim();
  if (!SEEN.test(text)) return '';
  const letters = [...text];
  return letters.length <= most ? text : `${letters.slice(0, most - 1).join('').trimEnd()}…`;
}

const ID = /^a\d{1,9}$/, COLOR = /^#[0-9a-f]{6}$/;

/** One line off the wire or out of a save, rebuilt from checked parts, or null when it makes no sense. */
export function readChatLine(raw: unknown): ChatLine | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { no, at, from, who, name, color, text } = raw as Readonly<Record<string, unknown>>, words = safeWords(text), called = from === 'room' ? '' : safeWords(name, NAME_LONG);
  if (!Number.isSafeInteger(no) || (no as number) < 1 || !Number.isSafeInteger(at) || (at as number) < 0 || !SAID_BY.includes(from as SaidBy) || words === '' || (called === '' && from !== 'room')) return null;
  return {
    no: no as number, at: at as number, from: from as SaidBy, who: from === 'game' && typeof who === 'string' && ID.test(who) ? who : '', name: called, color: typeof color === 'string' && COLOR.test(color) ? color : '', text: words,
  };
}

/** What whoever writes too fast is told. */
export const TOO_FAST = 'One moment, you’re writing very fast.';

/** HOW MUCH ONE PLAYER SAYS: `CHAT.most` things in `CHAT.within` ms, and no more. Her own phone keeps to it too, a little more strictly (`spare`, ms), so that the host seldom has to say no. */
export class Chatter {
  private readonly said: number[] = [];

  constructor(private readonly spare = 0) {}

  /** May she say something now? Then this is one of them. */
  takes(nowMs: number): boolean {
    const { said, spare } = this;
    while (said.length > 0 && (nowMs - said[0] >= CHAT.within + spare || nowMs < said[0])) said.shift();
    if (said.length >= CHAT.most) return false;
    said.push(nowMs);
    return true;
  }
}
