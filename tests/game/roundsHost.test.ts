/** The quests that come again, through the real host: what counts for them and what doesn't, that each pays once and each player for her own part, and every way anybody might think of to get paid for nothing. */
import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { dewAt, DEW_APART } from '../../src/game/forage/dew';
import type { Stock } from '../../src/game/forage/Stock';
import { pieceName } from '../../src/game/harvest/contract';
import { hasPrey } from '../../src/game/insects/wild';
import { putIn } from '../../src/game/life/crop';
import { newLife, xpFor } from '../../src/game/life/life';
import { insectName, sourceName } from '../../src/game/life/names';
import type { Merits } from '../../src/game/merit/Merits';
import { NESTS, siteOf } from '../../src/game/nest/catalog';
import { roomOf } from '../../src/game/nest/plan';
import { HOME, planOf } from '../../src/game/nest/site';
import type { HostOptions } from '../../src/game/net/Host';
import { MOST_ROUNDS, newProfile, type Profile, type RoundState } from '../../src/game/quest/profile';
import type { Passed, Quester } from '../../src/game/quest/deeds';
import { QuestKeeper } from '../../src/game/quest/QuestKeeper';
import { landmarkOf, WORLD_QUESTS } from '../../src/game/quest/quests';
import { journalOf } from '../../src/game/quest/journal';
import { boardOf, BOARDS, payOf, questOfRound, TEMPLATES, turnsAt, type RoundLayer, type RoundQuest } from '../../src/game/quest/rounds';
import { BEFORE } from '../../src/game/school/contract';
import type { WorldSettings } from '../../src/game/settings';
import { BEACONS } from '../../src/game/travel/beacons';
import { beingOf } from '../../src/game/wild/being';
import { xpOf } from '../../src/game/wild/numbers';
import type { Wilds } from '../../src/game/wild/Wilds';
import { REGIONS } from '../../src/game/world/regions';
import { beside, seed, Talk, type Player } from './questRig';

/** The world's quests with the first ones first: the lessons that wait until she meets something are no part of the introduction (`firsts.test.ts`). */
const INTRO = [...WORLD_QUESTS].sort((a, b) => Number(a.meets !== undefined) - Number(b.meets !== undefined));

const LONG = turnsAt(0), LEVEL = 10;
const FIRSTS = ['nectar', 'sap', 'honeydew', 'seeds', 'store', 'meat', 'dew', 'spring', 'pool'].flatMap((food) => [`eat:${food}`, `drink:${food}`]);
interface Start {
  readonly players?: readonly string[];
  /** Where they all live. */
  readonly nest?: string;
  readonly room?: boolean;
  /** So many of the first quests are still before them. */
  readonly open?: number;
  readonly profile?: Partial<Profile>;
  readonly options?: HostOptions;
  readonly settings?: Partial<WorldSettings>;
}

/** A world in this round, with everybody at home in it and through with the introduction. */
function world_(round: number, { players = ['p-anna'], nest = 'n:0', room = false, open = 0, profile = {}, options = {}, settings = {} }: Start = {}): { w: Talk; all: Player[]; a: Player } {
  const w = new Talk({ bornAs: 1, ...(room ? { alone: false } : {}), ...options }, { requireTutorial: 0, ...settings }), all = players.map((p) => w.join(p, 'worker', nest)), site = siteOf(nest)!;
  w.run(0.2);
  const saved = w.save() as unknown as { at: number; bornAt: number; people: { profile: Profile; life: { level: number; xp: number; firsts: string[] } }[] };
  saved.bornAt = saved.at - round * LONG - 1000;
  for (const p of saved.people) {
    // Nothing is new to them, either: the first of everything is worth something by itself.
    Object.assign(p.life, { level: LEVEL, xp: 0, firsts: FIRSTS });
    Object.assign(p.profile, {
      school: BEFORE, ...profile,
      quests: INTRO.map(({ id }, i) => ({ id, revision: 1, nest, done: i < open ? 0 : 9, status: i < open ? 'open' : 'done', counted: [] })),
    });
  }
  w.restart(saved as never);
  for (const p of all) p.put(site.at);
  w.run(4);
  for (const p of all) p.heard.length = 0;
  return { w, all, a: all[0] };
}

