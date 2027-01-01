/**
 * THREE PLAYERS IN ONE ROOM, and what different hands have made meets there: animals that are lent and ridden, claimed and let go, while phones come, go, fall silent or are closed, and while the server is started again. Over real wires, through the real host, with the
 * real minds of the animals. What each of these does by itself is in `roomRiding`, `roomClaims` and `shared`.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Capability } from '../../src/game/tame/can';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import type { How } from '../../src/game/control/ride';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { Insects } from '../../src/game/insects/Insects';
import type { Recruited } from '../../src/game/life/recruited';
import { HOLD_MS, RETURN_MS, SILENT_MS, type RoomSave } from '../../src/game/net/Host';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { PROTOCOL } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { START } from '../../src/game/world/start';
import { clearInsects, live } from './insectRig';
import { groundHeight } from './netRig';
import { beside, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';

// Nobody rides what goes on the ground (Joshua, 2026-12-31). What sitting on somebody needs in a room is kept for what flies, and tried here on those that have a seat.
vi.mock('../../src/game/tame/can', async (original) => {
  const real = await original<typeof import('../../src/game/tame/can')>();
  return { ...real, canBe: (species: string, what: Capability) => (what === 'mounted' ? species.endsWith('spider') || species === 'black-widow' || species === 'orb-weaver' || species === 'stag-beetle' : real.canBe(species, what)) };
});

const FIELD = world(START.wx + 700, START.wz + 700), LONG = 240_000, NAMES = ['Anna', 'Ben', 'Cat'];
beforeAll(makeBodies, 120_000);
afterEach(clearInsects);

type Inner = {
  tamer: { wins(her: unknown, it: unknown, well: number, ms: number): void; of(p: string): Recruited[]; tell(p: string, all: readonly Recruited[], ms: number): void; find(id: string): Recruited | null; struck(id: string, points: number, ms: number): unknown; leaderOf(id: string): { id: string } | null };
  wild: { who(n: string, s: unknown): unknown }; settings: Record<string, number>; herd: { walkerOf(id: string): string | null }; reins: { list(): readonly { by: { id: string }; on: string; how: How }[] }; worldNow(): number; members: Map<string, { seat: number }>;
};
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const push = (turn: number, pace = 4): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace });
const above = (f: Field): number => f.body.height - groundHeight(f.body.at);
const from = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
const seenBy = (f: Field): string[] => f.phone.link.others().map(({ name }) => name).sort();

interface Three { readonly w: Wilderness; readonly all: readonly Field[]; readonly id: string; readonly insects: Insects; /** What the room has said itself: what Discord hears of who comes and goes. */ readonly said: string[] }
/** Anna, Ben and Cat, and a big animal of Anna's beside her. */
async function three(species: HunterKey = 'jumping-spider'): Promise<Three> {
  const said: string[] = [], w = new Wilderness({ onRoomSaid: ({ text }) => void said.push(text) }), all = NAMES.map((name, i) => w.field(`p-player${i}`, { name }));
  await w.goes(600);
  const insects = await live({ settings: () => ({ ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 }) });
  all.forEach((f, i) => {
    w.puts(f, beside(FIELD, i * 2.5));
    keeps(f, insects);
  });
  await w.goes(1500);
  const { name } = Array.from({ length: 40 }, (_, n) => seatAt(species, FIELD, n)).sort((a, b) => b.size - a.size)[0], i = inner(w);
  i.tamer.wins(w.member(all[0]), i.wild.who(name, i.settings), 1, 0);
  const own = i.tamer.of('p-player0').at(-1)!;
  own.at = v3(FIELD.wx - 3, groundHeight(beside(FIELD, -3)), FIELD.wz);
  i.tamer.tell('p-player0', [own], 0);
  await w.goes(2500);
  return { w, all, id: own.id, insects, said };
}
/** Whoever comes along may be set down behind her: nobody looks. */
const keeps = (f: Field, insects: Insects): void => {
  f.keeps(insects);
  (f.companions as unknown as { o: { sees: () => boolean } }).o.sees = () => false;
};
/** Ben asks, Anna says yes, and he gets on it, or goes about as it. */
async function lent(t: Three, how: How = 'ride', minutes: number | null | 'back' = 10): Promise<void> {
  const { w, all: [anna, ben], id } = t;
  ben.phone.link.ask({ ask: 'asks', who: id, what: ['command', 'ride', 'steer'] });
  await w.goes(500);
  anna.phone.link.ask({ ask: 'answers', who: id, no: anna.phone.link.hers.asked[0].no, yes: true, minutes });
  await w.goes(700);
  ben.saddle!.asks(id, how);
  await w.goes(1500);
  expect(inner(w).reins.list()).toMatchObject([{ by: { id: ben.phone.link.me }, on: id, how }]);
  ben.words.length = 0;
}
const recalls = ({ all: [anna, ben], id }: Three): void => anna.phone.link.ask({ ask: 'recalls', who: id, from: ben.phone.link.me });
/** Nobody is on it for anybody, and he stands on the ground on his own feet. */
const isOff = ({ w, all }: Three, f: Field): void => {
  expect(inner(w).reins.list()).toEqual([]);
  expect(f.saddle!.mount).toBeNull();
  for (const o of all) if (!o.phone.over && o.phone.link.status.state === 'online') expect(o.phone.link.beasts.rideOf(f.phone.link.me)).toBeNull();
  expect(f.body.mode).toBe('surface');
  expect(Math.abs(above(f))).toBeLessThan(0.05);
};
/** The app is closed without a word: its socket goes, and nothing is ever heard of it again. */
async function closes({ w }: Three, f: Field): Promise<void> {
  f.phone.breakWire();
  f.phone.asleep = true;
  await w.goes(100);
  w.phones.splice(w.phones.indexOf(f.phone), 1);
  w.fields.splice(w.fields.indexOf(f), 1);
}
/** The save as the server would have it: cut in pieces, and put together again. */
const written = (w: Wilderness): unknown => fromPieces(new Map(Object.entries(toPieces(JSON.parse(JSON.stringify(w.host.save(w.t))) as RoomSave, () => true, true))));

