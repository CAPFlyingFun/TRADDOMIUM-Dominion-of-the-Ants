/** Saying something in a room: what the host lets through, who hears it and in which order, what is kept of it, and how it goes over a bad wire. */
import { describe, expect, it } from 'vitest';
import type { ChatLine } from '../../src/game/chat/contract';
import { NO_WAY } from '../../src/game/chat/Talk';
import { HOLD_MS, Host, RETURN_MS, type Connection, type HostOptions, type RoomSave } from '../../src/game/net/Host';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { PROTOCOL, STEP_MS, readHostMessage, readPhoneMessage, writePing, type HostMessage } from '../../src/game/net/protocol';
import { CHAT, DEFAULT_SETTINGS } from '../../src/game/settings';
import { Bridge } from '../../worker/src/bridge';
import { OUTSIDE, Room } from './netRig';

const DAY = 24 * 3_600_000;

/** A room with a clock like the server's, and phones that only talk. */
class Hall {
  t: number;
  readonly said: { name: string; text: string }[] = [];
  readonly host: Host;
  constructor(options: HostOptions = {}, at = 20_000 * DAY) {
    this.t = at;
    this.host = new Host(at, { bornAs: 1, onSaid: ({ from, name, text }) => void (from !== 'room' && this.said.push({ name, text })), ...options });
  }
  readonly inside = new Set<Guest>();
  /** Time goes by, and whoever is here stays in touch. */
  pass(ms: number): void {
    for (const until = this.t + ms; this.t < until;) {
      this.t = Math.min(until, this.t + STEP_MS);
      if (this.t % 1000 === 0) for (const g of this.inside) g.say(writePing(this.t));
      this.host.step(this.t);
    }
  }
}
class Guest {
  readonly lines: ChatLine[] = [];
  readonly before: ChatLine[][] = [];
  readonly no: { words: string; text: string }[] = [];
  readonly heard: HostMessage[] = [];
  readonly link: Connection;
  closed = false;
  constructor(readonly hall: Hall, readonly player: string, readonly name = player, more: Record<string, unknown> = {}) {
    this.link = hall.host.connect({
      send: (m) => {
        if (m instanceof Uint8Array) return;
        const message = readHostMessage(JSON.parse(JSON.stringify(m)));
        if (message === null) throw new Error(`nobody can read ${JSON.stringify(m)}`);
        this.heard.push(message);
        if (message.kind === 'said' && message.before === true) this.before.push([...message.lines]);
        if (message.kind === 'said') this.lines.push(...message.lines);
        if (message.kind === 'unsaid') this.no.push({ words: message.words, text: message.text });
      },
      close: () => {
        this.closed = true;
      },
    }, hall.t);
    hall.inside.add(this);
    this.say({ kind: 'hello', protocol: PROTOCOL, player, name, ant: 'worker', settings: OUTSIDE, again: false, ...more });
  }
  say(message: unknown): void {
    this.hall.host.receive(this.link, message, this.hall.t);
  }
  chat(text: unknown): void {
    this.say({ kind: 'say', text });
  }
  /** The connection breaks. */
  drops(): void {
    this.hall.inside.delete(this);
    this.hall.host.disconnect(this.link, this.hall.t);
  }
  leaves(): void {
    this.say({ kind: 'bye' });
    this.hall.inside.delete(this);
  }
  get texts(): string[] {
    return this.lines.map((l) => (l.from === 'room' ? `(${l.text})` : `${l.name}: ${l.text}`));
  }
}

