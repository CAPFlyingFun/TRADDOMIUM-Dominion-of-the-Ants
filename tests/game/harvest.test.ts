/** What is left of a dead animal: one number, where along its body that is, the pieces cut off it, and what the host makes of all that. */
import { describe, expect, it } from 'vitest';
import { ANT_KINDS, type Ant } from '../../src/game/ants/kinds';
import { mostFor } from '../../src/game/carry/weight';
import { DREGS, FOODS, placeOf } from '../../src/game/forage/foods';
import { Stock } from '../../src/game/forage/Stock';
import { mostIn, packLine, readCarcass, softly, unpackLine, type CarcassState } from '../../src/game/harvest/carcass';
import { isPiece, pieceName } from '../../src/game/harvest/contract';
import { evenParts, keepAt, PARTS, partAt, readParts, sharesOf, takeParts } from '../../src/game/harvest/parts';
import { pieceFor, pieceLoad, type Piece } from '../../src/game/harvest/piece';
import { Remnant } from '../../src/game/insects/worm/remnant';
import { readAsk } from '../../src/game/life/happenings';
import { sortOf } from '../../src/game/life/names';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { PROTOCOL, readHostMessage, readPhoneMessage } from '../../src/game/net/protocol';
import { readThing, type ThingState } from '../../src/game/net/things';
import { DEFAULT_SETTINGS, HARVEST, WORM } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { OUTSIDE } from './netRig';

const HOLD = [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1], sum = (v: readonly number[]): number => v.reduce((s, n) => s + n, 0);
const DEAD = 'i:earthworm:1594.-572.80', BIG = FOODS.meat.holds;
/** It lies in a bow, on ground that rises a little. */
const LIES = Array.from({ length: 17 }, (_, i) => v3(2_551_100 + i * 1.5, 194 + i * 0.05, -914_700 + Math.sin(i / 4) * 3));
const CARCASS: CarcassState = { name: DEAD, size: 1, line: packLine(LIES) };
const worker: Ant = { kind: 'worker', growth: 1 };

describe('where something is missing', () => {
  it('is round where the jaws were, and all of it together is always the one number', () => {
    let parts = evenParts(900), left = 900;
    for (const [amount, along] of [[60, 0.5], [120, 0.5], [31.7, 0], [200, 1], [60, 0.5]] as const) {
      parts = takeParts(parts, amount, along);
      left -= amount;
      expect(Math.abs(sum(parts) - left)).toBeLessThan(0.2);
      for (const p of parts) expect(p).toBeGreaterThanOrEqual(0);
    }
    const shares = sharesOf(parts, 900), at = partAt(0.5);
    // Thin where it was bitten most, and whole where nobody has been.
    expect(shares[at]).toBeLessThan(0.2);
    expect(shares[at - 4]).toBeCloseTo(1, 2);
  });

  it('gets thin at first and only then comes apart, and what is not there any more comes from beside it', () => {
    let parts = evenParts(900);
    const seen: number[] = [];
    for (let i = 0; i < 6; i += 1) seen.push(keepAt(sharesOf(parts = takeParts(parts, 60, 0.5), 900), 0.5));
    for (let i = 1; i < seen.length; i += 1) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1]);
    expect(seen[0]).toBeGreaterThan(0.6);
    expect(seen.at(-1)).toBe(0);
    // Down to the last crumb, wherever it is bitten.
    expect(sum(takeParts(parts, 1e4, 0.1))).toBe(0);
    expect(Math.abs(sum(takeParts(parts, sum(parts) - 7, 0.1)) - 7)).toBeLessThan(0.2);
  });

  it('is told in so many numbers, and nothing broken is believed', () => {
    const parts = takeParts(evenParts(900), 60, 0.2);
    expect(readParts(JSON.parse(JSON.stringify(parts)), 840)?.map((p) => Math.round(p))).toEqual(parts.map((p) => Math.round(p)));
    // Whatever they say, together they are what is left.
    expect(sum(readParts(parts, 100)!)).toBeCloseTo(100);
    for (const no of [null, 'x', [], parts.slice(1), parts.map(() => -1), parts.map(() => NaN), parts.map(() => 'a')]) expect(readParts(no, 900)).toBeNull();
  });
});

