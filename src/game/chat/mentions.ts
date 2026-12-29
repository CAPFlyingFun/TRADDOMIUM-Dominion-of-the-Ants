/**
 * WHO IS MEANT BY A LINE: `@Anna` is for Anna, `@all` for everybody. Upper or lower case makes no difference, and a name may have spaces in it: of all who are in the room the longest name that fits is the one that is meant, so `@Anna Lee` is not for Anna.
 *
 * Pure.
 */
import { CHAT } from '../settings';

export const ALL = 'all';

/** A letter or a number before the @, and it is an address. One right after the name, and it is another word. */
const LETTER = /[\p{L}\p{N}_]/u;
const isWordAt = (text: string, i: number): boolean => i >= 0 && i < text.length && LETTER.test(String.fromCodePoint(text.codePointAt(i) as number));
const isAlike = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export interface Part {
  readonly text: string;
  /** This part is an @ with a name after it: whose, as that is written. '' for plain words. */
  readonly name: string;
}

/** What is said, in parts: plain words, and each @ that is for somebody. All of them together are the text as it was. */
export function partsOf(text: string, names: readonly string[]): readonly Part[] {
  const known = [...new Set([...names, ALL])].filter((n) => n !== '').sort((a, b) => b.length - a.length), parts: Part[] = [];
  let from = 0;
  for (let i = text.indexOf('@'); i >= 0; i = text.indexOf('@', i + 1)) {
    if (isWordAt(text, i - 1)) continue;
    const name = known.find((n) => isAlike(text.slice(i + 1, i + 1 + n.length), n) && !isWordAt(text, i + 1 + n.length));
    if (name === undefined) continue;
    if (i > from) parts.push({ text: text.slice(from, i), name: '' });
    from = i + 1 + name.length;
    parts.push({ text: text.slice(i, from), name });
    i = from - 1;
  }
  if (from < text.length || parts.length === 0) parts.push({ text: text.slice(from), name: '' });
  return parts;
}

/** Is it for her, or for everybody? `names`: all who are in the room. */
export const isFor = (text: string, her: string, names: readonly string[]): boolean => text.includes('@') && partsOf(text, [...names, her]).some(({ name }) => name === ALL || (name !== '' && isAlike(name, her)));

/** The name she is about to write right before the caret: where its @ stands, and what there is of it. Null: none. */
export function nameBegun(text: string, caret: number): { readonly from: number; readonly begun: string } | null {
  const from = text.lastIndexOf('@', caret - 1);
  if (caret <= 0 || from < 0 || isWordAt(text, from - 1)) return null;
  const begun = text.slice(from + 1, caret);
  return begun.startsWith(' ') ? null : { from, begun };
}

/** Whom she may mean by that, those first whose name begins so, and everybody last. */
export function namesFor(begun: string, names: readonly string[]): readonly string[] {
  const like = begun.toLowerCase(), all = [...new Set(names)], begins = (n: string): boolean => n.toLowerCase().startsWith(like);
  const fit = [...all.filter(begins), ...all.filter((n) => !begins(n) && n.toLowerCase().split(' ').some((word) => like !== '' && word.startsWith(like)))].filter((n) => !isAlike(n, begun));
  return [...fit.slice(0, CHAT.names - 1), ...(ALL.startsWith(like) && like !== ALL ? [ALL] : fit.slice(CHAT.names - 1, CHAT.names))];
}

/** With that name in place of what she had begun, and where the caret is then. */
export function withName(text: string, caret: number, name: string): { readonly text: string; readonly caret: number } {
  const at = nameBegun(text, caret);
  if (at === null) return { text, caret };
  const before = `${text.slice(0, at.from)}@${name} `;
  return { text: before + text.slice(caret).trimStart(), caret: before.length };
}