/** The first round in which this one is asked there. */
function roundOf(id: string, layer: RoundLayer, place: string, wild = true, from = 1): RoundQuest {
  for (let r = from; r < from + 400; r += 1) {
    const q = boardOf(layer, place, r, wild).find((b) => b.is.id === id);
    if (q !== undefined) return q;
  }
  throw new Error(`${id} is never asked at ${place}`);
}
const rounds = (p: Player): readonly RoundState[] => p.own.profile.rounds;
const find = (p: Player, { is, place, round }: RoundQuest): RoundState | undefined => rounds(p).find((r) => r.id === is.id && r.place === place && r.round === round);
const paidFor = (p: Player, id: string): number[] => p.heard.flatMap((h) => (h.what === 'finished' && h.quest === id && h.who === p.own.life.name ? [h.xp] : []));
/** All she has learned since she was of that level with nothing. */
const learned = ({ own: { life } }: Player): number => {
  let xp = life.xp;
  for (let level = LEVEL; level < life.level; level += 1) xp += xpFor(level);
  return xp;
};
/** Dew no farther from there than this, cm, by name. */
const dewNear = (at: WorldPoint, within: number, least = 0): { name: string; at: WorldPoint }[] => {
  const out: { name: string; at: WorldPoint }[] = [], n = Math.ceil(within / DEW_APART) + 1, cx = Math.floor(at.wx / DEW_APART), cz = Math.floor(at.wz / DEW_APART);
  for (let x = cx - n; x <= cx + n; x += 1) for (let z = cz - n; z <= cz + n; z += 1) {
    const d = dewAt(x, z), far = d === null ? Infinity : Math.hypot(d.at.wx - at.wx, d.at.wz - at.wz);
    if (d !== null && far <= within && far >= least) out.push({ name: sourceName('dew', x, z), at: d.at });
  }
  return out;
};
const sips = (w: Talk, p: Player, drop: { name: string; at: WorldPoint }): void => {
  p.put(drop.at);
  p.own.life.water = 0.3;
  p.ask({ ask: 'drink', from: drop.name });
  w.run(1);
};
/** Half an hour goes by at once. */
const turn = (w: Talk): void => {
  w.t += LONG;
  w.run(0.3);
};
const top = (nest: string) => landmarkOf(nest)!;
const climbs = (w: Talk, p: Player, nest: string): void => {
  p.put(beside(top(nest).at, 30));
  w.run(0.5);
  p.put(top(nest).at, top(nest).height);
  w.run(1);
};
const others = NESTS.filter((n) => n.region === 'kealia' && n.name !== 'n:0');

describe('drinking and eating for one', () => {
  it('goes by different drops near her nest: not by sips, not by what is far off, and not by what she carries', () => {
    const q = roundOf('dew-round', 'local', 'n:0'), { w, a } = world_(q.round), drops = dewNear(HOME, 1400), [far] = dewNear(HOME, 2500, 1700);
    expect(q.count).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < 5; i += 1) sips(w, a, drops[0]);
    expect(find(a, q)).toMatchObject({ done: 1, counted: [drops[0].name] });
    sips(w, a, far);
    putIn(a.own.life, 'water', 100);
    a.own.life.water = 0.2;
    a.ask({ ask: 'drink', from: a.own.life.name });
    w.run(1);
    expect(find(a, q)?.done).toBe(1);
    for (const d of drops.slice(1, q.count - 1)) sips(w, a, d);
    expect([find(a, q)?.done, learned(a)]).toEqual([q.count - 1, 0]);
    sips(w, a, drops[q.count]);
    expect([paidFor(a, 'dew-round'), learned(a)]).toEqual([[payOf(q.share, LEVEL)], payOf(q.share, LEVEL)]);
    for (const d of drops.slice(q.count, q.count + 6)) sips(w, a, d);
    expect(learned(a)).toBe(payOf(q.share, LEVEL));
    // And it counts for good.
    expect(a.own.profile.tally).toMatchObject({ quests: 1, local: 1, regional: 0 });
  });

  it('far from home only what is far from home counts, and only in the region that asks', () => {
    const q = roundOf('water-elsewhere', 'regional', 'kealia'), { w, a } = world_(q.round), [near] = dewNear(HOME, 1500), far = dewNear(HOME, 2600, 2050);
    sips(w, a, near);
    expect(find(a, q)).toBeUndefined();
    for (const d of far.slice(0, q.count)) sips(w, a, d);
    expect(paidFor(a, 'water-elsewhere')).toEqual([payOf(q.share, LEVEL)]);
    expect(a.own.profile.tally).toMatchObject({ local: 0, regional: 1 });
  });

  it('is until she is full, of both, or until her second stomach is', () => {
    const q = roundOf('well-fed', 'local', 'n:0'), { w, a } = world_(q.round), [d] = dewNear(HOME, 1000);
    Object.assign(a.own.life, { food: 0.5, water: 0.95 });
    a.put(d.at);
    a.ask({ ask: 'drink', from: d.name });
    w.run(1);
    expect(find(a, q)).toBeUndefined();
    Object.assign(a.own.life, { food: 0.99, water: 0.95 });
    a.ask({ ask: 'drink', from: d.name });
    w.run(1);
    expect(paidFor(a, 'well-fed')).toEqual([payOf(q.share, LEVEL)]);
    const road = roundOf('for-the-road', 'local', 'n:0'), b = world_(road.round), life = b.a.own.life;
    Object.assign(life, { food: 1, water: 1 });
    for (let i = 0; i < 40 && paidFor(b.a, 'for-the-road').length === 0; i += 1) {
      b.a.ask({ ask: 'eat', from: 'n:0' });
      b.w.run(0.7);
    }
    expect(paidFor(b.a, 'for-the-road')).toEqual([payOf(road.share, LEVEL)]);
  });
});