describe('how much is left of one that was brought down', () => {
  it('is what the store of its food says, and that knows where it is missing too', () => {
    const stock = new Stock(), lasts = FOODS.meat.lastsMinutes! * 60_000;
    expect(stock.left(DEAD, 5)).toBe(0);
    stock.put({ name: DEAD, left: BIG, at: 1000 });
    const { left, parts, at } = stock.take(DEAD, 60, 9000, 0.3);
    expect(left).toBe(BIG - 60);
    expect(Math.abs(sum(parts!) - left)).toBeLessThan(0.2);
    // It spoils so long after it was brought down, however often it is eaten from.
    expect(at).toBe(1000);
    expect(stock.left(DEAD, 999 + lasts)).toBe(left);
    expect(stock.left(DEAD, 1001 + lasts)).toBe(0);
    // Nobody gets more than there is.
    expect(stock.take(DEAD, 1e6, 9000, 0.3)).toMatchObject({ left: 0 });
    expect(stock.has(DEAD, 9000)).toBe(false);
  });

  it('is less in a small one', () => {
    expect(mostIn(DEAD, 0.4)).toBeCloseTo(BIG * 0.4);
    expect([mostIn(DEAD, 1), mostIn(DEAD, 2.5)]).toEqual([BIG, BIG]);
  });
});

describe('how it lies', () => {
  it('is a line of small numbers, there and back, and a soft one', () => {
    const back = unpackLine(JSON.parse(JSON.stringify(CARCASS.line)));
    back.forEach((p, i) => expect(Math.hypot(p.x - LIES[i].x, p.y - LIES[i].y, p.z - LIES[i].z)).toBeLessThan(0.03));
    expect(readCarcass(JSON.parse(JSON.stringify(CARCASS)))).toEqual(CARCASS);
    const soft = softly(back, WORM.joints);
    expect(soft).toHaveLength(WORM.joints);
    for (const [i, p] of [[0, back[0]], [WORM.joints - 1, back.at(-1)!]] as const) expect(Math.hypot(soft[i].x - p.x, soft[i].z - p.z)).toBeLessThan(1e-6);
    for (const no of [null, { ...CARCASS, name: 'n:0' }, { ...CARCASS, size: -1 }, { ...CARCASS, line: [1, 2] }, { ...CARCASS, line: [...CARCASS.line.slice(0, 3), 9e9, 0, 0] }, { ...CARCASS, line: 'x' }]) expect(readCarcass(no)).toBeNull();
  });

  it('gets thinner on the ground where it is eaten, and has a round end on either side of a gap', () => {
    const worm = new Remnant(softly(LIES, WORM.joints), 1), whole = [...worm.r], mid = Math.round(0.5 * (WORM.joints - 1));
    expect(worm.ends).toHaveLength(0);
    const most = worm.spots.length, low = worm.y[mid] - worm.r[mid];
    let parts = takeParts(evenParts(900), 60, 0.5);
    worm.wear(sharesOf(parts, 900));
    expect(worm.r[mid]).toBeLessThan(whole[mid]);
    expect(worm.r[4]).toBeCloseTo(whole[4]);
    expect(worm.ends).toHaveLength(0);
    // It doesn't float: its belly is where it was.
    expect(Math.abs(worm.y[mid] - worm.r[mid] - low)).toBeLessThan(0.05);
    for (let i = 0; i < 6; i += 1) parts = takeParts(parts, 60, 0.5);
    worm.wear(sharesOf(parts, 900));
    expect(worm.ends).toHaveLength(2);
    const [a, b] = worm.ends;
    expect(a.out.x * b.out.x + a.out.y * b.out.y + a.out.z * b.out.z).toBeLessThan(0);
    // Nothing is had where nothing is, and nothing of it is stood on there.
    expect(worm.spots.length).toBeLessThan(most);
    for (const s of worm.spots) expect(sharesOf(parts, 900)[partAt(s.along)]).toBeGreaterThan(0);
    expect(worm.r[mid]).toBe(0);
    worm.wear(Array.from({ length: PARTS }, () => 0));
    expect(worm.spots).toHaveLength(0);
  });
});

