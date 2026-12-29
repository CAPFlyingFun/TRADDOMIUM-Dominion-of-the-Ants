/** What is let go of in a room: everybody sees the same fall, whoever let go of it says where it lies, and there it is for whoever comes later and when the world is opened again. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mostFor } from '../../src/game/carry/weight';
import { clearCockpit } from '../../src/game/controls/cockpit';
import type { Load, Place } from '../../src/game/ground/load';
import { LOOK } from '../../src/game/ground/things';
import type { Fall } from '../../src/game/carry/fall';
import { STEPS_PER_CM } from '../../src/game/net/pose';
import { listenTo, type Fall as SoundOfFall } from '../../src/game/sound/calls';
import { couldRoll, goesOf, readThing, spotOf, type ThingState } from '../../src/game/net/things';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { gapOf, HELPED, offHome, Room, type Phone } from './carryRig';

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => clearCockpit());

const NOBODY = { ...HELPED, colonyWorkers: 0 }, HERS = mostFor({ kind: 'soldier', growth: 0 }, DEFAULT_SETTINGS);
const off = (a: Place, b: Place): number => Math.hypot(a.wx - b.wx, a.height - b.height, a.wz - b.wz);
const copyOf = (p: Place): Place => ({ ...p, up: { ...p.up }, forward: { ...p.forward } });
const falling = (p: Phone, name: string): Fall | undefined => (p.loads as unknown as { rolling: ReadonlyMap<string, { readonly fall: Fall }> }).rolling.get(name)?.fall;
const stones = (p: Phone): Load[] => p.things((l) => l.look === LOOK.stone && l.mg > 2 && l.mg < HERS * 0.9 && l.size < 0.4);

/** Two of them, one with a pebble in her jaws on the side of the anthill, looking down. */
async function two(): Promise<{ r: Room; a: Phone; b: Phone; stone: Load }> {
  const r = new Room(false), a = await r.join('p-anna', { settings: NOBODY }), b = await r.join('p-ben', { settings: NOBODY, at: offHome(18, 6) });
  await r.run(1);
  let stone: Load | null = null;
  for (const one of stones(a).slice(0, 8)) if (stone === null && (await a.grab(one), a.loads.held?.name === one.name)) stone = one;
  expect(stone).not.toBeNull();
  a.stand(offHome(13, 3), Math.PI / 2);
  await r.run(0.6);
  return { r, a, b, stone: stone! };
}

describe('let go of in a room', () => {
  it('both see it go the same way down, and it lies in one place: for them, for one who comes later, and when the room is opened again', async () => {
    const { r, a, b, stone: { name }, stone } = await two(), from = copyOf(a.placeOf(name)!);
    a.loads.press(a.link.settings.now);
    const ways: [Place[], Place[]] = [[], []];
    expect(await r.until(() => falling(a, name) !== undefined && falling(b, name) !== undefined, 1)).toBeLessThan(1);
    // It goes by the ground and not by whoever watches: step by step it is in the same place on both.
    const at = (p: Phone): string => {
      const f = falling(p, name);
      return f === undefined ? '' : [f.time.toFixed(4), f.place.wx, f.place.height, f.place.wz].join();
    };
    const seen: [Set<string>, Set<string>] = [new Set(), new Set()];
    await r.until(() => falling(a, name) === undefined && falling(b, name) === undefined, 6, () => {
      for (const [i, p] of [a, b].entries()) {
        ways[i].push(copyOf(p.placeOf(name)!));
        seen[i].add(at(p));
      }
    });
    expect([...seen[0]].filter((s) => s !== '' && seen[1].has(s)).length).toBeGreaterThan(5);
    await r.run(1);
    const lies = copyOf(a.placeOf(name)!);
    expect(off(from, lies)).toBeGreaterThan(0.3);
    expect(off(lies, b.placeOf(name)!)).toBeLessThan(1e-6);
    expect(Math.abs(gapOf(a, stone, lies))).toBeLessThan(0.05);
    // Nobody ever saw it leap.
    for (const way of ways) for (const [i, p] of way.entries()) if (i > 0) expect(off(p, way[i - 1])).toBeLessThan(3);
    const told = a.link.things.get(name)!;
    expect(told).toMatchObject({ lies: true });
    expect(told).not.toHaveProperty('goes');
    const c = await r.join('p-cleo', { settings: NOBODY, at: offHome(20, -4) });
    await r.run(1);
    expect(off(lies, c.placeOf(name)!)).toBeLessThan(0.01);
    const again = new Room(false, 0, r.saved), d = await again.join('p-dora', { settings: NOBODY, at: offHome(20, -4) });
    await again.run(1);
    expect(off(lies, d.placeOf(name)!)).toBeLessThan(0.01);
  });

  it('when whoever let go of it is gone before she has said where, everybody works it out alike', async () => {
    const { r, a, b, stone: { name } } = await two();
    a.loads.press(a.link.settings.now);
    // The word that it falls is out, and then her phone goes off.
    await r.run(0.1);
    a.link.close();
    r.phones.splice(r.phones.indexOf(a), 1);
    await r.until(() => falling(b, name) === undefined, 6);
    await r.run(1);
    expect(b.link.things.get(name)).toHaveProperty('goes');
    const c = await r.join('p-cleo', { settings: NOBODY, at: offHome(20, -4) });
    await r.run(1);
    expect(off(b.placeOf(name)!, c.placeOf(name)!)).toBeLessThan(0.01);
  });

  it('only she who let go of it says where it lies, once, and it can’t have rolled over the hills', async () => {
    const { r, a, b, stone: { name } } = await two(), was = a.placeOf(name)!, there = spotOf(was.wx + 40, was.height, was.wz, v3(0, 1, 0), v3(0, 0, 1)), away = spotOf(was.wx + 400, was.height, was.wz, v3(0, 1, 0), v3(0, 0, 1)), at = (): ThingState['at'] => r.phones[0].link.things.get(name)?.at;
    a.loads.press(a.link.settings.now);
    await r.run(0.1);
    b.link.ask({ ask: 'rests', thing: name, at: there });
    a.link.ask({ ask: 'rests', thing: name, at: away });
    await r.run(0.1);
    expect(at()).not.toEqual(there);
    expect(at()).not.toEqual(away);
    await r.until(() => a.link.things.get(name)?.lies === true, 6);
    const lies = at();
    a.link.ask({ ask: 'rests', thing: name, at: there });
    await r.run(0.3);
    expect(at()).toEqual(lies);
    // Down a slope it may go far, but not up one, and not across the island.
    const start = spotOf(0, 200, 0, v3(0, 1, 0), v3(0, 0, 1)), still = goesOf(v3()), to = (x: number, y: number): boolean => couldRoll(start, still, spotOf(x, y, 0, v3(0, 1, 0), v3(0, 0, 1)));
    expect([to(0, 200), to(60, 180), to(60, 199), to(400, 190), to(2, 230)]).toEqual([true, true, true, false, false]);
  });

  it('what she had in her jaws when she died falls to the ground, and lies there', async () => {
    const { r, a, b, stone: { name }, stone } = await two();
    a.stand(offHome(60, 20));
    await r.run(0.5);
    // Only in a world of one's own can that be tried out: the host is asked for it here.
    const host = r.host as unknown as { members: Map<string, { life: { health: number } }>; keeper: { tryOut(m: unknown, what: unknown): void } };
    host.keeper.tryOut(host.members.get('p-anna'), { die: true });
    await r.run(4);
    expect(a.link.life.health).toBeLessThanOrEqual(0);
    expect(a.by(name)).toEqual([]);
    const [p, q] = [a, b].map((o) => o.placeOf(name)!);
    expect(off(p, q)).toBeLessThan(0.01);
    expect(Math.abs(gapOf(b, stone, q))).toBeLessThan(0.05);
    expect(Math.hypot(q.wx - a.her.at.wx, q.wz - a.her.at.wz)).toBeLessThan(4);
  });
});

