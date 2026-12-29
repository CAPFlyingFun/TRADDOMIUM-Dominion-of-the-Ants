/** What may be said in a room, what is kept of it, who is meant by it, and what of it she hasn't read. The host and the wire are `chatHost.test.ts`, the screen is `chatScreen.test.ts`. */
import { describe, expect, it } from 'vitest';
import { looseShelf } from '../../src/game/app/shelf';
import { ChatBook, inParts } from '../../src/game/chat/ChatBook';
import { Chatter, readChatLine, safeWords, type ChatLine } from '../../src/game/chat/contract';
import { isFor, nameBegun, namesFor, partsOf, withName } from '../../src/game/chat/mentions';
import { NO_WAY, Talk } from '../../src/game/chat/Talk';
import { isTold, Unread, type Company } from '../../src/game/chat/Unread';
import { MAX_TEXT } from '../../src/game/net/protocol';
import { CHAT } from '../../src/game/settings';

const line = (no: number, more: Partial<ChatLine> = {}): ChatLine => ({ no, at: 1_000_000 + no * 1000, from: 'game', who: 'a2', name: 'Ben', color: '#ffb400', text: `line ${no}`, ...more });

describe('what somebody says', () => {
  it('is on one line, without anything that can’t be seen, and never longer than it may be', () => {
    expect(safeWords('  hello \n\n there\t you  ')).toBe('hello there you');
    expect(safeWords('a\u0000b\u0007c\u001b[31m')).toBe('abc[31m');
    // What would turn all that follows the other way round, and what nobody sees.
    expect(safeWords('ab\u202ecd\u2066ef\u200bgh\ufeff')).toBe('abcdefgh');
    expect(safeWords('half \ud83d a letter')).toBe('half a letter');
    expect([...safeWords('é'.repeat(500))]).toHaveLength(CHAT.letters);
    expect(safeWords('x'.repeat(201))).toBe(`${'x'.repeat(199)}…`);
    expect(safeWords('x'.repeat(200))).toBe('x'.repeat(200));
    expect(safeWords('Joshua Herring the Third of Pensacola', 24)).toBe('Joshua Herring the Thir…');
  });
  it('keeps every letter and every emoji people really write', () => {
    for (const words of ['I <3 ants & "bugs"', 'ʻĀnela, ¿qué tal? 你好 привет नमस्ते ขอบคุณ', '🐜🐜 👨‍👩‍👧 🏳️‍🌈 ❤️‍🔥 👍🏽 1️⃣', 'https://example.com/?a=1&b=2', '¯\\_(ツ)_/¯']) expect(safeWords(words)).toBe(words.normalize('NFC'));
  });
  it('is nothing when there is nothing in it to be seen', () => {
    for (const none of ['', '   ', '\n\n', '\u200b\u200d\ufe0f', '\u2800\u3164', '\u0301\u0301', null, undefined, 7, {}, ['hello']]) expect(safeWords(none), JSON.stringify(none)).toBe('');
  });
  it('has no towers of accents on it', () => {
    expect([...safeWords(`Z${'\u0300\u0310\u0320'.repeat(40)}o`)]).toHaveLength(4);
    expect(safeWords(`ก${'็'.repeat(40)}`)).toHaveLength(5);
  });
  it('comes off the wire rebuilt from its parts, or not at all', () => {
    const good = line(4);
    expect(readChatLine({ ...good, extra: '<b>', __proto__: { x: 1 } })).toEqual(good);
    expect(readChatLine({ ...good, color: 'red;background:url(x)', who: 'p-anna' })).toEqual({ ...good, color: '', who: '' });
    expect(readChatLine({ no: 1, at: 5, from: 'room', who: 'a1', name: 'Ben', color: '', text: 'Ben joined' })).toEqual({ no: 1, at: 5, from: 'room', who: '', name: '', color: '', text: 'Ben joined' });
    expect(readChatLine({ ...good, from: 'discord', who: 'a1', name: ' Jo\nsh ' })).toMatchObject({ from: 'discord', who: '', name: 'Jo sh' });
    for (const bad of [null, 4, 'x', [], {}, { ...good, no: 0 }, { ...good, no: 1.5 }, { ...good, at: Number.NaN }, { ...good, at: -1 }, { ...good, from: 'admin' }, { ...good, name: '' }, { ...good, text: ' ' }, { ...good, text: 7 }]) expect(readChatLine(bad), JSON.stringify(bad)).toBeNull();
  });
  it('is five things in ten seconds, and then she has to wait until the first of them is that long ago', () => {
    const chatter = new Chatter();
    expect([0, 1000, 2000, 3000, 4000, 5000, 9999].map((t) => chatter.takes(t))).toEqual([true, true, true, true, true, false, false]);
    expect([10_000, 10_001, 11_000, 11_001].map((t) => chatter.takes(t))).toEqual([true, false, true, false]);
    // A clock that was set back locks nobody out.
    expect(chatter.takes(-50_000)).toBe(true);
  });
});

