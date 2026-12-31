/** What a server remembers, for how long, and how it is written down: half a year of somebody's playing must not be lost. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOST_SOURCES } from '../../src/game/forage/Stock';
import { grownLife, newLife, type Life } from '../../src/game/life/life';
import { Host, REMEMBER_MOST, REMEMBER_MS, type RoomSave } from '../../src/game/net/Host';
import { fromPieces, PIECES, toPieces } from '../../src/game/net/keeping';
import { newWirePose } from '../../src/game/net/pose';
import { PROTOCOL, STEP_MS } from '../../src/game/net/protocol';
import { NESTS } from '../../src/game/nest/catalog';
import { COUNTS, newProfile, type Profile } from '../../src/game/quest/profile';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { MOST_KEPT } from '../../src/game/wild/Wilds';
import { REGIONS } from '../../src/game/world/regions';

const DAY = 24 * 3_600_000;
type Person = RoomSave['people'][number];

/** Somebody who has done all there is: every quest, every region, every marked place and landmark. */
function doneAll(life: Life): Profile {
  const p = newProfile();
  Object.assign(life, { level: 40, xp: 123.4500000001, food: 0.734112345678, water: 0.612345678912, lived: 81234.55000000012, crop: [{ kind: 'water', amount: 250.123456789 }, { kind: 'honeydew', amount: 250.123456789 }] });
  life.firsts.push('drink:dew', 'eat:honeydew', 'eat:nectar', 'eat:sap', 'stage:juvenile', 'stage:adolescent', 'stage:subadult', 'stage:adult');
  for (const c of COUNTS) p.tally[c] = 12345.678901234567;
  for (const id of ['first-drink', 'sweet-discovery', 'stock-the-nursery', 'above-the-grass']) p.quests.push({ id, revision: 1, nest: 'n:41', done: 3, status: 'done', counted: ['1.159500.-57190.33', '1.159501.-57190.12', '1.159502.-57191.7'] });
  for (const { id } of REGIONS) {
    p.regions.push(id);
    for (let k = 1; k < 4; k += 1) p.found.push(`b:${id}.${k}`);
  }
  for (let k = 0; k < Math.max(150, NESTS.length); k += 1) p.found.push(`s:grass:1594.-572.${2000 + k}`);
  return p;
}
function person(i: number, seenAt: number, sort: 'new' | 'grown' | 'all' = 'grown'): Person {
  const player = `d290f1ee-6c54-4b01-90e6-${String(i).padStart(12, '0')}`, id = `a${i}`, life = sort === 'new' ? newLife(id, 'worker', player, 'n:0') : grownLife(id, 'worker', player, 'n:0');
  const profile = sort === 'all' ? doneAll(life) : newProfile();
  return { player, id, name: `ʻĀnela ${i}`, ant: 'worker', seenAt, pose: { ...newWirePose(), x: 1_306_151_936, z: -468_398_080, height: 102_400, turn: 4_111_222_333, growth: 255 }, life, profile };
}
const roomOf = (people: Person[], at: number): RoomSave => ({ format: 1, at, bornAt: at - 200 * DAY, creator: people[0].player, settings: DEFAULT_SETTINGS, joined: people.length, people, things: [], sources: [] });
const hello = (player: string): unknown => ({ kind: 'hello', protocol: PROTOCOL, player, name: 'Anna', ant: 'worker', settings: {}, again: false });

describe('a player who has left', () => {
  it('is remembered for half a year with all she has done, and then forgotten', () => {
    let now = 1000 * DAY;
    const her = person(1, now, 'all'), saved = JSON.parse(JSON.stringify(roomOf([her], now))) as RoomSave, host = new Host(now, { saved });
    now += REMEMBER_MS - DAY;
    host.step(now);
    expect(REMEMBER_MS).toBe(180 * DAY);
    const [still] = host.save(now)!.people;
    expect(still.profile).toEqual(her.profile);
    expect(still.life).toMatchObject({ level: 40, growth: 1 });
    host.step(now + 2 * DAY);
    expect(host.save(now)!.people).toEqual([]);
  });

  it('makes room when there are too many: first those who only looked in, then whoever has been away the longest', () => {
    const now = 1000 * DAY, people: Person[] = [];
    for (let i = 1; i <= REMEMBER_MOST; i += 1) people.push(person(i, now - i * 60_000));
    // Five who looked in only a moment ago.
    for (let i = 1; i <= 5; i += 1) people.push(person(5000 + i, now - 1, 'new'));
    // She has just hatched as well, but has finished something.
    const quick = person(6000, now - 50 * DAY, 'new');
    (quick.profile as Profile).tally.quests = 1;
    people.push(quick);
    const host = new Host(now, { saved: roomOf(people, now) }), away = host.away;
    host.step(now);
    const left = new Set(host.save(now)!.people.map((p) => p.id));
    expect(left.size).toBe(REMEMBER_MOST);
    expect(people.map((p) => p.id).filter((id) => !left.has(id)).sort()).toEqual(['a5001', 'a5002', 'a5003', 'a5004', 'a5005', 'a6000']);
    expect(host.away).toBeGreaterThan(away);
  });
});

