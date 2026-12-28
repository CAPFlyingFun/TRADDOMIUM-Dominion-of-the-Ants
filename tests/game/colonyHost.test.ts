/** Nestmates as the host keeps them: one dozen to a nest, one phone that walks them, and what they do counts like a player's. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { ANT_KINDS } from '../../src/game/ants/kinds';
import { COLONY, mateName, matePartsOf, isMate, QUIET, type Call, type MateReport } from '../../src/game/colony/contract';
import { COLONY_NUMBERS } from '../../src/game/colony/mind';
import { FOODS, poolOf } from '../../src/game/forage/foods';
import { sourceName, sortOf } from '../../src/game/life/names';
import { dewAt } from '../../src/game/forage/dew';
import { siteOf } from '../../src/game/nest/catalog';
import { roomOf } from '../../src/game/nest/plan';
import { planOf } from '../../src/game/nest/site';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { newWirePose, STEPS_PER_CM } from '../../src/game/net/pose';
import { MATES, readMates, writeMates } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { DEW_APART } from '../../src/game/forage/dew';
import type { Stock } from '../../src/game/forage/Stock';
import type { WireHold } from '../../src/game/net/things';
import { Room, type Phone } from './netRig';

const NEST = 'n:0', site = siteOf(NEST)!, store = roomOf(planOf(site, DEFAULT_SETTINGS.nestDesign), 'food');
const HOLD = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
const pose = (dx: number, dz: number, height = 200) => ({ ...newWirePose(), x: Math.round((site.at.wx + dx) * STEPS_PER_CM), z: Math.round((site.at.wz + dz) * STEPS_PER_CM), height: height * STEPS_PER_CM });
const report = (n: number, dx: number, dz: number, doing: MateReport['doing'] = 'explores'): MateReport => ({ n, doing, pose: pose(dx, dz) });
const all = (dx = 0): MateReport[] => COLONY.map((_, i) => report(i + 1, dx + i * 3, 40));

async function solo(saved?: unknown): Promise<{ room: Room; her: Phone }> {
  const room = new Room({ alone: true, ...(saved === undefined ? {} : { saved }) }), her = room.phone('her-phone');
  await room.run(600);
  her.link.mates.offer(NEST);
  await room.run(200);
  return { room, her };
}

describe('the names of nestmates', () => {
  it('say which nest and which of the twelve, and are nobody else’s', () => {
    expect(COLONY.filter((k) => k === 'worker')).toHaveLength(8);
    expect(COLONY.filter((k) => k === 'soldier')).toHaveLength(4);
    expect(matePartsOf(mateName('n:41', 3))).toEqual({ nest: 'n:41', n: 3, kind: 'soldier' });
    for (const bad of ['c:n:0:0', 'c:n:0:13', 'c:0:1', 'a1', 'n:0', null]) expect(isMate(bad)).toBe(false);
    expect(sortOf('c:n:0:7')).toBe('mate');
  });

  it('go over the wire with where they are and what they are at', () => {
    const said = all(), back = readMates(writeMates(MATES, 'n:305', 1234, said))!;
    expect(back).toMatchObject({ nest: 'n:305', ms: 1234 });
    expect(back.mates).toEqual(said);
    expect(readMates(writeMates(MATES, NEST, 0, []).slice(0, 5))).toBeNull();
    const broken = writeMates(MATES, NEST, 0, all());
    broken[7] = 40;
    expect(readMates(broken)).toBeNull();
  });
});

describe('a colony in a world of one’s own', () => {
  it('is there as soon as somebody comes to its nest, grown and well, and there is only one of it', async () => {
    const { room, her } = await solo(), { walks } = her.link.mates;
    expect(walks).toMatchObject({ nest: NEST, since: null });
    expect(walks!.mates.map((m) => [m.life.name, m.life.caste, m.life.growth, m.at])).toEqual(COLONY.map((kind, i) => [mateName(NEST, i + 1), kind, 1, undefined]));
    // They take no seat, and count as nobody.
    expect(room.host.players).toBe(1);
    expect(her.link.status.players).toBe(1);
    her.link.mates.tell(all());
    await room.run(100);
    her.link.mates.offer(null);
    await room.run(5000);
    her.link.mates.offer(NEST);
    await room.run(100);
    const again = her.link.mates.walks!;
    expect(again.since).toBeCloseTo(5, 0);
    expect(again.mates).toHaveLength(12);
    expect(again.mates[4].at).toMatchObject({ x: pose(12, 40).x });
  });

  it('is written down and there again, and an older world without one goes on as it was', async () => {
    const { room, her } = await solo();
    her.link.mates.tell(all(7));
    her.link.mates.ask(mateName(NEST, 2), { ask: 'drink', from: dew() });
    await room.run(3000);
    const saved = JSON.parse(JSON.stringify(room.host.save(room.t))) as RoomSave;
    expect(saved.houses).toHaveLength(1);
    expect(JSON.stringify(saved.houses).length).toBeLessThan(8000);
    expect(saved.people).toHaveLength(1);
    const there = await solo(saved);
    expect(there.her.link.mates.walks!.mates.map((m) => m.at!.x)).toEqual(all(7).map((r) => r.pose.x));
    expect(there.her.link.mates.walks!.mates[1].doing).toBe('explores');
    const { houses: _, ...old } = saved, before = await solo(old);
    expect(before.her.link.life.growth).toBe(saved.people[0].life!.growth);
    expect(before.her.link.mates.walks).toMatchObject({ since: null });
    // Rubbish is nobody.
    const odd = await solo({ ...old, houses: [null, { nest: 'n:99999', at: 1, mates: [] }, { nest: NEST, at: 5, brought: ['x'], mates: [{ n: 77 }, { n: 1, life: {}, doing: 'explores' }, 4] }] });
    expect(odd.her.link.mates.walks!.mates).toHaveLength(12);
  });

  it('gets hungry and thirsty like anybody, and never starves', async () => {
    const { room, her } = await solo(), save = room.host.save(room.t)!, mates = save.houses![0].mates.map((m) => ({ ...m, life: { ...m.life, food: 0.2501, water: 0.5 } }));
    const later = await solo({ ...save, houses: [{ ...save.houses![0], mates }] });
    await later.room.run(9000);
    const { food, water, health } = later.her.link.mates.lifeOf(mateName(NEST, 1));
    expect(food).toBe(COLONY_NUMBERS.needs.least);
    expect(water).toBeLessThan(0.5);
    expect(health).toBe(1);
    expect(her.link.mates.lifeOf('c:n:0:3').caste).toBe('soldier');
  });
});

/** A drop of dew near the nest. */
function dew(k = 0): string {
  const cx = Math.floor(site.at.wx / DEW_APART), cz = Math.floor(site.at.wz / DEW_APART), found: string[] = [];
  for (let z = -2; z <= 2; z += 1) for (let x = -2; x <= 2; x += 1) if (dewAt(cx + x, cz + z) !== null) found.push(sourceName('dew', cx + x, cz + z));
  return found[k];
}

