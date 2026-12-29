/** Everybody's life at the host: who hatches, who starves, who has what was eaten, and what it all looks like to the others. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { AntPose } from '../../src/game/ants/body';
import { dewAt, DEW_APART } from '../../src/game/forage/dew';
import { BITE, FOODS } from '../../src/game/forage/foods';
import { MOST_SOURCES } from '../../src/game/forage/Stock';
import { nameOf, spanOf } from '../../src/game/ground/thingName';
import { inCrop } from '../../src/game/life/crop';
import { STAGES } from '../../src/game/life/growth';
import type { Happened } from '../../src/game/life/happenings';
import { newLife, type Life } from '../../src/game/life/life';
import { sourceName } from '../../src/game/life/names';
import { SLEEP_SECONDS } from '../../src/game/life/needs';
import { birthSpot, HOME, wakeSpot } from '../../src/game/nest/site';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { openLocalWorld, type Identity, type WorldLink } from '../../src/game/net/link';
import { PROTOCOL } from '../../src/game/net/protocol';
import { readSpotOut } from '../../src/game/net/things';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { Room, type Phone, OUTSIDE } from './netRig';

const HOLD = [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1];
/** A drop of dew near the nest, by its name, and the empty place of another. */
const drops: string[] = [], bare: string[] = [];
for (let gx = Math.floor((HOME.wx - 80) / DEW_APART); gx <= (HOME.wx + 80) / DEW_APART; gx += 1) {
  for (let gz = Math.floor((HOME.wz - 80) / DEW_APART); gz <= (HOME.wz + 80) / DEW_APART; gz += 1) {
    const d = dewAt(gx, gz), s = birthSpot(0, 1);
    if (d === null) bare.push(sourceName('dew', gx, gz));
    else if (Math.hypot(d.at.wx - s.wx, d.at.wz - s.wz) < 58) drops.push(sourceName('dew', gx, gz));
  }
}
const [DEW] = drops;

/** What a grown Worker's stomach holds, and how much of it is one mouthful. */
const GROWN = 500, MOUTHFUL = BITE * GROWN;

/** The host's own record of a player. */
const lifeOf = (room: Room, player: string): Life => (room.host as unknown as { members: Map<string, { life: Life }> }).members.get(player)!.life;
const hear = (p: Phone): Happened[] => {
  const all: Happened[] = [];
  for (const what of ['hatched', 'died', 'woke', 'ate', 'drank', 'grew', 'levelled'] as const) p.link.happenings.on(what, (h) => all.push(h));
  return all;
};
async function two(bornAs = 0, kind: 'worker' | 'flyer' = 'worker'): Promise<[Room, Phone, Phone]> {
  const room = new Room({ bornAs }), a = room.phone('p-anna', { kind }), b = room.phone('p-ben', { kind });
  await room.run(1500);
  return [room, a, b];
}

it('there is dew close to the nest', () => {
  expect(drops.length).toBeGreaterThan(0);
});