describe('a room written down', () => {
  it('comes back the same out of its pieces, and none of them is ever too heavy', () => {
    const at = 1000 * DAY, people = Array.from({ length: REMEMBER_MOST }, (_, i) => person(i + 1, i < 64 ? at : at - i, 'all')), room = roomOf(people, at);
    const things = Array.from({ length: 4000 }, (_, i) => ({ name: `1.${159_500 + i}.-57190.${i % 90}`, n: 100_000 + i, at: [1_306_151_936 + i, 102_400, -468_398_080, 4_111_222_333] as const }));
    // As many as are ever remembered of what was eaten from and of wild animals, each with as much to say of it as there can be.
    const sources = Array.from({ length: MOST_SOURCES }, (_, i) => ({ name: `s:grass:${-1594 - i}.-1572.${i}`, left: 1234.5678901234, at: 15_552_000_000 + i })), wild = Array.from({ length: MOST_KEPT }, (_, i) => ({ name: `i:earthworm:${-1594 - (i % 9)}.-1572.${i}`, generation: 100 + (i % 9), left: 0.1234, at: 15_552_000_000, until: 15_552_900_000 }));
    const pieces = toPieces({ ...room, things, sources, wild }, (id) => Number(id.slice(1)) <= 64, true);
    expect(Object.keys(pieces).sort()).toEqual([...PIECES].sort());
    // One entry takes 2 MB, and one letter may be two bytes.
    for (const [name, text] of Object.entries(pieces)) expect(text.length, name).toBeLessThan(650_000);
    const back = fromPieces(new Map(Object.entries(pieces))) as RoomSave;
    expect([back.things, back.sources, back.wild]).toEqual([things, sources, wild]);
    expect(back.settings).toEqual(room.settings);
    const byId = (list: readonly Person[]): Person[] => [...list].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
    expect(byId(back.people)).toEqual(JSON.parse(JSON.stringify(people)));
  });

  it('in one piece, as it used to be, still opens, and a broken piece costs no more than what is in it', () => {
    const at = 1000 * DAY, room = roomOf([person(1, at), person(2, at - 1), person(3, at - 2)], at);
    expect(fromPieces(new Map([['room', room]]))).toBe(room);
    expect(fromPieces(new Map())).toBeUndefined();
    const pieces = new Map(Object.entries(toPieces(room, (id) => id === 'a1', true)));
    pieces.set('away.2', '[{');
    expect((fromPieces(pieces) as RoomSave).people.map((p) => p.id)).toEqual(['a3', 'a1']);
    pieces.set('room', 'rubbish');
    expect(fromPieces(pieces)).toBeUndefined();
  });
});

