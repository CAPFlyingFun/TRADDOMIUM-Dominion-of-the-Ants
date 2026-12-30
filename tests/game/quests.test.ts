/** The quests of the world, through the real host: who has them, what counts, what doesn't, and that each pays once whatever happens. Those of the tutorial anthill are in `school.test.ts`. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin } from '../../src/engine/world/origin';
import { newBody } from '../../src/game/ants/body';
import { ANT_KIND_IDS, type AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { MARCH } from '../../src/game/ants/paces';
import { FOODS, placeOf, type FoodId } from '../../src/game/forage/foods';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { CombinedSurface, type Solid } from '../../src/game/ground/surface';
import { putIn } from '../../src/game/life/crop';
import { xpFor } from '../../src/game/life/life';
import type { Landmark } from '../../src/game/nest/catalog';
import { HOME } from '../../src/game/nest/site';
import type { HostOptions } from '../../src/game/net/Host';
import { MOST_STORED } from '../../src/game/net/things';
import { MOST_COUNTED, MOST_QUESTS, newProfile } from '../../src/game/quest/profile';
import { HOME_QUESTS, isOnTop, LESSON_QUESTS, QUESTS, questOf, WORLD_QUESTS } from '../../src/game/quest/quests';
import { BEFORE, LEFT_OUT, type Schooling } from '../../src/game/school/contract';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { cross, v3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';
import { beside, seed, sourceOf, Talk, type Player } from './questRig';

/** What stands beside each nest is up to these tests, whatever the catalog says. */
const landmarks = vi.hoisted(() => new Map<string, unknown>());
vi.mock('../../src/game/nest/catalog', async (original) => {
  const real = await original<typeof import('../../src/game/nest/catalog')>();
  return { ...real, siteOf: (name: string) => { const site = real.siteOf(name); return site === null ? null : { ...site, landmark: landmarks.get(name) ?? null }; } };
});

const BLADE: Landmark = { name: 's:grass:1594.-572.2900', what: 'blade of grass', at: world(HOME.wx + 90, HOME.wz + 20), height: 214, tall: 14 };
/** What somebody is asked who has come out of the tutorial anthill, what she is asked who begins in her own nest, and what whoever was here before there was a tutorial anthill was asked. */
const NEW = ['morning-dew', 'wild-sweetness', 'above-the-grass'];
const AT_HOME = ['home-water', 'home-meal'];
const IDS = ['sweet-discovery', 'first-drink', 'stock-the-nursery', 'above-the-grass'];

beforeEach(() => { landmarks.clear(); landmarks.set('n:0', BLADE); });

/** All she has learned, over however many levels. */
const learned = ({ own: { life } }: Player): number => {
  let xp = life.xp;
  for (let level = 1; level < life.level; level += 1) xp += xpFor(level);
  return xp;
};
/** She is out of a save from before there was a tutorial anthill, with these open. */
function before(w: Talk, ids: readonly string[] = IDS): void {
  const saved = w.save();
  for (const { profile } of saved.people) {
    const old = profile as unknown as { school?: unknown; quests: unknown[] };
    delete old.school;
    old.quests = ids.map((id) => ({ id, revision: 1, nest: 'n:0', done: 0, status: 'open', counted: [] }));
  }
  w.restart(saved);
  for (const p of w.players) p.put(HOME);
}
/** The same, all at once. */
function fromBefore(options: HostOptions = {}, kind?: AntKindId): { w: Talk; a: Player } {
  const w = new Talk(options), a = w.join('p-anna', kind);
  before(w);
  return { w, a };
}
/** Those she is at. The lessons that wait until she meets something are another matter (`firsts.test.ts`): they are open from the start, and left out here. */
const waits = ({ id }: { readonly id: string }): boolean => questOf(id)?.meets !== undefined;
const open = (p: Player): string[] => p.own.profile.quests.filter((q) => q.status === 'open' && !waits(q)).map((q) => q.id);
/** Out of the tutorial anthill, with nothing done yet out here. */
const OUT: Schooling = { state: 'out', how: 'done', paid: true };
/** Somebody joins who has been through that. */
function comesOut(w: Talk, kind?: AntKindId, nest?: string): Player {
  const a = w.join('p-anna', kind, nest), saved = w.save();
  Object.assign(saved.people[0].profile!, { school: OUT, quests: [] });
  w.restart(saved);
  a.put(HOME);
  a.heard.length = 0;
  return a;
}

