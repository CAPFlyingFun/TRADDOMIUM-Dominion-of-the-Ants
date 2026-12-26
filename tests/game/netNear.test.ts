/** Who hears of what: only those near, and whoever comes near later hears how it is by then. */
import { describe, expect, it } from 'vitest';
import { seededRandom } from '../../src/engine/net/seededRandom';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { dewAt, DEW_APART } from '../../src/game/forage/dew';
import { addressOf, nameOf, spanOf, squareMiddle } from '../../src/game/ground/thingName';
import { grownLife } from '../../src/game/life/life';
import { sourceName } from '../../src/game/life/names';
import { HOME } from '../../src/game/nest/site';
import { COUNT_MS, Host, SEEN_WITHIN, type HostOptions, type RoomSave } from '../../src/game/net/Host';
import { newWirePose, STEPS_PER_CM, toWire } from '../../src/game/net/pose';
import { PROTOCOL, writeClaim, type HostMessage } from '../../src/game/net/protocol';
import { MOST_MOVED, MOST_MOVED_IN_ALL, sameThing, spotOf, type ThingState } from '../../src/game/net/things';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { regionAt } from '../../src/game/world/regions';
import { groundHeight, Room, type Phone } from './netRig';

const UP = v3(0, 1, 0), AHEAD = v3(0, 0, 1);
const HOLD = [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1];
const METER = 100;
const off = (at: WorldPoint, x: number, z = 0): WorldPoint => world(at.wx + x, at.wz + z);

/** A room where these stand in these places, all of them grown. */
function roomWith(places: Readonly<Record<string, WorldPoint>>, options: HostOptions = {}): [Room, Phone[]] {
  const people = Object.entries(places).map(([player, at], i) => {
    const pose = newWirePose();
    toWire({ at, height: groundHeight(at), up: UP, forward: AHEAD, mode: 'surface', speed: 0 }, 1, pose);
    return { player, id: `a${i + 1}`, name: player, ant: 'worker' as const, seenAt: 1000, pose, life: grownLife(`a${i + 1}`, 'worker', player, 'n:0') };
  });
  const saved: RoomSave = { format: 1, at: 1000, bornAt: 0, creator: people[0].player, settings: DEFAULT_SETTINGS, joined: people.length, people };
  const room = new Room({ saved, ...options });
  return [room, people.map((p) => room.phone(p.player))];
}
const nearBy = (p: Phone, i = 5): string => nameOf(1, Math.floor(p.body!.at.wx / spanOf(1)), Math.floor(p.body!.at.wz / spanOf(1)), i);
const here = (p: Phone, dx = 0): ReturnType<typeof spotOf> => spotOf(p.body!.at.wx + dx, p.body!.height, p.body!.at.wz + 0.3, UP, AHEAD);
const movedIn = (room: Room): Map<string, ThingState> => (room.host as unknown as { moved: Map<string, ThingState> }).moved;
/** Everything of these sorts a phone was sent. */
function overhear(room: Room, p: Phone): HostMessage[] {
  const heard: HostMessage[] = [], { members } = room.host as unknown as { members: Map<string, { link: { port: { send: (m: unknown) => void } } }> }, { port } = members.get(p.player)!.link, send = port.send.bind(port);
  port.send = (m) => {
    if (!(m instanceof Uint8Array)) heard.push(m as HostMessage);
    send(m);
  };
  return heard;
}
/** A drop of dew near a place. */
function dewBy(at: WorldPoint): string {
  for (let r = 0; r < 60; r += 1) for (let a = -r; a <= r; a += 1) for (const [dx, dz] of [[a, -r], [a, r], [-r, a], [r, a]]) {
    const gx = Math.floor(at.wx / DEW_APART) + dx, gz = Math.floor(at.wz / DEW_APART) + dz, d = dewAt(gx, gz);
    if (d !== null && Math.hypot(d.at.wx - at.wx, d.at.wz - at.wz) < 59) return sourceName('dew', gx, gz);
  }
  throw new Error('no dew');
}

