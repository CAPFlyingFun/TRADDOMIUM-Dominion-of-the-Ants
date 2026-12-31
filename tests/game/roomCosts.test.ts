/**
 * WHAT A ROOM COSTS: bytes and messages to and from each phone, the server's time for each second, and how big the saved room gets, with 2, 6 and 12 players and everything there is to have about them.
 * The real host and the phones' real links and minds, over wires that count (`netRig.ts`, `roomBeastsRig.ts`). In every run of the tests a small one is looked at. The whole table, which stands in `docs/ROOM-COSTS.md`:
 *
 *   ROOM_COSTS=all npx vitest run tests/game/roomCosts.test.ts
 */
import { appendFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { Insects } from '../../src/game/insects/Insects';
import type { Recruited } from '../../src/game/life/recruited';
import { toPieces } from '../../src/game/net/keeping';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { START } from '../../src/game/world/start';
import { clearInsects, live } from './insectRig';
import { groundHeight } from './netRig';
import { beside, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';

const FIELD = world(START.wx + 700, START.wz + 700), KINDS: readonly HunterKey[] = ['wolf-spider', 'jumping-spider', 'stag-beetle', 'cane-spider'], WHOLE = process.env.ROOM_COSTS === 'all', SECONDS = WHOLE ? 30 : 10;
beforeAll(makeBodies, 120_000);
afterEach(clearInsects);

/** What a message is, in one word: its kind, and what is asked for. */
const BYTES = ['', 'claim', 'view', 'correction', 'ping', 'clock', 'mates', 'mates seen', 'guards', 'guards seen', 'beasts', 'beasts seen'];
const wordOf = (m: unknown): string => {
  if (m instanceof Uint8Array) return BYTES[m[0]] ?? '?';
  const { kind, ask } = m as { kind: string; ask?: { ask: string } };
  return ask === undefined ? kind : ask.ask;
};
type Inner = {
  tamer: { wins(her: unknown, it: unknown, well: number, ms: number): void; of(p: string): Recruited[]; tell(p: string, all: readonly Recruited[], ms: number): void };
  knocks: { tames?(who: unknown, d: unknown, well: number, parts: readonly unknown[], ms: number): void };
  wild: { who(n: string, s: unknown): unknown }; settings: Record<string, number>; isHere(id: string): boolean; worldMs(t: number): number;
};
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const push = (turn: number, pace = 4): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace });

export interface Scene {
  readonly players: number;
  /** Wild ones among them, and whether those go for them. */
  readonly wild?: number;
  readonly angry?: boolean;
  /** Each has one of her own along. */
  readonly own?: boolean;
  /** One stands there that nobody has claimed, and every third player rides hers, every sixth goes about as it, and one rides what another has lent him. */
  readonly rides?: boolean;
  /** Everybody stands still. */
  readonly still?: boolean;
  /** Everybody bites one of the wild ones, whichever is nearest, twice a second. */
  readonly fight?: boolean;
}
export interface Cost {
  /** Each phone, a second: bytes and messages. */
  readonly up: number; readonly down: number; readonly ups: number; readonly downs: number;
  /** Of the busiest phone. */
  readonly mostUp: number; readonly mostDown: number;
  /** The server's time for a second, ms. */
  readonly ms: number;
  /** The saved room, bytes, and ms to write it all down. */
  readonly saved: number; readonly saves: number;
  /** Bytes a second in all, by what they were. */
  readonly by: Readonly<Record<string, number>>;
}