describe('the book of a room', () => {
  const filled = (many: number, more: (i: number) => Partial<ChatLine> = () => ({})): ChatBook => {
    const book = new ChatBook();
    for (let i = 1; i <= many; i += 1) {
      const { no: _, ...rest } = line(i, more(i));
      expect(book.add(rest).no).toBe(i);
    }
    return book;
  };
  const NOW = 1_000_000 + 200_000;

  it('numbers its lines and keeps the last fifty', () => {
    const book = filled(80);
    expect(book.list(NOW).map((l) => l.no)).toEqual(Array.from({ length: CHAT.kept }, (_, i) => i + 31));
  });
  it('keeps what was said rather than who came and went', () => {
    const book = filled(45);
    for (let i = 46; i <= 145; i += 1) book.add({ at: 1_000_000 + i * 1000, from: 'room', who: '', name: '', color: '', text: `Ben ${i % 2 === 0 ? 'joined' : 'left'}` });
    const kept = book.list(NOW), said = kept.filter((l) => l.from === 'game');
    expect([kept.length, said.length, kept.at(-1)!.no]).toEqual([CHAT.kept, CHAT.kept - CHAT.comings, 145]);
    expect(kept.filter((l) => l.from === 'room').map((l) => l.no)).toEqual(Array.from({ length: CHAT.comings }, (_, i) => 131 + i));
  });
  it('forgets what is more than a day old, and still never gives a number twice', () => {
    const book = filled(3), later = 1_002_000 + CHAT.lasts + 1;
    expect(book.list(later).map((l) => l.no)).toEqual([3]);
    const again = new ChatBook();
    again.open(JSON.parse(JSON.stringify(book.save(later + CHAT.lasts))), later + CHAT.lasts);
    expect(again.list(later + CHAT.lasts)).toEqual([]);
    expect(again.add({ at: later, from: 'game', who: 'a1', name: 'Anna', color: '', text: 'hi' }).no).toBe(4);
  });
  it('comes back out of a save as it went in, and rubbish in one harms nothing', () => {
    const book = filled(60), saved = JSON.parse(JSON.stringify(book.save(NOW))) as { no: number; lines: unknown[] }, again = new ChatBook();
    again.open(saved, NOW);
    expect(again.list(NOW)).toEqual(book.list(NOW));
    expect(again.save(NOW)).toEqual(book.save(NOW));
    expect(new ChatBook().save(NOW)).toBeNull();
    for (const rubbish of [undefined, null, 7, 'x', [], {}, { no: 'x', lines: 'y' }, { no: -5, lines: [null, 7, {}, [], { no: 1 }] }, { lines: { length: 1e9 } }]) {
      const empty = new ChatBook();
      empty.open(rubbish, NOW);
      expect(empty.list(NOW)).toEqual([]);
      expect(empty.add({ at: 1, from: 'game', who: 'a1', name: 'Anna', color: '', text: 'hi' }).no).toBe(1);
    }
    // Good ones between the rubbish are kept. Out of order, twice, or from tomorrow they aren't.
    const mixed = new ChatBook();
    mixed.open({ no: 9, lines: [line(2), null, line(1), line(2), { ...line(3), text: '' }, line(4, { at: NOW + 3_600_000 }), line(5)] }, NOW);
    expect(mixed.list(NOW).map((l) => l.no)).toEqual([2, 5]);
    expect(mixed.save(NOW)!.no).toBe(9);
  });
  it('is told in parts that each fit into one message, however long its lines are', () => {
    expect(inParts([])).toEqual([]);
    expect(inParts([line(1), line(2)])).toEqual([[line(1), line(2)]]);
    const long = Array.from({ length: 50 }, (_, i) => line(i + 1, { text: '"'.repeat(200), name: '🐜'.repeat(24) })), parts = inParts(long);
    expect(parts.flat()).toEqual(long);
    for (const lines of parts) expect(JSON.stringify({ kind: 'said', lines, before: true }).length).toBeLessThan(MAX_TEXT);
  });
});