describe('bringing something home for one', () => {
  it('goes by different seeds: one that is carried out and in again was there before', () => {
    const q = roundOf('seed-run', 'local', 'n:0'), { w, a } = world_(q.round);
    for (let i = 0; i < 3; i += 1) {
      a.bring(seed(0));
      w.run(0.3);
    }
    expect(find(a, q)).toMatchObject({ done: 1, counted: [seed(0)] });
    // In the store of another nest it is no use to her own.
    a.bring(seed(50), others[0].name);
    expect(find(a, q)?.done).toBe(1);
    for (let i = 1; i < q.count + 4; i += 1) {
      a.bring(seed(i));
      w.run(0.3);
    }
    expect(paidFor(a, 'seed-run')).toEqual([payOf(q.share, LEVEL)]);
    expect(a.own.profile.tally).toMatchObject({ seeds: q.count + 5, meat: 0 });
  });

  it('and for the neighbors to any other nest of the region, but not to her own', () => {
    const q = roundOf('good-neighbors', 'regional', 'kealia'), { w, a } = world_(q.round), away = NESTS.find((n) => n.region !== 'kealia')!.name;
    a.bring(seed(0));
    a.bring(seed(1), away);
    expect(find(a, q)).toBeUndefined();
    for (let i = 2; i < 2 + q.count; i += 1) {
      a.bring(seed(i), others[i % others.length].name);
      w.run(0.3);
    }
    expect(paidFor(a, 'good-neighbors')).toEqual([payOf(q.share, LEVEL)]);
  });
});

describe('going somewhere for one', () => {
  it('looking round goes by different places, far enough from one another, on her feet', () => {
    const q = roundOf('border-walk', 'local', 'n:0'), { w, a } = world_(q.round), at = (dx: number, dz = 0, mode: 'surface' | 'air' = 'surface'): number => {
      a.put(beside(HOME, dx, dz), 200, mode);
      w.run(0.5);
      return find(a, q)?.done ?? 0;
    };
    expect([at(300), at(900, 0, 'air'), at(450), at(500), at(450), at(780), at(870)]).toEqual([0, 0, 1, 1, 1, 1, 2]);
    // Round and round in one place comes to nothing, and too far off is another matter.
    for (let i = 0; i < 40; i += 1) at(870 + Math.cos(i) * 60, Math.sin(i) * 60);
    expect([at(870), at(1700), at(0, 900)]).toEqual([2, 2, 3]);
  });

  it('where the host has put her down is no place she has got to by herself', () => {
    const q = roundOf('word-from-elsewhere', 'local', 'n:0'), { w, a } = world_(q.round), there = REGIONS.find((r) => r.id === 'poipu')!.at;
    // She steps out of a journey: said to the host's own books, for how that goes is `travel.test.ts`'s matter.
    a.put(there);
    (w.host as unknown as { hasHappened(h: unknown, own: undefined, nowMs: number): void }).hasHappened({ what: 'travelled', who: a.own.life.name, from: 'b:kealia.0', to: 'b:poipu.0' }, undefined, w.t);
    w.run(5);
    expect(find(a, q)).toBeUndefined();
    a.put(beside(there, 520));
    w.run(4);
    expect(find(a, q)?.done).toBe(1);
    a.put(beside(there, 1100));
    w.run(1);
    a.put(beside(there, 1700));
    w.run(1);
    expect(find(a, q)?.done ?? 3).toBeGreaterThanOrEqual(3);
  });

  it('the lookout has to be climbed after it was asked for, and once is once', () => {
    const q = roundOf('lookout', 'local', 'n:0'), { w, a } = world_(q.round - 1);
    // Up there before anybody asked, she only stands about, however long that is.
    a.put(top('n:0').at, top('n:0').height);
    w.run(2);
    turn(w);
    w.run(10);
    expect(paidFor(a, 'lookout')).toEqual([]);
    climbs(w, a, 'n:0');
    expect(paidFor(a, 'lookout')).toEqual([payOf(q.share, LEVEL)]);
    for (let i = 0; i < 4; i += 1) climbs(w, a, 'n:0');
    expect(paidFor(a, 'lookout')).toHaveLength(1);
  });

  it('and of the others each counts once', () => {
    const q = (() => { for (let from = 1; ; from += 1) { const r = roundOf('view-from-there', 'regional', 'kealia', true, from); if (r.count === 2) return r; from = r.round; } })(), { w, a } = world_(q.round);
    climbs(w, a, 'n:0');
    expect(find(a, q)).toBeUndefined();
    for (let i = 0; i < 3; i += 1) climbs(w, a, others[0].name);
    expect(find(a, q)).toMatchObject({ done: 1, counted: [others[0].name] });
    climbs(w, a, others[1].name);
    expect(paidFor(a, 'view-from-there')).toEqual([payOf(q.share, LEVEL)]);
  });

  it('something new is a lookout she hasn’t been on or a beacon she hasn’t found', () => {
    const q = roundOf('first-footprints', 'regional', 'kealia'), { w, a } = world_(q.round, { profile: { found: [top('n:0').name, top(others[0].name).name] } });
    climbs(w, a, 'n:0');
    climbs(w, a, others[0].name);
    expect(paidFor(a, 'first-footprints')).toEqual([]);
    climbs(w, a, others[1].name);
    expect(paidFor(a, 'first-footprints')).toEqual([payOf(q.share, LEVEL)]);
    expect(a.own.profile.found).toHaveLength(3);
    const two = world_(q.round), beacon = BEACONS.find((b) => !b.main && b.region === 'kealia')!;
    two.a.put(beacon.at);
    two.w.run(2);
    expect(two.a.own.profile.found).toContain(beacon.name);
    expect(paidFor(two.a, 'first-footprints')).toHaveLength(1);
  });

  it('to the Queen she has to come, and to sleep she has to lie down: being there all along is neither', () => {
    const visit = roundOf('news-for-the-queen', 'local', 'n:0'), { w, a } = world_(visit.round - 1), { at: { x, z } } = roomOf(planOf(siteOf('n:0')!, 1), 'queen');
    a.put(beside(HOME, x, z), 190);
    w.run(1);
    turn(w);
    w.run(20);
    expect(paidFor(a, 'news-for-the-queen')).toEqual([]);
    a.put(beside(HOME, x + 80, z), 190);
    w.run(0.5);
    a.put(beside(HOME, x, z), 190);
    w.run(1.5);
    expect(paidFor(a, 'news-for-the-queen')).toEqual([]);
    w.run(1);
    expect(paidFor(a, 'news-for-the-queen')).toEqual([payOf(visit.share, LEVEL)]);
    const nap = roundOf('forty-winks', 'local', 'n:0'), two = world_(nap.round - 1), her = two.a.own.pose as unknown as { repose: number };
    her.repose = 2;
    two.w.run(1);
    turn(two.w);
    two.w.run(40);
    expect(paidFor(two.a, 'forty-winks')).toEqual([]);
    her.repose = 0;
    two.w.run(0.5);
    her.repose = 2;
    two.w.run(19);
    expect(paidFor(two.a, 'forty-winks')).toEqual([]);
    two.w.run(2);
    expect(paidFor(two.a, 'forty-winks')).toEqual([payOf(nap.share, LEVEL)]);
  });
});