describe('what they do', () => {
  const seed = (i: number): string => `1.${Math.floor((site.at.wx + 60) / 16) + i}.${Math.floor(site.at.wz / 16)}.7`;
  const bring = async (room: Room, her: Phone, who: string, name: string): Promise<void> => {
    const { mates } = her.link, at = [Math.round((site.at.wx + store.at.x) * STEPS_PER_CM), 190 * STEPS_PER_CM, Math.round((site.at.wz + store.at.z) * STEPS_PER_CM), 0] as const;
    mates.grab(who, name, HOLD);
    await room.run(60);
    expect(her.link.things.get(name)?.by?.map((h) => [h.id, h.ant])).toEqual([[who, matePartsOf(who)!.kind]]);
    mates.drop(who, at);
    mates.ask(who, { ask: 'deliver', thing: name, to: NEST });
    await room.run(60);
  };

  it('counts in the store, but is no quest of hers', async () => {
    const { room, her } = await solo(), heard: string[] = [];
    her.link.happenings.on('delivered', ({ who }) => heard.push(who));
    her.link.mates.tellNow(all());
    const quests = JSON.stringify(her.link.profile);
    await bring(room, her, mateName(NEST, 1), seed(0));
    expect(her.link.things.get(seed(0))?.in).toBe(NEST);
    expect(heard).toEqual([mateName(NEST, 1)]);
    await room.run(11_000);
    expect(JSON.parse(JSON.stringify(her.link.profile)).quests).toEqual(JSON.parse(quests).quests);
    expect(JSON.stringify(her.link.profile)).not.toContain('delivered":1');
  });

  it('has an end: only so many seeds are ever away from where they grew', async () => {
    const { room, her } = await solo(), { seeds } = COLONY_NUMBERS.takes;
    for (let i = 0; i < seeds + 4; i += 1) await bring(room, her, mateName(NEST, 1 + (i % 2)), seed(i));
    const away = [...her.link.things.values()].map((t) => t.name);
    expect(away).toHaveLength(seeds);
    expect(away).not.toContain(seed(0));
    expect(away).toContain(seed(seeds + 3));
  });

  it('leaves half of every drop for others', async () => {
    const { room, her } = await solo(), who = mateName(NEST, 4), name = dew();
    // Empty herself, and her crop too, so she would take all of it.
    const save = room.host.save(room.t)!, thirsty = await solo({ ...save, houses: [{ ...save.houses![0], mates: save.houses![0].mates.map((m) => ({ ...m, life: { ...m.life, water: 0.3 } })) }] });
    for (let i = 0; i < 12; i += 1) {
      thirsty.her.link.mates.ask(who, { ask: 'drink', from: name });
      await thirsty.room.run(700);
    }
    const { link } = thirsty.her, left = link.stock.left(name, link.worldMs()) / FOODS.dew.holds;
    expect(left).toBeGreaterThan(0.49);
    expect(left).toBeLessThan(0.6);
    expect(link.mates.lifeOf(who).water).toBeGreaterThan(0.75);
    expect(her.link.mates.lifeOf(who).water).toBeGreaterThan(0.99);
  });

  it('brings home what is in their crops: honeydew into the store, water into the pool', async () => {
    const { room } = await solo(), save = room.host.save(room.t)!, crop = [{ kind: 'honeydew' as const, amount: 120 }, { kind: 'water' as const, amount: 80 }];
    const { room: now, her } = await solo({ ...save, sources: [{ name: NEST, left: 500, at: 0 }, { name: poolOf(NEST), left: 300, at: 0 }], houses: [{ ...save.houses![0], mates: save.houses![0].mates.map((m) => ({ ...m, life: { ...m.life, crop } })) }] });
    const who = mateName(NEST, 5), { mates, stock } = her.link, was = stock.left(NEST, her.link.worldMs());
    // Not from outside.
    mates.tellNow([report(5, 90, 0)]);
    mates.ask(who, { ask: 'share', what: 'honeydew', to: NEST });
    await now.run(100);
    expect(stock.left(NEST, her.link.worldMs()) - was).toBeLessThan(5);
    mates.tellNow([report(5, store.at.x, store.at.z)]);
    mates.ask(who, { ask: 'share', what: 'honeydew', to: NEST });
    await now.run(100);
    expect(stock.left(NEST, her.link.worldMs()) - was).toBeGreaterThan(115);
    mates.ask(who, { ask: 'share', what: 'water', to: NEST });
    await now.run(100);
    expect(mates.lifeOf(who).crop).toEqual([]);
    // It is in the pool now, for everybody.
    expect(stock.left(poolOf(NEST), her.link.worldMs()) - 300).toBeGreaterThan(75);
  });

  it('lays down what they had in their jaws when nobody walks them any more, and in a save', async () => {
    const { room, her } = await solo(), name = seed(2), who = mateName(NEST, 2);
    her.link.mates.tellNow(all());
    her.link.mates.grab(who, name, HOLD);
    await room.run(100);
    const kept = (room.host.save(room.t)!.things ?? []).find((t) => t.name === name)!;
    expect([kept.by, kept.at![0]]).toEqual([undefined, pose(3, 40).x]);
    her.link.mates.offer(null);
    await room.run(100);
    expect(her.link.things.get(name)).toMatchObject({ at: [pose(3, 40).x, 200 * STEPS_PER_CM, pose(3, 40).z, expect.anything()] });
    expect(her.link.things.get(name)?.by).toBeUndefined();
  });

  it('is only for the phone that walks them to say', async () => {
    const room = new Room(), one = room.phone('one-phone'), two = room.phone('two-phone');
    await room.run(800);
    one.link.mates.offer(NEST);
    await room.run(100);
    two.link.mates.offer(NEST);
    await room.run(100);
    expect([one.link.mates.walks?.nest, two.link.mates.walks]).toEqual([NEST, null]);
    two.link.mates.grab(mateName(NEST, 1), seed(1), HOLD);
    await room.run(100);
    expect(one.link.things.size + two.link.things.size).toBe(0);
  });
});

