/** What of a web isn't as it was built: the order she mends it in and how soon, a web nobody lives in, the book of all of them, and the host who keeps it. */
import { describe, expect, it, vi } from 'vitest';
import type { Ask } from '../../src/game/life/happenings';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { MAX_TEXT, PROTOCOL, readHostMessage, type HostMessage } from '../../src/game/net/protocol';
import type { WireSpot } from '../../src/game/net/things';
import { DEFAULT_SETTINGS, HARVEST } from '../../src/game/settings';
import type * as Habits from '../../src/game/wildlife/habits';
import { sortOf, threadsIn, type Pattern, type Web } from '../../src/game/webs/contract';
import { Feeling } from '../../src/game/webs/felt';
import { planWeb } from '../../src/game/webs/plan';
import { SNARE } from '../../src/game/webs/snare';
import { fallen, inOrder, MENDS, mendedBy, MOST_TORN, MOST_WEBS, readTorn, readWebState, spins, tornBy, WebBook, type WebState } from '../../src/game/webs/state';
import { CREATURES } from '../../src/game/wild/species';
import { gameHour } from '../../src/game/world/time';
import { OUTSIDE } from './netRig';
import { siteFor } from './websSites';

/** None of the game's own animals has a web yet. Here the jumping spider has one, so that the host has somebody who dies and is followed by another. */
vi.mock('../../src/game/wildlife/habits', async (original) => {
  const was = await original<typeof Habits>();
  return { ...was, habitsNamed: (what: string) => (what === 'jumping-spider' ? was.habitsOf('spider.widow') : was.habitsNamed(what)) };
});

const MINUTE = 60_000, S = DEFAULT_SETTINGS, DAY = S.dayMinutes * MINUTE, NAME = 'i:jumping-spider:12.-7.3', OTHER = 'i:jumping-spider:12.-7.4', WORM = 'i:earthworm:9.-4.1';
const webOf = (pattern: Pattern, seed = 3): Web => planWeb(siteFor(pattern, seed), seed)!;
/** That hour of the world's first whole day, ms. */
const hour = (h: number): number => ((h - 9 + 24) / 24) * DAY;
const state = (n: number, at: number, more: Partial<WebState> = {}): WebState => ({ name: NAME, torn: Array.from({ length: n }, (_, i) => 10 + i), at, ...more });
const still = (s: WebState, worldMs: number): number => mendedBy(s, worldMs, S).torn.length;