describe('hunting for one', () => {
  const worm = (n: number): string => insectName('earthworm', 9, -4, n);
  /** She bites it so often, or somebody else does, and it is dead. */
  const falls = (w: Talk, p: Player, prey: string, { hers = 12, theirs = 0, generation = 0 } = {}): void => {
    // The book the host keeps of this very one, and not of whoever sat there before it (`wild/`).
    const { merits } = w.host as unknown as { merits: Merits }, on = (w.host as unknown as { which(name: string): string }).which(prey), her = { id: p.own.life.name, kind: 'player' as const }, at = world(HOME.wx + 40, HOME.wz);
    p.put(at);
    for (let i = 0; i < Math.max(hers, theirs); i += 1) {
      if (i < hers) merits.bit(her, on, 5, at, w.t);
      if (i < theirs) merits.bit({ id: 'c:n:0:1', kind: 'nestmate' }, on, 5, at, w.t);
      (p.own as unknown as { handsAt: number }).handsAt = w.t;
      w.run(1);
    }
    p.ask({ ask: 'fell', prey, generation });
    w.run(0.2);
  };
  /** What there is to learn from the first one who sits there, by its level and its size. */
  const worth = (w: Talk, prey: string): number => Math.round(xpOf(beingOf(WORLD_SEED, prey, 0, w.host.rules)!));

  it('goes by animals she brought down herself, each once, and not by what others did while she stood by', () => {
    const q = roundOf('something-big', 'local', 'n:0'), { w, a } = world_(q.round);
    falls(w, a, worm(0), { hers: 0, theirs: 12 });
    expect(find(a, q)).toBeUndefined();
    const before = learned(a);
    falls(w, a, worm(1));
    expect(paidFor(a, 'something-big')).toEqual([payOf(q.share, LEVEL)]);
    // What the animal itself is worth is paid as ever, and apart from that.
    expect(learned(a) - before).toBe(payOf(q.share, LEVEL) + worth(w, worm(1)));
    falls(w, a, worm(2));
    expect(paidFor(a, 'something-big')).toHaveLength(1);
  });

  it('together means that somebody else was in it too, and one animal is for one quest: the one that pays more', () => {
    let q = roundOf('all-of-us', 'regional', 'kealia');
    while (!boardOf('local', 'n:0', q.round, true).some((b) => b.is.id === 'something-big')) q = roundOf('all-of-us', 'regional', 'kealia', true, q.round + 1);
    const { w, a } = world_(q.round);
    falls(w, a, worm(1), { hers: 12, theirs: 12 });
    expect([paidFor(a, 'all-of-us'), paidFor(a, 'something-big')]).toEqual([[payOf(q.share, LEVEL)], []]);
    falls(w, a, worm(2));
    expect([paidFor(a, 'all-of-us').length, paidFor(a, 'something-big').length]).toEqual([1, 1]);
    expect(a.own.profile.tally).toMatchObject({ felled: 2, together: 1 });
  });

  it('one that came again is another one, and counts again; the same one never does, however often it is said', () => {
    // So far nobody is asked for more than one. Here it is two.
    const big = TEMPLATES.find((t) => t.id === 'something-big') as { count: readonly [number, number] }, once = big.count;
    big.count = [2, 2];
    try {
      const q = roundOf('something-big', 'local', 'n:0'), { w, a } = world_(q.round, { settings: { wildWait: 0.1 } }), { wild, keeper: { stock } } = w.host as unknown as { wild: Wilds; keeper: { stock: Stock } }, on = worm(1);
      falls(w, a, on);
      expect(find(a, q)).toMatchObject({ done: 1, counted: [`${on}~0`] });
      const had = learned(a);
      for (const generation of [0, 1, 0]) a.ask({ ask: 'fell', prey: on, generation });
      w.run(1);
      expect([find(a, q)?.done, a.own.profile.tally.felled, learned(a)]).toEqual([1, 1, had]);
      // Nothing is left of it, its time is up, and somebody else lives there.
      stock.take(on, 1e4, w.host.worldMs(w.t));
      w.run(100);
      expect(wild.generationOf(on)).toBe(1);
      const before = learned(a), next = Math.round(xpOf(beingOf(WORLD_SEED, on, 1, w.host.rules)!));
      falls(w, a, on, { generation: 1 });
      expect([paidFor(a, 'something-big'), a.own.profile.tally.felled, learned(a) - before]).toEqual([[payOf(q.share, LEVEL)], 2, payOf(q.share, LEVEL) + next]);
      expect(a.heard.flatMap((h) => (h.what === 'felled' ? [[h.prey, h.generation]] : []))).toEqual([[on, 0], [on, 1]]);
    } finally {
      big.count = once;
    }
  });

  it('is asked only where there is anything to hunt: a world set to have no worms has other quests, and what she had begun waits', () => {
    const q = roundOf('something-big', 'local', 'n:0'), { w, a } = world_(q.round), board = (wild: boolean): string[] => boardOf('local', 'n:0', q.round, wild).map((b) => b.name), sets = (settings: Partial<WorldSettings>): void => { a.say({ kind: 'settings', settings }); w.run(0.2); };
    a.ask({ ask: 'take', quest: q.name });
    expect(find(a, q)).toMatchObject({ took: true, done: 0 });
    sets({ wildWorms: 0 });
    // Her journal says so too: the same rule, asked with the same settings.
    const shown = (): string[] => journalOf(a.own.profile, 'n:0', { round: q.round, region: '', level: LEVEL, wild: hasPrey(w.host.rules) }).quests.flatMap((r) => (r.again?.place !== undefined && !r.finished ? [r.id] : []));
    expect(shown()).toEqual(board(false));
    expect(shown()).not.toContain(q.name);
    // What stands there instead is hers at once, and not only when the round turns.
    const [instead] = board(false).filter((name) => !board(true).includes(name));
    a.ask({ ask: 'take', quest: instead });
    expect(rounds(a).map((r) => r.id)).toContain(instead.split('/')[0]);
    // And none of them at all, or a few again.
    sets({ wildWorms: 1, wildMany: 0 });
    expect(shown()).not.toContain(q.name);
    sets({ wildMany: 0.1 });
    expect(shown()).toContain(q.name);
    falls(w, a, worm(1));
    expect(paidFor(a, 'something-big')).toEqual([payOf(q.share, LEVEL)]);
  });

  it('is asked in a room as well, now that wild animals live there too', () => {
    const { w, a } = world_(3, { room: true });
    for (const q of [...boardOf('local', 'n:0', 3, true), ...boardOf('regional', 'kealia', 3, true)].filter((b) => b.is.wild)) a.ask({ ask: 'take', quest: q.name });
    let asked = false;
    for (let r = 3; r < 12; r += 1) {
      for (const layer of ['local', 'regional'] as const) for (const b of boardOf(layer, layer === 'local' ? 'n:0' : 'kealia', r, true)) a.ask({ ask: 'take', quest: b.name });
      w.run(0.2);
      asked ||= rounds(a).some((s) => questOfRound(s)!.is.wild);
      turn(w);
    }
    expect(asked).toBe(true);
  });
});

