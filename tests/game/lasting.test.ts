/** What must never change under somebody who is already playing: her home, her name for things, and everything in an older save. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Stock } from '../../src/game/forage/Stock';
import foods from '../../src/game/data/foods.json';
import { placeOf } from '../../src/game/forage/foods';
import { nameOf } from '../../src/game/ground/thingName';
import { sortOf } from '../../src/game/life/names';
import { FIRST_HOME, NESTS, siteOf } from '../../src/game/nest/catalog';
import { homeOf } from '../../src/game/nest/site';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { MOST_STORED, readThing } from '../../src/game/net/things';
import { MOST_FOUND, newProfile, readProfile } from '../../src/game/quest/profile';
import { regionAt, regionOf, REGIONS } from '../../src/game/world/regions';
import { START } from '../../src/game/world/start';
import { PROTOCOL } from '../../src/game/net/protocol';
import { BEFORE } from '../../src/game/school/contract';
import { OUTSIDE, Room } from './netRig';

const HOLD = [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1];

describe('the first home', () => {
  it('is where it always was, and shaped as it always was', () => {
    // Joshua's ants live there. These numbers are from v3.0.33.
    expect(siteOf(FIRST_HOME)).toMatchObject({ name: 'n:0', region: 'kealia', seed: 1, faces: -0.35, design: null });
    expect({ ...siteOf('n:0')!.at }).toEqual({ wx: 2_551_077, wz: -914_732 });
    expect(START).toMatchObject({ wx: 2_551_015, wz: -914_692 });
  });
  it('is where somebody belongs whose nest nobody knows', () => {
    for (const lost of [null, 'n:999999', 'b:kealia.0', '']) expect(homeOf(lost).name).toBe('n:0');
    expect(new Set(NESTS.map((n) => n.name)).size).toBe(NESTS.length);
  });
});

describe('regions', () => {
  it('are the thirty of v0, in their order, and every place is in one', () => {
    expect(REGIONS).toHaveLength(30);
    expect(REGIONS.slice(0, 4).map((r) => r.id)).toEqual(['hanalei-bay', 'polihale', 'poipu', 'kealia']);
    for (const r of REGIONS) expect(regionAt(r.at)).toBe(r);
    expect(regionAt(START).name).toBe('Keālia Strand');
    expect(regionAt(world(-2_790_000, 2_790_000)).id).toBeTypeOf('string');
    expect(regionOf('atlantis')).toBeNull();
  });
});

/** Whoever is in a save has begun already: the tutorial anthill is behind her, or there was none. */
const BEGUN = { ...newProfile(), school: BEFORE };

describe('a world from before there were quests', () => {
  it('goes on with everything as it was: where she stood, how grown, what she knew, what she had moved', async () => {
    const room = new Room({ bornAs: 0.6 }), a = room.phone('p-anna', { kind: 'flyer' });
    await room.run(2000);
    const saved = JSON.parse(JSON.stringify(room.host.save(room.t))) as RoomSave, [her] = saved.people as unknown as Record<string, unknown>[];
    // As v3.0.44 wrote it.
    delete her.profile;
    const life = her.life as Record<string, unknown>;
    delete life.lived;
    Object.assign(life, { level: 7, xp: 33, firsts: ['drink:dew'], crop: [{ kind: 'water', amount: 5 }] });
    (saved as { things: unknown }).things = [{ name: nameOf(1, 159_500, -57_190, 3), n: 9, at: [1, 2, 3, 0] }];
    a.breakWire();
    const again = JSON.parse(JSON.stringify(new Host(room.t, { alone: true, saved }).save(room.t))) as RoomSave, [now] = again.people as unknown as Record<string, unknown>[];
    expect(now.pose).toEqual(her.pose);
    expect(now.life).toEqual({ ...life, lived: 0 });
    expect(now.life).toMatchObject({ home: 'n:0' });
    expect(now.profile).toEqual(BEGUN);
    expect(again.things).toEqual(saved.things);
    expect(again.bornAt - again.at!).toBe(saved.bornAt - saved.at!);
  });
});

describe('what a player has done', () => {
  it('comes back out of a save, and nothing broken comes with it', () => {
    const one = newProfile();
    one.quests.push({ id: 'first-drink', revision: 1, nest: 'n:0', done: 1, status: 'done', counted: [] });
    Object.assign(one.tally, { drunk: 12.5, walked: 900 });
    one.regions.push('kealia');
    one.found.push('s:grass:1594.-572.2900');
    expect(readProfile(JSON.parse(JSON.stringify(one)))).toEqual(one);
    for (const no of [null, 5, [], { quests: 3, tally: 'x', regions: {}, found: null }]) expect(readProfile(no)).toEqual(BEGUN);
    expect(readProfile({ quests: [{ id: 'A B', nest: 'n:0', status: 'open' }, { id: 'ok', nest: 'x', status: 'open' }], tally: { drunk: -4, eaten: NaN, walked: Infinity, x: 1 }, regions: ['atlantis', 'poipu', 'poipu'] }))
      .toEqual({ ...BEGUN, regions: ['poipu'] });
    expect(readProfile({ found: Array.from({ length: MOST_FOUND + 50 }, (_, i) => `f${i}`) }).found).toHaveLength(MOST_FOUND);
  });
});