describe('the quests there are', () => {
  it('are the lessons, then those at home and then those of the world, in their order, and none asks for what can’t be kept or never comes', () => {
    expect(LESSON_QUESTS.map((q) => [q.id, q.xp])).toEqual([
      ['first-steps', 10], ['five-speeds', 10], ['catch-your-breath', 10], ['sweet-discovery', 45], ['save-for-later', 10], ['first-drink', 65], ['feel-your-way', 10], ['stock-the-nursery', 100], ['many-at-once', 10], ['a-lighter-load', 10], ['up-the-root', 20], ['little-hop', 20], ['packed-lunch', 10], ['first-bites', 20], ['never-alone', 20], ['grown-stronger', 10], ['where-you-wake', 10], ['sound-asleep', 40],
    ]);
    expect(HOME_QUESTS.map((q) => [q.id, q.xp])).toEqual([['home-water', 20], ['home-meal', 20]]);
    expect(WORLD_QUESTS.filter((q) => q.meets === undefined).map((q) => [q.id, q.title, q.xp])).toEqual([['morning-dew', 'Morning Dew', 40], ['wild-sweetness', 'Wild Sweetness', 40], ['above-the-grass', 'Above the Grass', 75], ['lay-of-the-land', 'The Lay of the Land', 50]]);
    // What pays growth is the tutorial anthill itself, once.
    for (const q of QUESTS) {
      expect(q.growth).toBe(0);
      expect(q.goal.count).toBeLessThanOrEqual(MOST_COUNTED);
      expect(q.after.every((id) => QUESTS.findIndex((o) => o.id === id) >= 0 && id !== q.id)).toBe(true);
    }
    expect(QUESTS.length).toBeLessThanOrEqual(MOST_QUESTS);
  });

  it('are open at once for everybody who has come out of the tutorial anthill, for her own nest, and her phone hears of them as she comes in', () => {
    for (const kind of ANT_KIND_IDS) {
      const p = comesOut(new Talk(), kind);
      expect(p.profile.quests.filter((q) => !waits(q)).map((q) => [q.id, q.status, q.nest, q.done])).toEqual(NEW.map((id) => [id, 'open', 'n:0', 0]));
    }
  });

  it('are there for somebody from before there were quests, who keeps all she had', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna');
    Object.assign(a.own.life, { level: 7, xp: 33 });
    const saved = w.save();
    for (const p of saved.people) delete (p as { profile?: unknown }).profile;
    w.restart(saved);
    expect(open(a)).toEqual(NEW);
    expect(a.own.profile.school).toEqual(BEFORE);
    expect(a.own.life).toMatchObject({ level: 7, xp: 33, growth: 1 });
  });

  it('wait for a landmark where there is none yet, and are offered once there is one', () => {
    landmarks.clear();
    const w = new Talk(), a = comesOut(w);
    expect(open(a)).toEqual(NEW.slice(0, 2));
    w.restart(w.save());
    expect(open(a)).toEqual(NEW.slice(0, 2));
    landmarks.set('n:0', BLADE);
    w.restart(w.save());
    expect(open(a)).toEqual(NEW);
    expect(a.own.profile.quests.filter((q) => !waits(q))).toHaveLength(3);
  });

  it('that are no longer among them stay in the save', () => {
    const w = new Talk(), a = comesOut(w), old = { id: 'find-the-raft', revision: 3, nest: 'n:0', done: 2, status: 'open' as const, counted: ['x'] };
    a.own.profile.quests.unshift(old);
    w.restart(w.save());
    w.run(1);
    expect(w.save().people[0].profile!.quests[0]).toEqual(old);
    expect(open(a)).toEqual([old.id, ...NEW]);
  });

  it('are not asked anew of whoever was asked the same before there was a tutorial anthill, finished or not', () => {
    const w = new Talk(), a = w.join('p-anna');
    before(w);
    expect(open(a)).toEqual(IDS);
    expect(a.own.profile.school).toEqual(BEFORE);
    a.ask({ ask: 'drink', from: sourceOf('dew') });
    w.restart(w.save());
    expect(open(a)).toEqual(IDS.filter((id) => id !== 'first-drink'));
    expect(a.own.profile.quests.filter((q) => !waits(q))).toHaveLength(4);
  });
});

