/** What has happened to wild animals: the host's book of who sits where, and that a seat is somebody else's only once the one who sat there is dead (Joshua and ChatGPT, 2026-12-28). */
import { describe, expect, it } from 'vitest';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import type { Target } from '../../src/game/abilities/deeds';
import { mateName } from '../../src/game/colony/contract';
import { FOODS } from '../../src/game/forage/foods';
import type { Stock } from '../../src/game/forage/Stock';
import { mostIn, packLine } from '../../src/game/harvest/carcass';
import { insectName } from '../../src/game/life/names';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { newWirePose, STEPS_PER_CM } from '../../src/game/net/pose';
import { MAX_TEXT, PROTOCOL, readHostMessage, type HostMessage } from '../../src/game/net/protocol';
import { changedSettings, DEFAULT_SETTINGS, readSettings, type WorldSettings } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { beingOf } from '../../src/game/wild/being';
import type { Seat } from '../../src/game/wild/contract';
import { statsOf, xpOf } from '../../src/game/wild/numbers';
import { CREATURES } from '../../src/game/wild/species';
import { MOST_KEPT, readSeat, SEATS_AT_ONCE, Wilds } from '../../src/game/wild/Wilds';
import { groundHeight, OUTSIDE, Room, type Phone } from './netRig';

const WORM = 'i:earthworm:9.-4.1', OTHER = 'i:earthworm:9.-4.2', S = DEFAULT_SETTINGS, MINUTE = 60_000, { wait, mends } = CREATURES.earthworm, LIES = FOODS.meat.lastsMinutes!;
const nothing = (): boolean => false;