export async function costOf({ players, wild = 0, angry = false, own = false, rides = false, still = false, fight = false }: Scene): Promise<Cost> {
  const w = new Wilderness(), all: readonly Field[] = Array.from({ length: players }, (_, i) => w.field(`p-player${i}`, { settings: { wildAggression: angry ? 1 : 0 } }));
  const insects: Insects | null = own ? await live({ settings: () => ({ ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 }) } as never) : null;
  await w.goes(600);
  all.forEach((f, i) => {
    w.puts(f, beside(FIELD, (i % 4) * 14, Math.floor(i / 4) * 14));
    if (insects !== null) f.keeps(insects);
  });
  await w.goes(1200);
  if (own) all.forEach((f, i) => {
    const host = inner(w), { name } = seatAt(KINDS[i % 4], FIELD, 30 + i), { wx, wz } = f.body.at;
    host.tamer.wins(w.member(f), host.wild.who(name, host.settings), 1, 0);
    const one = host.tamer.of(f.phone.player).at(-1)!;
    one.at = v3(wx + 3, groundHeight(world(wx + 3, wz)), wz);
    host.tamer.tell(f.phone.player, [one], 0);
  });
  for (let i = 0; i < wild; i += 1) w.lives.push(seatAt(KINDS[i % 4], beside(FIELD, 20 + 45 * Math.cos(i * 2.4) * Math.sqrt((i + 1) / wild), 15 + 45 * Math.sin(i * 2.4) * Math.sqrt((i + 1) / wild)), i));
  await w.goes(2500);
  const on = new Set<Field>();
  if (rides) {
    const host = inner(w), it = seatAt('wolf-spider', beside(FIELD, 10, 10), 25);
    w.lives.push(it);
    await w.goes(800);
    const { name } = it, parts = all.slice(0, 2).map((f, i) => ({ who: f.phone.player, food: 5, since: i }));
    host.knocks.tames?.(host.wild.who(name, host.settings), { name, generation: 0, torpor: 0, at: 0, doses: [], spot: v3(it.at.wx, 200, it.at.wz) }, 1, parts, host.worldMs(w.t));
    const idOf = (f: Field): string => host.tamer.of(f.phone.player)[0].id;
    all.forEach((f, i) => {
      if (i % 3 !== 0) return;
      f.saddle!.asks(idOf(f), i % 6 === 3 ? 'steer' : 'ride');
      on.add(f);
    });
    // The second one's is lent to the second to last, who gets on it.
    const lends = all[1], has = all.at(-1)!;
    if (has !== all[0] && has !== lends) {
      lends.phone.link.ask({ ask: 'shares', who: idOf(lends), what: 'ride', whom: [has.phone.link.me] });
      const spot = lends.companions!.find(idOf(lends))!.at;
      w.puts(has, beside(spot, 2));
      await w.goes(700);
      has.saddle!.asks(idOf(lends), 'ride');
      on.add(has);
    }
    await w.goes(1500);
  }
  // Everything that goes over a wire from here on, by what it is.
  const by: Record<string, number> = {}, size = (m: unknown): number => (m instanceof Uint8Array ? m.byteLength : new TextEncoder().encode(JSON.stringify(m)).length);
  for (const f of all) for (const way of ['up', 'down'] as const) {
    const wire = f.phone.wires.at(-1)![way], send = wire.send.bind(wire);
    wire.send = (m) => {
      const word = `${way === 'up' ? '↑' : '↓'} ${wordOf(m)}`;
      by[word] = (by[word] ?? 0) + size(m) / SECONDS;
      send(m);
    };
  }
  const { host } = w, receive = host.receive.bind(host), was = all.map(({ phone: p }) => [p.bytes('up'), p.bytes('down'), p.messages('up'), p.messages('down')]);
  let heard = 0;
  host.receive = (link, raw, now) => {
    const began = performance.now();
    receive(link, raw, now);
    heard += performance.now() - began;
  };
  w.hostMs = 0;
  const from = w.t;
  let frame = 0;
  await w.goes(SECONDS * 1000, () => {
    w.heals();
    const t = (w.t - from) / 1000;
    frame += 1;
    if (fight) for (const [i, f] of all.entries()) if ((frame + i * 7) % 30 === 0) {
      const near = [...f.beasts.minds.moved].filter(({ name }) => name.startsWith('i:')).sort((a, b) => Math.hypot(a.at.wx - f.body.at.wx, a.at.wz - f.body.at.wz) - Math.hypot(b.at.wx - f.body.at.wx, b.at.wz - f.body.at.wz))[0];
      if (near === undefined) continue;
      w.puts(f, beside(near.at, 0.6));
      f.bites(near.name, 5, i % 3 === 0 ? 'sting' : 'bite');
    }
    all.forEach(({ phone: { drive } }, i) => {
      drive.heading = i + t * 0.6;
      drive.push = still ? 0 : 1;
    });
    if (!still) for (const f of on) f.wish = push(all.indexOf(f) + t * 0.6);
  });
  const each = all.map(({ phone: p }, i) => [p.bytes('up'), p.bytes('down'), p.messages('up'), p.messages('down')].map((v, k) => (v - was[i][k]) / SECONDS)), mean = (k: number): number => each.reduce((n, row) => n + row[k], 0) / players;
  const began = performance.now(), pieces = toPieces(host.save(w.t)!, (id) => host.isHere(id), true), saves = performance.now() - began;
  if (rides) expect((host as unknown as { reins: { list(): readonly unknown[] } }).reins.list().length).toBeGreaterThan(0);
  return {
    up: mean(0), down: mean(1), ups: mean(2), downs: mean(3), mostUp: Math.max(...each.map((r) => r[0])), mostDown: Math.max(...each.map((r) => r[1])), ms: (w.hostMs + heard) / SECONDS,
    saved: Object.values(pieces).reduce((n, text) => n + text.length, 0), saves, by: Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1])),
  };
}