describe('each is paid once', () => {
  it('and what it pays goes by her level just then', () => {
    const q = roundOf('lookout', 'local', 'n:0'), { w, a } = world_(q.round);
    a.own.life.level = 42;
    climbs(w, a, 'n:0');
    expect(paidFor(a, 'lookout')).toEqual([payOf(q.share, 42)]);
    expect(find(a, q)).toMatchObject({ status: 'done', paid: payOf(q.share, 42), at: q.round, counted: [] });
  });

  it('whatever is said twice, and with a restart in between', () => {
    const q = roundOf('seed-run', 'local', 'n:0'), { w, a } = world_(q.round);
    for (let i = 0; i < q.count; i += 1) a.bring(seed(i));
    const saved = w.save();
    expect(paidFor(a, 'seed-run')).toHaveLength(1);
    const had = learned(a);
    for (let i = 0; i < 3; i += 1) a.ask({ ask: 'deliver', thing: seed(q.count - 1), to: 'n:0' });
    w.restart(saved);
    w.run(1);
    for (let i = 0; i < q.count + 3; i += 1) a.bring(seed(100 + i));
    a.ask({ ask: 'take', quest: q.name });
    w.run(1);
    expect([paidFor(a, 'seed-run').length, learned(a), find(a, q)?.status]).toEqual([1, had, 'done']);
  });

  it('and at the highest level it is done all the same, and pays nothing', () => {
    const q = roundOf('lookout', 'local', 'n:0'), { w, a } = world_(q.round);
    Object.assign(a.own.life, { level: 150, xp: 0 });
    climbs(w, a, 'n:0');
    expect([paidFor(a, 'lookout'), a.own.life.level, a.own.profile.tally.local]).toEqual([[0], 150, 1]);
  });
});