describe('the book of seats', () => {
  it('knows nothing of anybody whom nobody has touched', () => {
    const w = new Wilds();
    expect([w.generationOf(WORM), w.isIn(WORM, 0), w.leftOf(WORM, 0), w.list(0), w.changes]).toEqual([0, true, 1, [], 0]);
    expect(w.who(WORM, S)).toEqual(beingOf(WORLD_SEED, WORM, 0, S));
    // Asked for, and still nothing written down.
    expect(w.list(0)).toEqual([]);
    expect(w.who('n:0', S)).toBeNull();
  });

  it('a wound mends evenly, and is forgotten once it is whole', () => {
    const w = new Wilds(), most = statsOf(w.who(WORM, S)!).health!;
    w.hurt(WORM, most / 2, 0, S);
    expect(w.leftOf(WORM, 0)).toBeCloseTo(0.5, 9);
    // From nothing it would be whole in half an hour.
    expect(w.leftOf(WORM, (mends / 4) * MINUTE)).toBeCloseTo(0.75, 9);
    // Bitten again meanwhile: what has mended counts.
    w.hurt(WORM, most / 4, (mends / 4) * MINUTE, S);
    expect(w.leftOf(WORM, (mends / 4) * MINUTE)).toBeCloseTo(0.5, 9);
    expect(w.leftOf(WORM, mends * MINUTE)).toBe(1);
    expect(w.list((mends / 4) * MINUTE)).toHaveLength(1);
    expect(w.list(mends * MINUTE)).toEqual([]);
    w.renew(mends * MINUTE, nothing);
    expect([w.list(0), w.changes]).toEqual([[], 0]);
    // As long as nobody says that it is dead there is something left of it.
    w.hurt(WORM, most * 9, 0, S);
    expect(w.leftOf(WORM, 0)).toBeGreaterThan(0);
    expect(w.isIn(WORM, 0)).toBe(true);
  });

  it('one that got away stays under for a while and is the same one when it is back, as hurt as it still is', () => {
    const w = new Wilds(), before = w.who(WORM, S);
    w.lives(WORM, 0.2, true, 1000, S);
    expect([w.isIn(WORM, 1000), w.isIn(WORM, 1000 + wait * MINUTE - 1), w.isIn(WORM, 1000 + wait * MINUTE)]).toEqual([false, false, true]);
    expect(w.leftOf(WORM, 1000 + wait * MINUTE)).toBeCloseTo(0.2 + wait / mends, 3);
    for (let t = 0; t < 3; t += 1) expect(w.renew(t * wait * MINUTE, nothing)).toEqual([]);
    expect([w.generationOf(WORM), w.changes]).toEqual([0, 0]);
    expect(w.who(WORM, S)).toEqual(before);
    // One that is only let be, up on the ground, is there all the time.
    w.lives(OTHER, 0.7, false, 0, S);
    expect([w.isIn(OTHER, 0), w.leftOf(OTHER, 0)]).toEqual([true, 0.7]);
    // Whole and there: nothing to remember.
    w.lives(OTHER, 1, false, 0, S);
    expect(w.list(0).map((s) => s.name)).not.toContain(OTHER);
  });

  it('one that was brought down leaves its seat to somebody else, once, after its time and not before nothing is left of it', () => {
    const w = new Wilds(), first = w.who(WORM, S)!, at = 5 * MINUTE;
    w.falls(WORM, at, S);
    expect([w.isIn(WORM, at), w.leftOf(WORM, at), w.isIn(WORM, Infinity)]).toEqual([false, 0, false]);
    // What is dead isn't hurt any more.
    w.hurt(WORM, 5, at, S);
    expect(w.leftOf(WORM, at)).toBe(0);
    expect(w.renew(at + wait * MINUTE - 1, nothing)).toEqual([]);
    expect(w.renew(at + 2 * wait * MINUTE, (name) => name === WORM)).toEqual([]);
    expect([w.generationOf(WORM), w.changes]).toEqual([0, 0]);
    expect(w.renew(at + 2 * wait * MINUTE, nothing)).toEqual([{ name: WORM, generation: 1 }]);
    expect(w.renew(at + 9 * wait * MINUTE, nothing)).toEqual([]);
    const next = w.who(WORM, S)!;
    expect([next.generation, w.isIn(WORM, at + 2 * wait * MINUTE), w.leftOf(WORM, 1e9), w.changes]).toEqual([1, true, 1, 1]);
    expect([next.level, next.size]).not.toEqual([first.level, first.size]);
    // And whoever sits there now is remembered for good.
    expect(w.list(1e12)).toEqual([{ name: WORM, generation: 1 }]);
  });

  it('nobody becomes somebody else by being left alone, whatever is asked and however long it takes', () => {
    const w = new Wilds(), names = Array.from({ length: 50 }, (_, i) => insectName('earthworm', 1594 + (i % 7), -572 - i, i)), first = names.map((n) => w.who(n, S));
    for (let hour = 0; hour < 200; hour += 1) w.renew(hour * 60 * MINUTE, nothing);
    expect(names.map((n) => w.who(n, S))).toEqual(first);
  });

  it('how long all that takes the world has a say in', () => {
    const w = new Wilds();
    w.falls(WORM, 0, { wildWait: 0.1 });
    w.falls(OTHER, 0, { wildWait: 10 });
    expect(w.renew(0.1 * wait * MINUTE, nothing).map((s) => s.name)).toEqual([WORM]);
    expect(w.renew(9.9 * wait * MINUTE, nothing)).toEqual([]);
    expect(w.renew(10 * wait * MINUTE, nothing).map((s) => s.name)).toEqual([OTHER]);
  });

  it('is never longer than so: those nobody has touched for longest go first, and are their first ones again', () => {
    const w = new Wilds(), phone = new Wilds(), name = (i: number): string => insectName('earthworm', i, 0, 0);
    for (let i = 0; i < MOST_KEPT + 60; i += 1) w.put({ name: name(i), generation: 1 });
    for (const seat of w.list(0)) phone.put(seat);
    // The very first has been touched again since.
    w.lives(name(0), 0.5, false, 0, S);
    const told = w.renew(0, nothing);
    expect(told).toEqual(Array.from({ length: 60 }, (_, i) => ({ name: name(i + 1), generation: 0 })));
    expect(w.list(0)).toHaveLength(MOST_KEPT);
    expect([w.generationOf(name(0)), w.generationOf(name(1)), w.generationOf(name(61))]).toEqual([1, 0, 1]);
    // Every phone hears of it, and so has the same ones.
    for (const seat of told) phone.put(seat);
    expect(phone.list(0).map((s) => s.name).sort()).toEqual(w.list(0).map((s) => s.name).sort());
    expect(JSON.stringify(w.list(0)).length / MOST_KEPT).toBeLessThan(90);
  });

  it('works out who somebody is once and keeps it, for several at a time, until the world’s settings or whoever sits there is another', () => {
    const w = new Wilds(), names = Array.from({ length: 20 }, (_, i) => insectName('earthworm', 1594, -572, i));
    let asked = 0;
    // Whoever is worked out asks for the highest level there is.
    const settings = Object.defineProperty({ ...S }, 'wildHighest', { get: () => { asked += 1; return 150; } }), first = names.map((n) => w.who(n, settings)), once = asked;
    expect(once).toBeGreaterThan(0);
    for (let frame = 0; frame < 100; frame += 1) names.forEach((n, i) => expect(w.who(n, settings)).toBe(first[i]));
    // A fight goes on beside it, and so do the times.
    for (let i = 0; i < 50; i += 1) w.hurt(names[3], 1, i * 50, settings);
    expect(asked).toBe(once);
    w.falls(names[3], 5000, S);
    w.renew(5000 + wait * MINUTE, nothing);
    expect(w.who(names[3], settings)).toMatchObject({ name: names[3], generation: 1 });
    expect(w.who(names[4], settings)).toBe(first[4]);
    expect(w.who(names[4], { ...S, wildLowest: 9, wildHighest: 9 })?.level).toBe(9);
    // Far more than are ever about: the right ones all the same.
    const all = Array.from({ length: 300 }, (_, i) => insectName('earthworm', 1590, -570, i));
    expect([...all, ...all].map((n) => w.who(n, S))).toEqual([...all, ...all].map((n) => beingOf(WORLD_SEED, n, 0, S)));
  });

  it('comes out of a save as it went in, and what makes no sense stays out', () => {
    const seats: Seat[] = [{ name: WORM, generation: 3 }, { name: OTHER, generation: 0, left: 0.25, at: 9000, until: 12_000 }, { name: 'i:earthworm:1.2.0', generation: 1, until: 5, dead: true }, { name: 'i:mantis:1.2.0', generation: 2 }];
    expect((JSON.parse(JSON.stringify(seats)) as unknown[]).map(readSeat)).toEqual(seats);
    for (const raw of [null, 5, 'x', {}, { name: WORM }, { name: 'n:0', generation: 1 }, { name: WORM, generation: -1 }, { name: WORM, generation: 1.5 }, { name: WORM, generation: '1' }]) expect(readSeat(raw)).toBeNull();
    // Half of it is broken: what is left of it still makes sense.
    expect(readSeat({ name: WORM, generation: 1, left: 7, at: 3, until: 'soon', dead: 'yes' })).toEqual({ name: WORM, generation: 1 });
    expect(readSeat({ name: WORM, generation: 1, left: 0.5 })).toEqual({ name: WORM, generation: 1 });
    // One of a kind this version doesn't know is nobody here, and is kept for a version that does.
    const w = new Wilds();
    w.put(seats[3]);
    expect([w.who(seats[3].name, S), w.list(0)]).toEqual([null, [seats[3]]]);
  });
});