describe('coming into the world', () => {
  it('everybody new hatches, small and well', async () => {
    const [room, a, b] = await two();
    for (const p of [a, b]) {
      expect(p.link.life).toMatchObject({ growth: expect.closeTo(0, 2), level: 1, health: 1 });
      expect(p.link.life.home).toBe('n:0');
      // Whose she is, by the id that opens her seat, is told to nobody.
      expect(p.link.life.owner).toBeNull();
    }
    expect(lifeOf(room, 'p-anna').owner).toBe('p-anna');
  });

  it('somebody from before there were lives is grown, level 1 and full: Joshua’s Flyer must not wake up tiny', async () => {
    for (const alone of [true, false]) {
      const [room] = await two(1, 'flyer');
      const saved = JSON.parse(JSON.stringify(room.host.save(room.t))) as RoomSave & { sources?: unknown };
      delete saved.sources;
      for (const p of saved.people) delete (p as { life?: unknown }).life;
      const host = new Host(room.t + 1000, { alone, saved });
      const heard: unknown[] = [], link = host.connect({ send: (m) => heard.push(m), close: () => {} }, room.t + 1000);
      host.receive(link, { kind: 'hello', protocol: PROTOCOL, player: 'p-anna', name: 'Anna', ant: 'flyer', settings: {}, again: false }, room.t + 1000);
      expect((heard[0] as { life: Life }).life).toMatchObject({ caste: 'flyer', growth: 1, level: 1, xp: 0, health: 1, food: 1, water: 1, crop: [] });
    }
  });

  it('each gets her own life back when her connection returns, and when the server starts anew', async () => {
    const [room, a, b] = await two();
    Object.assign(lifeOf(room, 'p-anna'), { food: 0.6, growth: 0.3, level: 3, xp: 12 });
    Object.assign(lifeOf(room, 'p-ben'), { food: 0.9, growth: 0.8 });
    a.breakWire();
    await room.run(4000);
    expect(a.link.life).toMatchObject({ food: expect.closeTo(0.6, 1), growth: expect.closeTo(0.3, 2), level: 3, xp: 12 });
    room.restart(room.host.save(room.t));
    await room.run(8000);
    expect(a.link.status.state).toBe('online');
    expect(a.link.life).toMatchObject({ food: expect.closeTo(0.6, 1), growth: expect.closeTo(0.3, 2), level: 3, xp: 12 });
    expect(b.link.life).toMatchObject({ food: expect.closeTo(0.9, 1), growth: expect.closeTo(0.8, 2), level: 1 });
  });
});

describe('time goes by for her', () => {
  it('while she is there, and her own phone is told', async () => {
    const [room, a] = await two();
    await room.run(60_000);
    const { food, water, growth } = a.link.life;
    expect(1 - food).toBeCloseTo(1 / 25, 2);
    expect(1 - water).toBeCloseTo(1 / 25, 2);
    expect(growth).toBeCloseTo(1 / 75, 3);
  });

  it('but not in a menu, not while her connection is gone, and not on the loading screen', async () => {
    const [room, a, b] = await two();
    a.link.rest(true);
    b.cutOff = true;
    await room.run(3000);
    const hers = { ...lifeOf(room, 'p-anna') };
    await room.run(25_000);
    const his = { ...lifeOf(room, 'p-ben') };
    await room.run(60_000);
    expect(lifeOf(room, 'p-anna')).toMatchObject({ food: hers.food, water: hers.water, growth: hers.growth });
    expect(lifeOf(room, 'p-ben')).toMatchObject({ food: his.food, water: his.water, growth: his.growth });
    a.link.rest(false);
    // Somebody still loading says nothing of where she is.
    const c = room.phone('p-cara');
    c.frame = () => c.link.beat();
    await room.run(30_000);
    expect(lifeOf(room, 'p-anna').food).toBeLessThan(hers.food - 0.01);
    expect(lifeOf(room, 'p-cara')).toMatchObject({ food: 1, water: 1, growth: 0 });
  });

  it('a host that was held up doesn’t make up for it at her expense', async () => {
    const [room, a] = await two();
    const was = lifeOf(room, 'p-anna').food;
    room.t += 600_000;
    room.host.step(room.t);
    expect(was - lifeOf(room, 'p-anna').food).toBeLessThan(0.001);
    expect(a.link.life.food).toBeGreaterThan(0.99);
  });
});