describe('A Sip at Home and Help Yourself', () => {
  it('are the first that is asked of whoever begins in her own nest, and once she has had both the world opens', () => {
    for (const kind of ANT_KIND_IDS) for (const nest of ['n:0', 'n:41']) {
      landmarks.set(nest, BLADE);
      const w = new Talk(), a = w.join('p-anna', kind, nest), pool = `s:pool:${nest.slice(2)}.0.0`;
      expect(a.profile.school).toEqual(LEFT_OUT);
      expect(a.profile.quests.map((q) => [q.id, q.status, q.nest])).toEqual(AT_HOME.map((id) => [id, 'open', nest]));
      const { wx, wz } = placeOf(nest, 1)!;
      a.put(world(wx, wz), 190);
      a.own.life.water = a.own.life.food = 0.5;
      a.ask({ ask: 'drink', from: pool });
      expect(open(a)).toEqual(['home-meal']);
      w.run(1);
      a.put(world(wx, wz), 190);
      a.ask({ ask: 'eat', from: nest });
      expect(open(a)).toEqual(NEW);
      expect(AT_HOME.map((id) => a.finished(id).length)).toEqual([1, 1]);
      // And what the first taste of either teaches her.
      expect(learned(a)).toBe(2 * 20 + 2 * 35);
      w.restart(w.save());
      expect(open(a)).toEqual(NEW);
    }
  });

  it('are of what is in the store, in whichever order, and not of what she carries', () => {
    const w = new Talk(), a = w.join('p-anna');
    a.own.life.water = a.own.life.food = 0.4;
    putIn(a.own.life, 'honeydew', 20);
    putIn(a.own.life, 'water', 20);
    for (const [what, from] of [['drink', a.own.life.name], ['eat', a.own.life.name]] as const) { a.ask({ ask: what, from }); w.run(1); }
    expect(open(a)).toEqual(AT_HOME);
    a.ask({ ask: 'eat', from: 'n:0' });
    expect(open(a)).toEqual(['home-water']);
    // On after a break, and still nothing of the world.
    w.restart(w.save());
    expect(open(a)).toEqual(['home-water']);
  });

  it('are not of what there is outside. But dew or something sweet she finds before them is her Morning Dew and her Wild Sweetness all the same, for what she does out of turn counts', () => {
    const w = new Talk(), a = w.join('p-anna');
    a.own.life.water = a.own.life.food = 0.4;
    const before = learned(a);
    a.ask({ ask: 'drink', from: sourceOf('dew') });
    expect([a.finished('morning-dew').length, open(a)]).toEqual([1, [...AT_HOME, 'wild-sweetness', 'above-the-grass']]);
    w.run(1);
    a.ask({ ask: 'eat', from: sourceOf('nectar') });
    expect([a.finished('wild-sweetness').length, open(a)]).toEqual([1, [...AT_HOME, 'above-the-grass']]);
    // As ever: 40 for each of the two, and 35 for each new taste.
    expect(learned(a) - before).toBe(2 * 40 + 2 * 35);
    w.restart(w.save());
    expect(open(a)).toEqual([...AT_HOME, 'above-the-grass']);
  });

  it('don’t keep her in: once she is out of her nest what the world asks is hers as well, and what she does there counts', () => {
    const w = new Talk(), a = w.join('p-anna');
    a.put(HOME);
    w.run(5);
    expect(open(a)).toEqual(AT_HOME);
    a.put(world(HOME.wx + 70, HOME.wz));
    w.run(0.2);
    expect(open(a)).toEqual([...AT_HOME, ...NEW]);
    a.own.life.water = 0.5;
    a.ask({ ask: 'drink', from: sourceOf('dew') });
    expect([a.finished('morning-dew').length, open(a)]).toEqual([1, [...AT_HOME, 'wild-sweetness', 'above-the-grass']]);
    // It stays so, wherever she goes, and after a break.
    a.put(HOME);
    w.restart(w.save());
    expect(open(a)).toEqual([...AT_HOME, 'wild-sweetness', 'above-the-grass']);
  });

  it('are asked of nobody who was ever asked for something outside: a save from before them goes on as it was', () => {
    for (const [done, still] of [[[], NEW], [['morning-dew'], ['wild-sweetness', 'above-the-grass']], [NEW, ['lay-of-the-land']]] as const) {
      const w = new Talk(), a = w.join('p-anna'), saved = w.save();
      (saved.people[0].profile as unknown as { quests: unknown[] }).quests = NEW.map((id) => ({ id, revision: 1, nest: 'n:0', done: Number((done as readonly string[]).includes(id)), status: (done as readonly string[]).includes(id) ? 'done' : 'open', counted: [] }));
      w.restart(saved);
      w.run(1);
      expect(a.profile.school).toEqual(LEFT_OUT);
      expect(open(a)).toEqual(still);
    }
    const w = new Talk(), a = w.join('p-anna');
    before(w);
    expect(open(a)).toEqual(IDS);
  });
});