describe('Ben is on an animal of Anna’s', () => {
  it.each(['ride', 'steer'] as const)('and she leaves (%s): it is gone with her, and he is off it at once and is told why', async (how) => {
    const t = await three(), { w, all: [anna, ben], id } = t;
    await lent(t, how);
    anna.phone.link.close();
    await w.goes(500);
    isOff(t, ben);
    expect(ben.words).toEqual([`Anna has left, and ${inner(w).tamer.find(id)!.name} with them`]);
    await w.goes(4000);
    expect([ben.of(id), t.all[2].of(id)]).toEqual([null, null]);
  }, LONG);

  it('and only her line breaks: he rides on, and it is hers again when she takes it back', async () => {
    const t = await three(), { w, all: [anna, ben], id } = t;
    await lent(t);
    anna.phone.breakWire();
    await w.goes(200);
    anna.phone.cutOff = true;
    await w.goes(10_000);
    expect(inner(w).reins.list()).toHaveLength(1);
    anna.phone.cutOff = false;
    expect(await w.until(() => anna.phone.link.status.state === 'online', 20_000)).toBe(true);
    await w.goes(1500);
    expect([inner(w).herd.walkerOf(id), anna.phone.link.beasts.rideOf(ben.phone.link.me)]).toEqual([ben.phone.link.me, { on: id, how: 'ride' }]);
    recalls(t);
    await w.goes(2500);
    isOff(t, ben);
    expect(inner(w).herd.walkerOf(id)).toBe(anna.phone.link.me);
  }, LONG);

  it('and she takes it back in the middle of a leap: he comes down on his feet, isn’t moved back, and hears it once', async () => {
    const t = await three(), { w, all: [anna, ben], id } = t;
    await lent(t);
    ben.wish = { ...push(-1), jump: true };
    await w.goes(50);
    ben.wish = push(-1);
    const high = (): number => { const m = ben.of(id); return m === null ? 0 : m.height - groundHeight(m.at); };
    expect(await w.until(() => high() > 0.6, 5000)).toBe(true);
    recalls(t);
    await w.goes(900);
    ben.wish = STILL;
    await w.goes(1500);
    isOff(t, ben);
    expect([ben.words, ben.phone.corrections]).toEqual([[`Anna has taken ${inner(w).tamer.find(id)!.name} back`], 0]);
    // It has come down as well, and does what its owner has told it.
    expect(anna.thinksFor(id)).toBe(true);
    expect(anna.of(id)!.height - groundHeight(anna.of(id)!.at)).toBeLessThan(0.3);
  }, LONG);

  it('and she takes it back while it fights: he is off, nobody is harmed by it, and the fight is over', async () => {
    const t = await three('wolf-spider'), { w, all: [anna, ben], id } = t, foe = seatAt('stag-beetle', beside(ben.body.at, 6), 2);
    await lent(t);
    w.lives.push(foe);
    expect(await w.until(() => ben.of(foe.name) !== null, 4000)).toBe(true);
    // Up to it, and at it.
    for (let i = 0; i < 80 && ben.saddle!.before === null; i += 1) {
      const a = ben.of(foe.name)!.at, b = ben.of(id)!.at;
      ben.wish = push(Math.atan2(a.wx - b.wx, a.wz - b.wz), 3);
      await w.goes(100);
      w.heals();
    }
    expect(ben.saddle!.before).toBe(foe.name);
    ben.wish = STILL;
    ben.saddle!.strikes(foe.name);
    await w.goes(350);
    recalls(t);
    await w.goes(2500, () => w.heals());
    expect(inner(w).reins.list()).toEqual([]);
    expect(ben.saddle!.mount).toBeNull();
    expect(ben.words.filter((words) => words !== '')).toEqual([expect.stringMatching(/^(Anna has taken .* back|You were thrown off)$/), ...ben.words.slice(1)]);
    expect([inner(w).herd.walkerOf(id), anna.thinksFor(id)]).toEqual([anna.phone.link.me, true]);
  }, LONG);

  it('and she takes it back from far away: he is off where he is, and it waits right there, never jumps, and comes as soon as she is near enough', async () => {
    const t = await three('wolf-spider'), { w, all: [anna, ben], id } = t;
    await lent(t, 'ride', 'back');
    w.puts(anna, beside(FIELD, 5000));
    await w.goes(2000);
    expect(inner(w).reins.list()).toHaveLength(1);
    recalls(t);
    await w.goes(1000);
    isOff(t, ben);
    // 50 m from her nobody walks it: it is where Ben had it, she can be told where, and the host has it there as well.
    const mine = (): { readonly at: { wx: number; wz: number }; readonly name: string } | undefined => anna.companions!.left.find(({ name }) => name === id), there = mine()!.at, far = from(there, anna.body.at);
    expect(far).toBeGreaterThan(4000);
    expect(from(there, ben.body.at)).toBeLessThan(15);
    expect([anna.companions!.takeReturned(), anna.companions!.takeReturned()]).toEqual([id, null]);
    await w.goes(15_000);
    expect(mine()!.at).toEqual(there);
    const { at } = inner(w).tamer.find(id)!;
    expect(Math.hypot(at!.x - there.wx, at!.z - there.wz)).toBeLessThan(0.1);
    // 4 m from it her phone walks it again. It begins right there, and comes on its own feet.
    w.puts(anna, beside(world(there.wx, there.wz), 400));
    let was: { wx: number; wz: number } = there, most = 0;
    const comes = await w.until(() => {
      const now = anna.companions!.find(id)?.at ?? was;
      most = Math.max(most, from(now, was));
      was = now;
      return from(now, anna.body.at) < 20;
    }, 60_000);
    expect(comes).toBe(true);
    // In fifty thousandths of a second.
    expect(most).toBeLessThan(8);
  }, LONG);

  it('and it is struck down, or she lets it go for good: he is off, and told which of the two', async () => {
    for (const [ends, words] of [[(t: Three) => void inner(t.w).tamer.struck(t.id, Infinity, inner(t.w).worldNow()), /can’t go on$/], [({ all: [anna], id }: Three) => anna.phone.link.ask({ ask: 'frees', who: id }), /^Its owner has released it$/]] as const) {
      const t = await three(), ben = t.all[1];
      await lent(t);
      ends(t);
      await t.w.goes(1000);
      isOff(t, ben);
      expect(ben.words).toEqual([expect.stringMatching(words)]);
      clearInsects();
    }
  }, LONG);

  it('and the server is started again: nobody is on it, it is with Anna, and what was lent for a time still is', async () => {
    for (const [how, minutes] of [['ride', 10], ['steer', 'back']] as const) {
      const t = await three(), { w, all: [anna, ben, cat], id } = t;
      await lent(t, how, minutes);
      ben.wish = push(-1);
      cat.phone.link.ask({ ask: 'asks', who: id, what: ['command'] });
      await w.goes(1200);
      expect(anna.phone.link.hers.asked).toHaveLength(1);
      w.restart(written(w));
      expect(await w.until(() => t.all.every((f) => f.phone.link.status.state === 'online'), 20_000)).toBe(true);
      ben.wish = STILL;
      await w.goes(2500);
      isOff(t, ben);
      expect([inner(w).herd.walkerOf(id), anna.thinksFor(id), cat.of(id) !== null, ben.phone.corrections]).toEqual([anna.phone.link.me, true, true, 0]);
      // What Cat had asked nobody knows any more, and she can ask again.
      expect(anna.phone.link.hers.asked).toEqual([]);
      cat.phone.link.ask({ ask: 'asks', who: id, what: ['command'] });
      await w.goes(500);
      expect(anna.phone.link.hers.asked).toHaveLength(1);
      // He only has to get on again.
      w.puts(ben, beside(anna.of(id)!.at, 2));
      await w.goes(600);
      ben.saddle!.asks(id, how);
      await w.goes(1200);
      expect(inner(w).reins.list()).toMatchObject([{ on: id, how }]);
      clearInsects();
    }
  }, LONG);
});