describe('in a room', () => {
  it('one phone walks them, the others see them where they are, and the next takes over when that one leaves', async () => {
    const room = new Room(), one = room.phone('one-phone', { net: { latencyMs: 40, jitterMs: 15 } }), two = room.phone('two-phone', { net: { latencyMs: 60 } });
    await room.run(1200);
    one.link.mates.offer(NEST);
    two.link.mates.offer(NEST);
    await room.run(300);
    const [first, next] = one.link.mates.walks !== null ? [one, two] : [two, one];
    expect(next.link.mates.walks).toBeNull();
    // They walk, at 3 cm/s.
    const began = room.t, along = (): number => ((room.t - began) / 1000) * 3;
    await room.run(3000, () => first.link.mates.tell([{ n: 6, doing: 'patrols', pose: { ...pose(along(), 50), speed: 3 * 64 } }, report(9, 20, 30, 'guards')]));
    const seen = next.link.matesAbout();
    expect(seen.map((a) => [a.id, a.kind, a.growth])).toEqual([[mateName(NEST, 6), 'soldier', 1], [mateName(NEST, 9), 'soldier', 1]]);
    expect(seen[0].pose.at.wx - site.at.wx).toBeGreaterThan(along() - 1.5);
    expect(seen[0].pose.at.wx - site.at.wx).toBeLessThan(along());
    expect(first.link.matesAbout()).toEqual([]);
    expect(room.host.players).toBe(2);
    // She leaves. The other one goes on with them from where they were.
    first.link.close();
    await room.run(400);
    const { walks } = next.link.mates;
    expect(walks?.nest).toBe(NEST);
    expect(walks!.since).toBeLessThan(1);
    expect(walks!.mates[5].at!.x).toBeGreaterThan(pose(7, 0).x);
    expect(next.link.matesAbout()).toEqual([]);
  });

  it('a phone that has fallen silent hands them over, and gets nothing back by itself', async () => {
    const room = new Room(), one = room.phone('one-phone'), two = room.phone('two-phone');
    await room.run(800);
    one.link.mates.offer(NEST);
    await room.run(50);
    two.link.mates.offer(NEST);
    await room.run(50);
    one.asleep = true;
    await room.run(6500);
    expect(two.link.mates.walks?.nest).toBe(NEST);
    one.asleep = false;
    await room.run(1500);
    expect(two.link.mates.walks?.nest).toBe(NEST);
    expect(one.link.mates.walks).toBeNull();
  });

  it('a connection that comes back is told anew', async () => {
    const room = new Room(), one = room.phone('one-phone');
    await room.run(800);
    one.link.mates.offer(NEST);
    await room.run(100);
    one.link.mates.tellNow(all());
    await room.run(100);
    one.breakWire();
    await room.run(4000);
    expect(one.link.status.state).toBe('online');
    expect(one.link.mates.walks!.mates[3].at!.x).toBe(all()[3].pose.x);
  });

  it('nobody can make them jump across the island', async () => {
    const room = new Room(), one = room.phone('one-phone');
    await room.run(800);
    one.link.mates.offer(NEST);
    await room.run(100);
    one.link.mates.tellNow([report(1, 40, 0)]);
    await room.run(200);
    one.link.mates.tellNow([report(1, 900, 0)]);
    await room.run(200);
    expect(room.host.save(room.t)!.houses![0].mates[0].at!.x).toBe(pose(40, 0).x);
  });

  it('a call goes to whoever walks those nearest, and what comes of it back to who called', async () => {
    const room = new Room(), one = room.phone('one-phone'), two = room.phone('two-phone'), calls: Call[] = [];
    await room.run(800);
    const at = { x: site.at.wx + 100, y: 200, z: site.at.wz };
    two.link.mates.call(at, '');
    await room.run(100);
    // Nobody walks anybody yet.
    expect(two.link.mates.callNow.state).toBe('none');
    one.link.mates.offer(NEST);
    one.link.mates.onCalled((call) => calls.push(call));
    await room.run(100);
    two.link.mates.call(at, 'i:earthworm:9.-4.1');
    await room.run(100);
    expect(calls).toEqual([{ by: two.link.me, at, about: 'i:earthworm:9.-4.1' }]);
    one.link.mates.answer(two.link.me, { state: 'coming', coming: 2, there: 0, seconds: 4 });
    await room.run(100);
    expect(two.link.mates.callNow).toEqual({ state: 'coming', coming: 2, there: 0, seconds: 4 });
    // Whoever walks nobody has nothing to say about it.
    two.link.mates.answer(one.link.me, { state: 'coming', coming: 2, there: 0, seconds: 4 });
    await room.run(100);
    expect(one.link.mates.callNow).toBe(QUIET);
  });
});