describe('Morning Dew and Wild Sweetness', () => {
  it('are of what there is outside, and not of what the store has or she carries', () => {
    const w = new Talk(), a = comesOut(w);
    a.own.life.water = a.own.life.food = 0.5;
    putIn(a.own.life, 'honeydew', 40);
    for (const from of [a.own.life.name, 'n:0']) a.ask({ ask: 'eat', from });
    w.run(1);
    expect(a.finished('wild-sweetness')).toEqual([]);
    a.own.life.food = 0.5;
    a.ask({ ask: 'eat', from: sourceOf('nectar') });
    w.run(1);
    a.ask({ ask: 'drink', from: sourceOf('dew') });
    expect([a.finished('wild-sweetness'), a.finished('morning-dew')].map((f) => f.length)).toEqual([1, 1]);
  });
});

describe('A First Drink, begun outside', () => {
  it('is one mouthful of dew, for each kind, and pays 65: with what her first dew teaches her that is a level', () => {
    for (const kind of ANT_KIND_IDS) {
      const { w, a } = fromBefore({}, kind);
      w.run(1);
      expect(a.finished('first-drink')).toEqual([]);
      a.ask({ ask: 'drink', from: sourceOf('dew') });
      w.run(1);
      expect(a.finished('first-drink')).toEqual([{ what: 'finished', who: a.own.life.name, quest: 'first-drink', xp: 65 }]);
      expect(learned(a)).toBe(65 + 35);
      expect(a.own.life.level).toBe(2);
      expect(a.profile.quests.find((q) => q.id === 'first-drink')).toMatchObject({ status: 'done', done: 1 });
      expect(a.profile.tally.quests).toBe(1);
    }
  });
  it('or water out of her crop, but not honeydew, and nothing when there was nothing to be had', () => {
    const { w, a } = fromBefore();
    a.own.life.water = a.own.life.food = 0.5;
    a.ask({ ask: 'drink', from: a.own.life.name });
    putIn(a.own.life, 'honeydew', 40);
    w.run(1);
    a.ask({ ask: 'eat', from: a.own.life.name });
    expect(a.finished('first-drink')).toEqual([]);
    putIn(a.own.life, 'water', 40);
    w.run(1);
    a.ask({ ask: 'drink', from: a.own.life.name });
    expect(a.finished('first-drink')).toHaveLength(1);
  });
});