describe('what the others see', () => {
  it('is each of them in her right size, whatever her phone says, and also while she stands still', async () => {
    const [room, a, b] = await two();
    lifeOf(room, 'p-anna').growth = 0.5;
    a.link.update({ ...(b.sees(a) as AntPose) }, 1);
    await room.run(1000);
    const seen = (): number => b.link.others().find((o) => o.name === 'p-anna')!.growth;
    expect(seen()).toBeCloseTo(0.5, 2);
    expect(a.link.others().find((o) => o.name === 'p-ben')!.growth).toBeCloseTo(0, 2);
    lifeOf(room, 'p-anna').growth = 0.75;
    await room.run(1000);
    expect(seen()).toBeCloseTo(0.75, 2);
  });

  it('is never a young Flyer hanging in the air, and a grown one may', async () => {
    const refusals = async (growth: number): Promise<number> => {
      const [room, a] = await two(growth, 'flyer');
      a.frame = (dt) => {
        const body = a.body!;
        body.height += 5 * dt;
        a.link.update({ at: body.at, height: body.height, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'air', speed: 5 }, 1);
      };
      await room.run(4000);
      return a.corrections;
    };
    expect(await refusals(0.5)).toBeGreaterThan(0);
    expect(await refusals(0.75)).toBe(0);
  });
});