describe('saying something in a room', () => {
  it('is heard by everybody in it in one order, with a number, the time of day, and who said it', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna'), ben = new Guest(hall, 'p-ben', 'Ben');
    anna.chat('hello');
    hall.pass(1500);
    ben.chat('hi Anna');
    anna.chat('there is a drop here');
    const talk = (g: Guest): ChatLine[] => g.lines.filter((l) => l.from === 'game');
    expect(talk(anna)).toEqual(talk(ben));
    const people = anna.heard.filter((m) => m.kind === 'room').at(-1)!.room.people, [first, second, third] = talk(anna);
    expect(first).toEqual({ no: expect.any(Number), at: 20_000 * DAY, from: 'game', who: 'a1', name: 'Anna', color: people.find((p) => p.id === 'a1')!.color, text: 'hello' });
    expect(second).toMatchObject({ who: 'a2', name: 'Ben', color: people.find((p) => p.id === 'a2')!.color, at: 20_000 * DAY + 1500 });
    expect(first.color).not.toBe(second.color);
    expect([second.no - first.no, third.no - second.no]).toEqual([1, 1]);
    // Whoever passes it on hears what players say, and nothing else.
    expect(hall.said).toEqual([{ name: 'Anna', text: 'hello' }, { name: 'Ben', text: 'hi Anna' }, { name: 'Anna', text: 'there is a drop here' }]);
  });

  it('is cleaned by the host, whatever a phone sends, and rubbish is nobody’s business', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna'), ben = new Guest(hall, 'p-ben', 'Ben'), { dropped } = hall.host.stats;
    anna.chat('  two\nlines\u202e and <b>more</b>\u0000 ');
    anna.chat('x'.repeat(3000));
    for (const rubbish of ['', '  ', '\u200b', null, 7, {}, ['a'], undefined]) anna.chat(rubbish);
    expect(ben.lines.filter((l) => l.from === 'game').map((l) => l.text)).toEqual(['two lines and <b>more</b>', `${'x'.repeat(199)}…`]);
    expect(hall.host.stats.dropped - dropped).toBe(8);
    expect(readPhoneMessage({ kind: 'say', text: ' a\tb ' })).toEqual({ kind: 'say', text: 'a b' });
    for (const raw of [{ kind: 'said' }, { kind: 'said', lines: 'x' }, { kind: 'unsaid' }]) expect(readHostMessage(raw)).toBeNull();
    expect(readHostMessage({ kind: 'said', lines: [null, 7, { no: 1 }] })).toEqual({ kind: 'said', lines: [] });
  });

  it('is five things in ten seconds. What is more comes back with a friendly word, and nobody else has to wait for it', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna'), ben = new Guest(hall, 'p-ben', 'Ben');
    for (let i = 1; i <= 7; i += 1) anna.chat(`${i}`);
    ben.chat('me too');
    const said = (): string[] => ben.lines.filter((l) => l.from === 'game').map((l) => l.text);
    expect(said()).toEqual(['1', '2', '3', '4', '5', 'me too']);
    expect(anna.no).toEqual([{ words: 'One moment, you’re writing very fast.', text: '6' }, { words: 'One moment, you’re writing very fast.', text: '7' }]);
    // A new connection is no way round it.
    anna.drops();
    const again = new Guest(hall, 'p-anna', 'Anna', { again: true });
    again.chat('and from here?');
    expect(again.no).toHaveLength(1);
    hall.pass(CHAT.within);
    again.chat('now');
    expect(said().at(-1)).toBe('now');
    expect(hall.said).toHaveLength(7);
  });

  it('a phone that says far too much is hung up on in the end, and the room has only what was let through', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna'), ben = new Guest(hall, 'p-ben', 'Ben');
    for (let i = 0; i < 700; i += 1) anna.chat(`spam ${i}`);
    expect(anna.closed).toBe(true);
    expect(ben.lines.filter((l) => l.from === 'game')).toHaveLength(CHAT.most);
  });

  it('goes to whoever is in the tutorial anthill as well, and to who lies there dead', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna', { settings: DEFAULT_SETTINGS }), ben = new Guest(hall, 'p-ben', 'Ben');
    anna.chat('where am I?');
    ben.chat('in school');
    expect([anna.texts.slice(-2), ben.texts.slice(-2)]).toEqual([['Anna: where am I?', 'Ben: in school'], ['Anna: where am I?', 'Ben: in school']]);
  });

  it('comes to nothing in a world of one’s own, which goes on being written down as it was', () => {
    const hall = new Hall({ alone: true }), anna = new Guest(hall, 'p-anna', 'Anna');
    anna.chat('hello?');
    expect(hall.host.hear({ name: 'Josh', text: 'hello', at: hall.t }, hall.t)).toBeNull();
    anna.leaves();
    expect([anna.lines, anna.no, hall.said]).toEqual([[], [], []]);
    const saved = hall.host.save(hall.t)!;
    expect('chat' in saved).toBe(false);
    expect(saved.people.some((p) => 'gone' in p)).toBe(false);
  });
});