describe('Sweet Discovery, begun outside', () => {
  it('is nectar, sap, honeydew or the store’s; seed oil isn’t sweet', () => {
    for (const food of ['nectar', 'sap', 'honeydew', 'store', 'seeds'] as FoodId[]) {
      const { a } = fromBefore();
      a.own.life.food = 0.5;
      a.ask({ ask: 'eat', from: sourceOf(food) });
      expect(a.heard.some((h) => h.what === 'ate'), FOODS[food].name).toBe(true);
      expect(a.finished('sweet-discovery').length, food).toBe(food === 'seeds' ? 0 : 1);
      expect(learned(a)).toBe(35 + (food === 'seeds' ? 0 : 45));
      expect(a.finished('first-drink')).toEqual([]);
    }
  });
});

describe('Stock the Nursery, begun outside', () => {
  it('is three different pieces, for each kind, and saying it again doesn’t help', () => {
    for (const kind of ANT_KIND_IDS) {
      const { a } = fromBefore({}, kind);
      for (let i = 0; i < 3; i += 1) {
        a.bring(seed(i));
        for (let k = 0; k < 3; k += 1) a.ask({ ask: 'deliver', thing: seed(i), to: 'n:0' });
        a.bring(seed(i));
        expect(a.quest('stock-the-nursery')).toMatchObject({ done: i + 1, status: i === 2 ? 'done' : 'open' });
      }
      expect(a.finished('stock-the-nursery')).toHaveLength(1);
      expect(learned(a)).toBe(100);
      a.bring(seed(3));
      expect(learned(a)).toBe(100);
      expect(a.own.profile.tally.delivered).toBe(4);
    }
  });

  it('counts a piece once for her, even when it was eaten and lies out there again', () => {
    const w = new Talk({ alone: false }), a = w.join('p-anna'), b = w.join('p-ben');
    before(w);
    a.bring(seed(0));
    for (let i = 1; i <= MOST_STORED; i += 1) {
      b.bring(seed(i));
      w.run(0.2);
    }
    a.bring(seed(0));
    expect(a.own.profile.tally.delivered).toBe(2);
    expect(a.quest('stock-the-nursery')).toMatchObject({ done: 1, status: 'open' });
  });

  it('is whoever laid it down, when two are at the same piece', () => {
    const w = new Talk({ alone: false }), a = w.join('p-anna'), b = w.join('p-ben');
    before(w);
    a.bring(seed(0));
    b.bring(seed(0));
    b.ask({ ask: 'deliver', thing: seed(0), to: 'n:0' });
    expect([a, b].map((p) => p.quest('stock-the-nursery')!.done)).toEqual([1, 0]);
  });

  it('goes on where it was after a restart in the middle of it', () => {
    const { w, a } = fromBefore();
    a.bring(seed(0));
    a.bring(seed(1));
    w.restart(w.save());
    expect(a.profile.quests[2]).toMatchObject({ done: 2, status: 'open' });
    a.ask({ ask: 'deliver', thing: seed(1), to: 'n:0' });
    a.bring(seed(1));
    expect(a.quest('stock-the-nursery')!.done).toBe(2);
    a.bring(seed(2));
    expect(a.quest('stock-the-nursery')!.status).toBe('done');
    expect(learned(a)).toBe(100);
  });
});