describe('when the round turns', () => {
  it('what she has begun stays hers, what she hasn’t is gone, and there are new ones', () => {
    const q = roundOf('seed-run', 'local', 'n:0'), { w, a } = world_(q.round);
    a.bring(seed(0));
    turn(w);
    for (let i = 1; i < q.count; i += 1) a.bring(seed(i));
    w.run(0.3);
    expect(paidFor(a, 'seed-run')).toEqual([payOf(q.share, LEVEL)]);
    expect(find(a, q)).toMatchObject({ status: 'done', at: q.round + 1 });
    // On no board any more: it can be forgotten.
    turn(w);
    expect(find(a, q)).toBeUndefined();
  });

  it('and so is what she only said that she is at, once her phone has said so', () => {
    const q = roundOf('seed-run', 'local', 'n:0'), { w, a } = world_(q.round), told = a.told;
    a.ask({ ask: 'take', quest: q.name });
    w.run(1);
    expect(find(a, q)).toMatchObject({ done: 0, status: 'open' });
    expect([a.told > told, a.profile.rounds.map((r) => r.id)]).toEqual([true, ['seed-run']]);
    // Twice is once, and what stands on no board of hers is nobody's business.
    for (const quest of [q.name, `seed-run/n:0/${q.round + 7}`, `seed-run/n:9/${q.round}`, `far-and-wide/poipu/${q.round}`, 'nothing/n:0/1']) a.ask({ ask: 'take', quest });
    a.say({ kind: 'ask', ask: { ask: 'take', quest: { evil: true } } });
    w.run(1);
    expect(rounds(a)).toHaveLength(1);
    turn(w);
    for (let i = 0; i < q.count; i += 1) a.bring(seed(i));
    expect(paidFor(a, 'seed-run')).toHaveLength(1);
  });

  it('what she says she is at isn’t pushed out by what she only began in passing, and what she does is for that first', () => {
    const q = roundOf('seed-run', 'local', 'n:0'), { w, a } = world_(q.round), drops = dewNear(HOME, 1200);
    a.ask({ ask: 'take', quest: q.name });
    w.run(0.2);
    let next = q.round;
    for (let r = q.round; r < q.round + 12 || !boardOf('local', 'n:0', r, true).some((b) => b.is.id === 'seed-run'); r += 1) {
      // A drop here and there, and once round the nest.
      sips(w, a, drops[r % drops.length]);
      for (let i = 0; i < 3; i += 1) {
        a.put(beside(HOME, 500 * Math.cos(i * 2), 500 * Math.sin(i * 2)));
        w.run(0.2);
      }
      turn(w);
      next = r + 1;
      expect(find(a, q), `${r}`).toMatchObject({ done: 0, took: true });
    }
    // Now there is another one that asks for the same. One seed is for one of them, and that is the one she is at.
    const other = boardOf('local', 'n:0', next, true).find((b) => b.is.id === 'seed-run')!;
    a.bring(seed(0));
    w.run(0.3);
    expect([find(a, q)?.done, find(a, other)]).toEqual([1, undefined]);
    a.ask({ ask: 'take', quest: other.name });
    a.bring(seed(1));
    w.run(0.3);
    expect([find(a, q)?.done, find(a, other)?.done]).toEqual([1, 1]);
    a.ask({ ask: 'take', quest: q.name });
    a.bring(seed(2));
    w.run(0.3);
    expect([find(a, q)?.done, find(a, other)?.done]).toEqual([2, 1]);
  });

  it('nobody can lay in a stock of them: six from before at the most, and never more than there is room for', () => {
    const { w, a } = world_(1);
    for (let r = 1; r < 20; r += 1) {
      for (const [layer, place] of [['local', 'n:0'], ['regional', 'kealia']] as const) for (const b of boardOf(layer, place, r, true)) a.ask({ ask: 'take', quest: b.name });
      w.run(0.2);
      expect(rounds(a).filter((s) => s.round < r).length).toBeLessThanOrEqual(6);
      expect(rounds(a).length).toBeLessThanOrEqual(MOST_ROUNDS);
      turn(w);
    }
  });

  it('whoever goes from region to region for what is easy in each is paid for so many, and then it is enough until there are new ones', () => {
    const { most } = BOARDS.regional, round = 5, { w, a } = world_(round), done = new Set<string>();
    let n = 0;
    for (const { id, at } of REGIONS) {
      a.put(at);
      w.run(4);
      for (const q of boardOf('regional', id, round, true)) {
        if (q.is.goal.do !== 'explore') continue;
        for (let i = 0; i < q.count + 1; i += 1) {
          a.put(beside(at, 0, 3000 + i * 1100));
          w.run(0.2);
        }
        done.add(q.name);
        n += 1;
      }
    }
    expect(n).toBeGreaterThan(most + 2);
    expect(rounds(a).filter((s) => s.status === 'done' && questOfRound(s)!.is.layer === 'regional')).toHaveLength(most);
    expect(a.own.profile.tally.regional).toBe(most);
    // In the next one she is as welcome as anybody.
    turn(w);
    const next = REGIONS.find(({ id }) => boardOf('regional', id, round + 1, true).some((q) => q.is.id === 'far-and-wide'))!, q = boardOf('regional', next.id, round + 1, true).find((b) => b.is.id === 'far-and-wide')!;
    a.put(next.at);
    w.run(4);
    for (let i = 0; i < q.count + 2; i += 1) {
      a.put(beside(next.at, 0, 3000 + i * 1100));
      w.run(0.2);
    }
    expect(a.own.profile.tally.regional).toBe(most + 1);
  });
});