describe('bringing food home', () => {
  const store = placeOf('n:0', 1)!, spot = (x = store.wx, z = store.wz): number[] => [Math.round(x * 512), 0, Math.round(z * 512), 0];
  /** One phone's world, spoken to directly. */
  function one(ant = 'worker'): { say: (m: unknown) => void; heard: Record<string, unknown>[]; host: Host } {
    const host = new Host(0, { alone: true }), heard: Record<string, unknown>[] = [], link = host.connect({ send: (m) => { if (!(m instanceof Uint8Array)) heard.push(m as unknown as Record<string, unknown>); }, close: () => {} }, 0);
    let t = 0;
    const say = (m: unknown): void => host.receive(link, m, (t += 100));
    say({ kind: 'hello', protocol: PROTOCOL, player: 'p-anna', name: 'Anna', ant, settings: OUTSIDE, again: false });
    return { say, heard, host };
  }
  const delivered = (heard: Record<string, unknown>[]): unknown[] => heard.filter((m) => m.kind === 'happened' && (m.happened as { what: string }).what === 'delivered');

  it('counts once for each seed, laid down in the store and nowhere else, and never again when it is moved', () => {
    const { say, heard, host } = one(), seed = nameOf(1, 159_442, -57_171, 3);
    say({ kind: 'grab', name: seed, hold: HOLD });
    say({ kind: 'drop', at: spot(store.wx + 60) });
    say({ kind: 'ask', ask: { ask: 'deliver', thing: seed, to: 'n:0' } });
    expect(delivered(heard)).toHaveLength(0);
    say({ kind: 'grab', name: seed, hold: HOLD });
    // Still in her jaws.
    say({ kind: 'ask', ask: { ask: 'deliver', thing: seed, to: 'n:0' } });
    say({ kind: 'drop', at: spot() });
    for (let i = 0; i < 3; i += 1) say({ kind: 'ask', ask: { ask: 'deliver', thing: seed, to: 'n:0' } });
    expect(delivered(heard)).toHaveLength(1);
    say({ kind: 'grab', name: seed, hold: HOLD });
    expect(heard.at(-1)).toMatchObject({ kind: 'thing', thing: { name: seed, in: 'n:0' } });
    expect((heard.at(-1)!.thing as { by?: unknown }).by).toBeDefined();
    const had = host.save(1000)!.sources;
    for (const at of [spot(store.wx + 1), spot(store.wx + 60)]) {
      say({ kind: 'drop', at });
      say({ kind: 'ask', ask: { ask: 'deliver', thing: seed, to: 'n:0' } });
      say({ kind: 'grab', name: seed, hold: HOLD });
    }
    say({ kind: 'drop', at: spot() });
    say({ kind: 'ask', ask: { ask: 'deliver', thing: seed, to: 'n:0' } });
    expect(delivered(heard)).toHaveLength(1);
    expect(host.save(1000)!.sources).toEqual(had);
    const { things } = JSON.parse(JSON.stringify(host.save(1000))) as RoomSave;
    expect(things!.map(readThing)).toEqual([expect.objectContaining({ name: seed, in: 'n:0' })]);
  });
  it('is worth a quarter more in the store when a Worker brings it', () => {
    const more = (ant: string): number => {
      const { say, host } = one(ant), { stock } = (host as unknown as { keeper: { stock: Stock } }).keeper, seed = nameOf(1, 159_442, -57_171, 3);
      stock.put({ name: 'n:0', left: 500, at: 0 });
      say({ kind: 'grab', name: seed, hold: HOLD });
      say({ kind: 'drop', at: spot() });
      say({ kind: 'ask', ask: { ask: 'deliver', thing: seed, to: 'n:0' } });
      return stock.left('n:0', 0) - 500;
    };
    // A little has grown back meanwhile, for both of them the same.
    expect(more('worker') - more('soldier')).toBeCloseTo(foods.delivered / 4, 1);
    expect(more('soldier')).toBeCloseTo(foods.delivered, 0);
  });

  it('is no way to pass off a pebble as food, nor to fill the memory of the world', () => {
    const { say, heard, host } = one(), pebble = nameOf(2, 37_500, -13_450, 3);
    const bring = (name: string): void => {
      say({ kind: 'grab', name, hold: HOLD });
      say({ kind: 'drop', at: spot() });
      say({ kind: 'ask', ask: { ask: 'deliver', thing: name, to: 'n:0' } });
    };
    bring(pebble);
    expect(delivered(heard)).toHaveLength(0);
    for (let i = 0; i < MOST_STORED + 9; i += 1) bring(nameOf(1, 159_442, -57_171 - i, 3));
    expect(delivered(heard)).toHaveLength(MOST_STORED + 9);
    expect(host.save(9e5)!.things!.filter((t) => t.in === 'n:0')).toHaveLength(MOST_STORED);
  });
});

it('names of beacons are names, and of nothing else', () => {
  expect(sortOf('b:kealia.0')).toBe('beacon');
  for (const no of ['b:kealia', 'b:Kealia.0', 'b:kealia.10', 'b:.0']) expect(sortOf(no)).toBeNull();
});