describe('what was moved, eaten and done', () => {
  it('is told to those within 300 m, and to nobody farther off', async () => {
    const [room, [a, b, c]] = roomWith({ 'p-anna': HOME, 'p-ben': off(HOME, 280 * METER), 'p-cleo': off(HOME, 320 * METER) }), name = (): string => nearBy(a);
    await room.run(1000);
    const [ben, cleo] = [overhear(room, b), overhear(room, c)], hers = overhear(room, a);
    const { life } = (room.host as unknown as { members: Map<string, { life: { water: number } }> }).members.get('p-anna')!;
    life.water = 0.1;
    a.link.grab(name(), HOLD);
    await room.run(300);
    a.link.drop(here(a));
    a.link.ask({ ask: 'drink', from: dewBy(HOME) });
    await room.run(300);
    (room.host as unknown as { members: Map<string, { life: { health: number } }> }).members.get('p-anna')!.life.health = 0;
    await room.run(300);
    const sorts = (heard: HostMessage[]): string[] => heard.filter((m) => m.kind === 'thing' || m.kind === 'source' || m.kind === 'happened').map((m) => (m.kind === 'happened' ? m.happened.what : m.kind));
    expect(sorts(ben)).toEqual(['thing', 'thing', 'source', 'drank', 'finished', 'levelled', 'died']);
    expect(sorts(hers)).toEqual(['thing', 'thing', 'source', 'drank', 'finished', 'levelled', 'died']);
    expect(sorts(cleo)).toEqual([]);
    expect(c.link.things.size).toBe(0);
    expect(b.link.things.get(name())?.at).toBeDefined();
  });

  it('who comes in is told only of what is round her, and what is left there', async () => {
    const far = off(HOME, 2000 * METER), [room, [a, b]] = roomWith({ 'p-anna': HOME, 'p-ben': far, 'p-cleo': off(far, 10 * METER) });
    room.phones.pop();
    await room.run(500);
    for (const p of [a, b]) {
      p.link.grab(nearBy(p), HOLD);
      await room.run(200);
      p.link.drop(here(p));
      await room.run(200);
    }
    const c = room.phone('p-cleo');
    await room.run(500);
    expect([...c.link.things.keys()]).toEqual([nearBy(b)]);
  });

  it('what somebody has in her jaws is known as soon as she comes into sight, and forgotten when she is gone', async () => {
    // Playing alone her word is good, so she can be anywhere at once.
    const [room, [a, b]] = roomWith({ 'p-anna': HOME, 'p-ben': off(HOME, 900 * METER) }, { alone: true });
    const be = (p: Phone, at: WorldPoint): void => { p.body!.at = at; };
    await room.run(500);
    const name = nearBy(b);
    b.link.grab(name, HOLD);
    await room.run(300);
    expect(a.link.things.has(name)).toBe(false);
    be(b, off(HOME, 100 * METER));
    await room.run(1500);
    expect(a.link.things.get(name)?.by?.[0].id).toBe(b.link.me);
    be(b, off(HOME, 900 * METER));
    await room.run(1500);
    expect(a.link.things.has(name)).toBe(false);
    // Without it, she comes back with empty jaws.
    b.link.drop(here(b));
    await room.run(300);
    be(b, off(HOME, 100 * METER));
    await room.run(1500);
    expect(a.sees(b)).toBeDefined();
    expect(a.link.things.has(name)).toBe(false);
  });

  it('is right for everybody within 100 m of her, wherever they all have been, and told a little at a time', async () => {
    const random = seededRandom(7), players = ['p-anna', 'p-ben', 'p-cleo', 'p-dora'];
    const [room, phones] = roomWith(Object.fromEntries(players.map((p, i) => [p, off(HOME, i * 150 * METER)])), { alone: true });
    await room.run(500);
    const heard = phones.map((p) => overhear(room, p));
    let checked = 0;
    for (let round = 0; round < 60; round += 1) {
      for (const p of phones) {
        // A few steps, or a good way, and sometimes right across.
        const far = random() < 0.15 ? 900 : random() < 0.5 ? 60 : 2, a = random() * 6.28;
        const next = off(p.body!.at, Math.cos(a) * far * METER * random(), Math.sin(a) * far * METER * random());
        if (Math.hypot(next.wx - HOME.wx, next.wz - HOME.wz) < 700 * METER) p.body!.at = next;
      }
      await room.run(150);
      for (const p of phones) {
        const has = [...movedIn(room).values()].find((t) => t.by?.some((h) => h.id === p.link.me));
        if (has !== undefined) p.link.drop(here(p, random() * 3));
        else {
          // One that lies about here already, or a new one.
          const lying = [...movedIn(room).values()].filter((t) => t.at !== undefined && Math.hypot(t.at[0] / STEPS_PER_CM - p.body!.at.wx, t.at[2] / STEPS_PER_CM - p.body!.at.wz) < 200 * METER);
          p.link.grab(lying.length > 0 && random() < 0.5 ? lying[Math.floor(random() * lying.length)].name : nearBy(p, Math.floor(random() * 60)), HOLD);
        }
      }
      await room.run(700);
      const moved = movedIn(room);
      for (const p of phones) {
        const { at } = p.body!, near = (x: number, z: number): boolean => Math.hypot(x - at.wx, z - at.wz) < 100 * METER;
        const concerns = (t: ThingState): boolean => {
          const home = squareMiddle(addressOf(t.name)!);
          return near(home.wx, home.wz) || (t.at !== undefined && near(t.at[0] / STEPS_PER_CM, t.at[2] / STEPS_PER_CM)) || (t.by?.some((h) => h.id === p.link.me || p.link.others().some((o) => o.id === h.id)) ?? false);
        };
        for (const t of moved.values()) {
          if (!concerns(t)) continue;
          checked += 1;
          expect(sameThing(p.link.things.get(t.name) ?? { name: t.name, n: -1 }, t), `${p.player} has ${JSON.stringify(p.link.things.get(t.name))} for ${JSON.stringify(t)}`).toBe(true);
        }
        for (const t of p.link.things.values()) if (concerns(t)) expect(moved.has(t.name), `${p.player} still has ${t.name} there`).toBe(true);
      }
    }
    expect(checked).toBeGreaterThan(500);
    for (const list of heard) for (const m of list) if (m.kind === 'things') expect(m.things.length).toBeLessThanOrEqual(8);
  });

  it('comes a little at a time after a journey, and all of it', async () => {
    const [room, [a, b]] = roomWith({ 'p-anna': HOME, 'p-ben': off(HOME, 800 * METER) }, { alone: true });
    await room.run(500);
    for (let i = 0; i < 90; i += 1) {
      b.link.grab(nameOf(1, Math.floor(b.body!.at.wx / spanOf(1)) + Math.floor(i / 60), Math.floor(b.body!.at.wz / spanOf(1)), i % 60), HOLD);
      await room.run(20);
      b.link.drop(here(b, i * 0.05));
      await room.run(20);
    }
    const heard = overhear(room, a);
    a.body!.at = off(b.body!.at, 30);
    await room.run(200);
    expect(a.link.things.size).toBeGreaterThan(0);
    expect(a.link.things.size).toBeLessThan(40);
    await room.run(1500);
    expect(a.link.things.size).toBe(90);
    expect([...a.link.things]).toEqual(expect.arrayContaining([...b.link.things]));
    const parts = heard.filter((m) => m.kind === 'things');
    expect(Math.max(...parts.map((m) => m.things.length))).toBeLessThanOrEqual(8);
    // Once told, never again.
    await room.run(3000);
    expect(heard.filter((m) => m.kind === 'things')).toHaveLength(parts.length);
  });
});