/** The server's own room, with a storage and sockets that are only pretended. */
describe('the server', () => {
  const kept = new Map<string, unknown>();
  let rows = 0, alarmAt = 0, now = 1000 * DAY;
  interface Socket { readonly say: (m: unknown) => void; readonly hangUp: () => void; readonly heard: { kind: string }[] }
  let latest: Socket | null = null;
  beforeEach(() => {
    kept.clear();
    rows = alarmAt = 0;
    now = 1000 * DAY;
    vi.useFakeTimers({ now, toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.stubGlobal('Response', class { constructor(readonly body: unknown, readonly init: unknown) {} });
    vi.stubGlobal('WebSocketPair', class {
      0 = {};
      1: unknown;
      constructor() {
        const ears = new Map<string, (e: { data: unknown }) => void>(), heard: { kind: string }[] = [];
        this[1] = {
          accept: () => {}, close: () => {}, addEventListener: (what: string, cb: (e: { data: unknown }) => void) => ears.set(what, cb),
          send: (m: unknown) => { if (typeof m === 'string') heard.push(JSON.parse(m) as { kind: string }); },
        };
        latest = { heard, say: (m) => ears.get('message')?.({ data: JSON.stringify(m) }), hangUp: () => ears.get('close')?.({ data: null }) };
      }
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const storage = {
    get: (names: string[]) => Promise.resolve(new Map(names.filter((n) => kept.has(n)).map((n) => [n, structuredClone(kept.get(n))]))),
    put: (entries: Record<string, unknown>) => {
      for (const [name, v] of Object.entries(entries)) kept.set(name, structuredClone(v));
      rows += Object.keys(entries).length;
      return Promise.resolve();
    },
    setAlarm: (at: number) => { alarmAt = at; return Promise.resolve(); }, deleteAlarm: () => Promise.resolve(), deleteAll: () => { kept.clear(); return Promise.resolve(); },
  };
  interface Served { fetch(r: unknown): Promise<unknown>; alarm(): Promise<void> }
  const open = async (env: unknown = {}): Promise<Served> => {
    // Its types are the server's, which the game's own check knows nothing of.
    const path = '../../worker/src/Room.ts', { Room } = await import(path) as { Room: new (state: unknown, env: unknown) => Served };
    let read: Promise<void> = Promise.resolve();
    const room = new Room({ storage, blockConcurrencyWhile: (f: () => Promise<void>) => { read = f(); return read; }, waitUntil: () => {} }, env);
    await read;
    return room;
  };
  const join = async (room: Served, player: string): Promise<Socket> => {
    await room.fetch(null);
    const socket = latest as unknown as Socket;
    socket.say(hello(player));
    return socket;
  };
  const people = (): string[] => (fromPieces(kept as Map<string, unknown>) as RoomSave).people.map((p) => p.player).sort();

  it('keeps those who are away when it starts again, and writes only what has changed', async () => {
    let room = await open();
    const a = await join(room, 'p-anna'), b = await join(room, 'p-ben');
    vi.advanceTimersByTime(STEP_MS * 10);
    a.hangUp();
    // His phone stays in touch.
    const play = (seconds: number): void => {
      for (let i = 0; i < seconds; i += 1) {
        vi.advanceTimersByTime(1000);
        b.say({ kind: 'who' });
      }
    };
    play(65);
    expect(people()).toEqual(['p-anna', 'p-ben']);
    // From here on nobody comes or goes: a minute costs what is about those who are here, and no more.
    const before = rows;
    play(130);
    expect(rows - before).toBe(2);
    b.hangUp();
    expect(alarmAt - Date.now()).toBe(180 * DAY);
    expect(people()).toEqual(['p-anna', 'p-ben']);
    // Months later, on a server that has started again.
    vi.setSystemTime(now + 170 * DAY);
    room = await open();
    const written = rows, c = await join(room, 'p-anna');
    expect((c.heard.find((m) => m.kind === 'welcome') as unknown as { you: string }).you).toBe('a1');
    c.hangUp();
    expect(people()).toEqual(['p-anna', 'p-ben']);
    expect(rows - written).toBeLessThan(8);
    await room.alarm();
    expect(kept.size).toBe(0);
  });

  it('tells Discord of each who comes and each who goes, once, however she goes: with a word, closed, or silent for good, and the last one too', async () => {
    const posts: string[] = [];
    vi.stubGlobal('fetch', (_url: string, init: { body?: string }) => {
      if (init.body !== undefined) posts.push(...(JSON.parse(init.body) as { content: string }).content.split('\n'));
      return Promise.resolve({ ok: true, status: 204, headers: new Map() });
    });
    const room = await open({ DISCORD_WORLD_WEBHOOK: 'https://discord.com/api/webhooks/123456789012345678/abc-DEF_0123456789' });
    const comes = async (player: string, name: string): Promise<Socket> => {
      await room.fetch(null);
      const socket = latest as unknown as Socket;
      socket.say({ ...(hello(player) as object), name });
      return socket;
    };
    /** So many seconds go by, and these phones stay in touch. */
    const play = async (seconds: number, ...here: Socket[]): Promise<void> => {
      for (let i = 0; i < seconds; i += 1) {
        await vi.advanceTimersByTimeAsync(1000);
        for (const s of here) s.say({ kind: 'who' });
      }
    };
    const anna = await comes('p-anna', 'Anna'), ben = await comes('p-ben', 'Ben');
    await comes('p-cat', 'Cat');
    await play(3, anna, ben);
    expect(posts).toEqual(['-# Anna joined', '-# Ben joined', '-# Cat joined']);
    // Ben says so. Of Cat nothing more is heard, and her socket stays open.
    ben.say({ kind: 'bye' });
    await play(45, anna);
    expect(posts.slice(3)).toEqual(['-# Ben left']);
    await play(10, anna);
    expect(posts.slice(3)).toEqual(['-# Ben left', '-# Cat left']);
    // A line that breaks for a moment is nobody's business.
    anna.hangUp();
    await play(10);
    const again = await comes('p-anna', 'Anna');
    await play(5, again);
    expect(posts).toHaveLength(5);
    // The last of them closes the game: the room is still awake to say so, and then it rests.
    again.hangUp();
    await play(29);
    expect(posts).toHaveLength(5);
    await play(5);
    expect(posts.slice(5)).toEqual(['-# Anna left']);
    await play(600);
    expect(posts).toHaveLength(6);
  });

  it('opens a room that was written down in one piece, and cuts it up', async () => {
    kept.set('room', roomOf([person(1, now), person(2, now - DAY, 'all')], now));
    const room = await open(), a = await join(room, 'p-anna');
    vi.advanceTimersByTime(100);
    a.hangUp();
    expect(typeof kept.get('room')).toBe('string');
    expect(people()).toHaveLength(3);
    expect((fromPieces(kept) as RoomSave).people.find((p) => p.id === 'a2')?.profile).toEqual(person(2, 0, 'all').profile);
  });
});