describe('an @', () => {
  const NAMES = ['Anna', 'Anna Lee', 'Ben', 'ʻĀnela'];
  it('is for whoever’s name comes after it, whatever the letters look like, and for the longest name that fits', () => {
    expect(isFor('@anna come here', 'Anna', NAMES)).toBe(true);
    expect(isFor('hey @BEN!', 'Ben', NAMES)).toBe(true);
    expect(isFor('(@ʻānela)', 'ʻĀnela', NAMES)).toBe(true);
    expect([isFor('@Anna Lee come', 'Anna', NAMES), isFor('@anna lee come', 'Anna Lee', NAMES)]).toEqual([false, true]);
    expect(isFor('@Anna and @Ben', 'Ben', NAMES)).toBe(true);
    // Nobody has to be known to be meant herself.
    expect(isFor('@Zoe hi', 'Zoe', [])).toBe(true);
  });
  it('is for everybody with all after it', () => {
    for (const text of ['@all food here', 'come, @ALL!', '@All']) expect(isFor(text, 'Ben', NAMES), text).toBe(true);
    for (const text of ['@alligator', 'all of you', '@ all']) expect(isFor(text, 'Ben', NAMES), text).toBe(false);
  });
  it('is for nobody in an address, in the middle of a word, or with no name after it', () => {
    for (const text of ['mail me at ben@anna.com', '@Annabelle', '@', '@@', 'Anna', '@ Anna', 'x@Anna', '@Bennett']) expect([isFor(text, 'Anna', NAMES), isFor(text, 'Ben', NAMES)], text).toEqual([false, false]);
  });
  it('takes a line apart and nothing of it is lost', () => {
    for (const text of ['', 'plain', '@anna', 'hi @Anna Lee, @ben and @all @nobody @', '@@anna', 'a@anna @anna'] ) expect(partsOf(text, NAMES).map((p) => p.text).join(''), text).toBe(text);
    expect(partsOf('hi @anna lee and @all', NAMES)).toEqual([{ text: 'hi ', name: '' }, { text: '@anna lee', name: 'Anna Lee' }, { text: ' and ', name: '' }, { text: '@all', name: 'all' }]);
  });
  it('offers those who are here while she writes one', () => {
    expect(nameBegun('hi @an', 6)).toEqual({ from: 3, begun: 'an' });
    expect(nameBegun('hi @', 4)).toEqual({ from: 3, begun: '' });
    for (const [text, caret] of [['hi', 2], ['', 0], ['mail@an', 7], ['@ an', 4], ['@an', 0]] as const) expect(nameBegun(text, caret), text).toBeNull();
    expect(namesFor('', ['Ben', 'Cleo', 'Dan', 'Eve'])).toEqual(['Ben', 'Cleo', 'Dan', 'all']);
    expect(namesFor('an', NAMES)).toEqual(['Anna', 'Anna Lee']);
    expect(namesFor('le', NAMES)).toEqual(['Anna Lee']);
    expect(namesFor('a', NAMES)).toEqual(['Anna', 'Anna Lee', 'all']);
    // It is all there already, or it is no name of anybody.
    expect(namesFor('Ben', NAMES)).toEqual([]);
    expect(namesFor('ben come here', NAMES)).toEqual([]);
    expect(withName('hi @an there', 6, 'Anna Lee')).toEqual({ text: 'hi @Anna Lee there', caret: 13 });
    expect(withName('nothing', 3, 'Ben')).toEqual({ text: 'nothing', caret: 3 });
  });
});