describe('mending', () => {
  it('goes a thread at a time, by night much faster than by day', () => {
    expect([gameHour(hour(0), S), gameHour(hour(12), S)]).toEqual([0, 12]);
    const night = state(20, hour(0)), day = state(20, hour(9));
    expect([still(night, hour(0) + MENDS.night * MINUTE * 0.9), still(night, hour(0) + MENDS.night * MINUTE * 1.1), still(night, hour(0) + MENDS.night * MINUTE * 5.1)]).toEqual([20, 19, 15]);
    expect([still(day, hour(9) + MENDS.day * MINUTE * 0.9), still(day, hour(9) + MENDS.day * MINUTE * 1.1), still(day, hour(9) + MENDS.day * MINUTE * 3.1)]).toEqual([20, 19, 17]);
    expect(MENDS.day).toBeGreaterThan(3 * MENDS.night);
    // In the order it was given in: the first is the first that is whole again.
    expect(mendedBy(night, hour(0) + MENDS.night * MINUTE * 5.1, S).torn).toEqual(night.torn.slice(5));
    // Nothing is mended before it has torn, whatever a clock says.
    expect(still(night, 0)).toBe(20);
  });

  it('takes her no longer than most of a night, however much is torn: the more it is, the quicker she is at each', () => {
    const few = Math.floor(MENDS.whole / MENDS.night), whole = MENDS.whole * MINUTE;
    // The dark lasts from 19 to half past 6.
    expect(whole).toBeLessThan((11.5 / 24) * DAY);
    for (const n of [few + 1, 60, 200, MOST_TORN]) {
      const s = state(n, hour(19.5));
      expect([still(s, s.at + 0.99 * whole) > 0, still(s, s.at + 1.01 * whole)]).toEqual([true, 0]);
      expect(still(s, s.at + 0.5 * whole) / n).toBeCloseTo(0.5, 1);
      const { until } = mendedBy(s, s.at + 1, S);
      expect((until - s.at) / MINUTE).toBeCloseTo(MENDS.whole / n, 3);
    }
    expect((mendedBy(state(few, hour(20)), hour(20) + 1, S).until - hour(20)) / MINUTE).toBeCloseTo(MENDS.night, 3);
  });

  it('says which thread she is at, and until when that takes her', () => {
    // Across an evening and a morning, with a day of another length as well.
    for (const dayMinutes of [S.dayMinutes, 37]) for (const from of [0, 3.3, 6.4, 6.6, 12, 18.9, 19.2, 23.99]) {
      const s = state(30, (from / 24) * dayMinutes * MINUTE);
      let at = s.at;
      for (let done = 0; done < 30; done += 1) {
        const { torn, next, until } = mendedBy(s, at, { dayMinutes });
        expect([torn.length, next]).toEqual([30 - done, 10 + done]);
        expect(until).toBeGreaterThan(at);
        expect(mendedBy(s, until - 5, { dayMinutes }).torn).toHaveLength(30 - done);
        at = until + 1;
      }
      expect(mendedBy(s, at, { dayMinutes })).toEqual({ torn: [], next: null, until: Infinity });
    }
  });

  it('begins with what carries the web, and the order is the same on every phone', () => {
    for (const pattern of ['wheel', 'tangle', 'loose', 'funnel'] as const) {
      const web = webOf(pattern), some = Array.from({ length: 60 }, (_, i) => (i * 37) % threadsIn(web)), first = inOrder(web, some), places = first.map((i) => MENDS.order.indexOf(sortOf(web, i)));
      expect(new Set(first)).toEqual(new Set(some));
      expect(places).toEqual([...places].sort((a, b) => a - b));
      expect(inOrder(web, [...some].reverse())).toEqual(first);
      // What is torn besides changes nothing in the order of the others.
      const fewer = new Set(some.slice(0, 20));
      expect(inOrder(web, fewer)).toEqual(first.filter((i) => fewer.has(i)));
      expect(inOrder(web, [-1, 0.5, threadsIn(web), 3, 3])).toEqual([3]);
      expect(inOrder(web, Array.from({ length: threadsIn(web) }, (_, i) => i)).length).toBe(Math.min(MOST_TORN, threadsIn(web)));
    }
    expect(new Set(MENDS.order).size).toBe(MENDS.order.length);
  });
});

describe('a web nobody lives in', () => {
  it('isn’t mended, and falls to pieces over some days', () => {
    const web = webOf('tangle'), left = hour(12), s = state(9, hour(0), { left });
    // What she had mended before she died is whole.
    const by = mendedBy({ ...s, left: undefined } as WebState, left, S).torn;
    expect(mendedBy(s, left + 9 * DAY, S)).toEqual({ torn: by, next: null, until: Infinity });
    let was = new Set<number>();
    for (const share of [0, 0.1, 0.5, 0.9, 1]) {
      const now = new Set(fallen(web, left, left + share * MENDS.falls * DAY, S));
      expect(now.size / threadsIn(web)).toBeCloseTo(share, 1);
      for (const i of was) expect(now.has(i)).toBe(true);
      was = now;
    }
    const all = tornBy(web, { ...s, torn: [] }, left + MENDS.falls * DAY, S);
    expect(all).toHaveLength(threadsIn(web));
    expect(tornBy(web, undefined, 0, S)).toEqual([]);
    expect(tornBy(web, { ...state(4, 0), left: 0 }, 0, S)).toEqual([10, 11, 12, 13]);
  });
});