describe('eating and drinking', () => {
  const thirsty = async (): Promise<[Room, Phone, Phone]> => {
    const all = await two(1);
    for (const p of ['p-anna', 'p-ben']) Object.assign(lifeOf(all[0], p), { food: 0.1, water: 0.1 });
    return all;
  };

  it('fills her own bar first and her crop after it, and everybody hears of it', async () => {
    const [room, a, b] = await thirsty(), heard = hear(b);
    for (let i = 0; i < 12; i += 1) {
      a.link.ask({ ask: 'drink', from: DEW });
      await room.run(700);
    }
    // There was that much in it and no more, but for what has come back since.
    const { holds } = FOODS.dew, got = (a.link.life.water - 0.1) * GROWN + inCrop(a.link.life, 'water');
    expect(a.link.life.water).toBeGreaterThan(0.95);
    expect(got).toBeGreaterThan(holds - 20);
    expect(got).toBeLessThan(holds + 25);
    const drank = heard.filter((h) => h.what === 'drank');
    expect(drank[0]).toEqual({ what: 'drank', who: a.link.me, from: DEW, amount: expect.closeTo(MOUTHFUL) });
    expect(drank.reduce((sum, h) => sum + (h as { amount: number }).amount, 0)).toBeLessThan(holds * 1.05);
    expect(b.link.stock.left(DEW, b.link.worldMs())).toBeCloseTo(a.link.stock.left(DEW, a.link.worldMs()), 0);
    expect(a.link.life.food).toBeLessThan(0.11);
  });

  it('two can never have the same mouthful, however close together they ask', async () => {
    const [room, a, b] = await thirsty();
    // One mouthful and a half is left.
    const { stock } = (room.host as unknown as { keeper: { stock: { put: (s: unknown) => void } } }).keeper;
    stock.put({ name: DEW, left: MOUTHFUL * 1.5, at: room.host.worldMs(room.t) });
    const before = lifeOf(room, 'p-anna').water + lifeOf(room, 'p-ben').water;
    for (let i = 0; i < 3; i += 1) {
      a.link.ask({ ask: 'drink', from: DEW });
      b.link.ask({ ask: 'drink', from: DEW });
      await room.run(700);
    }
    const got = lifeOf(room, 'p-anna').water + lifeOf(room, 'p-ben').water - before;
    expect(got * GROWN).toBeLessThan(MOUTHFUL * 1.5 + 10);
    expect(got * GROWN).toBeGreaterThan(MOUTHFUL * 1.4);
    for (const p of [a, b]) expect(p.link.stock.has(DEW, p.link.worldMs())).toBe(false);
  });

  it('comes back in time, and whoever comes in later knows what is empty', async () => {
    const [room, a] = await thirsty(), { stock } = (room.host as unknown as { keeper: { stock: { put: (s: unknown) => void; left: (n: string, t: number) => number } } }).keeper;
    stock.put({ name: DEW, left: 0, at: room.host.worldMs(room.t) });
    const c = room.phone('p-cara');
    await room.run(500);
    expect(c.link.stock.has(DEW, c.link.worldMs())).toBe(false);
    const { holds, refillMinutes } = FOODS.dew, later = room.host.worldMs(room.t) + (refillMinutes * 60_000) / 2;
    expect(stock.left(DEW, later) / holds).toBeCloseTo(0.5, 2);
    expect(stock.left(DEW, later * 9)).toBe(holds);
    expect(a.link.stock.left(DEW, 1e12)).toBe(holds);
  });

  it('is refused for what is too far, for what isn’t there, for the wrong bar, and when asked for too fast', async () => {
    const [room, a] = await thirsty(), was = { ...lifeOf(room, 'p-anna') };
    const asks = [
      { ask: 'eat', from: DEW }, { ask: 'drink', from: 'n:0' }, { ask: 'drink', from: bare[0] }, { ask: 'eat', from: 's:rock:1.1.1' }, { ask: 'eat', from: 's:flower:1.1.99999' },
      { ask: 'eat', from: 's:flower:0.0.5' }, { ask: 'drink', from: sourceName('dew', 42_000, -15_000) }, { ask: 'eat', from: 'a2' }, { ask: 'eat', from: 'n:7' }, { ask: 'drink' }, { ask: 'fly', from: DEW }, null, 7,
    ];
    for (const ask of asks) {
      a.link.ask(ask as never);
      await room.run(700);
    }
    const now = lifeOf(room, 'p-anna');
    expect([now.food, now.water]).toEqual([expect.closeTo(was.food, 1), expect.closeTo(was.water, 1)]);
    expect(now.firsts).toEqual([]);
    for (let i = 0; i < 20; i += 1) a.link.ask({ ask: 'drink', from: DEW });
    await room.run(100);
    expect(lifeOf(room, 'p-anna').water).toBeLessThan(now.water + BITE + 0.001);
  });

  it('works out of her own crop anywhere, but out of nobody else’s, and never for more than is in it', async () => {
    const [room, a, b] = await thirsty();
    const hers = lifeOf(room, 'p-anna');
    hers.crop.push({ kind: 'honeydew', amount: 150 });
    b.link.ask({ ask: 'eat', from: a.link.me });
    a.link.ask({ ask: 'drink', from: a.link.me });
    await room.run(700);
    expect([inCrop(hers), lifeOf(room, 'p-ben').food]).toEqual([150, expect.closeTo(0.1, 1)]);
    for (let i = 0; i < 4; i += 1) {
      a.link.ask({ ask: 'eat', from: a.link.me });
      await room.run(700);
    }
    expect(hers.crop).toEqual([]);
    expect(a.link.life.crop).toEqual([]);
    expect(a.link.life.food).toBeCloseTo(0.4, 1);
    // That was nothing new to her.
    expect(hers.firsts).toEqual([]);
  });

  it('teaches her something the first time, and only then', async () => {
    const [room, a] = await thirsty();
    for (const from of [DEW, DEW, drops[1] ?? DEW]) {
      a.link.ask({ ask: 'drink', from });
      await room.run(700);
    }
    // 35 for a new taste and 40 for the first quest.
    expect(a.link.life).toMatchObject({ level: 1, xp: 75, firsts: ['drink:dew'] });
    a.link.ask({ ask: 'eat', from: 'n:0' });
    await room.run(700);
    // What the store has is no find for Wild Sweetness. But she began without the tutorial anthill, and it is her first meal at home: 35 for the taste and 20 for Help Yourself (v3.0.92).
    expect(a.link.life).toMatchObject({ level: 2, xp: 30 });
    expect(a.link.life.firsts).toEqual(['drink:dew', 'eat:honeydew']);
  });

  it('is written down with the world, and what is remembered has an end', async () => {
    const [room, a] = await thirsty();
    a.link.ask({ ask: 'drink', from: DEW });
    await room.run(300);
    const saved = JSON.parse(JSON.stringify(room.host.save(room.t))) as RoomSave;
    expect(saved.sources).toEqual([{ name: DEW, left: expect.closeTo(FOODS.dew.holds - MOUTHFUL), at: expect.any(Number) }]);
    const host = new Host(room.t, { saved }), { stock } = (host as unknown as { keeper: { stock: { left: (n: string, t: number) => number; take: (n: string, a: number, t: number) => unknown; list: (t: number) => unknown[] } } }).keeper;
    expect(stock.left(DEW, host.worldMs(room.t))).toBeCloseTo(FOODS.dew.holds - MOUTHFUL, 0);
    for (let i = 0; i < MOST_SOURCES + 50; i += 1) stock.take(sourceName('flower', i, 0), 0.1, 0);
    expect(stock.list(0).length).toBeLessThanOrEqual(MOST_SOURCES);
  });
});