describe('what comes after the climb', () => {
  /** She has climbed the blade: that is behind her. */
  const climbed = (): { w: Talk; a: Player } => {
    const w = new Talk(), a = comesOut(w);
    a.put(BLADE.at, BLADE.height);
    w.run(1);
    return { w, a };
  };

  it('is offered only then, to somebody from before there was any of it too', () => {
    const { w, a } = climbed();
    expect(open(a)).toEqual(['morning-dew', 'wild-sweetness', 'lay-of-the-land']);
    const saved = w.save(), [her] = saved.people;
    (her.profile as unknown as { quests: { id: string }[] }).quests = (her.profile as unknown as { quests: { id: string }[] }).quests.filter((q) => NEW.includes(q.id));
    w.restart(saved);
    expect(open(a)).toContain('lay-of-the-land');
  });

  it('is going to four places, each well away from the others and from home, on foot', () => {
    const { w, a } = climbed(), from = BLADE.at, go = (dx: number, dz: number, mode: 'surface' | 'air' = 'surface'): number => {
      a.put(world(from.wx + dx, from.wz + dz), 200, mode);
      w.run(0.3);
      return a.quest('lay-of-the-land')!.done;
    };
    // Where she sets out from doesn't count, and neither does walking round it.
    expect([go(0, 0), go(60, 0), go(0, 80)]).toEqual([0, 0, 0]);
    expect([go(130, 0), go(130, 30), go(260, 0, 'air'), go(260, 0), go(130, 0)]).toEqual([1, 1, 1, 2, 2]);
    // Right over the nest is no place to discover.
    a.put(HOME);
    w.run(0.3);
    expect(a.quest('lay-of-the-land')!.done).toBe(2);
    // It goes on after a restart where it was.
    w.restart(w.save());
    expect([go(260, 0), go(390, 0), go(390, 130)]).toEqual([2, 3, 4]);
    expect(a.finished('lay-of-the-land')).toHaveLength(1);
    // Sleeping is learned in the tutorial anthill now.
    expect(open(a)).toEqual(['morning-dew', 'wild-sweetness']);
  });

  it('was falling asleep at home, and nowhere else: whoever has that from before still finishes it', () => {
    const w = new Talk(), a = w.join('p-anna'), sleep = (at: WorldPoint, repose: number, seconds: number): string => {
      a.put(at);
      a.own.pose.repose = repose;
      w.run(seconds);
      return a.quest('home-to-sleep')!.status;
    };
    before(w, ['home-to-sleep']);
    expect([sleep(world(HOME.wx + 200, HOME.wz), 2, 9), sleep(HOME, 1, 9), sleep(HOME, 2, 2), sleep(HOME, 0, 1), sleep(HOME, 2, 2), sleep(HOME, 2, 2)]).toEqual(['open', 'open', 'open', 'open', 'open', 'done']);
    w.run(20);
    expect(a.finished('home-to-sleep')).toHaveLength(1);
  });
});

describe('Above the Grass', () => {
  const top = BLADE.at, high = BLADE.height;

  it('is standing on top of it for half a second, for each kind', () => {
    for (const kind of ANT_KIND_IDS) {
      const w = new Talk({ bornAs: kind === 'flyer' ? 1 : 0 }), a = comesOut(w, kind);
      a.put(top, high);
      w.run(0.4);
      expect(a.finished('above-the-grass')).toEqual([]);
      // Off it and on again, she begins anew.
      a.put(beside(top, 9), high);
      w.run(0.1);
      a.put(top, high);
      w.run(0.4);
      expect(a.finished('above-the-grass')).toEqual([]);
      w.run(0.2);
      expect(a.heard.filter((h) => h.what === 'reached' || h.what === 'finished')).toEqual([
        { what: 'reached', who: a.own.life.name, place: BLADE.name }, { what: 'finished', who: a.own.life.name, quest: 'above-the-grass', xp: 75 },
      ]);
      expect(a.own.profile.found).toEqual([BLADE.name]);
      w.run(5);
      expect(learned(a)).toBe(75);
      expect(a.finished('above-the-grass')).toHaveLength(1);
    }
  });

  it('is not half way up, nor beside it, nor in the air over it', () => {
    const w = new Talk({ bornAs: 1 }), a = comesOut(w, 'flyer');
    for (const [at, height, mode] of [[top, high - BLADE.tall / 2, 'surface'], [top, high - BLADE.tall, 'surface'], [beside(top, 4), high, 'surface'], [top, high, 'air'], [top, high + 5, 'surface'], [top, high, 'water']] as const) {
      a.put(at, height, mode);
      w.run(3);
      expect(a.finished('above-the-grass'), `${height} ${mode}`).toEqual([]);
    }
  });

  it('is no trouble on real plants, for a hatchling or a grown Soldier: they climb as high as it goes, stop there, and are on top; and nothing lower than three quarters counts', () => {
    const island = testIsland();
    setOrigin(HOME);
    const detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() }), surface = new CombinedSurface(detail, detail), seen: Record<string, number> = {};
    for (const { family, foot, top } of plantsNear(detail, HOME, 220)) {
      const from = Math.hypot(foot.wx - HOME.wx, foot.wz - HOME.wz);
      if (!['grass', 'flower', 'broadleaf'].includes(family) || top.tall < 8 || top.tall > 30 || from < 55 || (seen[family] = (seen[family] ?? 0) + 1) > 3) continue;
      for (const [kind, growth] of [['worker', 0], ['soldier', 1]] as const) {
        const { longest, lowest } = climb(top, foot, kind, growth, detail, surface);
        expect(longest, `${kind} on a ${family} of ${top.tall.toFixed(0)} cm`).toBeGreaterThan(0.5);
        expect((lowest - top.height) / top.tall, `${kind} on a ${family}`).toBeGreaterThan(-0.25);
      }
    }
    for (const family of ['grass', 'flower', 'broadleaf']) expect(seen[family], family).toBeGreaterThan(1);
  }, 60_000);
});

