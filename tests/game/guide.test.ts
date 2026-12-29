/** Where the nearest of what a quest asks for is. */
import { beforeEach, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { mostFor } from '../../src/game/carry/weight';
import { DEW_APART, dewAt } from '../../src/game/forage/dew';
import type { FoodId } from '../../src/game/forage/foods';
import type { Offer } from '../../src/game/forage/offers';
import { GroundShape } from '../../src/game/ground/shape';
import { addressOf } from '../../src/game/ground/thingName';
import { ThingStore } from '../../src/game/ground/thingStore';
import { CRUMBS, LOOK, ThingMaker } from '../../src/game/ground/things';
import { nextOf, placesOf, rangeWords, type Aim } from '../../src/game/guide/aims';
import { Guide, type GuideOptions, type Prey } from '../../src/game/guide/Guide';
import { nearestDew, nearestNew, nearestSeed } from '../../src/game/guide/look';
import { signsOf } from '../../src/game/guide/signs';
import { siteOf } from '../../src/game/nest/catalog';
import { roomOf } from '../../src/game/nest/plan';
import { HOME, planOf } from '../../src/game/nest/site';
import type { Only, QuestRow, Seeks } from '../../src/game/quest/view';
import { DEFAULT_SETTINGS, GUIDE } from '../../src/game/settings';
import { regionAt } from '../../src/game/world/regions';
import { v3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';

const off = (dx: number, dz: number): WorldPoint => world(HOME.wx + dx, HOME.wz + dz);
const flat = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

describe('how far it is', () => {
  const from = { at: world(0, 0), height: 100 };
  it('is told as a player would say it', () => {
    const words = (dx: number, dy: number): string => rangeWords(from, { at: world(dx, 0), height: 100 + dy });
    expect([words(85.4, 0), words(120, 3), words(1520000, 0), words(5, 14.6), words(3, -20), words(0.4, 0.2)]).toEqual(['85 cm', '1.2 m', '15.2 km', '14 cm up', '20 cm down', 'here']);
  });
});

describe('dew', () => {
  const all = (at: WorldPoint): { name: string; far: number }[] => {
    const out: { name: string; far: number }[] = [];
    for (let z = -6; z <= 6; z += 1) for (let x = -6; x <= 6; x += 1) {
      const gx = Math.floor(at.wx / DEW_APART) + x, gz = Math.floor(at.wz / DEW_APART) + z, d = dewAt(gx, gz);
      if (d !== null) out.push({ name: `s:dew:${gx}.${gz}.0`, far: flat(d.at, at) });
    }
    return out.sort((a, b) => a.far - b.far);
  };
  it('is the nearest that has something in it, and stays that one until another is clearly nearer', () => {
    for (const [dx, dz] of [[70, 40], [-90, 10], [900, 1200]]) {
      const at = off(dx, dz), [first, second] = all(at), here = { at, height: 0 };
      expect(nearestDew(here, () => true, () => 7)).toMatchObject({ name: first.name, height: 7, what: 'Dew' });
      expect(nearestDew(here, (name) => name !== first.name, () => 0)?.name).toBe(second.name);
      expect(nearestDew(here, () => true, () => 0, second.name)?.name).toBe(second.far * 0.8 < first.far ? second.name : first.name);
    }
    expect(nearestDew({ at: HOME, height: 0 }, () => false, () => 0)).toBeNull();
  });
});

describe('seeds', () => {
  const island = testIsland(), shape = new GroundShape(island.habitatAt), heightAt = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz);
  const store = new ThingStore(new ThingMaker(shape, heightAt)), at = off(70, 40), here = { at, height: heightAt(at.wx, at.wz) }, none = (): boolean => false;
  const most = mostFor({ kind: 'worker', growth: 0 }, DEFAULT_SETTINGS), cx = Math.floor(at.wx / 16), cz = Math.floor(at.wz / 16);

  it('are looked for only where the ground is laid out, and the nearest she can lift is found', () => {
    expect(nearestSeed(store, here, most, none)).toBeNull();
    for (let z = cz - 6; z <= cz + 6; z += 1) for (let x = cx - 6; x <= cx + 6; x += 1) store.square(CRUMBS, x, z);
    const seeds = [];
    for (let z = cz - 6; z <= cz + 6; z += 1) for (let x = cx - 6; x <= cx + 6; x += 1) {
      const { count } = store.square(CRUMBS, x, z);
      for (let i = 0; i < count; i += 1) {
        const load = store.load(`1.${x}.${z}.${i}`);
        if (load !== null && load.look === LOOK.seed && load.mg <= most) seeds.push({ name: load.name, far: Math.hypot(load.home.wx - at.wx, load.home.height - here.height, load.home.wz - at.wz) });
      }
    }
    seeds.sort((a, b) => a.far - b.far);
    expect(seeds.length).toBeGreaterThan(20);
    expect(nearestSeed(store, here, most, none)?.name).toBe(seeds[0].name);
    // Nothing is light enough for one who can lift nothing.
    expect(nearestSeed(store, here, 0, none)).toBeNull();
    // Carried off, it is the next one; laid down right beside her, that one, unless it is in a store.
    const [{ name }] = seeds, load = store.load(name)!;
    store.setGone(addressOf(name)!, true);
    expect(nearestSeed(store, here, most, none)?.name).toBe(seeds[1].name);
    store.lay(load, { ...load.home, wx: at.wx + 0.3, wz: at.wz, height: here.height }, heightAt);
    expect(nearestSeed(store, here, most, none)).toMatchObject({ name, at: { wx: at.wx + 0.3 } });
    expect(nearestSeed(store, here, most, (n) => n === name)?.name).toBe(seeds[1].name);
  });
});

describe('the way that is shown', () => {
  const site = siteOf('n:0')!, plan = planOf(site, 1), base = 215, empty = new Set<string>();
  const row = (id: string, seeks: Seeks): QuestRow => ({ id, title: id, why: '', task: '', layer: 'personal', done: 0, of: 1, finished: false, intro: true, xp: 0, seeks });
  const DRINK = row('drink', { sort: 'water', of: ['dew'] }), EAT = row('eat', { sort: 'food', of: ['nectar', 'sap', 'honeydew', 'store'] }), SEEDS = row('seeds', { sort: 'seed', nest: 'n:0' });
  const CLIMB = row('climb', { sort: 'climb', name: 's:grass:0.0.0', at: off(-130, 30), height: 236, what: 'grass blade' });
  const offer = (food: FoodId, dx: number, dz: number, inside = false): Offer => ({ name: inside ? 'n:0' : `s:${food}:${dx}`, food, at: v3(HOME.wx + dx, inside ? base - 20 : base, HOME.wz + dz), out: v3(0, 1, 0), round: 0.2, flat: false, falls: 0, drop: true, inside });
  let there: Offer[], dead: Offer[], within: boolean, carrying: string, grows: unknown[], worm: Prey | null, wet: (at: WorldPoint) => boolean;
  const guide = (): Guide => new Guide({
    link: { worldMs: () => 0, stock: { has: (name: string) => !empty.has(name) }, things: new Map() },
    detail: { heightAt: () => base, growing: () => grows, lying: { has: () => false, lying: new Map() } },
    home: { site, nest: { plan, base, at: site.at }, hasIn: () => within }, forage: { offers: () => there, isBare: () => false, get carcass() { return dead; } }, loads: { get carrying() { return carrying; } },
    surface: { waterAt: (at: WorldPoint) => (wet(at) ? 0 : null) }, habitatAt: () => null, prey: () => worm,
  } as unknown as GuideOptions);
  const see = (quests: QuestRow[], at = off(100, 0), kind: AntKindId = 'worker', growth = 0): Aim[] => {
    const body = newBody(kind, at, within ? base - 28 : base);
    body.growth = growth;
    return [...guide().update(body, quests, DEFAULT_SETTINGS, 1)];
  };
  beforeEach(() => {
    there = [];
    dead = [];
    grows = [];
    worm = null;
    wet = () => false;
    within = false;
    carrying = '';
    empty.clear();
  });

  it('is to dew, never to seeds or a store, for one who is to drink', () => {
    there = [offer('store', 5, 5, true), offer('honeydew', 101, 0), offer('dew', 130, 0)];
    expect(see([DRINK])).toEqual([expect.objectContaining({ quest: 'drink', sort: 'water', what: 'Dew', shape: 'take' })]);
    expect(flat(see([DRINK])[0].at, off(100, 0))).toBeLessThanOrEqual(30);
  });

  it('is out of the nest first, for all that lies outside, and to the store for something sweet', () => {
    within = true;
    there = [offer('store', 5, 5, true)];
    const aims = see([DRINK, EAT, SEEDS, CLIMB], off(0, 0)), [m] = plan.mouths;
    expect(aims.map((a) => [a.quest, a.what, a.shape])).toEqual([['drink', 'Way out', 'mouth'], ['eat', 'Food store', 'take'], ['seeds', 'Way out', 'mouth'], ['climb', 'Way out', 'mouth']]);
    expect(aims[0]).toMatchObject({ at: { wx: site.at.wx + m.at.x, wz: site.at.wz + m.at.z }, height: base + m.at.y });
    // Three that lead through the same mouth are one way, in the colour of the first.
    expect(placesOf(aims).map((a) => a.quest)).toEqual(['drink', 'eat']);
    // With nothing left in the store she has to look outside.
    empty.add('n:0');
    expect(see([EAT], off(0, 0))[0].what).toBe('Way out');
  });

  it('is home once she has a seed: to the mouth, and in the nest to the store', () => {
    carrying = 'seed';
    expect(see([SEEDS])[0]).toMatchObject({ what: 'Way in', shape: 'mouth' });
    within = true;
    const { at, floor } = roomOf(plan, 'food');
    expect(see([SEEDS], off(0, 0))[0]).toMatchObject({ what: 'Food store', shape: 'go', at: { wx: site.at.wx + at.x, wz: site.at.wz + at.z }, height: base + floor });
    // From another region too.
    within = false;
    expect(flat(see([SEEDS], off(-900000, 0))[0].at, HOME)).toBeLessThan(40);
  });

  it('is to the pool and to the store of her own nest for whoever begins there, and never to what lies outside', () => {
    const SIP = row('sip', { sort: 'water', of: ['pool'], nest: 'n:0' }), MEAL = row('meal', { sort: 'food', of: ['store'], nest: 'n:0' }), pool = { ...offer('pool', 8, -4, true), name: 's:pool:0.0.0' }, { at, floor } = roomOf(plan, 'food');
    there = [offer('dew', 101, 0), offer('honeydew', 103, 0), pool, offer('store', 5, 5, true), offer('store', 30, 5, true)];
    // Outside, right beside some dew: in with her first, by the mouth of her nest.
    expect(see([SIP, MEAL]).map((a) => [a.what, a.shape])).toEqual([['Way in', 'mouth'], ['Way in', 'mouth']]);
    within = true;
    const [sip, meal] = see([SIP, MEAL], off(0, 0));
    expect(sip).toMatchObject({ what: 'Water pool', shape: 'take', at: off(8, -4), height: base - 20 });
    expect(meal).toMatchObject({ what: 'Food store', shape: 'take', at: off(5, 5) });
    // Drunk dry it fills again by itself. She is led to the room, and not out of the nest.
    empty.add('s:pool:0.0.0');
    expect(see([SIP], off(0, 0))[0]).toMatchObject({ what: 'Food store', shape: 'go', at: { wx: site.at.wx + at.x, wz: site.at.wz + at.z }, height: base + floor });
    // Down in somebody else's nest it is out first, and from far away to her own.
    const other = row('other', { sort: 'water', of: ['pool'], nest: 'n:41' });
    expect(see([other], off(0, 0))[0].what).toBe('Way out');
    within = false;
    expect(flat(see([other])[0].at, siteOf('n:41')!.at)).toBeLessThan(40);
  });

  it('is to nectar only for one who can fly to it, and to nothing that is empty', () => {
    there = [offer('nectar', 104, 0), offer('honeydew', 120, 0), offer('seeds', 101, 0)];
    expect(see([EAT])[0].what).toBe('Honeydew');
    expect(see([EAT], off(100, 0), 'flyer', 0)[0].what).toBe('Honeydew');
    expect(see([EAT], off(100, 0), 'flyer', 1)[0].what).toBe('Nectar');
    empty.add('s:honeydew:120');
    expect(see([EAT])).toEqual([]);
    // The store is behind its mouth.
    there.push(offer('store', 5, 5, true));
    expect(see([EAT])[0].what).toBe('Way in');
  });

  it('to the top of something is as high as that is', () => {
    expect(see([CLIMB])[0]).toMatchObject({ what: 'Grass blade', shape: 'top', height: 236 });
    // What lies on the ground has no foot.
    there = [offer('dew', 130, 0)];
    expect(see([DRINK])[0].foot).toBeNull();
  });

  it('is to the foot of what is high up, and from there to the top', () => {
    const [climb] = see([CLIMB]), foot = climb.foot!;
    expect(foot).toEqual({ at: climb.at, height: base });
    expect(nextOf({ at: off(-90, 30), height: base }, climb)).toBe(foot);
    expect(nextOf({ at: off(-129, 30), height: base }, climb)).toBe(climb);
    expect(nextOf({ at: off(-131, 31), height: base + 12 }, climb)).toBe(climb);
    // Up on something else she isn't on her way up this one.
    expect(nextOf({ at: off(-100, 30), height: base + 12 }, climb)).toBe(foot);
    // The badge at the top points at it, and the big ring is round the foot, with a beam up to the top.
    expect(signsOf([climb]).map((s) => [s.look, s.height])).toEqual([['tip', 236], ['foot', base]]);
    expect(signsOf([climb])[1].up).toBeGreaterThan(236 - base);
    // The stem of a plant that leans comes out of the ground somewhere else.
    grows = [{ source: { family: 'grass', at: off(-133, 31) }, cell: { cx: 0, cz: 0 }, site: 0 }];
    expect(see([CLIMB])[0].foot).toEqual({ at: off(-133, 31), height: base });
  });

  it('is the same list until something in it changes, and is looked for anew at once when she comes out', () => {
    const g = guide(), body = newBody('worker', off(100, 0), base), quests = [DRINK, SEEDS];
    there = [offer('dew', 130, 0)];
    within = true;
    const inside = g.update(body, quests, DEFAULT_SETTINGS, 0.01);
    expect(g.update(body, quests, DEFAULT_SETTINGS, 1)).toBe(inside);
    within = false;
    expect(g.update(body, quests, DEFAULT_SETTINGS, 0.01).map((a) => a.what)).toEqual(['Dew']);
  });

  describe('for the quests that come again', () => {
    const only = (more: Partial<Only> = {}): Only => ({ home: site.at, from: 0, to: 1495, apart: 0, been: [], not: [], first: { what: 'Home', at: site.at }, ...more });

    it('is only to what still counts: near enough or far enough, in the right region, and not had yet', () => {
      const near = row('near', { sort: 'water', of: ['dew'], only: only() }), first = see([near])[0];
      expect(first).toMatchObject({ what: 'Dew', shape: 'take' });
      // The one she has had is no use, nor is any that is farther from her nest than counts.
      const name = nearestDew({ at: off(100, 0), height: 0 }, () => true, () => 0)!.name;
      expect(flat(see([row('near', { sort: 'water', of: ['dew'], only: only({ not: [name] }) })])[0].at, first.at)).toBeGreaterThan(1);
      expect(see([near], off(1490, 0)).every((a) => a.what === 'Home' || flat(a.at, site.at) < 1495)).toBe(true);
      expect(see([near], off(2600, 0))[0]).toMatchObject({ what: 'Home', shape: 'go' });
      const far = row('far', { sort: 'water', of: ['dew'], only: only({ from: 2005, to: Infinity, region: 'kealia', first: { what: 'Next nest', at: off(2400, 0) } }) });
      expect(see([far])[0]).toMatchObject({ what: 'Next nest', at: off(2400, 0), shape: 'go' });
      expect(see([far], off(2300, 0))[0]).toMatchObject({ what: 'Dew' });
      expect(flat(see([far], off(2300, 0))[0].at, site.at)).toBeGreaterThan(2005);
      expect(regionAt(off(2300, 0)).id).toBe('kealia');
      expect(see([row('far', { sort: 'water', of: ['dew'], only: only({ region: 'poipu', first: null }) })])).toEqual([]);
    });

    it('is to somewhere she hasn’t looked round yet, one after another, and never into the water', () => {
      const walk = (been: Only['been']): Seeks => ({ sort: 'explore', only: only({ from: 405, apart: 405, been }) }), been: { wx: number; wz: number }[] = [];
      let at = off(0, 0);
      const places: number[] = [], ways: number[] = [];
      for (let i = 0; i < 7; i += 1) {
        const [aim] = see([row('walk', walk([...been]))], at);
        expect([aim.what, aim.shape]).toEqual(['New ground', 'go']);
        const far = flat(aim.at, site.at);
        expect(far > 405 && far < 1495).toBe(true);
        for (const b of been) expect(flat(aim.at, world(b.wx, b.wz))).toBeGreaterThan(405);
        places.push(Math.round(flat(aim.at, at)));
        ways.push(Math.round(far));
        at = aim.at;
        been.push({ wx: at.wx, wz: at.wz });
      }
      // Round the nest, and neither to and fro over it nor away from it.
      expect(Math.max(...places)).toBeLessThan(500);
      expect(Math.max(...ways)).toBeLessThan(620);
      wet = (p) => p.wx > site.at.wx;
      expect(see([row('walk', walk([]))], off(0, 0))[0].at.wx).toBeLessThanOrEqual(site.at.wx);
      // From too far off it is home first, and without a word on what counts there is nothing to show, as in the introduction.
      wet = () => false;
      expect(see([row('walk', walk([]))], off(9000, 0))[0].what).toBe('Home');
      expect(see([row('walk', { sort: 'explore' })], off(0, 0))).toEqual([]);
      expect(nearestNew({ at: off(0, 0), height: 0 }, only({ from: 405, apart: 405 }), () => false)).toBeNull();
    });

    it('is not where she was put down: only what lies away from there counts', () => {
      const g = guide(), quest = [row('new', { sort: 'explore', only: only({ to: Infinity, apart: 505, first: null }) })], body = newBody('worker', off(0, 0), base);
      const [aim] = g.update(body, quest, DEFAULT_SETTINGS, 1);
      expect(flat(aim.at, off(0, 0))).toBeGreaterThan(505);
      // She travels, and it is looked for anew at once.
      body.at = off(400_000, 0);
      const [then] = g.update(body, quest, DEFAULT_SETTINGS, 0.01);
      expect(flat(then.at, body.at)).toBeGreaterThan(505);
      expect(flat(then.at, body.at)).toBeLessThan(1200);
    });

    it('is to another nest before there is any use in picking up a seed, and with one into its store', () => {
      const to = siteOf('n:1')!, gift = row('gift', { sort: 'seed', nest: 'n:1', there: true });
      expect(see([gift], off(100, 0))[0]).toMatchObject({ what: 'Next nest', at: to.at });
      carrying = 'seed';
      expect(see([gift], off(100, 0))[0]).toMatchObject({ what: 'Way in' });
      expect(flat(see([gift], off(100, 0))[0].at, to.at)).toBeLessThan(40);
    });

    it('is to the Queen when she is asked for, and to her nest, whichever she is in, to sleep', () => {
      const queen = row('queen', { sort: 'home', nest: 'n:0', room: 'queen' }), sleep = row('sleep', { sort: 'home', nest: 'n:0' });
      expect(see([queen])[0]).toMatchObject({ what: 'Way in', shape: 'mouth' });
      within = true;
      const { at, floor } = roomOf(plan, 'queen');
      expect(see([queen], off(0, 0))[0]).toMatchObject({ what: 'The Queen', shape: 'go', at: { wx: site.at.wx + at.x, wz: site.at.wz + at.z }, height: base + floor });
      expect(see([sleep], off(0, 0))).toEqual([]);
    });

    it('is to an animal, where it was until it is somewhere else, and to what is left of one', () => {
      const g = guide(), hunt = [row('hunt', { sort: 'prey' })], body = newBody('worker', off(100, 0), base), at = (dx: number): Prey => ({ name: 'i:earthworm:1.2.0', what: 'Earthworm', at: off(dx, 0), height: base });
      expect(g.update(body, hunt, DEFAULT_SETTINGS, 1)).toEqual([]);
      worm = at(200);
      const [aim] = g.update(body, hunt, DEFAULT_SETTINGS, 1);
      expect(aim).toMatchObject({ sort: 'prey', what: 'Earthworm', shape: 'take', at: { wx: worm.at.wx } });
      worm = at(200 + GUIDE.preyMoves - 1);
      expect(g.update(body, hunt, DEFAULT_SETTINGS, 1)[0]).toBe(aim);
      worm = at(200 + GUIDE.preyMoves + 1);
      expect(g.update(body, hunt, DEFAULT_SETTINGS, 1)[0].at.wx).toBe(worm.at.wx);
      const meat = row('meat', { sort: 'food', of: ['meat'], bring: 'n:0' });
      expect(see([meat])[0].what).toBe('Earthworm');
      dead = [{ ...offer('meat', 900, 0), name: 'i:earthworm:1.2.1', along: 0.5 }, { ...offer('meat', 700, 0), name: 'i:earthworm:1.2.1', along: 0.1 }];
      expect(see([meat])[0]).toMatchObject({ what: 'Worm meat', at: { wx: HOME.wx + 700 } });
      carrying = 'meat';
      expect(see([meat])[0].what).toBe('Way in');
      carrying = '';
      within = true;
      expect([see([meat], off(0, 0))[0].what, see(hunt, off(0, 0))[0].what]).toEqual(['Way out', 'Way out']);
    });

    it('is to ripe seeds up in the grass, for who is asked to eat of them', () => {
      const eat = row('oil', { sort: 'food', of: ['seeds'], only: only() });
      there = [offer('seeds', 140, 0), offer('honeydew', 101, 0)];
      expect(see([eat])[0].what).toBe('Seed oil');
      there = [{ ...offer('seeds', 140, 0), name: 's:grass:1.2.3' }];
      expect(see([row('oil', { sort: 'food', of: ['seeds'], only: only({ not: ['s:grass:1.2.3'] }) })])).toEqual([]);
    });
  });
});