describe('a phone that says nothing more', () => {
  it('locked for a few seconds with her on an animal: the others see her stand there, and she goes on where she was, on its back', async () => {
    const t = await three('wolf-spider'), { w, all: [anna, ben], id } = t, me = anna.phone.link.me;
    anna.saddle!.asks(id, 'ride');
    await w.goes(1000);
    const seat = above(anna);
    expect(seat).toBeGreaterThan(0.3);
    anna.phone.asleep = true;
    await w.goes(7000);
    // The animal is walked by her phone and is gone for a while. She doesn't hang in the air where its back was.
    const seen = ben.phone.link.others().find((o) => o.id === me)!;
    expect(ben.of(id)).toBeNull();
    expect(Math.abs(seen.pose.height - groundHeight(seen.pose.at))).toBeLessThan(0.1);
    anna.phone.asleep = false;
    anna.phone.link.wake();
    await w.goes(2500);
    expect([anna.saddle!.mount?.name, ben.phone.link.beasts.rideOf(me), ben.of(id) !== null, anna.phone.corrections, t.said.length]).toEqual([id, { on: id, how: 'ride' }, true, 0, 3]);
    expect(above(anna)).toBeCloseTo(seat, 1);
  }, LONG);

  it('locked for longer, nobody hears of it before 50 seconds are over; then she has left, once, and is back in her own place beside her animal when the phone wakes', async () => {
    const t = await three('wolf-spider'), { w, all: [anna, ben, cat], id, said } = t;
    anna.saddle!.asks(id, 'ride');
    await w.goes(1000);
    const was = anna.body.at;
    said.length = 0;
    anna.phone.asleep = true;
    await w.goes(SILENT_MS + HOLD_MS - 4000);
    expect([seenBy(ben), said]).toEqual([['Anna', 'Cat'], []]);
    await w.goes(6000);
    expect([seenBy(ben), seenBy(cat), said]).toEqual([['Cat'], ['Ben'], ['Anna left']]);
    await w.goes(60_000);
    anna.phone.asleep = false;
    anna.phone.link.wake();
    expect(await w.until(() => anna.phone.link.status.state === 'online' && ben.of(id) !== null, 15_000)).toBe(true);
    await w.goes(1500);
    expect([seenBy(ben), said]).toEqual([['Anna', 'Cat'], ['Anna left', 'Anna joined']]);
    // On her own feet, and it stands beside her.
    isOff(t, anna);
    expect(from(anna.body.at, was)).toBeLessThan(5);
    expect(from(ben.of(id)!.at, anna.body.at)).toBeLessThan(10);
    anna.saddle!.asks(id, 'ride');
    await w.goes(1000);
    expect(inner(w).reins.list()).toHaveLength(1);
  }, LONG);

  it('closed without a word: 30 seconds later she has left. Opened again within five minutes she is where she was and its animal with her, and later she is at home and it has come along', async () => {
    for (const away of [10_000, 60_000, RETURN_MS + 60_000]) {
      const t = await three('wolf-spider'), { w, all: [anna, ben], id, insects, said } = t, was = anna.body.at, me = anna.phone.link.me;
      said.length = 0;
      await closes(t, anna);
      await w.goes(HOLD_MS - 2000 > away ? away : HOLD_MS - 2000);
      expect([seenBy(ben), said]).toEqual([['Anna', 'Cat'], []]);
      if (away > HOLD_MS) {
        await w.goes(3000);
        expect([seenBy(ben), said]).toEqual([['Cat'], ['Anna left']]);
        await w.goes(away - HOLD_MS - 1000);
      }
      const again = w.field('p-player0', { name: 'Anna' });
      await w.goes(700);
      keeps(again, insects);
      await w.goes(2500);
      expect([again.phone.link.me, said, again.companions!.find(id) !== null]).toEqual([me, away > HOLD_MS ? ['Anna left', 'Anna joined'] : [], true]);
      if (away < RETURN_MS) {
        expect(from(again.body.at, was)).toBeLessThan(1);
        expect(from(ben.of(id)!.at, was)).toBeLessThan(10);
      } else {
        expect(from(again.body.at, was)).toBeGreaterThan(300);
        expect(await w.until(() => from(again.companions!.find(id)!.at, again.body.at) < 80, 15_000)).toBe(true);
      }
      clearInsects();
    }
  }, LONG);

  it('and the server was started again meanwhile: whoever doesn’t come back has left, once, and whoever does was never gone', async () => {
    const t = await three(), { w, all: [anna, ben, cat], said } = t, saved = written(w);
    await closes(t, cat);
    const again: string[] = [];
    w.restart(saved);
    (w.host as unknown as { onRoomSaid: (line: { text: string }) => void }).onRoomSaid = ({ text }) => void again.push(text);
    said.length = 0;
    await w.goes(HOLD_MS - 1000);
    expect([again, seenBy(anna)]).toEqual([[], ['Ben']]);
    await w.goes(30_000);
    expect([again, seenBy(anna), seenBy(ben)]).toEqual([['Cat left'], ['Ben'], ['Anna']]);
    // And over another restart nobody says so again.
    w.restart(written(w));
    (w.host as unknown as { onRoomSaid: (line: { text: string }) => void }).onRoomSaid = ({ text }) => void again.push(text);
    await w.goes(HOLD_MS + 5000);
    expect(again).toEqual(['Cat left']);
  }, LONG);
});