describe('how much is remembered', () => {
  /** A host to talk to without a phone, in a world where her word is good. */
  function talk(): { host: Host; say: (m: unknown) => void; move: (i: number, at: WorldPoint) => void; be: (at: WorldPoint) => void } {
    let now = 0, correction = 0;
    const host = new Host(now, { alone: true }), link = host.connect({ send: (m) => { if (m instanceof Uint8Array && m[0] === 3) correction = m[1]; }, close: () => {} }, now);
    const say = (m: unknown): void => { now += 100; host.receive(link, m, now); };
    say({ kind: 'hello', protocol: PROTOCOL, player: 'p-solo', name: 'S', ant: 'worker', settings: {}, again: false });
    const pose = newWirePose();
    const be = (at: WorldPoint): void => {
      toWire({ at, height: 200, up: UP, forward: AHEAD, mode: 'surface', speed: 0 }, 1, pose);
      say(writeClaim(correction, now, pose));
    };
    const move = (i: number, at: WorldPoint): void => {
      const span = spanOf(1);
      say({ kind: 'grab', name: nameOf(1, Math.floor(at.wx / span) + Math.floor(i / 60), Math.floor(at.wz / span), i % 60), hold: HOLD });
      say({ kind: 'drop', at: spotOf(at.wx, 200, at.wz, UP, AHEAD) });
    };
    return { host, say, move, be };
  }

  it('goes by where it is: whoever is busy at one end of the island leaves everything lying at the other', () => {
    const { host, move, be } = talk(), end = off(HOME, -4_000_000, 300_000);
    be(HOME);
    for (let i = 0; i < 3; i += 1) move(i, HOME);
    be(end);
    for (let i = 0; i < MOST_MOVED + 50; i += 1) move(i, end);
    const { things = [] } = host.save(0)!, at = (p: WorldPoint): number => things.filter((t) => Math.abs(t.at![0] / STEPS_PER_CM - p.wx) < 1000).length;
    expect([at(HOME), at(end)]).toEqual([3, MOST_MOVED]);
  });

  it('and has an end for the whole island, which a phone and the server can still write down', () => {
    const { host, move, be } = talk();
    for (let k = 0; k < 12; k += 1) {
      const place = off(HOME, -k * 200_000);
      be(place);
      for (let i = 0; i < MOST_MOVED; i += 1) move(i, place);
    }
    const save = host.save(0)!, things = save.things ?? [];
    expect(things).toHaveLength(MOST_MOVED_IN_ALL);
    // The ones laid down first have gone home.
    expect(things.some((t) => Math.abs(t.at![0] / STEPS_PER_CM - HOME.wx) < 1000)).toBe(false);
    // The phone's storage takes 5 MB, two bytes a letter in the worst case.
    expect(JSON.stringify(save).length).toBeLessThan(400_000);
    const again = new Host(0, { alone: true, saved: JSON.parse(JSON.stringify(save)) });
    expect(again.save(0)!.things).toEqual(things);
  });
});