/** Every plant there with the highest point of all it is made of, which is where a script would say its top is. */
function plantsNear(detail: GroundDetail, at: WorldPoint, reach: number): { readonly family: string; readonly foot: WorldPoint; readonly top: Landmark }[] {
  interface Plant { readonly family: string; readonly wx: number; readonly wz: number }
  const { plants } = detail as unknown as { plants: { tile(tx: number, tz: number): readonly Plant[]; unfold(p: Plant): { touching(...box: unknown[]): void } } }, all = new Set<Plant>();
  for (let x = -reach; x <= reach; x += 50) for (let z = -reach; z <= reach; z += 50) for (const p of plants.tile(Math.floor((at.wx + x) / 50), Math.floor((at.wz + z) / 50))) all.add(p);
  return [...all].filter((p) => p.family !== 'tree').map((p) => {
    const solids: Solid[] = [], foot = world(p.wx, p.wz);
    let best = v3(0, -Infinity, 0);
    const see = (x: number, y: number, z: number): void => { if (y > best.y) best = v3(x, y, z); };
    plants.unfold(p).touching(-1e9, -1e9, -1e9, 1e9, 1e9, 1e9, solids);
    for (const s of solids) {
      if (s.shape === 'capsule') {
        see(s.ax, s.ay + s.ra, s.az);
        see(s.bx, s.by + s.rb, s.bz);
      } else if (s.shape === 'slab') {
        const along = cross(v3(), s.side, s.up), corners = s.corners ?? [-s.hx, -s.hz, s.hx, -s.hz, s.hx, s.hz, -s.hx, s.hz], over = Math.abs(s.up.y) * s.hy;
        for (let i = 0; i < corners.length; i += 2) see(s.x + s.side.x * corners[i] + along.x * corners[i + 1], s.y + s.side.y * corners[i] + along.y * corners[i + 1] + over, s.z + s.side.z * corners[i] + along.z * corners[i + 1]);
      }
    }
    return { family: p.family, foot, top: { name: 's:grass:0.0.0', what: p.family, at: world(best.x, best.z), height: best.y, tall: best.y - detail.heightAt(foot) } };
  });
}

/** She is steered up to it as a player would, and stops once she is over it. How long she was on top without a break, s, and the lowest height that counted. */
function climb(mark: Landmark, foot: WorldPoint, kind: 'worker' | 'soldier', growth: number, detail: GroundDetail, surface: CombinedSurface): { longest: number; lowest: number } {
  let longest = 0, lowest = Infinity;
  for (let a = 0; a < 8 && longest <= 0.5; a += 1) {
    const from = world(foot.wx + 2.5 * Math.cos(a * 0.785), foot.wz + 2.5 * Math.sin(a * 0.785)), body = newBody(kind, from, detail.heightAt(from)), ground = body.height;
    body.growth = growth;
    let stood = 0, there = false, highest = -Infinity;
    for (let f = 0; f < 60 * 30; f += 1) {
      const on = isOnTop(mark, body.at, body.height), low = body.height < ground + 0.6 && Math.hypot(foot.wx - body.at.wx, foot.wz - body.at.wz) > 0.4, to = low ? foot : mark.at;
      stood = on ? stood + 1 / 60 : 0;
      longest = Math.max(longest, stood);
      if (on) lowest = Math.min(lowest, body.height);
      // It goes down again: she lets go of the stick.
      highest = Math.max(highest, body.height);
      there ||= on && body.height < highest - 0.1;
      const x = to.wx - body.at.wx, y = low ? 0 : mark.height - body.height, z = to.wz - body.at.wz, l = Math.hypot(x, y, z) || 1, flat = Math.hypot(x, z) || 1;
      stepAnt(body, { moveX: 0, moveY: there ? 0 : 1, look: { x: x / l, y: y / l, z: z / l }, right: { x: -z / flat, y: 0, z: x / flat }, pace: MARCH, fly: false, lift: 0, jump: false }, surface, DEFAULT_SETTINGS, 1 / 60);
    }
  }
  return { longest, lowest };
}