describe('the book', () => {
  it('keeps only what isn’t whole', () => {
    const book = new WebBook();
    expect([book.of(NAME), book.list(0, S), book.changes]).toEqual([undefined, [], 0]);
    expect(book.tears(NAME, [4, 2], hour(0))).toEqual({ name: NAME, torn: [4, 2], at: hour(0) });
    expect([book.list(hour(0), S).length, book.changes]).toEqual([1, 1]);
    // Said anew it is all that is torn, not what is torn besides.
    book.tears(NAME, [2], hour(0) + 3 * MINUTE);
    expect(book.of(NAME)).toEqual({ name: NAME, torn: [2], at: hour(0) + 3 * MINUTE });
    expect(book.list(hour(0) + 9 * MINUTE, S)).toEqual([]);
    expect(book.of(NAME)).toBeUndefined();
    book.tears(NAME, [], 5);
    expect(book.list(5, S)).toEqual([]);
  });

  it('knows whether anybody lives there', () => {
    const book = new WebBook();
    expect(book.sits(NAME, true, 5, S)).toBeNull();
    book.tears(NAME, [4, 2, 8], hour(0));
    const died = hour(0) + 1.5 * MENDS.night * MINUTE;
    expect(book.sits(NAME, false, died, S)).toEqual({ name: NAME, torn: [2, 8], at: died, left: died });
    expect(book.sits(NAME, false, died + 5, S)).toBeNull();
    // Whoever walks there tears it as before, and nobody mends that.
    expect(book.tears(NAME, [2, 8, 30], died + DAY)).toEqual({ name: NAME, torn: [2, 8, 30], at: died + DAY, left: died });
    // Somebody new has built it anew.
    expect(book.sits(NAME, true, died + 2 * DAY, S)).toEqual({ name: NAME, torn: [], at: died + 2 * DAY });
    expect(book.of(NAME)).toBeUndefined();
    // A whole one falls to pieces as well.
    expect(book.sits(OTHER, false, 7, S)).toEqual({ name: OTHER, torn: [], at: 7, left: 7 });
    expect(book.list(7 + 99 * DAY, S)).toHaveLength(1);
    book.clear();
    expect(book.list(0, S)).toEqual([]);
  });

  it('forgets the one nobody has touched for longest when there are too many', () => {
    const book = new WebBook(), name = (i: number): string => `i:jumping-spider:12.-7.${i}`;
    for (let i = 0; i < MOST_WEBS; i += 1) book.tears(name(i), [1], hour(12) + i);
    book.tears(name(0), [1, 2], hour(12) + 999);
    book.tears(name(MOST_WEBS), [1], hour(12) + 1000);
    expect([book.list(hour(12) + 1000, S).length, book.of(name(0))?.torn, book.of(name(1))]).toEqual([MOST_WEBS, [1, 2], undefined]);
  });

  it('is read from a save and off the wire, and rubbish is none', () => {
    expect(readWebState({ name: NAME, torn: [3, 1, 3], at: 7, more: 1 })).toEqual({ name: NAME, torn: [3, 1], at: 7 });
    expect(readWebState({ name: NAME, torn: [], at: 7, left: 5 })).toEqual({ name: NAME, torn: [], at: 7, left: 5 });
    expect(readWebState({ name: NAME, torn: [], at: 7, left: 'x' })).toEqual({ name: NAME, torn: [], at: 7 });
    // One of a spider only a newer version knows.
    expect(readWebState({ name: 'i:mygale:1.2.0', torn: [1], at: 7 })).not.toBeNull();
    for (const bad of [null, 5, 'x', {}, { name: 'n:0', torn: [], at: 0 }, { name: NAME, torn: 'x', at: 0 }, { name: NAME, torn: [-1], at: 0 }, { name: NAME, torn: [1.5], at: 0 }, { name: NAME, torn: [1], at: -1 }, { name: NAME, torn: [1], at: NaN }]) expect(readWebState(bad)).toBeNull();
    expect([readTorn(undefined), readTorn([1e9]), readTorn(Array.from({ length: 900 }, (_, i) => i))?.length]).toEqual([null, null, MOST_TORN]);
  });
});

/** One phone's world, spoken to directly. */
class One {
  readonly heard: HostMessage[] = [];
  readonly host: Host;
  private readonly link: ReturnType<Host['connect']>;
  constructor(saved?: RoomSave, public t = 0, alone = true) {
    this.host = new Host(t, { alone, bornAs: 1, ...(saved === undefined ? {} : { saved }) });
    this.link = this.host.connect({ send: (m) => { const read = m instanceof Uint8Array ? null : readHostMessage(JSON.parse(JSON.stringify(m))); if (read !== null) this.heard.push(read); }, close: () => {} }, t);
    this.host.receive(this.link, { kind: 'hello', protocol: PROTOCOL, player: 'p-anna', name: 'Anna', ant: 'worker', settings: OUTSIDE, again: false } as never, (this.t += 100));
  }
  ask(ask: Ask | Record<string, unknown>): this {
    this.host.receive(this.link, { kind: 'ask', ask } as never, (this.t += 100));
    return this;
  }
  pass(minutes: number): this {
    const until = this.t + minutes * MINUTE;
    while (this.t < until) this.host.step((this.t = Math.min(until, this.t + 6000)));
    return this;
  }
  save(): RoomSave { return JSON.parse(JSON.stringify(this.host.save(this.t))) as RoomSave; }
  get now(): number { return this.host.worldMs(this.t); }
  /** What the phone was told of webs, all of it. */
  get told(): WebState[] { return this.heard.flatMap((m) => (m.kind === 'web' ? [m.web] : [])); }
}