describe('what the room says itself', () => {
  it('is who has come, and who has gone', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna'), ben = new Guest(hall, 'p-ben', 'Ben');
    hall.pass(500);
    ben.leaves();
    expect(anna.texts).toEqual(['(Anna joined)', '(Ben joined)', '(Ben left)']);
    // She comes back a moment later. That they were told he had gone makes it news.
    new Guest(hall, 'p-ben', 'Ben the Bold');
    expect(anna.texts.at(-1)).toBe('(Ben the Bold joined)');
    expect(hall.said).toEqual([]);
  });

  it('is nothing when a connection breaks and comes back while her place is kept', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna'), ben = new Guest(hall, 'p-ben', 'Ben'), before = anna.texts.length;
    ben.drops();
    hall.pass(HOLD_MS - 2000);
    const back = new Guest(hall, 'p-ben', 'Ben', { again: true });
    // The same with a page that was loaded anew.
    back.drops();
    hall.pass(3000);
    new Guest(hall, 'p-ben', 'Ben').chat('I’m back');
    // And with a second phone that takes her place.
    new Guest(hall, 'p-ben', 'Ben');
    expect(anna.texts.slice(before)).toEqual(['Ben: I’m back']);
  });

  it('is that she has gone when her place is given up, and that she is back after that', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna'), ben = new Guest(hall, 'p-ben', 'Ben'), before = anna.texts.length;
    ben.drops();
    hall.pass(HOLD_MS + 1000);
    expect(anna.texts.slice(before)).toEqual(['(Ben left)']);
    new Guest(hall, 'p-ben', 'Ben', { again: true });
    expect(anna.texts.slice(before)).toEqual(['(Ben left)', '(Ben joined)']);
  });

  it('is nothing when the server was started again under them, and news for who has been away for longer', () => {
    const hall = new Hall();
    for (const [player, name] of [['p-anna', 'Anna'], ['p-ben', 'Ben'], ['p-cleo', 'Cleo'], ['p-dan', 'Dan']]) new Guest(hall, player, name);
    [...hall.inside][2].leaves();
    hall.pass(1000);
    const saved = JSON.parse(JSON.stringify(hall.host.save(hall.t))) as RoomSave, later = new Hall({ saved }, hall.t + 90_000);
    const anna = new Guest(later, 'p-anna', 'Anna', { again: true }), seen = anna.texts.length;
    new Guest(later, 'p-ben', 'Ben', { again: true });
    expect(anna.texts.slice(seen)).toEqual([]);
    // Cleo had left before that, and everybody was told.
    new Guest(later, 'p-cleo', 'Cleo');
    expect(anna.texts.slice(seen)).toEqual(['(Cleo joined)']);
    // Dan never came back after that, and has left like anybody whose connection broke.
    later.pass(HOLD_MS + 1000);
    expect(anna.texts.slice(seen)).toEqual(['(Cleo joined)', '(Dan left)']);
    later.pass(RETURN_MS);
    new Guest(later, 'p-dan', 'Dan');
    expect(anna.texts.slice(seen)).toEqual(['(Cleo joined)', '(Dan left)', '(Dan joined)']);
  });

  it('is that somebody died', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna'), saved = JSON.parse(JSON.stringify(hall.host.save(hall.t))) as RoomSave;
    void anna;
    // She has starved to nearly nothing.
    const [her] = saved.people as unknown as { life: Record<string, number>; pose: unknown }[];
    Object.assign(her.life, { health: 1e-7, food: 0, water: 0 });
    const later = new Hall({ saved }, hall.t + 1000), ben = new Guest(later, 'p-ben', 'Ben'), back = new Guest(later, 'p-anna', 'Anna', { again: true });
    expect(back.heard.some((m) => m.kind === 'welcome')).toBe(true);
    (later.host as unknown as { members: Map<string, { placed: boolean }> }).members.get('p-anna')!.placed = true;
    later.pass(3000);
    expect(ben.texts.at(-1)).toBe('(Anna died)');
    back.chat('ouch');
    expect(ben.texts.at(-1)).toBe('Anna: ouch');
  });
});

