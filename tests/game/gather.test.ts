/** What one ant finds the others know, and what lies dead is brought home to the last piece, by those of the nest and by those who go with a player (Joshua, 2026-12-28). */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { chooses, COLONY_NUMBERS, type AtHome, type Day } from '../../src/game/colony/mind';
import { patchOf, Scents } from '../../src/game/colony/scent';
import { FOODS, foodOf, placeOf, poolOf } from '../../src/game/forage/foods';
import type { Bite, Harvest } from '../../src/game/harvest/contract';
import type { HostedLink } from '../../src/game/net/HostedLink';
import { STEPS_PER_CM } from '../../src/game/net/pose';
import { looseAround } from '../../src/game/aim/around';
import { isRotting } from '../../src/game/bag/bag';
import { spanOf } from '../../src/game/ground/thingName';
import { BITS, CRUMBS } from '../../src/game/ground/things';
import type { Knocks } from '../../src/game/knock/Knocks';
import { OF_LITTER } from '../../src/game/knock/numbers';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { pieceLoad } from '../../src/game/harvest/piece';
import { v3 } from '../../src/game/vec';
import { heightAt, Life, lying, offHome } from './colonyRig';
import { QUIET, Some, type Player } from './guardRig';

const spot = (x: number, z = 0): { at: ReturnType<typeof world>; height: number } => ({ at: world(x, z), height: 0 });
const { scent } = COLONY_NUMBERS;

describe('a mark of scent', () => {
  it('fades, is laid anew by whoever has been there, and is gone when somebody says so', () => {
    const s = new Scents();
    s.lay('seed', 'a', spot(10), 0);
    expect(s.smells('seed', 0)).toBe(1);
    expect(s.smells('seed', scent.fades)).toBeCloseTo(0.5);
    expect(s.smells('meat', 0)).toBe(0);
    s.lay('seed', 'a', spot(10), scent.fades);
    expect(s.smells('seed', scent.fades)).toBe(1);
    expect(s.of('seed', spot(0), scent.fades)[0].trips).toBe(2);
    expect(s.smells('seed', scent.fades * 8)).toBe(0);
    expect(s.of('seed', spot(0), scent.fades * 8)).toEqual([]);
    s.lay('dew', 'b', spot(5), 0);
    s.wipe('b');
    expect(s.smells('dew', 0)).toBe(0);
  });

  it('leads to the near before the far and to the fresh before the old, and no more are kept than may be', () => {
    const s = new Scents();
    s.lay('seed', 'far', spot(400), 0);
    s.lay('seed', 'near', spot(20), 0);
    expect(s.of('seed', spot(0), 0).map((m) => m.name)).toEqual(['near', 'far']);
    s.lay('seed', 'far', spot(400), scent.fades * 3);
    expect(s.of('seed', spot(0), scent.fades * 3)[0].name).toBe('far');
    for (let i = 0; i < 60; i += 1) s.lay('dew', `d${i}`, spot(i), 1000 + i);
    expect(s.of('dew', spot(0), 1060).length + s.of('seed', spot(0), 1060).length).toBeLessThanOrEqual(scent.most);
    expect(patchOf(spot(100))).toBe(patchOf(spot(103)));
    expect(patchOf(spot(100))).not.toBe(patchOf(spot(160)));
  });

  it('draws workers and leaves soldiers at their posts, hunger comes first, and a nap can wait while meat lies about', () => {
    const day = (wish: Day['wish']): Day => ({ wish, from: 0, until: 100, piece: 1 }), well = { food: 1, water: 1 };
    const home = (smells: number, more: Partial<AtHome> = {}): AtHome => ({ at: () => 0, has: () => true, company: true, smells: (w) => (w === 'meat' ? smells : 0), ...more });
    const share = (kind: 'worker' | 'soldier', smells: number): number => Array.from({ length: 200 }, (_, i) => chooses(kind, day('explores'), well, home(smells), (i + 0.5) / 200)).filter((w) => w === 'meat').length / 200;
    expect(share('worker', 1)).toBeGreaterThan(0.6);
    expect(share('worker', 1)).toBeGreaterThan(2 * share('worker', 0));
    expect(share('soldier', 1)).toBe(share('soldier', 0));
    expect(chooses('worker', day('explores'), { food: 1, water: 0.2 }, home(1), 0.5)).toBe('dew');
    expect(chooses('worker', day('rests'), well, home(0), 0.5)).toBe('rests');
    expect(Array.from({ length: 20 }, (_, i) => chooses('worker', day('rests'), well, home(1), i / 20))).not.toContain('rests');
    // Where there was more she goes again, as long as it smells of it and there is room.
    expect(chooses('worker', day('explores'), well, home(1), 0.99, 'meat')).toBe('meat');
    expect(chooses('worker', day('explores'), well, home(1, { at: (w) => (w === 'meat' ? 7 : 0) }), 0.99, 'meat')).not.toBe('meat');
  });
});