/** One phone's world, spoken to directly, and as much time as one likes. */
class One {
  readonly heard: HostMessage[] = [];
  readonly host: Host;
  private readonly link: ReturnType<Host['connect']>;
  constructor(saved?: RoomSave, public t = 0, { alone = true, settings = {} }: { alone?: boolean; settings?: Partial<WorldSettings> } = {}) {
    this.host = new Host(t, { alone, bornAs: 1, ...(saved === undefined ? {} : { saved }) });
    this.link = this.host.connect({ send: (m) => { const read = m instanceof Uint8Array ? null : readHostMessage(JSON.parse(JSON.stringify(m))); if (read !== null) this.heard.push(read); }, close: () => {} }, t);
    this.host.receive(this.link, { kind: 'hello', protocol: PROTOCOL, player: 'p-anna', name: 'Anna', ant: 'worker', settings: { ...OUTSIDE, ...settings }, again: false } as never, (this.t += 100));
  }
  ask(ask: unknown): this {
    this.host.receive(this.link, { kind: 'ask', ask } as never, (this.t += 100));
    return this;
  }
  pass(minutes: number): this {
    const until = this.t + minutes * MINUTE;
    while (this.t < until) this.host.step((this.t = Math.min(until, this.t + 6000)));
    return this;
  }
  save(): RoomSave { return JSON.parse(JSON.stringify(this.host.save(this.t))) as RoomSave; }
  get wild(): Wilds { return (this.host as unknown as { wild: Wilds }).wild; }
  get stock(): Stock { return (this.host as unknown as { keeper: { stock: Stock } }).keeper.stock; }
  /** What the phone was told of seats, all of it. */
  get told(): Seat[] { return this.heard.flatMap((m) => (m.kind === 'wild' ? m.seats : [])); }
  get felled(): number[] { return this.heard.flatMap((m) => (m.kind === 'happened' && m.happened.what === 'felled' ? [m.happened.xp] : [])); }
  meat(name = WORM): number { return this.stock.left(name, this.host.worldMs(this.t)); }
}