describe('growing', () => {
  it('is told to everybody when she comes to a new stage, and teaches her something', async () => {
    const [room, a, b] = await two(), heard = hear(b);
    lifeOf(room, 'p-anna').growth = 0.2499;
    await room.run(3000);
    expect(heard).toContainEqual({ what: 'grew', who: a.link.me, stage: 'juvenile' });
    expect(a.link.life).toMatchObject({ xp: 60, firsts: ['stage:juvenile'] });
  });
});

describe('dying', () => {
  it('at every stage: what she carried falls where she fell, and she wakes at home with all she had grown', async () => {
    for (const { from } of STAGES) {
      const [room, a, b] = await two(from), heard = hear(b);
      a.drive.push = 1;
      await room.run(3000);
      a.drive.push = 0;
      await room.run(500);
      const { at } = a.body!, span = spanOf(1), thing = nameOf(1, Math.floor(at.wx / span), Math.floor(at.wz / span), 5);
      a.link.grab(thing, HOLD);
      await room.run(300);
      expect(b.link.things.get(thing)?.by?.[0]).toMatchObject({ id: a.link.me, ...(from < 1 ? { grown: expect.closeTo(from, 2) } : {}) });
      const fell = { ...a.body!.at };
      Object.assign(lifeOf(room, 'p-anna'), { level: 2, xp: 80, health: 0.0001, food: 0, crop: [{ kind: 'water', amount: 0.1 }] });
      await room.run(500);
      expect(a.link.life).toMatchObject({ health: 0, level: 2, xp: expect.closeTo(72), crop: [] });
      // It falls out of her jaws as anything does that is let go of (`carry/fall.ts`): the host says from where, which is a little before her, and that it falls; where it comes to rest her phone says, which knows the ground.
      const state = b.link.things.get(thing)!, lies = readSpotOut(state.at!);
      expect(Math.hypot(lies.at.x - fell.wx, lies.at.z - fell.wz)).toBeLessThan(2.5);
      expect(Math.abs(lies.at.y - a.body!.height)).toBeLessThan(1.5);
      expect(state.goes).toEqual([0, 0, 0]);
      // And everybody has the same of it.
      expect(a.link.things.get(thing)).toEqual(state);
      // Whatever a dead ant asks for or says of herself goes nowhere.
      a.link.ask({ ask: 'drink', from: DEW });
      a.link.grab(thing, HOLD);
      await room.run(1000);
      expect(b.link.things.get(thing)?.by).toBeUndefined();
      await room.run(SLEEP_SECONDS * 1000 + 500);
      expect(a.link.life).toMatchObject({ level: 2, health: 1, food: expect.closeTo(0.5, 2), water: expect.closeTo(0.5, 2), growth: expect.closeTo(from, 2) });
      const near = Math.min(...[0, 1, 2].map((i) => Math.hypot(a.body!.at.wx - wakeSpot(i, 1).wx, a.body!.at.wz - wakeSpot(i, 1).wz)));
      expect(near, 'in the nursery').toBeLessThan(0.1);
      expect(heard.filter((h) => h.who === a.link.me && (h.what === 'died' || h.what === 'woke')).map((h) => [h.what, (h as { at: string }).at])).toEqual([['died', 'BJ22-b5'], ['woke', 'n:0']]);
      // And she walks on from there as if nothing had been.
      a.drive.push = 1;
      await room.run(2000);
      expect(a.corrections).toBe(0);
      expect(Math.hypot(b.sees(a)!.at.wx - a.body!.at.wx, b.sees(a)!.at.wz - a.body!.at.wz)).toBeLessThan(3);
    }
  });

  it('with her connection gone before or after, she wakes once she is back, and at home', async () => {
    // Cut off before it happens, right after, and just before she would have woken.
    for (const after of [0, 200, SLEEP_SECONDS * 1000 - 300]) {
      const [room, a] = await two(1);
      a.drive.push = 1;
      await room.run(4000);
      a.drive.push = 0;
      let woke = 0;
      a.link.onWake(() => { woke += 1; });
      Object.assign(lifeOf(room, 'p-anna'), { health: 0 });
      await room.run(after);
      a.cutOff = true;
      await room.run(30_000);
      a.cutOff = false;
      await room.run(20_000);
      expect(a.link.status.state).toBe('online');
      expect([woke, a.link.life.health]).toEqual([1, 1]);
      expect(Math.hypot(a.body!.at.wx - wakeSpot(0, 1).wx, a.body!.at.wz - wakeSpot(0, 1).wz)).toBeLessThan(5);
      a.drive.push = 1;
      await room.run(2000);
      expect(a.corrections).toBe(0);
    }
  });
});