describe('the host', () => {
  it('writes down what has torn, tells it and keeps it over a save', () => {
    expect([spins(NAME), spins(WORM), spins('n:0')]).toEqual([true, false, false]);
    expect(new One().save()).not.toHaveProperty('webs');
    const w = new One().ask({ ask: 'web', web: NAME, torn: [7, 3, 9] }), at = Math.round(w.now);
    expect(w.told).toEqual([{ name: NAME, torn: [7, 3, 9], at }]);
    // Of an animal that has none, of nobody, and of threads there can't be, it hears nothing.
    for (const ask of [{ ask: 'web', web: WORM, torn: [1] }, { ask: 'web', web: 'n:0', torn: [1] }, { ask: 'web', web: NAME, torn: [-1] }, { ask: 'web', web: NAME }]) w.ask(ask);
    expect(w.told).toHaveLength(1);
    const saved = w.save();
    expect(saved.webs).toEqual(w.told);
    // Her own world stands still while she is away, however long that is.
    const again = new One(saved, 9e9);
    expect(again.told).toEqual(w.told);
    // It is mended by itself, and then there is nothing to say of it any more.
    again.pass(3 * MENDS.day + 1);
    expect([again.told.length, again.save().webs]).toEqual([1, undefined]);
    expect(fromPieces(new Map(Object.entries(toPieces(saved, () => true, true))))).toMatchObject({ webs: saved.webs });
  });

  it('knows that nobody mends it while its spider is dead, and that whoever comes next builds it anew', () => {
    const w = new One().ask({ ask: 'web', web: NAME, torn: [7, 3, 9] }).ask({ ask: 'fell', prey: NAME }), died = w.told.at(-1)!;
    expect(died).toMatchObject({ name: NAME, torn: [7, 3, 9], left: died.at });
    // By then she would have mended one.
    expect(CREATURES['jumping-spider'].wait).toBeGreaterThan(MENDS.day + 1);
    w.pass(MENDS.day + 1);
    expect(w.save().webs).toEqual([died]);
    w.pass(CREATURES['jumping-spider'].wait * 2 + 60);
    expect(w.told.at(-1)).toMatchObject({ name: NAME, torn: [] });
    expect(w.told.at(-1)).not.toHaveProperty('left');
    expect(w.save().webs).toBeUndefined();
    // One whose web is whole.
    expect(new One().ask({ ask: 'fell', prey: OTHER }).told).toEqual([{ name: OTHER, torn: [], at: expect.any(Number), left: expect.any(Number) }]);
  });

  it('lets what she had put by fall when somebody has bitten it loose: a piece of meat, as big as that was', () => {
    const fly = 'i:housefly:12.-7.3', at: WireSpot = [512, 9 * 512, -1024, 0], w = new One(), steals = (more: Record<string, unknown>): One => w.ask({ ask: 'steals', web: NAME, what: fly, at, ...more });
    steals({}).ask({ ask: 'steals', web: NAME, what: 'ant', at });
    const { things = [], pieces } = w.save(), [one, ant] = things;
    expect([things.length, pieces, one.name === ant.name]).toEqual([2, 2, false]);
    expect(one).toMatchObject({ at, piece: { of: 'housefly', worth: expect.any(Number), cut: expect.any(Number) } });
    expect(ant).toMatchObject({ at, piece: { of: 'ant' } });
    // An ant weighs 1.6 mg.
    expect(ant.piece!.mg).toBeCloseTo(1.64 * SNARE.steal, 1);
    expect(one.piece!.mg).toBeGreaterThan(ant.piece!.mg);
    expect(one.piece!.worth).toBeCloseTo(one.piece!.mg * HARVEST.perMg, 1);
    // Out of a web nobody has, for nobody, out of nowhere, or from one of a nest: nothing.
    for (const more of [{ web: WORM }, { web: 'n:0' }, { what: 'sap' }, { what: undefined }, { what: 'a1' }, { at: undefined }, { at: [1, 2] }]) steals(more);
    expect(w.save().things).toHaveLength(2);
    expect(new One(undefined, 0, false).ask({ ask: 'steals', web: NAME, what: fly, at }).save().things ?? []).toEqual([]);
  });

  it('opens a world from before there were any, and one with rubbish in it', () => {
    const { webs: _, ...before } = new One().ask({ ask: 'web', web: NAME, torn: [7] }).save();
    const old = new One(before as RoomSave, 5e6);
    expect([old.told, old.save()]).toEqual([[], { ...before, at: expect.any(Number), bornAt: expect.any(Number), people: expect.any(Array) }]);
    for (const webs of [null, 5, 'x', { a: 1 }, [null, 7, { name: NAME }]]) expect(new One({ ...before, webs } as unknown as RoomSave, 5e6).told).toEqual([]);
  });

  it('hears nothing of it in a room with others, where there are no wild animals yet', () => {
    const w = new One(undefined, 0, false).ask({ ask: 'web', web: NAME, torn: [7] });
    expect([w.told, w.save().webs]).toEqual([[], undefined]);
  });

  it('can be told all of it at once', () => {
    const torn = Array.from({ length: MOST_TORN }, (_, i) => 3000 + i);
    expect(JSON.stringify({ kind: 'ask', ask: { ask: 'web', web: NAME, torn } }).length).toBeLessThan(MAX_TEXT);
    expect(new One().ask({ ask: 'web', web: NAME, torn }).told[0].torn).toEqual(torn);
    expect(readHostMessage({ kind: 'web', web: 5 })).toBeNull();
  });
});