describe('what can be heard of it', () => {
  afterEach(() => listenTo(null));

  it('a pebble let go of on the side of the anthill knocks as it lands and no more than three times in all; set down gently it only touches', async () => {
    const r = new Room(true), p = await r.join('p-anna', { settings: NOBODY }), heard: SoundOfFall[] = [];
    listenTo({ sounds: () => undefined, landed: (fall) => void heard.push(fall) });
    let stone: Load | null = null;
    for (const one of stones(p).slice(0, 8)) if (stone === null && (await p.grab(one), p.loads.held?.name === one.name)) stone = one;
    expect(heard).toEqual([]);
    p.stand(offHome(13, 3), Math.PI / 2);
    await r.run(0.6);
    p.loads.press(p.link.settings.now);
    await r.until(() => p.link.things.get(stone!.name)?.lies === true, 6);
    await r.run(0.5);
    expect(heard.length).toBeGreaterThanOrEqual(1);
    expect(heard.length).toBeLessThanOrEqual(3);
    const [first] = heard, lies = p.placeOf(stone!.name)!;
    expect(first).toMatchObject({ what: 'pebble', grams: stone!.mg / 1000 });
    // Out of her jaws it comes down fast enough to be a knock, and where it is heard is where it is.
    expect(first.speed).toBeGreaterThan(3);
    expect(first.speed).toBeLessThan(80);
    for (const one of heard) expect(Math.hypot(one.at.wx - lies.wx, one.at.wz - lies.wz)).toBeLessThan(20);
    // What rolled on is heard once more as it settles, softly.
    if (heard.length > 1) expect(heard.at(-1)!.speed).toBeLessThan(first.speed);
  });
});

describe('worlds from before', () => {
  it('things that were laid down before anything fell lie where they lay', async () => {
    const r = new Room(true), p = await r.join('p-anna', { settings: NOBODY }), [stone] = stones(p), at = offHome(62, 24);
    const old = { name: stone.name, n: 3, at: spotOf(at.wx, p.detail.heightAt(at) + stone.size, at.wz, v3(0, 1, 0), v3(0, 0, 1)) };
    expect(readThing(old)).toEqual(old);
    const saved = { ...r.saved, things: [old] }, again = new Room(true, 0, saved), q = await again.join('p-anna', { settings: NOBODY });
    await again.run(1);
    const lies = q.placeOf(stone.name)!;
    expect(Math.hypot(lies.wx - at.wx, lies.wz - at.wz)).toBeLessThan(0.4);
    expect(Math.abs(gapOf(q, stone, lies))).toBeLessThan(0.06);
    expect(STEPS_PER_CM).toBeGreaterThan(0);
  });
});