describe('a world of her own', () => {
  const me: Identity = { playerId: 'p-anna', name: 'Anna', kind: 'flyer' };
  let clock = 0, day = 0;
  beforeEach(() => {
    clock = 1000;
    day = 1_800_000_000_000;
    vi.stubGlobal('performance', { now: () => clock });
    vi.spyOn(Date, 'now').mockImplementation(() => day + clock);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const spot = birthSpot(0, 1), pose: AntPose = { at: world(spot.wx, spot.wz), height: 200, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: 0 };
  const play = async (link: WorldLink, seconds: number): Promise<void> => {
    for (let i = 0; i < seconds * 20; i += 1) {
      clock += 50;
      link.update(link.life.health > 0 ? pose : null, link.life.growth);
      for (let k = 0; k < 12; k += 1) await Promise.resolve();
    }
  };
  let kept: RoomSave | null = null;
  const open = async (): Promise<WorldLink> => {
    const link = openLocalWorld({ identity: me, settings: OUTSIDE, saved: kept, keep: (w) => { kept = JSON.parse(JSON.stringify(w)) as RoomSave; } });
    await link.ready;
    return link;
  };

  it('begins with a hatchling, and goes on from where she was after any time at all', async () => {
    kept = null;
    const first = await open();
    expect(first.life).toEqual({ ...newLife('a1', 'flyer', null, 'n:0') });
    first.tryOut({ food: 0.5, water: 0.3 });
    await play(first, 30);
    first.ask({ ask: 'drink', from: DEW });
    await play(first, 3);
    const was = first.life;
    expect(was.water).toBeGreaterThan(0.4);
    first.close();
    day += 50 * 3_600_000 + clock;
    clock = 500;
    const again = await open();
    // Fifty hours on, and she is no hungrier.
    expect(again.life.food).toBeCloseTo(was.food, 2);
    expect(again.life).toMatchObject({ growth: expect.closeTo(was.growth, 3), level: 1, xp: 75, firsts: ['drink:dew'] });
    expect(again.stock.left(DEW, again.worldMs()) / (FOODS.dew.holds - BITE * 50)).toBeCloseTo(1, 1);
    again.close();
  });

  it('can be tried out: any stage, full or empty, dead, and growing faster until the next start', async () => {
    kept = null;
    const link = await open();
    const grew: string[] = [], off = link.happenings.on('grew', ({ stage }) => grew.push(stage));
    link.tryOut({ growth: 0.5, food: 1, water: 1, growing: 20 });
    await play(link, 30);
    expect(link.life.growth).toBeCloseTo(0.5 + (20 * 30) / (75 * 60), 2);
    // Nothing is learned by it, but what the stage brings she hears of.
    expect(link.life).toMatchObject({ xp: 0, level: 1 });
    expect(grew).toEqual(['adolescent']);
    off();
    // Levels, to have points to spend: as many as there are, and she hears of each press once.
    const levels: number[] = [], done = link.happenings.on('levelled', ({ level }) => levels.push(level));
    for (const n of [10, 1, 1e9]) link.tryOut({ levels: n });
    for (const no of [0, -3, 1.5]) link.tryOut({ levels: no });
    await play(link, 0.5);
    expect([levels, link.life.level, link.life.xp]).toEqual([[11, 12, 150], 150, 0]);
    done();
    link.tryOut({ die: true });
    await play(link, 1);
    expect(link.life.health).toBe(0);
    let woke = 0;
    link.onWake(() => { woke += 1; });
    await play(link, SLEEP_SECONDS + 1);
    expect([woke, link.life.health]).toEqual([1, 1]);
    link.close();
    const again = await open(), { growth } = again.life;
    await play(again, 30);
    expect(again.life.growth - growth).toBeLessThan(0.02);
    again.close();
  });

  it('begins again as a hatchling before the queen with one press, out of a save from before there were lives', async () => {
    kept = null;
    const first = await open();
    first.close();
    // As Joshua's is: nothing in it of anybody's life, and she stands somewhere outside.
    const old = JSON.parse(JSON.stringify(kept)) as { people: Record<string, unknown>[] };
    for (const p of old.people) delete p.life;
    kept = old as unknown as RoomSave;
    const link = await open(), beds: { wx: number; wz: number }[] = [], heard: string[] = [];
    expect(link.life).toMatchObject({ growth: 1, level: 1, food: 1, water: 1 });
    link.onWake((at) => {
      beds.push(at);
      // By the time she is put there it is known how small she is.
      expect(link.life.growth).toBe(0);
    });
    link.happenings.on('hatched', ({ who }) => heard.push(who));
    link.tryOut({ hatch: true });
    await play(link, 1);
    const before = birthSpot(0, DEFAULT_SETTINGS.nestDesign);
    expect(beds).toHaveLength(1);
    expect(Math.hypot(beds[0].wx - before.wx, beds[0].wz - before.wz)).toBeLessThan(3);
    expect(heard).toEqual([link.me]);
    expect(link.life).toMatchObject({ growth: expect.closeTo(0, 2), health: 1, food: expect.closeTo(1, 2), level: 1, xp: 0, firsts: [], crop: [] });
    link.close();
    // And she stays one.
    const again = await open();
    expect(again.life.growth).toBeLessThan(0.01);
    again.close();
  });

  it('closed while she lay dead, she is at home and well the next time', async () => {
    kept = null;
    const link = await open();
    link.tryOut({ die: true });
    await play(link, 1);
    link.close();
    const again = await open();
    expect(again.life).toMatchObject({ health: 1, food: 0.5, water: 0.5 });
    expect(again.stood).toBeNull();
    again.close();
  });

  it('has helpers who are grown and never hungry, and trying things out is for her world alone', async () => {
    kept = null;
    const link = await open(), friend = link.guest?.({ playerId: 'helper-1', name: 'Helper', kind: 'flyer' }) as WorldLink;
    await friend.ready;
    for (let i = 0; i < 400; i += 1) {
      friend.update(pose, 1);
      await play(link, 0.05);
    }
    expect(friend.life).toMatchObject({ growth: 1, food: 1, water: 1 });
    link.close();
    const [room, a] = await two();
    a.link.tryOut({ growth: 1, die: true });
    await room.run(500);
    expect(a.link.life).toMatchObject({ health: 1, growth: expect.closeTo(0, 2) });
  });
});