describe('how many are where', () => {
  it('is known to everybody, by region, and told only when it changes', async () => {
    const other = off(HOME, -400_000, 530_000), [room, [a, b, c]] = roomWith({ 'p-anna': HOME, 'p-ben': off(HOME, 50), 'p-cleo': other });
    expect(regionAt(other).id).not.toBe('kealia');
    await room.run(COUNT_MS + 200);
    const there = { kealia: 2, [regionAt(other).id]: 1 };
    for (const p of [a, b, c]) expect(p.link.regions).toEqual(there);
    const heard = overhear(room, a);
    await room.run(20_000);
    expect(heard.filter((m) => m.kind === 'regions')).toEqual([]);
    b.link.close();
    await room.run(COUNT_MS + 200);
    expect(a.link.regions).toEqual({ ...there, kealia: 1 });
    expect(heard.filter((m) => m.kind === 'regions')).toHaveLength(1);
    // Who comes in later knows at once, and nobody is told how many are near her.
    const d = room.phone('p-dora');
    await room.run(100);
    expect(Object.values(d.link.regions).reduce((x, y) => x + y, 0)).toBeGreaterThan(1);
    expect(SEEN_WITHIN).toBe(30_000);
  });

  it('the test helpers in a world of her own aren’t players', async () => {
    const [room, [a]] = roomWith({ 'p-anna': HOME, 'helper-1': off(HOME, 3) }, { alone: true });
    await room.run(6000);
    expect(a.link.regions).toEqual({ kealia: 1 });
  });
});