describe('a piece', () => {
  it('is as big as who cuts it can carry with ease: by her kind, her age and the ants of this world, never by more than there is', () => {
    const of = (ant: Ant, left = BIG, settings = DEFAULT_SETTINGS): Piece => pieceFor(ant, 'earthworm', left, settings)!.piece;
    for (const kind of ['worker', 'soldier', 'flyer'] as const) {
      const ant = { kind, growth: 1 };
      expect(of(ant).mg).toBeCloseTo(mostFor(ant, DEFAULT_SETTINGS) * HARVEST.share, 1);
      expect(of({ kind, growth: 0 }).worth).toBeLessThan(of(ant).worth);
    }
    expect(of({ kind: 'soldier', growth: 1 }).worth).toBeGreaterThan(of(worker).worth);
    expect(of(worker, BIG, { ...DEFAULT_SETTINGS, antSize: 2 * DEFAULT_SETTINGS.antSize }).worth).toBeGreaterThan(of(worker).worth);
    const soldier = { kind: 'soldier' as const, growth: 1 };
    expect(of(soldier, 20)).toMatchObject({ worth: 20 });
    // The last scrap goes along, and of nothing there is no piece.
    const one = of(soldier).worth;
    expect(of(soldier, one + DREGS - 1).worth).toBe(one + DREGS - 1);
    expect(pieceFor(worker, 'earthworm', DREGS - 1, DEFAULT_SETTINGS)).toBeNull();
  });

  it('holds a quarter more food when a Worker cuts it, and no more of the animal is gone for that', () => {
    for (const [kind, more] of [['worker', 1.25], ['soldier', 1], ['flyer', 1]] as const) {
      const { piece, takes } = pieceFor({ kind, growth: 1 }, 'earthworm', BIG, DEFAULT_SETTINGS)!;
      expect(takes, kind).toBeCloseTo(mostFor({ kind, growth: 1 }, DEFAULT_SETTINGS) * HARVEST.share * HARVEST.perMg, 1);
      expect(piece.worth, kind).toBeCloseTo(takes * more, 1);
      expect(pieceFor({ kind, growth: 1 }, 'earthworm', 20, DEFAULT_SETTINGS), kind).toMatchObject({ takes: 20, piece: { worth: 20 * more, mg: Math.min(20 / HARVEST.perMg, mostFor({ kind, growth: 1 }, DEFAULT_SETTINGS) * HARVEST.share) } });
    }
  });

  it('is a thing like any other to carry, the same on every phone, and bigger the more it weighs', () => {
    const p: Piece = { of: 'earthworm', mg: 30, worth: 60 }, load = pieceLoad('m:4', p);
    expect(pieceLoad('m:4', p).pieces).toEqual(load.pieces);
    expect(load.mg).toBe(30);
    expect(pieceLoad('m:4', { ...p, mg: 240 }).size / load.size).toBeCloseTo(2, 1);
    expect([isPiece(pieceName(12)), sortOf('m:12')]).toEqual([true, 'piece']);
    for (const no of ['m:0', 'm:-1', 'm:01', 'm:x', 'm:', 'g:1', 5, null]) expect(isPiece(no)).toBe(false);
  });
});

describe('what a phone may ask', () => {
  it('only makes it through when it makes sense', () => {
    const cut = { ask: 'cut', from: DEAD, along: 0.4, hold: HOLD };
    expect(readAsk(cut)).toEqual(cut);
    expect(readAsk({ ask: 'eat', from: DEAD, along: 0.4 })).toEqual({ ask: 'eat', from: DEAD, along: 0.4 });
    expect(readAsk({ ask: 'eat', from: DEAD, along: 7 })).toEqual({ ask: 'eat', from: DEAD });
    for (const no of [{ ...cut, along: 2 }, { ...cut, along: undefined }, { ...cut, hold: [1] }, { ...cut, from: 'n:0' }, { ask: 'lies', carcass: {} }, { ask: 'digs', tunnel: { line: [], wide: 1, dug: 0 } }, { ask: 'digs' }]) expect(readAsk(no)).toBeNull();
    expect(readAsk({ ask: 'lies', carcass: CARCASS })).toEqual({ ask: 'lies', carcass: CARCASS });
    expect(readAsk({ ask: 'digs', tunnel: null })).toEqual({ ask: 'digs', tunnel: null });
    expect(readPhoneMessage({ kind: 'grab', name: 'm:3', hold: HOLD })).toMatchObject({ name: 'm:3' });
  });

  it('and a piece always says what it is', () => {
    const piece = { of: 'earthworm', mg: 30, worth: 60, cut: 5 }, thing = { name: 'm:3', n: 2, at: [1, 2, 3, 0], piece };
    expect(readThing(JSON.parse(JSON.stringify(thing)))).toEqual(thing);
    expect(readThing({ name: 'm:3', n: 2, at: [1, 2, 3, 0] })).toBeNull();
    for (const no of [{ ...piece, worth: -1 }, { ...piece, mg: 0 }, { ...piece, of: 'X Y' }]) expect(readThing({ ...thing, piece: no })).toBeNull();
    // That it is no more needs no more than its name.
    expect(readThing({ name: 'm:3', n: 4 })).toEqual({ name: 'm:3', n: 4 });
  });
});

