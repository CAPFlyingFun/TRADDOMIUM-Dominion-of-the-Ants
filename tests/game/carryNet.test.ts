/** Who has what, between players: the real host and real phones in simulated time, and the host by itself. */
import { describe, expect, it } from 'vitest';
import { nameOf, squareMiddle, addressOf, spanOf } from '../../src/game/ground/thingName';
import { Host } from '../../src/game/net/Host';
import { STEPS_PER_CM } from '../../src/game/net/pose';
import { PROTOCOL, readHostMessage, readPhoneMessage } from '../../src/game/net/protocol';
import { holdFor, MOST_HANDS, MOST_MOVED, readHoldOut, readSpotOut, readThing, spotOf, type ThingState, type WireSpot } from '../../src/game/net/things';
import { v3 } from '../../src/game/vec';
import { groundHeight, Room, type Phone } from './netRig';

const UP = v3(0, 1, 0), AHEAD = v3(0, 0, 1);
const HOLD = holdFor({ at: v3(0.02, 0.05, 0.1), up: UP, forward: AHEAD, yaw: 0.4, roll: -0.7 }, { grip: v3(0.1, -0.02, 0.3), facing: -2.5, over: -1 });

/** A thing in the square a phone's ant stands in, or some squares off. */
function nearBy(p: Phone, i = 5, off = 0, size = 1): string {
  const { at } = p.body!, span = spanOf(size);
  return nameOf(size, Math.floor(at.wx / span) + off, Math.floor(at.wz / span), i);
}
const here = (p: Phone, dx = 0): WireSpot => spotOf(p.body!.at.wx + dx, p.body!.height + 0.1, p.body!.at.wz + 0.3, UP, AHEAD);
const holders = (p: Phone, name: string): string[] => (p.link.things.get(name)?.by ?? []).map((h) => h.id);
const holder = (p: Phone, name: string): string | undefined => holders(p, name)[0];

async function two(net = {}): Promise<[Room, Phone, Phone]> {
  const room = new Room(), a = room.phone('p-anna', { net });
  await room.run(1500);
  const b = room.phone('p-ben', { net });
  await room.run(1500);
  return [room, a, b];
}

describe('two players', () => {
  it('see the same one of them with it, and where she lets go of it', async () => {
    const [room, a, b] = await two({ latencyMs: 60, jitterMs: 20 }), name = nearBy(a);
    a.link.grab(name, HOLD);
    await room.run(400);
    expect(holder(a, name)).toBe(a.link.me);
    expect(b.link.things.get(name)).toEqual(a.link.things.get(name));
    expect(b.link.things.get(name)?.by?.[0].hold).toEqual(HOLD);
    const spot = here(a);
    a.link.drop(spot);
    await room.run(400);
    for (const p of [a, b]) {
      expect(holder(p, name)).toBeUndefined();
      expect(p.link.things.get(name)?.at).toEqual(spot);
    }
  });

  it('share it when both take hold: whoever the host hears first steers, and the next one after her', async () => {
    const [room, a, b] = await two({ latencyMs: 80, jitterMs: 0 }), name = nearBy(a);
    a.link.grab(name, HOLD);
    b.link.grab(name, HOLD);
    await room.run(600);
    const both = [a.link.me, b.link.me];
    for (const p of [a, b]) expect(holders(p, name)).toEqual(both);
    // Nor can one of them have two.
    a.link.grab(nearBy(a, 6), HOLD);
    await room.run(400);
    expect(holder(b, nearBy(a, 6))).toBeUndefined();
    // One lets go: the other still has it, and where it was let go of is known, should it be too heavy for her.
    const spot = here(a);
    a.link.drop(spot);
    await room.run(400);
    for (const p of [a, b]) {
      expect(holders(p, name)).toEqual([b.link.me]);
      expect(p.link.things.get(name)?.at).toEqual(spot);
    }
    b.link.drop(here(b));
    await room.run(400);
    for (const p of [a, b]) expect(holders(p, name)).toEqual([]);
  });

  it('what nobody could lift lies where it lay when they let go, and a cut-off player gives up her share', async () => {
    const [room, a, b] = await two(), name = nearBy(a);
    a.link.grab(name, HOLD);
    await room.run(300);
    a.link.drop();
    await room.run(300);
    expect(b.link.things.has(name)).toBe(false);
    a.link.grab(name, HOLD);
    b.link.grab(name, HOLD);
    await room.run(300);
    a.link.close();
    await room.run(500);
    expect(holders(b, name)).toEqual([b.link.me]);
    expect(b.link.things.get(name)?.at).toBeDefined();
  });

  it('who comes in later is told of everything, however much it is', async () => {
    const [room, a] = await two();
    for (let i = 0; i < 60; i += 1) {
      a.link.grab(nearBy(a, i), HOLD);
      await room.run(60);
      a.link.drop(here(a, i * 0.01));
      await room.run(60);
    }
    a.link.grab(nearBy(a, 70), HOLD);
    await room.run(200);
    const c = room.phone('p-cleo');
    await room.run(1500);
    expect(c.link.things.size).toBe(61);
    expect([...c.link.things]).toEqual(expect.arrayContaining([...a.link.things]));
    expect(holder(c, nearBy(a, 70))).toBe(a.link.me);
  });

  it('leaving, she leaves it lying where she stood; a short cut-off costs her nothing', async () => {
    const [room, a, b] = await two(), name = nearBy(a);
    a.link.grab(name, HOLD);
    await room.run(300);
    a.breakWire();
    await room.run(3000);
    expect(a.link.status.state).toBe('online');
    expect(holder(a, name)).toBe(a.link.me);
    expect(holder(b, name)).toBe(a.link.me);
    const { at } = a.body!;
    a.link.close();
    await room.run(500);
    const lies = readSpotOut(b.link.things.get(name)!.at!);
    expect(Math.hypot(lies.at.x - at.wx, lies.at.z - at.wz)).toBeLessThan(0.1);
    expect(lies.at.y).toBeCloseTo(groundHeight(at), 0);
  });

  it('is written down with the room, and what was in somebody’s jaws then lies where she stood', async () => {
    const [room, a, b] = await two(), one = nearBy(a, 3), other = nearBy(b, 4);
    a.link.grab(one, HOLD);
    await room.run(200);
    a.link.drop(here(a));
    b.link.grab(other, HOLD);
    await room.run(300);
    const was = a.link.things.get(one)!.at;
    room.restart(room.host.save(room.t));
    await room.run(6000);
    for (const p of [a, b]) {
      expect(p.link.status.state).toBe('online');
      expect(p.link.things.get(one)?.at).toEqual(was);
      expect(p.link.things.get(other)?.at).toBeDefined();
      expect(holder(p, other)).toBeUndefined();
    }
  });
});