const DEAD = 'i:earthworm:1594.-572.80', HOLD = [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1] as const;

/** A worm lies there, and the host says how much of it is left. */
function worm(link: HostedLink, dx: number, dz: number): Harvest & { readonly left: number } {
  const bites = Array.from({ length: 8 }, (_, i): Bite => {
    const at = offHome(dx + i * 1.4, dz);
    return { at: v3(at.wx, heightAt(at) + 0.3, at.wz), out: v3(0, 1, 0), along: (i + 0.5) / 8 };
  });
  link.ask({ ask: 'fell', prey: DEAD });
  const left = (): number => link.stock.left(DEAD, link.worldMs());
  return {
    get left() { return left(); },
    get remains() { return left() > 0 ? [{ name: DEAD, species: 'earthworm', left: left(), most: FOODS.meat.holds, bites }] : []; },
    cut: (who, name, at, as) => {
      expect(as?.gauge).not.toBeNull();
      link.mates.ask(who, { ask: 'cut', from: name, along: at.along, hold: HOLD as never });
    },
  };
}
/** What has been dropped lies there on this phone, as `Loads` has it. */
function lays(link: HostedLink): void {
  for (const t of link.things.values()) {
    const laid = lying.lying.has(t.name);
    if (t.piece === undefined || t.at === undefined || t.by !== undefined || t.in !== undefined) { if (laid) lying.liftLaid(t.name); continue; }
    if (laid) continue;
    const [x, y, z] = t.at.map((v) => v / STEPS_PER_CM);
    lying.lay(pieceLoad(t.name, t.piece), { wx: x, height: y, wz: z, up: v3(0, 1, 0), forward: v3(0, 0, 1) }, (wx, wz) => heightAt(world(wx, wz)));
  }
}

describe('a worm lies dead', () => {
  it('and nestmates bring it home to the last piece, whether anybody looks or not', async () => {
    const life = await new Life().begin(), { link, colony } = life, brought: string[] = [];
    await life.run(20);
    const dead = worm(link, 120, 30);
    life.harvest = dead;
    await life.run(1);
    expect(dead.left).toBe(FOODS.meat.holds);
    link.happenings.on('delivered', ({ who, thing }) => { if (thing.startsWith('m:')) brought.push(who); });
    let most = 0;
    // She is somewhere else, and sees nothing of it.
    life.her.at = offHome(-420, -300);
    let took = 0;
    for (; took < 900 && dead.left > 0; took += 10) await life.run(10, () => {
      lays(link);
      most = Math.max(most, colony.doings.filter((d) => d.wish === 'meat').length);
    });
    expect(dead.left).toBe(0);
    expect(most).toBeGreaterThan(COLONY_NUMBERS.most.meat);
    expect(took).toBeLessThan(700);
    await life.run(120, () => lays(link));
    // All of it is in the store, or in what is left of somebody's way there, and nobody goes there any more.
    const loose = [...link.things.values()].filter((t) => t.piece !== undefined && t.in === undefined);
    expect(loose).toEqual([]);
    expect(new Set(brought).size).toBeGreaterThan(3);
    expect(colony.scents.smells('meat', link.worldMs() / 1000)).toBe(0);
    expect(colony.doings.some((d) => d.wish === 'meat' && d.doing === 'seeks')).toBe(false);
  }, 200_000);
});

describe('the pool in the store', () => {
  it('is a source of its own in every nest but the one where she learns, and holds what it holds', () => {
    expect(foodOf(poolOf('n:0'))).toBe('pool');
    expect(foodOf(poolOf('n:1'))).toBeNull();
    expect(foodOf('s:pool:0.1.0')).toBeNull();
    expect(placeOf(poolOf('n:0'), DEFAULT_SETTINGS.nestDesign)).toEqual(placeOf('n:0', DEFAULT_SETTINGS.nestDesign));
    expect(FOODS.pool.fills).toBe('water');
  });
});