describe('what is kept', () => {
  it('is the last fifty lines, which whoever comes in is told in parts, right after the welcome', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna');
    for (let i = 1; i <= 60; i += 1) {
      anna.chat(`${i} ${'long '.repeat(38)}`);
      hall.pass(2500);
    }
    const ben = new Guest(hall, 'p-ben', 'Ben'), all = ben.before.flat();
    expect(all).toHaveLength(CHAT.kept);
    expect(ben.before.length).toBeGreaterThan(2);
    expect(all.at(-1)).toMatchObject({ from: 'room', text: 'Ben joined' });
    expect(all.slice(0, -1)).toEqual(anna.lines.slice(-CHAT.kept, -1));
    expect(ben.heard.findIndex((m) => m.kind === 'welcome')).toBeLessThan(ben.heard.findIndex((m) => m.kind === 'said'));
    // And from then on line by line, like everybody else.
    anna.chat('welcome');
    expect([ben.lines.at(-1)!.text, ben.lines.length]).toEqual(['welcome', CHAT.kept + 1]);
  });

  it('is there again when the room is opened again, in its pieces too, and nothing of it from more than a day ago', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna');
    anna.chat('yesterday');
    hall.pass(1000);
    const yesterday = JSON.parse(JSON.stringify(hall.host.save(hall.t))) as RoomSave, back = fromPieces(new Map(Object.entries(toPieces(yesterday, () => true, true)))) as RoomSave;
    expect(back.chat).toEqual(yesterday.chat);
    const soon = new Guest(new Hall({ saved: back }, hall.t + DAY / 2), 'p-ben', 'Ben');
    expect(soon.texts).toEqual(['(Anna joined)', 'Anna: yesterday', '(Ben joined)']);
    const { no } = soon.lines.at(-1)!;
    expect(no).toBe(3);
    const later = new Guest(new Hall({ saved: back }, hall.t + DAY + 60_000), 'p-ben', 'Ben');
    expect(later.texts).toEqual(['(Ben joined)']);
    expect(later.lines[0].no).toBe(3);
  });

  it('is nothing in a room from before there was a chat, and rubbish in it harms nobody', () => {
    const hall = new Hall();
    new Guest(hall, 'p-anna', 'Anna').chat('hi');
    const { chat: _, ...old } = JSON.parse(JSON.stringify(hall.host.save(hall.t))) as RoomSave;
    for (const chat of [undefined, null, 5, 'x', [], {}, { no: Number.NaN, lines: [7, null, { text: 'x' }] }, { no: 1e300, lines: 'x' }]) {
      const guest = new Guest(new Hall({ saved: chat === undefined ? old : { ...old, chat } }, hall.t + DAY), 'p-anna', 'Anna');
      expect(guest.texts, JSON.stringify(chat)).toEqual(['(Anna joined)']);
      guest.chat('hello');
      expect([guest.lines.map((l) => l.no), guest.texts.at(-1)]).toEqual([[1, 2], 'Anna: hello']);
    }
  });
});