describe('another version', () => {
  it('older or newer, a phone gets one line that says what to do, and nothing of hers in the room is touched', async () => {
    const t = await three(), { w } = t, before = JSON.stringify((w.host.save(w.t) as RoomSave).recruited);
    for (const [protocol, words] of [[PROTOCOL - 1, /new version of the game.*open it again/], [PROTOCOL - 3, /new version of the game/], [PROTOCOL + 1, /still being updated/]] as const) {
      const heard: { kind: string; why?: string; words?: string }[] = [];
      let closed = 0;
      const link = w.host.connect({ send: (m) => void heard.push(m as never), close: () => { closed += 1; } }, w.t);
      w.host.receive(link, { kind: 'hello', protocol, player: 'p-player0', name: 'Anna', ant: 'worker', settings: {}, again: true }, w.t);
      expect(heard).toHaveLength(1);
      expect([heard[0].kind, heard[0].why, closed]).toEqual(['sorry', 'version', 1]);
      expect(heard[0].words).toMatch(words);
    }
    // She who is in with the right one has noticed nothing.
    await w.goes(1000);
    expect([t.all[0].phone.link.status.state, JSON.stringify((w.host.save(w.t) as RoomSave).recruited).length]).toEqual(['online', expect.closeTo(before.length, -2)]);
  }, LONG);

  it.each(['3.0.103', '3.0.105'])('a room written down by v%s opens with everybody’s animals, private, and the one that slept is still theirs to win', async (version) => {
    const raw = JSON.parse(readFileSync(new URL(`./saves/room-v${version}.json`, import.meta.url), 'utf8')) as RoomSave, w = new Wilderness({ saved: raw }), insects = await live({ settings: () => ({ ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 }) });
    // Read as well as it was written: nothing of any animal has changed, and nothing of the game's age is missing.
    const kept = w.host.save(raw.at!)!;
    expect(kept.recruited).toEqual(raw.recruited);
    expect(kept.won).toBe(raw.won);
    w.t = raw.at! + 60_000;
    const [anna, ben] = NAMES.slice(0, 2).map((name, i) => w.field(`p-player${i}`, { name }));
    await w.goes(800);
    for (const f of [anna, ben]) keeps(f, insects);
    await w.goes(3000);
    const { hers } = anna.phone.link, i = inner(w);
    expect(hers.now!.map(({ species, life: { level, xp }, points: { earned }, shares, team }) => [species, level, xp, earned, shares, team])).toEqual([['wolf-spider', 3, 12, { bite: 1 }, undefined, undefined], ['stag-beetle', 1, 0, {}, undefined, undefined]]);
    const hopper = ben.phone.link.hers.now![0];
    expect([hopper.name, hopper.told?.duty, hopper.bag?.length, i.tamer.find(hopper.id)!.owner]).toEqual(['Hopper', 'stay', 1, 'p-player1']);
    // Nobody else may do anything with it, and its owner can ride it at once if it is big enough, share it and lend it.
    anna.phone.link.ask({ ask: 'names', who: hopper.id, name: 'Mine' });
    ben.phone.link.ask({ ask: 'shares', who: hopper.id, what: 'command', whom: [anna.phone.link.me] });
    await w.goes(700);
    expect([i.tamer.find(hopper.id)!.name, anna.phone.link.hers.lentOf(hopper.id)?.may]).toEqual(['Hopper', ['command']]);
    const wolf = hers.now![0].id, at = anna.companions!.find(wolf)!.at;
    w.puts(anna, beside(at, 1.5));
    await w.goes(300);
    anna.saddle!.asks(wolf, 'ride');
    await w.goes(1200);
    expect(i.reins.list().map(({ on }) => on)).toEqual([wolf]);
    // What had been done for the one that sleeps is counted as Ben's.
    const drowsy = (kept as { drowsy?: readonly { parts?: readonly { who: string; food?: number }[] }[] }).drowsy![0];
    expect(drowsy.parts?.map(({ who, food }) => [who, (food ?? 0) > 0])).toEqual([['p-player1', true]]);
  }, LONG);
});