describe('those who go with her', () => {
  const GATHERS = { ...QUIET, colonyWorkers: 1, guardGathers: 1 };
  const gather = async (s: Some, p: Player, seconds: number, each: () => void = () => undefined): Promise<void> => s.run(seconds, () => { lays(p.link); each(); });

  it('bring home what lies near her while she needs nothing, the workers do and the major stays, and they are back with her when she calls', async () => {
    const s = new Some(true), p = await s.join('p-anna', { settings: GATHERS, at: offHome(90, 30) }), brought: string[] = [];
    await s.run(3);
    const dead = worm(p.link, 100, 34);
    p.harvest = dead;
    p.link.happenings.on('delivered', ({ who }) => brought.push(who));
    const did = new Set<string>();
    let alone = 0;
    await gather(s, p, 150, () => {
      for (const d of p.guards.doings) if (d.aim === 'gathers') did.add(d.kind);
      if (p.guards.doings.every((d) => d.aim === 'gathers')) alone += 1;
    });
    expect([...did]).toEqual(['worker']);
    expect(alone).toBe(0);
    expect(brought.filter((who) => who.startsWith('g:')).length).toBeGreaterThan(1);
    expect(dead.left).toBeLessThan(FOODS.meat.holds);
    // She learns nothing from it, and it is no quest of hers.
    expect(p.link.life.level).toBe(1);
    // Now she calls: whatever they have they drop, and come.
    for (let i = 0; i < 60 && !p.guards.doings.some((d) => d.aim === 'gathers'); i += 1) await gather(s, p, 1);
    expect(p.guards.doings.some((d) => d.aim === 'gathers')).toBe(true);
    p.guards.called();
    await gather(s, p, 0.5);
    expect(p.guards.doings.every((d) => d.aim !== 'gathers')).toBe(true);
    await gather(s, p, 6);
    expect([...p.link.things.values()].filter((t) => t.by?.some((h) => h.id.startsWith('g:')) === true)).toEqual([]);
  }, 120_000);

  it('told to gather for a worm that sleeps they bring it dead leaves and twigs, one after another, and it eats them', async () => {
    // Somewhere with something rotten about.
    const rots = (dx: number): number => {
      const { wx, wz } = offHome(dx, 30);
      for (let i = -2; i <= 2; i += 1) for (let k = -2; k <= 2; k += 1) for (const size of [CRUMBS, BITS]) lying.square(size, Math.floor(wx / spanOf(size)) + i, Math.floor(wz / spanOf(size)) + k);
      return new Set([...looseAround(lying, v3(wx, heightAt(offHome(dx, 30)), wz), 35, isRotting)].filter((l) => (l.load()?.load.mg ?? 99) < 30).map(({ name }) => name)).size;
    }, dx = Array.from({ length: 12 }, (_, i) => 80 + i * 25).sort((a, b) => rots(b) - rots(a))[0], at = offHome(dx, 30);
    expect(rots(dx)).toBeGreaterThan(3);
    const s = new Some(true), p = await s.join('p-anna', { settings: { ...GATHERS, tameSpeed: 5 }, at }), WORM = 'i:earthworm:1594.-572.81', spot = v3(at.wx + 4, heightAt(offHome(dx + 4, 30)), at.wz);
    await s.run(3);
    const { knocks } = s.host as unknown as { knocks: Knocks }, ms = (): number => p.link.worldMs();
    for (let i = 0; i < 60 && knocks.drowsy.written(WORM)?.slept === undefined; i += 1) {
      knocks.dosed('p-anna', { kind: 'soldier', growth: 1 }, 'sting', WORM, spot, ms());
      await s.run(1);
    }
    expect(p.link.drowsy.written(WORM)?.attempt).toMatchObject({ mine: true, ate: 0 });
    p.link.order({ who: 'guardians', order: 'gather', aim: { sort: 'insect', name: WORM, title: 'Earthworm', at: spot }, far: 'normal' });
    const fed = (): number => (p.link.drowsy.written(WORM)?.attempt?.ate ?? 0) + (p.link.drowsy.written(WORM)?.attempt?.bag ?? []).reduce((n, { many }) => n + many, 0);
    for (let i = 0; i < 240 && fed() < 3; i += 1) await gather(s, p, 1);
    expect(fed()).toBeGreaterThanOrEqual(3);
    expect(p.link.drowsy.written(WORM)?.attempt?.bag.every(({ of }) => of === OF_LITTER) ?? true).toBe(true);
    expect(p.link.drowsy.written(WORM)?.attempt?.trust ?? 0).toBeGreaterThan(0);
  }, 180_000);

  it('come along when she goes, stay with her where the world says so, and what one had is in no save', async () => {
    const s = new Some(true), p = await s.join('p-anna', { settings: GATHERS, at: offHome(90, 30) });
    await s.run(3);
    p.harvest = worm(p.link, 100, 34);
    let held = '';
    for (let i = 0; i < 400 && held === ''; i += 1) {
      await gather(s, p, 0.25);
      held = [...p.link.things.values()].find((t) => t.by?.some((h) => h.id.startsWith('g:')) === true)?.name ?? '';
    }
    expect(held).toMatch(/^m:/);
    // Written down it lies where she was.
    expect(s.saved.things!.find((t) => t.name === held)).toMatchObject({ at: expect.any(Array) });
    expect(s.saved.things!.find((t) => t.name === held)!.by).toBeUndefined();
    const off = new Some(true), q = await off.join('p-berta', { settings: { ...GATHERS, guardGathers: 0 }, at: offHome(90, 30) });
    await off.run(3);
    q.harvest = worm(q.link, 100, 34);
    await gather(off, q, 40, () => expect(q.guards.doings.every((d) => d.aim === 'follows')).toBe(true));
    for (const far of q.far) expect(far).toBeLessThan(9);
  }, 120_000);
});