describe('what her phone makes of it', () => {
  const talk = (isIn = (): boolean => true): { talk: Talk; sent: string[]; clock: { now: number } } => {
    const sent: string[] = [], clock = { now: 0 };
    return { sent, clock, talk: new Talk({ now: () => clock.now, isIn, send: (m) => void sent.push(m.kind === 'say' ? m.text : m.kind) }) };
  };
  const ANNA: Company = { me: () => 'a1', people: () => [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Ben' }] };

  it('knows each line once, in the order it was told', () => {
    const { talk: t } = talk(), heard: string[] = [];
    t.onLine((l, when) => heard.push(`${l.no} ${when}`));
    t.welcomed();
    t.hear([line(1), line(2)], true);
    t.hear([line(3)], false);
    // The connection broke, and the host tells the last of it once more.
    t.welcomed();
    t.hear([line(1), line(2), line(3), line(4)], true);
    // It was started again from an older save: numbers come again, with other times.
    t.hear([line(3, { at: 9_000_000, text: 'new' })], false);
    expect(heard).toEqual(['1 before', '2 before', '3 now', '4 missed', '3 now']);
    expect(t.lines.map((l) => l.text)).toEqual(['line 1', 'line 2', 'line 3', 'line 4', 'new']);
    t.hear(Array.from({ length: 300 }, (_, i) => line(i + 10)), false);
    expect(t.lines).toHaveLength(CHAT.shown);
  });
  it('says what can be said, and why not otherwise, before the host has to', () => {
    let isIn = true;
    const { talk: t, sent, clock } = talk(() => isIn);
    expect([t.say(' hello\nyou '), t.say('   ')]).toEqual(['', '']);
    expect(sent).toEqual(['hello you']);
    isIn = false;
    expect(t.say('are you there?')).toBe(NO_WAY);
    isIn = true;
    for (let i = 0; i < 4; i += 1) expect(t.say(`${i}`)).toBe('');
    expect(t.say('and another')).toBe('One moment, you’re writing very fast.');
    clock.now = 10_000;
    expect(t.say('a little more strictly than the host')).not.toBe('');
    clock.now = 10_700;
    expect(t.say('now')).toBe('');
    expect(sent).toHaveLength(6);
  });

  it('counts what she hasn’t read: not what she said, nor who came and went', () => {
    const { talk: t } = talk(), unread = new Unread(t, ANNA);
    t.welcomed();
    // To somebody who comes in for the first time nothing of what was said before is news.
    t.hear([line(1), line(2)], true);
    t.hear([line(3)], true);
    expect(unread.count).toBe(0);
    t.hear([line(4)], false);
    t.hear([line(5, { who: 'a1', name: 'Anna' })], false);
    t.hear([line(6, { from: 'room', who: '', name: '', text: 'Cleo joined' })], false);
    t.hear([line(7, { from: 'discord', who: '', name: 'Josh' })], false);
    expect([unread.count, unread.isForHer]).toEqual([2, false]);
    t.hear([line(8, { text: 'look, @anna' })], false);
    expect([unread.count, unread.isForHer]).toEqual([3, true]);
    unread.read();
    expect([unread.count, unread.isForHer]).toEqual([0, false]);
    // Cut off for a moment: only what was said meanwhile.
    t.welcomed();
    t.hear([line(7, { from: 'discord', who: '', name: 'Josh' }), line(8, { text: 'look, @anna' }), line(9), line(10)], true);
    expect(unread.count).toBe(2);
  });
  it('remembers how far she has read, from one time she plays to the next', () => {
    const shelf = looseShelf(), first = talk().talk, was = new Unread(first, ANNA, shelf);
    first.welcomed();
    first.hear([line(1)], false);
    first.hear([line(2)], false);
    was.read();
    first.hear([line(3)], false);
    was.dispose();
    // The next day, with what was said since. It is all there before the screen is.
    const next = talk().talk;
    next.welcomed();
    next.hear([line(1), line(2), line(3), line(4, { text: '@all hello' })], true);
    const now = new Unread(next, ANNA, shelf);
    expect([now.count, now.isForHer]).toEqual([2, true]);
    now.read();
    // The room was forgotten meanwhile and begins with number one again.
    const later = talk().talk;
    later.welcomed();
    later.hear([line(1, { at: 9_000_000 })], true);
    expect(new Unread(later, ANNA, shelf).count).toBe(1);
    // Nothing had been said at all the first time she was there.
    const quiet = looseShelf(), a = talk().talk, b = talk().talk;
    new Unread(a, ANNA, quiet);
    b.welcomed();
    b.hear([line(1)], true);
    expect(new Unread(b, ANNA, quiet).count).toBe(1);
    // Rubbish is as good as nothing.
    const odd = looseShelf();
    odd.write('chat', { no: 'x', at: null });
    expect(new Unread(b, ANNA, odd).count).toBe(0);
  });
  it('and tells her of what she wants to be told of', () => {
    const plain = line(1), hers = line(2, { text: '@Anna hi' }), all = line(3, { text: '@all hi' }), own = line(4, { who: 'a1', name: 'Anna', text: '@all hi' }), room = line(5, { from: 'room', who: '', name: '', text: 'Anna joined' }), far = line(6, { from: 'discord', who: '', name: 'Josh', text: 'hey @anna' });
    const told = (wish: 'off' | 'mentions' | 'all'): number[] => [plain, hers, all, own, room, far].filter((l) => isTold(l, wish, ANNA)).map((l) => l.no);
    expect(told('off')).toEqual([]);
    expect(told('mentions')).toEqual([2, 3, 6]);
    expect(told('all')).toEqual([1, 2, 3, 6]);
  });
});