describe('the host', () => {
  it('works out for itself who that was, and pays for each once', () => {
    const w = new One(), who = beingOf(WORLD_SEED, WORM, 0, S)!;
    // Somebody who hasn't been born yet, one of a kind that can't be brought down, and no animal at all.
    for (const ask of [{ ask: 'fell', prey: WORM, generation: 1 }, { ask: 'fell', prey: 'i:housefly:9.-4.1' }, { ask: 'fell', prey: 'i:aphid:9.-4.1' }, { ask: 'fell', prey: 'i:earthworm:09.-4.1' }]) w.ask(ask);
    expect([w.felled, w.told, w.meat()]).toEqual([[], [], 0]);
    w.ask({ ask: 'fell', prey: WORM, generation: 0 });
    // As much to eat as there is on one of its size, whatever a phone would have said.
    expect(w.meat()).toBeCloseTo(mostIn(WORM, who.size), 1);
    expect(w.told).toEqual([{ name: WORM, generation: 0, until: expect.any(Number), dead: true }]);
    w.ask({ ask: 'fell', prey: WORM, generation: 0 }).ask({ ask: 'fell', prey: WORM });
    expect([w.felled.length, w.told.length]).toEqual([1, 1]);
  });

  it('takes one that is dead for dead, though nobody is left to learn from it', () => {
    const w = new One(), her = [...(w.host as unknown as { members: Map<string, { life: { health: number } }> }).members.values()][0];
    her.life.health = 0;
    w.ask({ ask: 'fell', prey: WORM });
    expect([w.felled, w.wild.isIn(WORM, w.host.worldMs(w.t)), w.told]).toEqual([[], false, [expect.objectContaining({ name: WORM, dead: true })]]);
    expect(w.pass(wait + 1).wild.generationOf(WORM)).toBe(1);
  });

  it('puts somebody new there once its time is up and nothing is left of it to eat, and tells her phone', () => {
    const w = new One().ask({ ask: 'fell', prey: WORM });
    w.pass(wait + 1);
    // It has lain there for a quarter of an hour, and there is still something of it to be had.
    expect([w.meat() > 0, w.wild.generationOf(WORM), w.wild.isIn(WORM, w.host.worldMs(w.t))]).toEqual([true, 0, false]);
    w.pass(LIES - wait);
    expect([w.meat(), w.wild.generationOf(WORM), w.told.at(-1)]).toEqual([0, 1, { name: WORM, generation: 1 }]);
    // Once, and for good.
    w.pass(3 * wait);
    expect(w.told).toHaveLength(2);
    // Eaten up sooner, it is its time that counts.
    const quick = new One().ask({ ask: 'fell', prey: WORM });
    quick.stock.take(WORM, 1e4, quick.host.worldMs(quick.t));
    expect([quick.pass(wait - 1).wild.generationOf(WORM), quick.pass(2).wild.generationOf(WORM)]).toEqual([0, 1]);
    // And that one can be brought down as well, by its own name only.
    expect(quick.ask({ ask: 'fell', prey: WORM, generation: 0 }).felled).toHaveLength(1);
    expect(quick.ask({ ask: 'fell', prey: WORM, generation: 1 }).felled).toHaveLength(2);
  });

  it('remembers how it is with one that got away, and for how long nobody meets it', () => {
    const w = new One().ask({ ask: 'lives', prey: WORM, generation: 0, left: 0.3, gone: true }), now = (): number => w.host.worldMs(w.t);
    expect(w.told).toEqual([{ name: WORM, generation: 0, left: 0.3, at: expect.any(Number), until: expect.any(Number) }]);
    // Nobody brings down what isn't there.
    w.ask({ ask: 'fell', prey: WORM, generation: 0 });
    expect([w.felled, w.wild.isIn(WORM, now())]).toEqual([[], false]);
    w.pass(wait);
    expect(w.wild.isIn(WORM, now())).toBe(true);
    expect(w.wild.leftOf(WORM, now())).toBeCloseTo(0.3 + wait / mends, 2);
    expect(w.ask({ ask: 'fell', prey: WORM, generation: 0 }).felled).toHaveLength(1);
    // Of somebody else, or of no animal at all, it hears nothing.
    const told = w.told.length;
    for (const ask of [{ ask: 'lives', prey: OTHER, generation: 2, left: 0.3, gone: true }, { ask: 'lives', prey: 'i:mantis:1.2.0', generation: 0, left: 0.3, gone: true }, { ask: 'lives', prey: WORM, generation: 0, left: 1, gone: false }]) w.ask(ask);
    expect(w.told).toHaveLength(told);
  });

  it('keeps all of it over a save, and a world where nothing has happened to anybody has nothing of it in there', () => {
    expect(new One().save()).not.toHaveProperty('wild');
    const w = new One().ask({ ask: 'fell', prey: WORM }).ask({ ask: 'lives', prey: OTHER, left: 0.4, gone: true }).pass(5), saved = w.save(), later = 9e9;
    expect(saved.wild).toHaveLength(2);
    // Her own world stands still while she is away, however long that is.
    const again = new One(saved, later), now = again.host.worldMs(again.t);
    expect([again.wild.isIn(WORM, now), again.wild.isIn(OTHER, now)]).toEqual([false, false]);
    expect(again.wild.leftOf(OTHER, now)).toBeCloseTo(w.wild.leftOf(OTHER, w.host.worldMs(w.t)), 3);
    expect(again.told.map((s) => s.name).sort()).toEqual([WORM, OTHER]);
    // It doesn't come back to life for that, and pays nothing twice.
    expect(again.ask({ ask: 'fell', prey: WORM, generation: 0 }).felled).toEqual([]);
    again.pass(LIES);
    expect([again.wild.generationOf(WORM), again.wild.generationOf(OTHER), again.wild.isIn(OTHER, again.host.worldMs(again.t))]).toEqual([1, 0, true]);
    // Who sits there now stays there, over the next save as well.
    const third = new One(again.save(), later + 1e6);
    expect(third.wild.who(WORM, S)).toEqual(again.wild.who(WORM, S));
    // In the server's pieces it is with what has been moved and eaten.
    expect(fromPieces(new Map(Object.entries(toPieces(saved, () => true, true))))).toMatchObject({ wild: saved.wild });
  });

  it('opens a world from before all this, where what lies dead is dead, and one with rubbish in it', () => {
    const line = packLine(Array.from({ length: 17 }, (_, i) => v3(15_200 + i, 200, -5600))), w = new One().ask({ ask: 'fell', prey: WORM }).ask({ ask: 'lies', carcass: { name: WORM, size: 1, line } }).pass(3), { wild: _, ...before } = w.save();
    expect(before.remains!.carcasses).toHaveLength(1);
    const old = new One(before as RoomSave, 5e6);
    // Up to v3.0.80 it would have been alive again beside its own body.
    expect(old.wild.isIn(WORM, old.host.worldMs(old.t))).toBe(false);
    expect(old.told).toEqual([expect.objectContaining({ name: WORM, dead: true })]);
    old.pass(LIES);
    expect(old.wild.generationOf(WORM)).toBe(1);
    // Nothing has ever been fought there.
    const { sources: __, remains: ___, ...none } = before;
    expect(new One(none as RoomSave, 5e6).told).toEqual([]);
    for (const wild of [null, 5, 'x', [null, 7, { name: 'n:0', generation: 1 }, { name: WORM, generation: 'x' }], { a: 1 }]) {
      const broken = new One({ ...none, wild } as unknown as RoomSave, 5e6);
      expect(broken.told).toEqual([]);
      expect(broken.ask({ ask: 'fell', prey: WORM }).felled).toHaveLength(1);
    }
  });

  it('tells a phone that comes in all there is, in parts that fit', () => {
    const seats = Array.from({ length: 130 }, (_, i): Seat => ({ name: insectName('earthworm', -1500 - i, 1700 + i, 100 + i), generation: 1000 + i, left: 0.1234, at: 8_000_000_000, until: 9_000_000_000 })), w = new One({ ...new One().save(), wild: seats }, 5e6);
    const parts = w.heard.filter((m) => m.kind === 'wild');
    expect(parts.map((m) => m.seats.length)).toEqual([SEATS_AT_ONCE, SEATS_AT_ONCE, SEATS_AT_ONCE, SEATS_AT_ONCE, 130 - 4 * SEATS_AT_ONCE]);
    for (const m of parts) expect(JSON.stringify(m).length).toBeLessThan(MAX_TEXT);
    expect(w.told.map((s) => [s.name, s.generation])).toEqual(seats.map((s) => [s.name, s.generation]));
    expect(readHostMessage({ kind: 'wild', seats: 'x' })).toBeNull();
    expect(readHostMessage({ kind: 'wild', seats: [5, { name: WORM, generation: 1 }] })).toEqual({ kind: 'wild', seats: [{ name: WORM, generation: 1 }] });
  });

  it('believes nobody in a room with others: there are no wild animals yet', () => {
    const w = new One(undefined, 0, { alone: false }).ask({ ask: 'fell', prey: WORM }).ask({ ask: 'lives', prey: OTHER, left: 0.4, gone: true });
    expect([w.told, w.felled, w.meat(), w.save().wild]).toEqual([[], [], 0, undefined]);
  });
});