describe('the host', () => {
  it('gives nobody what she can’t have reached, and lets nobody put it down far off', async () => {
    const [room, a, b] = await two(), far = nearBy(a, 5, 20), name = nearBy(a);
    a.link.grab(far, HOLD);
    await room.run(300);
    expect(a.link.things.has(far)).toBe(false);
    a.link.grab(name, HOLD);
    await room.run(300);
    a.link.drop(here(a, 5000));
    await room.run(300);
    const lies = readSpotOut(b.link.things.get(name)!.at!);
    expect(Math.hypot(lies.at.x - a.body!.at.wx, lies.at.z - a.body!.at.wz)).toBeLessThan(1);
    // Carried off by somebody, it is reached for where it lies, not where it was.
    const home = squareMiddle(addressOf(name)!);
    expect(Math.hypot(home.wx - a.body!.at.wx, home.wz - a.body!.at.wz)).toBeLessThan(20);
  });

  it('remembers only so many: the one laid down longest ago goes home', () => {
    let now = 0;
    const host = new Host(now, { alone: true }), heard = new Map<string, ThingState>();
    const link = host.connect({ send: (m) => { if (!(m instanceof Uint8Array) && m.kind === 'thing') heard.set(m.thing.name, m.thing); }, close: () => {} }, now);
    const say = (m: unknown): void => { now += 100; host.receive(link, m, now); };
    say({ kind: 'hello', protocol: PROTOCOL, player: 'p-solo', name: 'S', ant: 'worker', settings: {}, again: false });
    const names = Array.from({ length: MOST_MOVED + 5 }, (_, i) => nameOf(1, 100 + Math.floor(i / 90), 7, i % 90));
    for (const name of names) {
      say({ kind: 'grab', name, hold: HOLD });
      say({ kind: 'drop', at: [512, 512, 512, spotOf(0, 0, 0, UP, AHEAD)[3]] });
    }
    const out = names.filter((n) => heard.get(n)?.at !== undefined);
    expect(out.length).toBe(MOST_MOVED);
    for (const gone of names.slice(0, 5)) expect(heard.get(gone)).toMatchObject({ name: gone });
    expect(out).not.toContain(names[0]);
    // Written down it is not too much for the server's storage, which takes 128 KB at a time.
    expect(JSON.stringify(host.save(now)).length).toBeLessThan(60_000);
  });

  it('takes no nonsense', () => {
    const good = { kind: 'grab', name: '1.5.6.7', hold: [...HOLD] };
    expect(readPhoneMessage(good)).toEqual(good);
    const far = 21 * STEPS_PER_CM;
    for (const bad of [{ ...good, name: '9.1.1.1' }, { ...good, hold: [0, 0, 0] }, { ...good, hold: [0.5, 0, 0, 0] }, { ...good, hold: [far, 0, 0, 0] }, { ...good, hold: [0, 0, 0, -1] }, { ...good, hold: [NaN, 0, 0, 0] }, { ...good, hold: HOLD.slice(0, 10) }, { ...good, hold: [...HOLD.slice(0, 10), 2] }, { ...good, hold: [...HOLD.slice(0, 9), 9999, 1] }, { kind: 'drop', at: [1e12, 0, 0, 0] }, { kind: 'drop', at: 'here' }]) {
      expect(readPhoneMessage(bad), JSON.stringify(bad)).toBeNull();
    }
    const one = { id: 'a1', ant: 'worker', hold: [...HOLD] };
    expect(readThing({ name: '1.5.6.7', n: 3, by: [one] })).toEqual({ name: '1.5.6.7', n: 3, by: [one] });
    for (const by of ['a1', [], [{ id: 'a1', ant: 'worker' }], [{ ...one, ant: 'cow' }], Array.from({ length: MOST_HANDS + 1 }, () => one)]) expect(readThing({ name: '1.5.6.7', n: 3, by }), JSON.stringify(by)).toBeNull();
    expect(readThing({ name: '1.5.6.7', n: 3 })).toEqual({ name: '1.5.6.7', n: 3 });
    // How it fell, or that it lies where it came to rest; and for whom others hold it.
    const at = spotOf(1, 2, 3, UP, AHEAD), falls = { name: '1.5.6.7', n: 3, at, goes: [16, -40, 0] }, lies = { name: '1.5.6.7', n: 4, at, lies: true, in: 'n:0' }, held = { name: '1.5.6.7', n: 5, by: [one], for: 'a2' };
    for (const thing of [falls, lies, held]) expect(readThing(JSON.parse(JSON.stringify(thing)))).toEqual(thing);
    // Senseless, it is a thing that was put down there, as they all were before anything fell.
    for (const goes of [[1, 2], [1, 2, 3.5], [1, 2, 1e9], 'down']) expect(readThing({ name: '1.5.6.7', n: 3, at, goes }), JSON.stringify(goes)).toEqual({ name: '1.5.6.7', n: 3, at });
    expect(readThing({ name: '1.5.6.7', n: 3, for: 'a2' })).toEqual({ name: '1.5.6.7', n: 3 });
    expect(readThing({ ...held, for: 'x'.repeat(40) })).toEqual({ name: '1.5.6.7', n: 5, by: [one] });
    for (const drop of [{ kind: 'drop', at, goes: [16, -40, 0] }, { kind: 'drop', at }, { kind: 'drop' }, { kind: 'ask', ask: { ask: 'rests', thing: '1.5.6.7', at } }]) expect(readPhoneMessage(JSON.parse(JSON.stringify(drop))), JSON.stringify(drop)).toEqual(drop);
    for (const bad of [{ kind: 'drop', at, goes: [1, 2] }, { kind: 'ask', ask: { ask: 'rests', thing: 'a cow', at } }, { kind: 'ask', ask: { ask: 'rests', thing: '1.5.6.7' } }]) expect(readPhoneMessage(bad), JSON.stringify(bad)).toBeNull();
    expect(readHostMessage({ kind: 'things', first: true, last: true, things: [{ name: 'x' }, { name: '1.5.6.7', n: 3 }] })).toEqual({ kind: 'things', first: true, last: true, things: [{ name: '1.5.6.7', n: 3 }] });
    // Dropping what she hasn't got does nothing.
    let now = 0;
    const sent: unknown[] = [], host = new Host(now, { alone: true }), link = host.connect({ send: (m) => sent.push(m), close: () => {} }, now);
    host.receive(link, { kind: 'hello', protocol: PROTOCOL, player: 'p-solo', name: 'S', ant: 'worker', settings: {}, again: false }, (now += 10));
    const before = sent.length;
    host.receive(link, { kind: 'drop', at: [0, 0, 0, 0] }, (now += 10));
    expect(sent.length).toBe(before);
  });

  it('tells a place to within a hundredth of a millimetre or so', () => {
    const at = v3(2_551_068.671, 205.833, -914_782.503), out = readSpotOut(spotOf(at.x, at.y, at.z, UP, AHEAD));
    for (const k of ['x', 'y', 'z'] as const) expect(out.at[k]).toBeCloseTo(at[k], 2);
    expect(out.up.y).toBeCloseTo(1, 6);
  });

  it('and how somebody holds a thing', () => {
    const { hold, station } = readHoldOut(HOLD);
    expect(hold.at.z).toBeCloseTo(0.1, 2);
    expect([hold.yaw, hold.roll, station.facing, station.over]).toEqual([0.4, -0.7, -2.5, -1]);
    expect(station.grip.z).toBeCloseTo(0.3, 2);
  });
});