const SCENES: Readonly<Record<string, Omit<Scene, 'players'>>> = {
  'standing still': { still: true },
  'walking': {},
  'and 12 wild animals about': { wild: 12 },
  'and those go for them': { wild: 12, angry: true },
  'and all of them fight those': { wild: 12, angry: true, own: true, fight: true },
  'and each has one of her own along': { wild: 12, own: true },
  'and some ride, control, borrow, one is unclaimed': { wild: 12, own: true, rides: true },
};
const say = (name: string, players: number, c: Cost): void => {
  const n = (v: number): string => v.toFixed(v < 10 ? 1 : 0), line = `COST ${players} ${name}: up ${n(c.up)} B/s in ${n(c.ups)} (most ${n(c.mostUp)}), down ${n(c.down)} B/s in ${n(c.downs)} (most ${n(c.mostDown)}); server ${c.ms.toFixed(1)} ms/s; saved ${(c.saved / 1024).toFixed(1)} KB in ${c.saves.toFixed(1)} ms; ${Object.entries(c.by).slice(0, 14).map(([k, v]) => `${k} ${n(v)}`).join(', ')}`;
  console.log(line);
  if (process.env.ROOM_COSTS_OUT !== undefined) appendFileSync(process.env.ROOM_COSTS_OUT, `${line}\n`);
};

describe.runIf(WHOLE)('the whole table', () => {
  for (const players of [2, 6, 12]) for (const [name, scene] of Object.entries(SCENES)) it(`${players} players, ${name}`, async () => say(name, players, await costOf({ players, ...scene })), 600_000);
});

describe('what a room costs', () => {
  it('a dozen animals that stand about are told of in one message, and not in twelve: a player who rests among them says hardly more than one who rests beside a single one', async () => {
    const [few, many] = [await costOf({ players: 1, wild: 1, still: true }), await costOf({ players: 1, wild: 12, still: true })];
    expect(few.ups).toBeLessThan(1.8);
    // One more now and then is something new: one of them has begun to do something else.
    expect(many.ups).toBeLessThan(3);
  }, 60_000);

  it('six players with everything there is about them: each phone says no more than two dozen things a second, and the server is idle for more than nine tenths of the time', async () => {
    const all = await costOf({ players: 6, wild: 12, own: true, rides: true }), before = await costOf({ players: 6, wild: 12, own: true });
    expect(all.ups).toBeLessThan(24);
    expect(all.up).toBeLessThan(1200);
    expect(all.down).toBeLessThan(5000);
    expect(all.ms).toBeLessThan(100);
    expect(all.saved / 1024).toBeLessThan(30);
    // What is shared, lent, ridden and waits to be claimed is told when it changes, and else costs next to nothing: less than one ant that walks.
    const news = ['rides', 'lent', 'hers', 'drowsy', 'own'].reduce((n, word) => n + (all.by[`↓ ${word}`] ?? 0), 0);
    expect(news).toBeLessThan(150);
    expect(all.downs - before.downs).toBeLessThan(25);
  }, 60_000);

  it('those who only stand about cost their owner nothing, however many they are, until one is hungrier than a moment ago', async () => {
    const w = new Wilderness(), f = w.field('p-player0');
    await w.goes(1500);
    const host = inner(w);
    for (let i = 0; i < 20; i += 1) host.tamer.wins(w.member(f), host.wild.who(seatAt(KINDS[i % 4], FIELD, i).name, host.settings), 1, 0);
    await w.goes(1000);
    const seen: Recruited[][] = [], { hers } = f.phone.link, hears = hers.hears.bind(hers);
    hers.hears = (some, gone) => {
      seen.push([...some]);
      hears(some, gone);
    };
    await w.goes(30_000);
    expect(seen.flat()).toHaveLength(0);
    const one = host.tamer.of('p-player0')[3];
    one.life.food -= 0.02;
    await w.goes(11_000);
    expect(seen.flat().map(({ id, life }) => [id, Math.round(life.food * 100)])).toEqual([[one.id, Math.round(one.life.food * 100)]]);
  }, 60_000);
});