describe('her phone and the host', () => {
  it('have the same ones: the same seed, the same names, and what has happened to them', async () => {
    const room = new Room({ alone: true, bornAs: 1 }), her = room.phone('p-her', { settings: { wildSpread: 3, wildHighest: 120, wildWait: 0.1 } });
    await room.run(2500);
    const { link } = her, host = (room.host as unknown as { wild: Wilds }).wild, names = Array.from({ length: 300 }, (_, i) => insectName(i % 3 === 0 ? 'aphid' : 'earthworm', 1590 + (i % 11), -575 + (i % 13), i)), same = (): void => {
      for (const name of names) expect(link.wild.who(name, link.settings.now)).toEqual(host.who(name, room.host.rules));
    };
    expect(link.settings.now.wildHighest).toBe(120);
    same();
    for (const prey of [names[1], names[2]]) link.ask({ ask: 'fell', prey, generation: 0 });
    link.ask({ ask: 'lives', prey: names[4], generation: 0, left: 0.5, gone: true });
    await room.run(300);
    expect([names[1], names[2], names[4]].map((n) => link.wild.isIn(n, link.worldMs()))).toEqual([false, false, false]);
    const { stock } = (room.host as unknown as { keeper: { stock: Stock } }).keeper;
    for (const prey of [names[1], names[2]]) stock.take(prey, 1e4, room.host.worldMs(room.t));
    await room.run(98_000);
    expect([names[1], names[2], names[4]].map((n) => [link.wild.generationOf(n), link.wild.isIn(n, link.worldMs())])).toEqual([[1, true], [1, true], [0, true]]);
    same();
    // Her line breaks, and her phone hears all of it again.
    her.breakWire();
    await room.run(4000);
    expect(link.wild.generationOf(names[1])).toBe(1);
    same();
  }, 120_000);
});