describe('how much of a jolt comes to her', () => {
  const web = webOf('tangle'), none = { changes: 0, isTorn: (): boolean => false }, at = (k: number): { x: number; y: number; z: number } => ({ x: web.at.x + web.knots[3 * k], y: web.at.y + web.knots[3 * k + 1], z: web.at.z + web.knots[3 * k + 2] });

  it('is all of it where she sits, and less with every cm of thread', () => {
    const feeling = new Feeling(web, none);
    expect(feeling.of({ at: at(web.heart), hard: 0.8 })).toBeCloseTo(0.8, 2);
    const ways = Array.from({ length: web.knots.length / 3 }, (_, k) => k).filter((k) => k % 17 === 0).map((k) => ({ way: feeling.wayTo(at(k)), felt: feeling.of({ at: at(k), hard: 0.8 }) })).sort((a, b) => a.way - b.way);
    expect(ways.length).toBeGreaterThan(20);
    for (let i = 1; i < ways.length; i += 1) expect(ways[i].felt).toBeLessThanOrEqual(ways[i - 1].felt);
    // Even from the farthest corner something comes, and nothing from the air beside the web.
    expect(ways.at(-1)!.felt).toBeGreaterThan(0.1);
    expect(feeling.of({ at: { x: web.at.x + 300, y: web.at.y, z: web.at.z }, hard: 1 })).toBe(0);
  });

  it('is nothing over threads that are torn', () => {
    let torn = new Set<number>();
    const snare = { changes: 0, isTorn: (i: number): boolean => torn.has(i) }, feeling = new Feeling(web, snare), foot = Array.from({ length: threadsIn(web) }, (_, i) => i).find((i) => sortOf(web, i) === 'foot')!, end = at(web.to[foot]);
    const whole = feeling.of({ at: end, hard: 0.5 });
    expect(whole).toBeGreaterThan(0.05);
    // Every thread at her heart is gone.
    torn = new Set(Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => web.from[i] === web.heart || web.to[i] === web.heart));
    // Not before the web says that something has changed.
    expect(feeling.of({ at: end, hard: 0.5 })).toBe(whole);
    snare.changes += 1;
    expect(feeling.of({ at: end, hard: 0.5 })).toBe(0);
  });
});