it('a host that nobody ever came to has nothing to write down of any nest', () => {
  expect(new Host(0, { alone: true }).save(0)).toBeNull();
  expect(world(0, 0)).toBeDefined();
});

describe('a dead animal and those who cut it up', () => {
  it('is one and the same for her and her nestmates: what one of them has, no other gets, and the store counts each piece once', async () => {
    const { room, her } = await solo(), { mates } = her.link, dead = 'i:earthworm:1593.-572.1', most = FOODS.meat.holds, hold = HOLD as unknown as WireHold;
    her.link.ask({ ask: 'fell', prey: dead, size: 1 });
    await room.run(100);
    const stock = (room.host as unknown as { keeper: { stock: Stock } }).keeper.stock, pieces = () => [...her.link.things.values()].filter((t) => t.piece !== undefined);
    const cut = (n: number): void => mates.ask(mateName(NEST, n), { ask: 'cut', from: dead, along: 0.1 * n, hold });
    mates.tell(all());
    for (const n of [1, 2, 3]) cut(n);
    her.link.ask({ ask: 'cut', from: dead, along: 0.9, hold });
    // With her jaws full she gets no second one, and who is nobody gets none.
    cut(1);
    mates.ask('c:n:0:40', { ask: 'cut', from: dead, along: 0.5, hold });
    await room.run(200);
    const had = pieces();
    expect(had.map((t) => t.by![0].id).sort()).toEqual([her.link.me, mateName(NEST, 1), mateName(NEST, 2), mateName(NEST, 3)].sort());
    expect(new Set(had.map((t) => t.name)).size).toBe(4);
    // What each took off it, and not what she gets out of that: a Worker gets a quarter more.
    expect(stock.left(dead, 0) + had.reduce((sum, t) => sum + t.piece!.worth / ANT_KINDS[t.by![0].ant].harvests, 0)).toBeCloseTo(most, 1);
    // A soldier's piece is bigger than a worker's.
    const of = (n: number): number => had.find((t) => t.by![0].id === mateName(NEST, n))!.piece!.worth, heavy = (n: number): number => had.find((t) => t.by![0].id === mateName(NEST, n))!.piece!.mg;
    expect(heavy(3)).toBeGreaterThan(heavy(1));
    // Home with it, and said more than once.
    stock.put({ name: NEST, left: 500, at: room.host.save(room.t)!.at! });
    const before = stock.left(NEST, 0), { name } = had.find((t) => t.by![0].id === mateName(NEST, 1))!;
    mates.tellNow([report(1, store.at.x, store.at.z, 'stores')]);
    mates.drop(mateName(NEST, 1));
    for (let i = 0; i < 3; i += 1) mates.ask(mateName(NEST, 1), { ask: 'deliver', thing: name, to: NEST });
    // Another one can't bring it once more, nor what is still in somebody's jaws.
    mates.ask(mateName(NEST, 2), { ask: 'deliver', thing: name, to: NEST });
    mates.ask(mateName(NEST, 2), { ask: 'deliver', thing: had.find((t) => t.by![0].id === mateName(NEST, 2))!.name, to: NEST });
    await room.run(200);
    expect(stock.left(NEST, 0) - before).toBeCloseTo(of(1), 0);
    expect(pieces().filter((t) => t.in === NEST).map((t) => t.name)).toEqual([name]);
  });
});