describe('what somebody would try who wants to break it', () => {
  const near = (her: Phone, place = 30): Target => { const { at } = her.body!; return { on: WORM, place, at: [at.wx, groundHeight(at), at.wz] }; };
  const bites = async (room: Room, her: Phone, times: number): Promise<void> => {
    for (let i = 0; i < times; i += 1) {
      her.link.ask({ ask: 'ability', id: 'bite', does: 'does', target: near(her), stamina: 1 });
      await room.run(700);
    }
  };
  const bookOf = (room: Room): Wilds => (room.host as unknown as { wild: Wilds }).wild;
  const heard = (her: Phone): number[] => { const out: number[] = []; her.link.happenings.on('felled', (h) => { if (h.who === her.link.me) out.push(h.xp); }); return out; };
  const eaten = (room: Room, name = WORM): void => void (room.host as unknown as { keeper: { stock: Stock } }).keeper.stock.take(name, 1e4, room.host.worldMs(room.t));

  it('somebody comes in while another is at it: she has the same worm, as hurt as it is, and when it is dead it is dead for both, and paid for once', async () => {
    const room = new Room({ alone: true, bornAs: 1 }), a = room.phone('p-anna', { settings: { wildWait: 0.1 } }), paid = heard(a);
    await room.run(2500);
    await bites(room, a, 6);
    // Her own worlds are set in another way. Here it is as this one is set.
    const b = room.phone('p-bert', { settings: { wildHighest: 1, wildSpread: 3, wildMany: 0, wildWait: 3 } }), too = heard(b);
    await room.run(2500);
    expect([b.link.settings.now.wildHighest, b.link.settings.now.wildMany, b.link.settings.now.wildWait]).toEqual([150, 1, 0.1]);
    const book = bookOf(room), left = (): number[] => [a, b].map(({ link }) => link.wild.leftOf(WORM, link.worldMs()));
    // Her own phone leads the fight, and goes by its own count until that is over. Whoever comes in is told how it stands.
    expect(book.leftOf(WORM, room.host.worldMs(room.t))).toBeLessThan(0.8);
    expect(left()[1]).toBeCloseTo(book.leftOf(WORM, room.host.worldMs(room.t)), 3);
    expect(b.link.wild.who(WORM, b.link.settings.now)).toEqual(a.link.wild.who(WORM, a.link.settings.now));
    // Both say at once that it is dead, and one of them that it lives after all.
    for (const { link } of [a, b, a]) link.ask({ ask: 'fell', prey: WORM, generation: 0 });
    b.link.ask({ ask: 'lives', prey: WORM, generation: 0, left: 1, gone: false });
    await room.run(300);
    expect([paid, too, left()]).toEqual([[Math.round(xpOf(beingOf(WORLD_SEED, WORM, 0, room.host.rules)!))], [], [0, 0]]);
    // The next one is the same for both as well.
    eaten(room);
    await room.run(96_000);
    expect([a, b].map(({ link }) => link.wild.who(WORM, link.settings.now))).toEqual([1, 1].map((g) => beingOf(WORLD_SEED, WORM, g, room.host.rules)));
    expect([a, b].map(({ link }) => link.wild.isIn(WORM, link.worldMs()))).toEqual([true, true]);
    // An old word about the first one does nothing to it.
    a.link.ask({ ask: 'fell', prey: WORM, generation: 0 });
    b.link.ask({ ask: 'lives', prey: WORM, generation: 0, left: 0.1, gone: true });
    await room.run(300);
    expect([paid.length, too.length, book.isIn(WORM, room.host.worldMs(room.t)), left()]).toEqual([1, 0, true, [1, 1]]);
  }, 120_000);

  it('she goes on with another phone in the middle of it: the old one has no say any more, and the new one has all of it', async () => {
    const room = new Room({ alone: true, bornAs: 1 }), old = room.phone('p-her');
    await room.run(2500);
    await bites(room, old, 5);
    const now = room.phone('p-her'), paid = heard(now);
    await room.run(2500);
    expect(old.link.status.state).toBe('left');
    old.link.ask({ ask: 'fell', prey: WORM, generation: 0 });
    await room.run(300);
    const left = bookOf(room).leftOf(WORM, room.host.worldMs(room.t));
    expect([left < 0.8, paid]).toEqual([true, []]);
    expect(now.link.wild.leftOf(WORM, now.link.worldMs())).toBeCloseTo(left, 3);
    // What she did with the old one counts for her all the same: it is she who did it.
    now.link.ask({ ask: 'fell', prey: WORM, generation: 0 });
    await room.run(300);
    expect(paid).toEqual([Math.round(xpOf(beingOf(WORLD_SEED, WORM, 0, room.host.rules)!))]);
  }, 60_000);

  it('nobody goes on biting one that got away or was let be, though no phone says that her nestmates let go', async () => {
    const NEST = 'n:0', room = new Room({ alone: true, bornAs: 1 }), her = room.phone('p-her'), pose = newWirePose();
    await room.run(2500);
    her.link.mates.offer(NEST);
    await room.run(100);
    const { at } = her.body!, hangOn = (): void => { for (const n of [1, 2, 3]) her.link.mates.ask(mateName(NEST, n), { ask: 'ability', id: 'grip', does: 'does', target: near(her, 10 + 6 * n), stamina: 1 }); };
    Object.assign(pose, { x: Math.round(at.wx * STEPS_PER_CM), z: Math.round(at.wz * STEPS_PER_CM), height: Math.round(groundHeight(at) * STEPS_PER_CM) });
    her.link.mates.tell([1, 2, 3].map((n) => ({ n, doing: 'fights' as const, pose })));
    await room.run(200);
    const left = (): number => bookOf(room).leftOf(WORM, room.host.worldMs(room.t));
    for (const gone of [false, true]) {
      hangOn();
      await room.run(3000);
      expect(left()).toBeLessThan(0.85);
      her.link.ask({ ask: 'lives', prey: WORM, generation: 0, left: 0.8, gone });
      await room.run(20_000);
      // It mends, a little.
      expect(left()).toBeGreaterThan(0.8);
      expect(left()).toBeLessThan(0.82);
    }
    // And whoever says she bites one that is down in the ground bites nothing.
    await bites(room, her, 3);
    expect(left()).toBeGreaterThan(0.8);
  }, 60_000);

  it('a phone whose clock is off, and goes too fast besides, has the same ones at the same time', async () => {
    const room = new Room({ alone: true, bornAs: 1 }), right = room.phone('p-anna', { settings: { wildWait: 0.1 } }), off = room.phone('p-bert', { settings: { wildWait: 0.1 }, clock: (t) => 9e8 + t * 1.02 });
    await room.run(2500);
    const all = [right, off].map((p) => p.link), agree = (): void => {
      const [a, b] = all;
      expect(Math.abs(a.worldMs() - b.worldMs())).toBeLessThan(150);
      for (const name of [WORM, OTHER]) {
        expect([b.wild.generationOf(name), b.wild.isIn(name, b.worldMs())]).toEqual([a.wild.generationOf(name), a.wild.isIn(name, a.worldMs())]);
        expect(b.wild.leftOf(name, b.worldMs())).toBeCloseTo(a.wild.leftOf(name, a.worldMs()), 3);
      }
    };
    agree();
    off.link.ask({ ask: 'fell', prey: WORM, generation: 0 });
    off.link.ask({ ask: 'lives', prey: OTHER, generation: 0, left: 0.4, gone: true });
    await room.run(1000);
    agree();
    expect(all.map((l) => l.wild.isIn(OTHER, l.worldMs()))).toEqual([false, false]);
    eaten(room);
    for (let i = 0; i < 10; i += 1) {
      await room.run(10_500);
      agree();
    }
    expect(all.map((l) => [l.wild.generationOf(WORM), l.wild.isIn(OTHER, l.worldMs())])).toEqual([[1, true], [1, true]]);
  }, 120_000);

  it('a phone that was years ahead when it wrote her world down, or is years behind when it opens it', () => {
    const years = 5e10;
    for (const [then, now] of [[years, 1000], [1000, years], [years, -years]]) {
      const w = new One(undefined, then).ask({ ask: 'fell', prey: WORM }).ask({ ask: 'lives', prey: OTHER, left: 0.4, gone: true }).pass(5), before = w.host.worldMs(w.t), again = new One(w.save(), now), age = (): number => again.host.worldMs(again.t);
      expect(Math.abs(age() - before)).toBeLessThan(1000);
      expect([again.wild.isIn(WORM, age()), again.wild.isIn(OTHER, age())]).toEqual([false, false]);
      // Ten more minutes, and one is back, as hurt as it still is; the other lies there for a little longer, and then somebody else has come.
      again.pass(wait - 5 + 0.2);
      expect([again.wild.isIn(OTHER, age()), again.wild.generationOf(OTHER), again.wild.generationOf(WORM)]).toEqual([true, 0, 0]);
      expect(again.wild.leftOf(OTHER, age())).toBeCloseTo(0.4 + wait / mends, 1);
      again.pass(LIES - wait);
      expect(again.wild.generationOf(WORM)).toBe(1);
    }
  });

  it('a world whose highest level is 1: every one of them is what it was before there were levels, wherever it lives, and the next one too', async () => {
    const settings = { wildHighest: 1, wildWait: 0.1 }, room = new Room({ alone: true, bornAs: 1 }), her = room.phone('p-anna', { settings }), paid = heard(her);
    await room.run(2500);
    const { rules } = room.host, far = Array.from({ length: 400 }, (_, i) => insectName('earthworm', (i % 40) - 20, i - 200, i % 9));
    for (const name of [...far, WORM, 'i:earthworm:1594.-572.80']) for (const generation of [0, 1, 9]) {
      const b = beingOf(WORLD_SEED, name, generation, rules)!;
      expect([b.level, b.wild, statsOf(b).health, xpOf(b)]).toEqual([1, {}, 150 * b.size, 80 * b.size]);
    }
    for (const generation of [0, 1]) {
      await bites(room, her, 4);
      her.link.ask({ ask: 'fell', prey: WORM, generation });
      await room.run(300);
      eaten(room);
      await room.run(96_000);
    }
    expect(paid).toEqual([0, 1].map((g) => Math.round(80 * beingOf(WORLD_SEED, WORM, g, rules)!.size)));
    // Set higher again they are who they always were: only what level a rank is was another.
    her.link.requestSettings({ wildHighest: 150 });
    await room.run(300);
    expect(her.link.wild.who(WORM, her.link.settings.now)).toEqual(beingOf(WORLD_SEED, WORM, 2, { ...S, wildWait: 0.1 } as WorldSettings));
    expect(her.link.wild.who('i:earthworm:9.-4.2', her.link.settings.now)?.level).toBeGreaterThan(1);
  }, 120_000);
});