describe('what comes from outside', () => {
  it('is heard by everybody and kept like the rest, with where it is from, and isn’t handed back out', () => {
    const hall = new Hall(), anna = new Guest(hall, 'p-anna', 'Anna');
    hall.pass(5000);
    const line = hall.host.hear({ name: ' Jo\u202esh ', text: 'hello\nfrom Discord', at: hall.t - 800.4 }, hall.t);
    expect(line).toEqual({ no: 2, at: hall.t - 800, from: 'discord', who: '', name: 'Josh', color: '', text: 'hello from Discord' });
    expect(anna.lines.at(-1)).toEqual(line);
    expect(hall.said).toEqual([]);
    expect(new Guest(hall, 'p-ben', 'Ben').texts).toEqual(['(Anna joined)', 'Josh: hello from Discord', '(Ben joined)']);
    // However many people write there: how much that is, is theirs to say.
    for (let i = 0; i < 20; i += 1) expect(hall.host.hear({ name: 'Josh', text: `${i}`, at: hall.t }, hall.t)).not.toBeNull();
  });
  it('is nothing without words, or when it is too old, and never from tomorrow', () => {
    const hall = new Hall();
    new Guest(hall, 'p-anna', 'Anna');
    expect(hall.host.hear({ name: 'Josh', text: ' \u200b ', at: hall.t }, hall.t)).toBeNull();
    expect(hall.host.hear({ name: 'Josh', text: 'old', at: hall.t - CHAT.lasts - 1000 }, hall.t)).toBeNull();
    expect(hall.host.hear({ name: '\u200b', text: 'hi', at: hall.t + 9_000_000 }, hall.t)).toMatchObject({ name: 'Somebody', at: hall.t });
    expect(hall.host.hear({ name: 'Josh', text: 'hi', at: Number.NaN }, hall.t)).toMatchObject({ at: hall.t });
    expect(hall.host.hear({ name: 'Josh', text: 'y'.repeat(4000), at: hall.t }, hall.t)!.text).toHaveLength(CHAT.letters);
  });
  it('fits what brings it to Discord and back (`worker/src/bridge.ts`), and nothing goes round twice', async () => {
    const posted: { username: string; content: string }[] = [], there: { id: string; content: string; timestamp: string; author: { id: string; username: string } }[] = [];
    const bridge: Bridge = new Bridge({ DISCORD_BOT_TOKEN: 'a-token', DISCORD_WORLD_WEBHOOK: 'https://discord.com/api/webhooks/111/a-secret' }, async (url, init) => {
      if (init.method === 'POST') {
        posted.push(JSON.parse(init.body as string) as (typeof posted)[number]);
        return new Response(null, { status: 204 });
      }
      const after = new URL(url).searchParams.get('after');
      return Response.json(url.includes('/messages') ? there.filter((m) => after === null || Number(m.id) > Number(after)).reverse() : { channel_id: '555' });
    }, (line) => void hall.host.hear(line, hall.t));
    const hall = new Hall({ onSaid: ({ from, name, text }) => void (from === 'game' && bridge.tell({ name, text })) }), anna = new Guest(hall, 'p-anna', 'Anna'), seconds = async (many: number): Promise<void> => {
      for (let i = 0; i < many; i += 1) {
        hall.pass(1000);
        await bridge.step(hall.t);
      }
    };
    await seconds(8);
    anna.chat('  hi   from the island ');
    there.push({ id: '1001', content: 'hi from the sofa', timestamp: new Date(hall.t).toISOString(), author: { id: '7', username: 'Somebody' } });
    await seconds(8);
    expect(posted.map((p) => [p.username, p.content])).toEqual([['Anna', 'hi from the island']]);
    expect(anna.texts.slice(-2)).toEqual(['Anna: hi from the island', 'Somebody: hi from the sofa']);
    expect(anna.lines.at(-1)).toMatchObject({ from: 'discord', who: '', color: '' });
  });
});