describe('who gets them', () => {
  it('nobody while there is more than one of the first quests before her, and from then on at once', () => {
    const q = roundOf('dew-round', 'local', 'n:0'), { w, a } = world_(q.round, { open: 2 }), drops = dewNear(HOME, 1000);
    a.ask({ ask: 'take', quest: q.name });
    w.run(0.5);
    expect(rounds(a)).toEqual([]);
    // The first of the two that are open is to drink some dew. With that behind her there is work for her, and she has tasted this drop already.
    sips(w, a, drops[0]);
    expect([a.quest(INTRO[0].id)?.status, find(a, q)?.done]).toEqual(['done', 1]);
    // And the first quests pay what they always did.
    expect(learned(a)).toBe(INTRO[0].xp);
  });

  it('nobody in the tutorial anthill', () => {
    const w = new Talk({ bornAs: 1 }, { requireTutorial: 1 }), a = w.join('p-anna');
    w.run(5);
    for (const b of boardOf('local', a.own.life.home ?? 'n:0', 0, true)) a.ask({ ask: 'take', quest: b.name });
    w.run(1);
    expect(rounds(a)).toEqual([]);
  });

  it('whoever comes out of a save from before there were any, with all she had, and what was never counted begins at nothing', () => {
    const { w, a } = world_(2), saved = w.save() as unknown as { people: { profile: Record<string, unknown> & { tally: Record<string, number> } }[] }, [p] = saved.people;
    delete p.profile.rounds;
    p.profile.tally = { drunk: 1234, drinks: 31, eaten: 20, meals: 4, walked: 99_000, flown: 0, played: 7200, longest: 5000, delivered: 12, quests: 9, deaths: 2, felled: 3 };
    const quests = JSON.stringify(p.profile.quests);
    w.restart(saved as never);
    w.run(0.5);
    expect(JSON.stringify(a.own.profile.quests)).toBe(quests);
    expect(a.own.profile.tally).toMatchObject({ drinks: 31, delivered: 12, felled: 3, seeds: 0, meat: 0, local: 0 });
    a.bring(seed(0));
    expect(a.own.profile.tally).toMatchObject({ delivered: 13, seeds: 1 });
    // And a broken one is no reason to turn her away.
    (saved.people[0].profile as Record<string, unknown>).rounds = [{ id: 'seed-run', place: 'n:0', round: 'x' }, 7, null];
    w.restart(saved as never);
    w.run(0.5);
    expect(rounds(a).every((s) => questOfRound(s) !== null)).toBe(true);
  });
});