describe('what the world says about them', () => {
  it('is what it always was in a world from before: as many, as quick to come back, and the high levels rare', () => {
    const old = readSettings({ walk: 1, dayMinutes: 120 });
    expect(old).toMatchObject({ wildLowest: 1, wildHighest: 150, wildSpread: 1, wildMany: 1, wildAphids: 1, wildWorms: 1, wildFlies: 1, wildWait: 1 });
    expect(readSettings({ wildHighest: 9999, wildLowest: -4, wildSpread: 12, wildMany: 'x', wildWait: 0 })).toMatchObject({ wildHighest: 150, wildLowest: 1, wildSpread: 3, wildMany: 1, wildWait: 0.1 });
  });

  it('is read without a stumble where it still names a highest level right by a nest (up to v3.0.82), and everybody in there is who they were', () => {
    // What her phone has written down for a world of her own, and brings along.
    const was = { wildHome: 35, wildHighest: 90, wildSpread: 2 };
    expect(changedSettings(readSettings(was))).toEqual({ wildHighest: 90, wildSpread: 2 });
    const w = new One(undefined, 0, { settings: was as never }).ask({ ask: 'fell', prey: WORM }).ask({ ask: 'lives', prey: OTHER, left: 0.4, gone: false }).pass(1), kept = w.save(), saved = { ...kept, settings: { ...kept.settings, wildHome: 35 } as WorldSettings };
    expect(w.host.rules).not.toHaveProperty('wildHome');
    const again = new One(saved, 5000, { settings: was as never }), now = again.host.worldMs(again.t);
    expect(again.host.rules).toEqual(w.host.rules);
    // A room goes by its own save.
    expect(new Host(0, { alone: false, saved }).rules).toEqual(w.host.rules);
    expect([again.wild.isIn(WORM, now), again.wild.isIn(OTHER, now), again.wild.leftOf(OTHER, now), again.meat() > 0]).toEqual([false, true, expect.closeTo(0.4 + 1 / mends, 1), true]);
    // Somebody sends it all the same: nothing changes, and nobody is thrown out.
    again.host.receive((again as unknown as { link: never }).link, { kind: 'settings', settings: { wildHome: 9 } } as never, (again.t += 100));
    expect(again.host.rules).toEqual(w.host.rules);
    expect(again.wild.who(OTHER, again.host.rules)).toEqual(beingOf(WORLD_SEED, OTHER, 0, { ...S, wildHighest: 90, wildSpread: 2 }));
  });
});