describe('over a bad wire', () => {
  const BAD = { latencyMs: 180, jitterMs: 120, stallRate: 0.1, stallMs: 300 };
  const talk = (lines: readonly ChatLine[]): string[] => lines.filter((l) => l.from !== 'room').map((l) => `${l.name}: ${l.text}`);

  it('both have the same lines in the same order, each of them once', async () => {
    const room = new Room(), anna = room.phone('p-anna', { name: 'Anna', net: BAD }), ben = room.phone('p-ben', { name: 'Ben', net: { ...BAD, latencyMs: 40 } });
    await room.run(2500);
    expect(anna.link.chat.say('one')).toBe('');
    expect(ben.link.chat.say('two')).toBe('');
    await room.run(60);
    expect(anna.link.chat.say('three')).toBe('');
    await room.run(1500);
    expect(talk(anna.link.chat.lines).sort()).toEqual(['Anna: one', 'Anna: three', 'Ben: two']);
    expect(ben.link.chat.lines.map((l) => l.no)).toEqual(anna.link.chat.lines.map((l) => l.no));
    expect(talk(ben.link.chat.lines)).toEqual(talk(anna.link.chat.lines));
    expect(anna.link.people.map((p) => p.name).sort()).toEqual(['Anna', 'Ben']);
  }, 60_000);

  it('whoever was cut off hears what was said meanwhile, once, and is told when she can’t say anything', async () => {
    const room = new Room(), anna = room.phone('p-anna', { name: 'Anna', net: { latencyMs: 60 } }), ben = room.phone('p-ben', { name: 'Ben', net: { latencyMs: 60 } }), heard: string[] = [];
    await room.run(2000);
    anna.link.chat.say('before');
    await room.run(500);
    ben.link.chat.onLine((l, when) => heard.push(`${l.text} ${when}`));
    ben.cutOff = true;
    ben.breakWire();
    await room.run(1500);
    expect(ben.link.chat.say('hello?')).toBe(NO_WAY);
    anna.link.chat.say('Ben, are you there?');
    await room.run(6000);
    ben.cutOff = false;
    await room.run(6000);
    expect(ben.link.status.state).toBe('online');
    expect(heard).toEqual(['Ben, are you there? missed']);
    expect(ben.link.chat.say('back again')).toBe('');
    await room.run(800);
    expect(talk(anna.link.chat.lines)).toEqual(['Anna: before', 'Anna: Ben, are you there?', 'Ben: back again']);
    // Nobody was told that he had gone, for his place was kept.
    expect(anna.link.chat.lines.filter((l) => l.from === 'room').map((l) => l.text)).toEqual(['Anna joined', 'Ben joined']);
  }, 60_000);

  it('the server starting again from an older save loses nobody’s place in the talk', async () => {
    const room = new Room(), anna = room.phone('p-anna', { name: 'Anna', net: { latencyMs: 40 } }), ben = room.phone('p-ben', { name: 'Ben', net: { latencyMs: 40 } });
    await room.run(2000);
    anna.link.chat.say('kept');
    await room.run(500);
    const saved = room.host.save(room.t);
    ben.link.chat.say('lost by the server');
    await room.run(500);
    room.restart(saved);
    await room.run(8000);
    expect([anna.link.status.state, ben.link.status.state]).toEqual(['online', 'online']);
    anna.link.chat.say('still here');
    await room.run(500);
    for (const { link } of [anna, ben]) expect(talk(link.chat.lines)).toEqual(['Anna: kept', 'Ben: lost by the server', 'Anna: still here']);
  }, 60_000);

  it('one who writes faster than she may is told by her own phone, and with what the host turns down she gets her words back', async () => {
    const room = new Room(), anna = room.phone('p-anna', { name: 'Anna', net: { latencyMs: 50 } }), back: string[][] = [];
    await room.run(1500);
    anna.link.chat.onRefused((words, text) => back.push([words, text]));
    for (let i = 0; i < 5; i += 1) expect(anna.link.chat.say(`${i}`)).toBe('');
    expect(anna.link.chat.say('six')).toBe('One moment, you’re writing very fast.');
    // A phone that doesn't count.
    (anna.link as unknown as { send(m: unknown): void }).send({ kind: 'say', text: 'seven' });
    await room.run(500);
    expect(back).toEqual([['One moment, you’re writing very fast.', 'seven']]);
    expect(talk(anna.link.chat.lines)).toHaveLength(5);
  }, 60_000);
});