describe('the host', () => {
  const store = placeOf('n:0', 1)!, inStore = [Math.round(store.wx * 512), 0, Math.round(store.wz * 512), 0];
  interface One { readonly say: (m: unknown) => void; readonly ask: (a: unknown) => void; readonly heard: Record<string, unknown>[]; readonly host: Host; readonly save: () => RoomSave; readonly things: () => readonly ThingState[]; readonly left: () => number; readonly stock: Stock }
  /** One phone's world, spoken to directly. */
  function one(saved?: RoomSave, start = 0): One {
    const host = new Host(start, { alone: true, bornAs: 1, ...(saved === undefined ? {} : { saved }) }), heard: Record<string, unknown>[] = [];
    let t = start;
    const link = host.connect({ send: (m) => { if (!(m instanceof Uint8Array)) heard.push(readHostMessage(JSON.parse(JSON.stringify(m))) as unknown as Record<string, unknown>); }, close: () => {} }, t);
    const say = (m: unknown): void => host.receive(link, m as never, (t += 100));
    say({ kind: 'hello', protocol: PROTOCOL, player: 'p-anna', name: 'Anna', ant: 'worker', settings: OUTSIDE, again: false });
    const save = (): RoomSave => JSON.parse(JSON.stringify(host.save(t))) as RoomSave;
    return { say, ask: (a) => say({ kind: 'ask', ask: a }), heard, host, save, things: () => save().things ?? [], left: () => save().sources?.find((s) => s.name === DEAD)?.left ?? 0, stock: (host as unknown as { keeper: { stock: Stock } }).keeper.stock };
  }
  const cut = (w: One, along = 0.5): void => w.ask({ ask: 'cut', from: DEAD, along, hold: HOLD });
  const felled = (): One => {
    const w = one();
    w.ask({ ask: 'fell', prey: DEAD });
    w.ask({ ask: 'lies', carcass: CARCASS });
    return w;
  };
  /** How much was taken off the animal for these pieces. She is a Worker, and gets more food out of them than that. */
  const takenFor = (w: One): number => sum(w.things().map((th) => th.piece?.worth ?? 0)) / ANT_KINDS.worker.harvests;
  const outside = (i = 0): number[] => [Math.round((store.wx + 80 + i) * 512), 0, Math.round(store.wz * 512), 0];

  it('takes off the animal just what the piece weighs, and one ant has one piece in her jaws', () => {
    const w = felled();
    expect(w.left()).toBe(BIG);
    cut(w);
    const [piece] = w.things();
    expect(piece).toMatchObject({ name: 'm:1', piece: { of: 'earthworm', worth: expect.any(Number) } });
    expect(w.left()).toBe(BIG - piece.piece!.mg * HARVEST.perMg);
    expect(piece.piece!.worth).toBe(piece.piece!.mg * HARVEST.perMg * 1.25);
    // Her jaws are full.
    cut(w);
    expect(w.things()).toHaveLength(1);
    expect(w.left()).toBe(BIG - piece.piece!.mg * HARVEST.perMg);
  });

  it('cuts it up to the last crumb and never makes anything out of nothing', () => {
    const w = felled();
    for (let i = 0; i < 40; i += 1) {
      cut(w, (i % 10) / 10);
      w.say({ kind: 'drop', at: outside(i) });
      expect(Math.abs(takenFor(w) + w.left() - BIG)).toBeLessThan(0.5);
    }
    expect(w.left()).toBe(0);
    // Every piece has a name of its own, and there is no animal any more.
    expect(new Set(w.things().map((th) => th.name)).size).toBe(w.things().length);
    expect(w.save().remains!.carcasses).toHaveLength(0);
  });

  it('brings home what the piece is worth, once, and only what has been laid down in the store', () => {
    const w = felled(), before = 900, stored = (): number => w.stock.left('n:0', 0);
    cut(w);
    const { worth } = w.things()[0].piece!;
    w.stock.put({ name: 'n:0', left: before, at: 0 });
    w.ask({ ask: 'deliver', thing: 'm:1', to: 'n:0' });
    expect(stored()).toBe(before);
    w.say({ kind: 'drop', at: inStore });
    for (let i = 0; i < 4; i += 1) w.ask({ ask: 'deliver', thing: 'm:1', to: 'n:0' });
    expect(Math.abs(stored() - before - worth)).toBeLessThan(1);
    // It lies there and is nobody's to take out again.
    w.say({ kind: 'grab', name: 'm:1', hold: HOLD });
    expect(w.things()).toEqual([expect.objectContaining({ name: 'm:1', in: 'n:0' })]);
    w.ask({ ask: 'deliver', thing: 'm:2', to: 'n:0' });
    expect(Math.abs(stored() - before - worth)).toBeLessThan(1);
  });

  it('knows no piece that nobody has cut, and none of an animal that nobody has brought down', () => {
    const w = felled();
    w.say({ kind: 'grab', name: 'm:7', hold: HOLD });
    for (const from of ['i:earthworm:1.1.3', 'n:0']) w.ask({ ask: 'cut', from, along: 0.5, hold: HOLD });
    expect(w.things()).toHaveLength(0);
  });

  it('keeps all of it over a save: how it lies, what is left and where, the pieces and their worth, and the tunnel', () => {
    const w = felled(), tunnel = { line: packLine(LIES), wide: 0.5, dug: 9 };
    w.ask({ ask: 'digs', tunnel });
    cut(w, 0.2);
    w.say({ kind: 'drop', at: inStore });
    cut(w, 0.2);
    const saved = w.save(), again = one(saved, 6000), { remains } = again.heard[0] as { remains: RoomSave['remains'] };
    expect(remains).toEqual({ carcasses: [CARCASS], tunnel });
    expect(again.left()).toBe(w.left());
    expect(saved.sources!.find((s) => s.name === DEAD)!.parts).toHaveLength(PARTS);
    // What was in her jaws lies where she stood.
    expect(again.things().map((th) => [th.name, th.by, th.at === undefined, th.piece?.worth])).toEqual(w.things().map((th) => [th.name, undefined, false, th.piece?.worth]));
    // No name is given a second time.
    cut(again, 0.9);
    expect(again.things().map((th) => th.name)).toEqual(['m:1', 'm:2', 'm:3']);
    // Another ground, where no pebble is what it was: the pieces are still what they are.
    expect(one({ ...saved, lay: 1 }, 6000).things().map((th) => th.name)).toEqual(['m:1', 'm:2']);
  });

  it('opens a world from before all this, and forgets what is broken', () => {
    const { remains: _, pieces: __, ...before } = felled().save(), old = one(before, 6000);
    expect(old.heard[0]).not.toHaveProperty('remains');
    cut(old);
    expect(old.things().map((th) => th.name)).toEqual(['m:1']);
    for (const remains of [null, 5, { carcasses: [{ name: 'x' }], tunnel: 'y' }, {}]) expect(() => one({ ...before, remains } as unknown as RoomSave, 6000)).not.toThrow();
  });

  it('takes away in time what nobody fetches, but nothing out of a store', () => {
    const w = felled(), later = HARVEST.lasts * 60_000 + 20_000;
    cut(w);
    w.say({ kind: 'drop', at: inStore });
    w.ask({ ask: 'deliver', thing: 'm:1', to: 'n:0' });
    cut(w);
    w.say({ kind: 'drop', at: outside() });
    expect(w.things()).toHaveLength(2);
    w.host.step(later);
    const { things, remains } = JSON.parse(JSON.stringify(w.host.save(later))) as RoomSave;
    expect(things!.map((th) => th.name)).toEqual(['m:1']);
    expect(remains!.carcasses).toHaveLength(0);
  });
});
