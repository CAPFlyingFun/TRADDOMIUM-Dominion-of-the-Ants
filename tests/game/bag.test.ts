/** Her bag, what the animals that are hers carry, and the store of a nest: one limit for jaws and bag, nothing lost and nothing doubled, saved, and the same for everybody. And the bell when food or water is far away. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { BAG, bearsOf, heapsOf, liftsOf, mgOf, readBag, whyNotIn, type Item } from '../../src/game/bag/bag';
import { newBody } from '../../src/game/ants/body';
import type { Living } from '../../src/game/ants/kinds';
import { rateOf } from '../../src/game/ants/stamina';
import { trained } from '../../src/game/life/stats';
import { burdenOf, mostFor, packFor, speedOf, speedWith } from '../../src/game/carry/weight';
import { onKeys } from '../../src/game/controls/Controls';
import { loadedWords } from '../../src/game/controls/BagPage';
import { leadOf, type Before } from '../../src/game/controls/interact';
import { bearsWords } from '../../src/game/aim/words';
import { nameOf } from '../../src/game/ground/thingName';
import { LOOK } from '../../src/game/ground/things';
import { farOffWords, FarOff, hasOf, spanWords } from '../../src/game/guide/FarOff';
import { die, live } from '../../src/game/life/needs';
import { grownLife, readLife, xpFor, type Life } from '../../src/game/life/life';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { countOf, type StatId } from '../../src/game/life/points';
import { Tamer } from '../../src/game/tame/Tamer';
import { spendable } from '../../src/game/tame/bonus';
import { WAYS_TO_SPREAD } from '../../src/game/tame/contract';
import { sharesOf, spread } from '../../src/game/tame/spread';
import { CREATURE_KEYS } from '../../src/game/wild/species';
import { beingOf } from '../../src/game/wild/being';
import type { Wilds } from '../../src/game/wild/Wilds';
import { gainedBy, keptRecruited, readRecruited, spareOf, type Recruited } from '../../src/game/life/recruited';
import { siteOf } from '../../src/game/nest/catalog';
import { readAsk } from '../../src/game/life/happenings';
import { readThing, spotOf } from '../../src/game/net/things';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { eatsOwn } from '../../src/game/tame/own';
import { v3 } from '../../src/game/vec';
import { Room as Yard } from './carryRig';
import { Room } from './netRig';

const S = DEFAULT_SETTINGS, thing = (i: number): string => nameOf(1, 4, 5, i), item = (i: number, mg = 2, look: number = LOOK.stone): Item => ({ name: thing(i), mg, look });
const meat = (n: number, mg = 30): Item => ({ name: `m:${n}`, mg, look: LOOK.meat, piece: { of: 'housefly', mg, worth: 60 } });

describe('weight', () => {
  const her = { kind: 'worker', growth: 1 } as const;

  it('jaws and inventory are two stats: twice as much in the one to begin with, and points in either do nothing for the other', () => {
    const soldier = { kind: 'soldier', growth: 1 } as const, flyer = { kind: 'flyer', growth: 1 } as const, all = (ant: Living): number[] => [mostFor(ant, S), packFor(ant, S)];
    expect([all(her), all(soldier), all(flyer)]).toEqual([[40, 80], [60, 120], [12, 24]]);
    const young = all({ ...her, growth: 0.3 });
    expect(young[1]).toBeCloseTo(2 * young[0]);
    expect(all({ ...her, points: { carry: 5 } })).toEqual([expect.closeTo(40 * trained({ points: { carry: 5 } }, 'carry')), 80]);
    expect(all({ ...her, points: { pack: 5 } })).toEqual([40, expect.closeTo(80 * trained({ points: { pack: 5 } }, 'pack'))]);
    // What lies in the one takes nothing from the other.
    expect(mostFor({ ...her, bag: 80 }, S)).toBe(40);
  });

  it('both slow her together, and tire her when she runs', () => {
    const full = { ...her, bag: 80 }, jaws = speedWith(40, her, S), bag = speedOf(0, [full], S);
    expect(speedOf(0, [her], S)).toBe(1);
    expect(jaws).toBeCloseTo(0.75);
    expect([bag < 1, bag > jaws, speedOf(40, [full], S)]).toEqual([true, true, expect.closeTo(jaws * bag)]);
    expect([burdenOf(0, her, S), burdenOf(40, full, S)]).toEqual([0, 1]);
    const body = newBody('worker', world(0, 0), 0), rate = rateOf(body, 1, S), rest = rateOf(body, 0, S);
    body.burden = 1;
    expect(rateOf(body, 1, S)).toBeCloseTo(1.5 * rate);
    expect(rateOf(body, 0, S)).toBe(rest);
  });

  it('nothing bulky and nothing too heavy goes in, and food does', () => {
    const why = (look: number, size: number, mg: number, room = 40, has = 0): string => whyNotIn({ look, size, mg }, her, room, has, S);
    expect([why(LOOK.stone, 0.1, 3), why(LOOK.seed, 0.1, 3), why(LOOK.meat, 0.1, 3)]).toEqual(['', '', '']);
    expect(why(LOOK.wood, 1.5, 3)).toMatch(/bulky/);
    expect([why(LOOK.meat, 1.5, 29), why(LOOK.meat, 1.5, 41)]).toEqual(['', expect.stringMatching(/heavy/)]);
    expect(why(LOOK.stone, 0.1, 12, 10)).toMatch(/heavy/);
    expect(why(LOOK.stone, 0.1, 1, 10, BAG.most)).toMatch(/full/);
  });

  it('an animal bears by the square of its size, as an ant does, and some nothing', () => {
    const wolf = bearsOf({ species: 'wolf-spider', size: 1 }, {}, S);
    expect(wolf).toBeGreaterThan(mostFor(her, S));
    expect(wolf).toBeCloseTo(2 * liftsOf({ species: 'wolf-spider', size: 1 }, {}, S));
    expect(bearsOf({ species: 'wolf-spider', size: 2 }, {}, S)).toBeCloseTo(4 * wolf);
    expect(bearsOf({ species: 'wolf-spider', size: 1 }, { pack: 10 }, S)).toBeGreaterThan(wolf);
    expect([bearsOf({ species: 'aphid', size: 1 }, {}, S), bearsOf({ species: 'dragon', size: 1 }, {}, S)]).toEqual([0, 0]);
  });

  it('is said in words', () => {
    expect(loadedWords(12, 40)).toBe('12 / 40 mg · 30%');
    expect([bearsWords(40), bearsWords(40, { jaws: 12.3, bag: 30, pack: 80 }), bearsWords(40, { jaws: 0, bag: 30, pack: 80 })]).toEqual(['Carry 40 mg', 'Carry 13 / 40 mg', 'Items 30 / 80 mg']);
    expect(heapsOf([item(1), item(2, 3), item(3, 1, LOOK.wood)]).map(({ look, mg, names }) => [look, mg, names.length])).toEqual([[LOOK.stone, 5, 2], [LOOK.wood, 1, 1]]);
  });
});

describe('off the wire and out of a save', () => {
  it('only what makes sense, each once, and no more than there is room for', () => {
    expect(readBag([item(1), item(1), { name: 'x', mg: 1, look: 2 }, { ...item(2), mg: -1 }, { name: 'm:3', mg: 2, look: 10 }, meat(4)])).toEqual([item(1), meat(4)]);
    expect(readBag(Array.from({ length: 60 }, (_, i) => item(i)))).toHaveLength(BAG.most);
    expect(readBag('no')).toEqual([]);
  });

  it('a life and an animal keep theirs, and those from before have none', () => {
    const life = grownLife('a1', 'worker');
    expect('bag' in (readLife(JSON.parse(JSON.stringify(life))) as Life)).toBe(false);
    life.bag = [item(1)];
    expect(readLife(JSON.parse(JSON.stringify(life)))?.bag).toEqual([item(1)]);
    const own = { id: 'o:1', owner: 'p-anna01', species: 'wolf-spider', name: 'Shadow', home: 'n:0', steered: 'itself', since: 0, size: 1, points: { wild: {}, bonus: {}, earned: {} }, life: {}, abilities: [] };
    expect(readRecruited({ ...own, bag: [meat(1)] })?.bag).toEqual([meat(1)]);
    expect('bag' in (readRecruited(own) as Recruited)).toBe(false);
  });

  it('what a phone asks for is read piece by piece', () => {
    expect(readAsk({ ask: 'bag', does: 'in', thing: thing(1), mg: 2, look: 2 })).toEqual({ ask: 'bag', does: 'in', thing: thing(1), mg: 2, look: 2 });
    for (const bad of [{ does: 'in', thing: 'a1', mg: 2, look: 2 }, { does: 'in', thing: thing(1), mg: Infinity, look: 2 }, { does: 'gives', names: [thing(1)], with: 'a2' }, { does: 'out', names: [], at: [0, 0, 0, 0] }, { does: 'flies' }]) expect(readAsk({ ask: 'bag', ...bad })).toBeNull();
    expect(readThing({ name: thing(1), n: 3, off: true })).toEqual({ name: thing(1), n: 3, off: true });
  });
});

describe('an animal that carries its own food', () => {
  const one = (food: number, bag: readonly Item[]): Recruited => ({ id: 'o:1', owner: 'p-a', species: 'wolf-spider', size: 1, steered: 'itself', life: { food }, bag } as unknown as Recruited);
  it('eats of it when it is hungry, one piece at a time, and never a pebble', () => {
    const it = one(0.3, [item(1), meat(1), meat(2)]);
    expect(eatsOwn(it)?.name).toBe('m:1');
    expect(it.life.food).toBeGreaterThan(0.3);
    expect(it.bag).toHaveLength(2);
    expect(eatsOwn(one(0.9, [meat(1)]))).toBeNull();
    expect(eatsOwn(one(0.1, [item(1)]))).toBeNull();
  });
});

describe('the pill', () => {
  const before: Before = { repose: 'up', caught: false, tends: null, foe: false, holds: false, flying: false, eat: null, eatDim: false, eatStore: false, grab: 'ready', cuts: false, stores: false, collects: true };
  const verbs = (more: Partial<Before>): (string | undefined)[] => { const { main, other } = leadOf({ ...before, ...more }); return [main.verb, other?.verb]; };
  it('is Collect beside Carry and beside Drop, and gives way to food, to a foe, and to what can’t go in', () => {
    expect(verbs({})).toEqual(['grab', 'collect']);
    expect(verbs({ grab: 'full' })).toEqual(['drop', 'collect']);
    expect(verbs({ collects: false })).toEqual(['grab', undefined]);
    expect(verbs({ eat: 'drink' })).toEqual(['drink', 'grab']);
    expect(verbs({ foe: true })).toEqual(['strike', undefined]);
    expect(verbs({ grab: 'none' })).toEqual(['strike', undefined]);
    // On a keyboard Carry stays on the second key.
    const keys = (more: Partial<Before>): string[] => onKeys(leadOf({ ...before, ...more })).map((c) => c.verb);
    expect([keys({}), keys({ grab: 'full' }), keys({ collects: false }), keys({ eat: 'drink' })]).toEqual([['collect', 'grab'], ['collect', 'drop'], ['grab'], ['drink', 'grab']]);
  });
});

describe('the bell', () => {
  it('rings for what is far, with how far, how long that takes and how long hers lasts, and never for what is near', () => {
    expect(farOffWords('water', 400, { what: 'Dew', far: 30 }, 5)).toBe('');
    expect(farOffWords('water', 400, { what: 'Dew', far: 800 }, 5)).toBe('🔔 Water is far away: Dew · 8.0 m · about 3:20. Yours lasts 6:40');
    expect(farOffWords('food', 100, { what: 'Nectar', far: 800 }, 5)).toMatch(/may run out of food before/);
    expect(farOffWords('food', 100, null, 5)).toMatch(/none is known/);
    expect([spanWords(5), spanWords(3725)]).toEqual(['0:05', '1:02:05']);
  });

  it('only below 30 % with her reserve counted, once, and again when she has had some', () => {
    const life = grownLife('a1', 'worker'), bell = new FarOff(), rings = (s: number): number => { let n = 0; for (let t = 0; t < s; t += 1) if (bell.update(life, 5, 1, () => ({ what: 'Dew', far: 5000 })) !== '') n += 1; return n; };
    life.water = 0.35;
    expect(rings(20)).toBe(0);
    life.water = 0.2;
    life.crop.push({ kind: 'water', amount: 1e3 });
    expect(rings(20)).toBe(0);
    life.crop.length = 0;
    expect(rings(60)).toBe(1);
    life.water = 0.6;
    expect(rings(10)).toBe(0);
    life.water = 0.2;
    expect(rings(10)).toBe(1);
  });

  it('reckons as her hunger does', () => {
    const life = grownLife('a1', 'worker');
    life.food = 0.2;
    const { lasts } = hasOf(life, 'food');
    live(life, lasts - 5);
    expect(life.food).toBeGreaterThan(0);
    live(life, 10);
    expect(life.food).toBe(0);
  });
});

describe('in a room', () => {
  it('what she collects is gone for everybody, what she drops lies there for everybody, and it is so after a restart', async () => {
    const room = new Room(), a = room.phone('p-anna01'), b = room.phone('p-ben001');
    await room.run(3000);
    const her = { most: packFor({ kind: a.link.life.caste, growth: a.link.life.growth, speciesId: a.link.life.speciesId }, S) }, square = [Math.floor(a.body!.at.wx / 16), Math.floor(a.body!.at.wz / 16)] as const, names = [3, 4, 5].map((i) => nameOf(1, square[0], square[1], i));
    for (const name of names) a.link.ask({ ask: 'bag', does: 'in', thing: name, mg: her.most * 0.4, look: LOOK.stone });
    await room.run(600);
    // The third is one too heavy.
    expect(a.link.life.bag?.map(({ name }) => name)).toEqual(names.slice(0, 2));
    for (const p of [a, b]) expect(names.map((n) => p.link.things.get(n)?.off)).toEqual([true, true, undefined]);
    // Nobody else gets it.
    b.link.ask({ ask: 'bag', does: 'in', thing: names[0], mg: 15, look: LOOK.stone });
    await room.run(400);
    expect(b.link.life.bag).toBeUndefined();
    room.restart(room.host.save(room.t));
    await room.run(6000);
    expect(mgOf(a.link.life.bag)).toBeCloseTo(her.most * 0.8);
    expect(b.link.things.get(names[0])?.off).toBe(true);
    a.link.ask({ ask: 'bag', does: 'out', names, at: spotOf(a.body!.at.wx, a.body!.height, a.body!.at.wz, v3(0, 1, 0), v3(0, 0, 1)) });
    await room.run(600);
    expect(a.link.life.bag).toBeUndefined();
    for (const p of [a, b]) for (const n of names.slice(0, 2)) expect(p.link.things.get(n)).toMatchObject({ at: expect.any(Array) as unknown });
  }, 60_000);

  it('the store of a nest is for all who live there, from nearby', async () => {
    const room = new Room(), a = room.phone('p-anna01'), b = room.phone('p-ben001');
    await room.run(3000);
    const members = (room.host as unknown as { members: Map<string, { life: Life; pose: { x: number; z: number } }> }).members, her = members.get('p-anna01')!, nest = her.life.home as string;
    her.life.bag = [item(1), item(2)];
    members.get('p-ben001')!.life.home = nest;
    a.link.ask({ ask: 'bag', does: 'gives', names: [thing(1)], with: nest });
    a.link.ask({ ask: 'bag', does: 'gives', names: [thing(1)], with: 'n:3' });
    await room.run(600);
    const site = siteOf(nest)!, isNear = Math.hypot(a.body!.at.wx - site.at.wx, a.body!.at.wz - site.at.wz) <= BAG.near + 5;
    expect(b.link.stores.get(nest)?.length ?? 0).toBe(isNear ? 1 : 0);
    expect((a.link.life.bag?.length ?? 0) + (b.link.stores.get(nest)?.length ?? 0)).toBe(2);
    expect(isNear).toBe(true);
    b.link.ask({ ask: 'bag', does: 'takes', names: [thing(1)], with: nest });
    await room.run(600);
    expect([b.link.life.bag?.length, a.link.stores.get(nest)?.length ?? 0]).toEqual([1, 0]);
  }, 60_000);

  it('dying she leaves it where she lies', async () => {
    const room = new Room({ alone: true }), a = room.phone('p-anna01');
    await room.run(3000);
    const her = (room.host as unknown as { members: Map<string, { life: Life }> }).members.get('p-anna01')!;
    her.life.bag = [item(1), item(2)];
    a.link.tryOut({ die: true });
    await room.run(1500);
    expect(a.link.life.bag).toBeUndefined();
    const at = [1, 2].map((i) => a.link.things.get(thing(i))?.at);
    expect(at.every((s) => s !== undefined)).toBe(true);
    expect(at[0]).not.toEqual(at[1]);
    die(her.life);
  }, 60_000);
});

describe('points of one that is hers', () => {
  const owner = { id: 'a1', player: 'p-anna01', life: grownLife('a1', 'worker') }, S2 = { ...S, tameXp: 1 };
  const tamed = (level: number, well: number, settings = S2) => {
    const told: string[] = [], tamer = new Tamer({
      wild: { seed: 1, leftOf: () => 1 } as unknown as Wilds, settings: () => settings, most: () => 100, holds: () => null, eaten: () => undefined, leaves: () => undefined, trusts: () => undefined, hers: () => undefined, won: () => undefined, no: (_, w) => void told.push(w),
    }), it = beingOf(WORLD_SEED, 'i:wolf-spider:12.-7.3', 0, S)!;
    tamer.wins(owner, { ...it, level, wild: { health: level - 1 } }, well, 0);
    return { tamer, one: tamer.of(owner.player)[0] };
  };
  const grows = (tamer: Tamer, one: Recruited, levels: number): void => {
    one.at = { x: 0, y: 0, z: 0 };
    for (let n = 0; gainedBy(one) < levels && n < 1e4; n += 1) tamer.learns(owner, xpFor(gainedBy(one) + 1), () => true, 0);
  };

  it('level 50 that becomes 75 has 25 to spend, and 60 when it has come to 110, and none is ever there twice', () => {
    const { tamer, one } = tamed(50, 1);
    expect([one.life.level, spareOf(one), one.points.wild, one.points.bonus]).toEqual([75, 25, { health: 49 }, {}]);
    expect(tamer.trains(owner, one.id, { bite: 20, pack: 5 }, 0)).toBe('');
    expect([spareOf(one), one.life.level, one.points.earned]).toEqual([0, 75, { bite: 20, pack: 5 }]);
    expect(tamer.trains(owner, one.id, { bite: 1 }, 0)).toMatch(/No points/);
    grows(tamer, one, 35);
    expect([one.life.level, spareOf(one), spareOf(one) + countOf(one.points.earned)]).toEqual([110, 35, 60]);
    expect(one.points.wild).toEqual({ health: 49 });
    // And so it is after a save.
    const again = readRecruited(JSON.parse(JSON.stringify(keptRecruited(one))))!;
    expect([again.life.level, spareOf(again), gainedBy(again), again.given]).toEqual([110, 35, 35, 25]);
  });

  it('how many levels it gets and may gain is the world’s to say', () => {
    expect(tamed(50, 1, { ...S2, tameBonus: 200 }).one.life.level).toBe(150);
    expect(tamed(50, 0.5).one.life.level).toBe(62);
    const { tamer, one } = tamed(50, 1, { ...S2, tameLevels: 3 });
    grows(tamer, one, 3);
    tamer.learns(owner, 1e6, () => true, 0);
    expect([gainedBy(one), one.life.xp]).toEqual([3, 0]);
    const none = tamed(50, 1, { ...S2, tameXp: 0 });
    none.one.at = { x: 0, y: 0, z: 0 };
    expect(none.tamer.learns(owner, 1e6, () => true, 0)).toEqual([]);
  });

  it('Joshua’s example: 100 in the wild, 90 % well, 45 on top, and 65 in all after twenty more', () => {
    const { tamer, one } = tamed(100, 0.9);
    expect([one.life.level, spareOf(one)]).toEqual([145, 45]);
    grows(tamer, one, 20);
    expect([one.life.level, spareOf(one), one.points.wild]).toEqual([165, 65, { health: 99 }]);
  });

  it('left to the game they go by what its species is good at, all of them and each once, and always alike', () => {
    for (const species of CREATURE_KEYS) for (const way of WAYS_TO_SPREAD) for (const many of [0, 1, 7, 45, 150]) {
      const on = spread(many, species, way);
      expect(countOf(on), `${species} ${way} ${many}`).toBe(many);
      expect(Object.keys(on).every((id) => spendable(species).includes(id as StatId))).toBe(true);
      expect(spread(many, species, way)).toEqual(on);
    }
    const wolf = sharesOf('wolf-spider', 'natural'), stag = sharesOf('stag-beetle', 'natural'), scout = sharesOf('cane-spider', 'scout'), hauls = sharesOf('stag-beetle', 'transport');
    expect(wolf.bite!).toBeGreaterThan(stag.bite!);
    expect(stag.pack! + stag.carry!).toBeGreaterThan(wolf.pack! + wolf.carry!);
    expect(scout.stamina!).toBeGreaterThan(0.5);
    expect(hauls.pack!).toBeGreaterThan(sharesOf('stag-beetle', 'combat').pack!);
    const { tamer, one } = tamed(50, 1);
    expect(tamer.spreads(owner, one.id, 'natural', 0)).toBe('');
    expect([spareOf(one), countOf(one.points.earned), one.points.wild, one.life.level]).toEqual([0, 25, { health: 49 }, 75]);
    expect(tamer.spreads(owner, one.id, 'natural', 0)).toMatch(/No points/);
  });

  it('what was dealt by chance before v3.0.101 can be taken back once, and nothing else changes', () => {
    const { tamer, one } = tamed(50, 1);
    // As it stands in a save of v3.0.100, with three levels gained since then and spent.
    Object.assign(one, { given: undefined, points: { wild: { health: 49 }, bonus: { bite: 20, stamina: 5 }, earned: { health: 3 } } });
    one.life.level = 78;
    one.life.xp = 12;
    const who = [one.id, one.owner, one.name, one.species, one.born];
    expect([spareOf(one), gainedBy(one)]).toEqual([0, 3]);
    expect(tamer.anew(owner, one.id, 0)).toBe('');
    expect([spareOf(one), gainedBy(one), one.points, one.life.level, one.life.xp]).toEqual([25, 3, { wild: { health: 49 }, bonus: {}, earned: { health: 3 } }, 78, 12]);
    expect([one.id, one.owner, one.name, one.species, one.born]).toEqual(who);
    expect(tamer.anew(owner, one.id, 0)).toMatch(/nothing/);
    expect(tamer.anew({ ...owner, player: 'p-ben001' }, one.id, 0)).toMatch(/nothing/);
    const again = readRecruited(JSON.parse(JSON.stringify(keptRecruited(one))))!;
    expect([spareOf(again), again.life.level, gainedBy(again), again.points.bonus]).toEqual([25, 78, 3, {}]);
    expect(tamer.trains(owner, one.id, { bite: 25 }, 0)).toBe('');
    expect(tamer.trains(owner, one.id, { bite: 1 }, 0)).toMatch(/No points/);
  });

  it('a phone asks for either in a word', () => {
    expect([readAsk({ ask: 'train', who: 'o:1', way: 'natural' }), readAsk({ ask: 'train', who: 'o:1', anew: true }), readAsk({ ask: 'train', who: 'o:1', way: 'all of it' }), readAsk({ ask: 'train', who: 'a1', way: 'natural' })]).toEqual([{ ask: 'train', who: 'o:1', way: 'natural' }, { ask: 'train', who: 'o:1', anew: true }, null, null]);
  });

  it('nothing goes into what it has no use for, and one from before keeps what was dealt to it and has nothing to spend', () => {
    const { tamer, one } = tamed(50, 1);
    expect(tamer.trains(owner, one.id, { water: 1 }, 0)).toMatch(/no use/);
    expect(tamer.trains(owner, one.id, { bite: 26 }, 0)).toMatch(/only 25/);
    const old = readRecruited({ ...JSON.parse(JSON.stringify(one)), given: undefined, points: { wild: { health: 49 }, bonus: { bite: 25 }, earned: {} } })!;
    expect([old.life.level, spareOf(old), gainedBy(old), old.points.bonus]).toEqual([75, 0, 0, { bite: 25 }]);
  });
});

describe('with a real ground', () => {
  it('a small stone goes into her bag from the ground and out of her jaws, is gone from the ground, weighs on her, and lies there again', async () => {
    const yard = new Yard(true, 1), p = await yard.join('p-anna01', { kind: 'worker' }), stones = p.things(({ look, size, mg }) => look === LOOK.stone && size < 0.2 && mg > 1 && mg < 15).slice(0, 2);
    expect(stones).toHaveLength(2);
    await p.grab(stones[0]);
    expect(p.loads.collects(S)).toBe(true);
    expect(p.loads.collect(S)).toBe('');
    await yard.run(0.6);
    expect([p.loads.carrying, p.link.life.bag?.[0].name]).toEqual(['', stones[0].name]);
    expect(p.link.life.bag?.[0].mg).toBeCloseTo(stones[0].mg, 1);
    p.her.bag = mgOf(p.link.life.bag);
    expect(p.loads.speed(S)).toBeLessThan(1);
    const { cx, cz } = { cx: stones[0].home.wx, cz: stones[0].home.wz };
    p.stand(world(cx + 1, cz + 1));
    p.link.ask({ ask: 'bag', does: 'out', names: [stones[0].name], at: p.loads.beforeHer });
    await yard.run(0.6);
    const place = p.placeOf(stones[0].name)!;
    expect(Math.hypot(place.wx - p.her.at.wx, place.wz - p.her.at.wz)).toBeLessThan(1);
  }, 60_000);
});