describe('two in one room', () => {
  const both = (id: string, layer: RoundLayer, place: string): { q: RoundQuest; w: Talk; a: Player; b: Player } => {
    const q = roundOf(id, layer, place, false), { w, all: [a, b] } = world_(q.round, { room: true, players: ['p-anna', 'p-ben'] });
    return { q, w, a, b };
  };

  it('are asked the same, and each gets on with it by herself', () => {
    const { q, w, a, b } = both('dew-round', 'local', 'n:0'), drops = dewNear(HOME, 1200);
    for (const d of drops.slice(0, q.count)) sips(w, a, d);
    expect([paidFor(a, 'dew-round').length, find(b, q), learned(b)]).toEqual([1, undefined, 0]);
    // The same drops are as good for her: it is what she has done.
    for (const d of drops.slice(0, q.count)) sips(w, b, d);
    expect([paidFor(b, 'dew-round'), learned(b)]).toEqual([[payOf(q.share, LEVEL)], learned(a)]);
  });

  it('one seed is brought home by one of them, whoever carries it about after that', () => {
    const { q, w, a, b } = both('seed-run', 'local', 'n:0');
    a.bring(seed(0));
    w.run(0.3);
    const store = (w.host as unknown as { moved: Map<string, { at?: readonly number[]; in?: string }> }).moved.get(seed(0))!;
    expect(store.in).toBe('n:0');
    b.fetch(seed(0), store.at!, 'n:0');
    w.run(0.3);
    expect([find(a, q)?.done, find(b, q), b.own.profile.tally.seeds]).toEqual([1, undefined, 0]);
    for (let i = 1; i < q.count; i += 1) a.bring(seed(i));
    for (let i = 0; i < q.count; i += 1) b.bring(seed(100 + i));
    expect([paidFor(a, 'seed-run'), paidFor(b, 'seed-run')]).toEqual([[payOf(q.share, LEVEL)], [payOf(q.share, LEVEL)]]);
  });

  it('it is no matter who came first, who was away, or that the server was started anew', () => {
    const { q, w, a, b } = both('seed-run', 'local', 'n:0');
    for (let i = 0; i < q.count - 1; i += 1) b.bring(seed(i));
    w.restart(w.save());
    w.run(1);
    for (let i = 0; i < q.count - 1; i += 1) a.bring(seed(50 + i));
    expect([find(a, q)?.done, find(b, q)?.done]).toEqual([q.count - 1, q.count - 1]);
    b.bring(seed(90));
    a.bring(seed(91));
    expect([paidFor(a, 'seed-run').length, paidFor(b, 'seed-run').length]).toEqual([1, 1]);
  });

  it('each phone is told of its own, and of the other’s nothing', () => {
    const { q, w, a, b } = both('seed-run', 'local', 'n:0');
    a.bring(seed(0));
    w.run(1);
    expect(a.profile.rounds).toEqual([expect.objectContaining({ id: 'seed-run', place: 'n:0', round: q.round, done: 1 })]);
    expect(b.profile.rounds).toEqual([]);
    expect(b.heard.some((h) => h.what === 'finished')).toBe(false);
  });
});

describe('what adds up', () => {
  it('is counted whether anything asks for it or not: seeds and meat, bites, sleep and journeys', () => {
    const { w, a } = world_(2), host = w.host as unknown as { hasHappened(h: unknown, own: undefined, nowMs: number): void }, who = a.own.life.name;
    a.bring(seed(0));
    host.hasHappened({ what: 'delivered', who, thing: pieceName(7), to: 'n:0' }, undefined, w.t);
    host.hasHappened({ what: 'travelled', who, from: 'b:kealia.0', to: 'b:poipu.0' }, undefined, w.t);
    a.put(HOME);
    (a.own.pose as unknown as { repose: number }).repose = 2;
    w.run(10);
    expect(a.own.profile.tally).toMatchObject({ delivered: 2, seeds: 1, meat: 1, journeys: 1 });
    expect(a.own.profile.tally.slept).toBeCloseTo(10, 0);
  });
});

it('costs next to nothing: 32 players with five of them each, twenty times a second', () => {
  const keeper = new QuestKeeper({ reward: () => {}, happened: () => {}, hungry: () => {}, changed: () => {}, counted: () => {} }), worldMs = 4 * LONG + 60_000;
  const passed: Passed = { seconds: 0.05, worldMs, at: beside(HOME, 90), height: 200, region: 'kealia', mode: 'surface', lying: false, holds: false, asleep: false, active: true, walked: 0.4, flown: 0 };
  const all = Array.from({ length: 32 }, (_, i): Quester => ({ id: `a${i}`, life: newLife(`a${i}`, 'worker', null, 'n:0'), profile: { ...newProfile(), school: BEFORE, quests: INTRO.map(({ id }) => ({ id, revision: 1, nest: 'n:0', done: 9, status: 'done', counted: [] })) } }));
  for (const her of all) {
    keeper.greet(her, 'n:0');
    keeper.pass(her, passed);
    for (const [layer, place] of [['local', 'n:0'], ['regional', 'kealia']] as const) for (const b of boardOf(layer, place, 4, false)) keeper.take(her, b.name, worldMs);
    expect(her.profile.rounds).toHaveLength(5);
  }
  const second = (): void => { for (let i = 0; i < 20; i += 1) for (const her of all) keeper.pass(her, passed); };
  for (let i = 0; i < 60; i += 1) second();
  const began = performance.now();
  for (let i = 0; i < 300; i += 1) second();
  // ms for a second of everybody's time.
  expect((performance.now() - began) / 300).toBeLessThan(2);
});