describe('a finished quest pays once', () => {
  const doAll = (w: Talk, a: Player): void => {
    a.ask({ ask: 'drink', from: sourceOf('dew') });
    w.run(1);
    a.own.life.food = 0.5;
    a.ask({ ask: 'eat', from: sourceOf('nectar') });
    for (let i = 0; i < 3; i += 1) a.bring(seed(i));
    a.put(BLADE.at, BLADE.height);
    w.run(1);
  };
  const ALL = 65 + 45 + 100 + 75 + 2 * 35;

  it('however often she drinks, eats, brings and climbs afterwards', () => {
    const { w, a } = fromBefore();
    doAll(w, a);
    expect(learned(a)).toBe(ALL);
    expect(open(a)).toEqual(['lay-of-the-land']);
    for (let i = 0; i < 3; i += 1) doAll(w, a);
    expect(learned(a)).toBe(ALL);
    for (const id of IDS) expect(a.finished(id)).toHaveLength(1);
  });

  it('also when the host is gone in that very moment, whether that was written down or not', () => {
    const { w, a } = fromBefore();
    for (let i = 0; i < 2; i += 1) a.bring(seed(i));
    const before = w.save();
    a.bring(seed(2));
    const after = w.save();
    // Written down: she has it, and is paid for nothing more.
    w.restart(after);
    a.bring(seed(2));
    a.bring(seed(7));
    w.run(1);
    expect(learned(a)).toBe(100);
    expect(a.own.profile.tally.quests).toBe(1);
    // Not written down: the last seed was never brought, and neither was anything paid for it.
    w.restart(before);
    expect(learned(a)).toBe(0);
    a.bring(seed(2));
    expect(learned(a)).toBe(100);
  });

  it('and dying takes none of them away', () => {
    const { w, a } = fromBefore();
    doAll(w, a);
    a.own.life.health = 0;
    w.run(8);
    expect(a.own.profile.tally.deaths).toBe(1);
    expect(a.own.life.health).toBeGreaterThan(0);
    expect(a.own.profile.quests.filter((q) => !waits(q)).map((q) => q.status)).toEqual(['done', 'done', 'done', 'done', 'open']);
    doAll(w, a);
    for (const id of IDS) expect(a.finished(id)).toHaveLength(1);
  });

  it('one that asks for less than when she took it on is hers when she comes back', () => {
    const { w, a } = fromBefore(), saved = w.save(), quest = saved.people[0].profile!.quests.find((q) => q.id === 'stock-the-nursery')!;
    Object.assign(quest, { revision: 0, done: 4, counted: [seed(0), seed(1), seed(2), seed(3)] });
    w.restart(saved);
    expect(quest.status).toBe('open');
    expect(a.quest('stock-the-nursery')!.status).toBe('done');
    expect(learned(a)).toBe(100);
    w.restart(w.save());
    expect(learned(a)).toBe(100);
  });
});

it('helpers in a world of one’s own have none of it', () => {
  const w = new Talk();
  w.join('p-anna');
  const helper = w.join('helper-1');
  helper.ask({ ask: 'drink', from: sourceOf('dew') });
  w.run(1);
  expect(helper.own.profile).toEqual({ ...newProfile(), school: BEFORE });
});
