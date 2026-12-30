// @vitest-environment jsdom
/** The points she has earned: what she may do with them and when, what one of them does wherever it is asked for, that the host has the last word, and that nobody who played before loses anything by it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody, type AntBody } from '../../src/game/ants/body';
import growth from '../../src/game/data/growth.json';
import { bodyLength, flightSpeedOf, hopHeightOf, sprintSpeedOf, topSpeedOf } from '../../src/game/ants/kinds';
import { SPECIES_IDS, type SpeciesId } from '../../src/game/ants/species';
import { rateOf, spend } from '../../src/game/ants/stamina';
import { FIRST_WORLD, loadGame } from '../../src/game/app/savedGame';
import { Roster } from '../../src/game/app/roster';
import { mostFor, strengthOf } from '../../src/game/carry/weight';
import { mateName } from '../../src/game/colony/contract';
import { holdsFor } from '../../src/game/fight/grip';
import { biteOf } from '../../src/game/fight/prey';
import { guardName } from '../../src/game/guard/contract';
import { pieceFor } from '../../src/game/harvest/piece';
import { cropSpace, inCrop } from '../../src/game/life/crop';
import { readAsk } from '../../src/game/life/happenings';
import { grownLife, newLife, pointsLeft, readLife, xpFor, type Life } from '../../src/game/life/life';
import { MyLife } from '../../src/game/life/MyLife';
import { insectName } from '../../src/game/life/names';
import { STAT_IDS, type Points, type StatId } from '../../src/game/life/points';
import { levelWords, RESETS, spendPoints, takeBack, whyNoReset, whyNotSpend, withPoints } from '../../src/game/life/spending';
import { mostOf, statOf, statsOf, trained } from '../../src/game/life/stats';
import { Merits } from '../../src/game/merit/Merits';
import { nameOf, spanOf } from '../../src/game/ground/thingName';
import type { RoomSave } from '../../src/game/net/Host';
import { openLocalWorld, type WorldLink } from '../../src/game/net/link';
import { STEPS_PER_CM } from '../../src/game/net/pose';
import { holdFor, readThing, type Holder } from '../../src/game/net/things';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { groundHeight, OUTSIDE, Room, settle, type Phone } from './netRig';
import { Talk, type Player } from './questRig';

const WORM = insectName('earthworm', 9, -4, 1), JOSHUA = 'p-joshua0001';
/** Level 6 has earned five. */
const six = (points: Points = {}, more: Partial<Life> = {}): Life => ({ ...grownLife('a1', 'worker', 'p-anna', 'n:0'), level: 6, points: { ...points }, ...more });

describe('the rule', () => {
  it('is one point a level, as many of them at once as she likes, and never one she hasn’t earned', () => {
    const life = six({ health: 2 });
    expect([whyNotSpend(life, { bite: 3 }), whyNotSpend(life, { bite: 1, carry: 2 })]).toEqual(['', '']);
    expect([whyNotSpend(life, {}), whyNotSpend(life, { bite: 2, carry: 2 })]).toEqual(['Choose a stat first', 'You have only 3 points to spend']);
    spendPoints(life, { bite: 1, health: 2 });
    expect([life.points, pointsLeft(life), whyNotSpend(life, { food: 1 })]).toEqual([{ health: 4, bite: 1 }, 0, 'No points left. Every new level gives you one']);
    expect(whyNotSpend(six({}, { level: 1 }), { food: 1 })).toMatch(/No points left/);
  });

  it('lets nobody do either who is dead, or still in the tutorial anthill', () => {
    for (const [life, learning] of [[six({ bite: 1 }, { health: 0 }), false], [six({ bite: 1 }), true]] as const) for (const why of [whyNotSpend(life, { bite: 1 }, learning), whyNoReset(life, learning)]) expect(why).not.toBe('');
    expect([whyNotSpend(six({ bite: 1 }), { bite: 1 }), whyNoReset(six({ bite: 1 }))]).toEqual(['', '']);
  });

  it('gives all of them back once in her life, when there is anything to give back', () => {
    const life = six();
    expect([RESETS, whyNoReset(life)]).toEqual([1, 'You haven’t spent any points yet']);
    spendPoints(life, { water: 5 });
    takeBack(life);
    expect([life.points, life.resets, pointsLeft(life)]).toEqual([{}, 1, 5]);
    spendPoints(life, { food: 2 });
    expect(whyNoReset(life)).toBe('You’ve taken your points back before');
  });

  it('leaves half full half full, and no more in her crop than there is room for', () => {
    const life = six({ food: 5 }, { health: 0.5, stamina: 0.4, food: 0.3, water: 0.2 }), space = cropSpace(life);
    life.crop.push({ kind: 'honeydew', amount: space * 0.75 }, { kind: 'water', amount: space * 0.25 });
    takeBack(life);
    expect([life.health, life.stamina, life.food, life.water]).toEqual([0.5, 0.4, 0.3, 0.2]);
    expect(cropSpace(life)).toBeLessThan(space);
    expect([inCrop(life), inCrop(life, 'honeydew')]).toEqual([expect.closeTo(cropSpace(life), 6), expect.closeTo(cropSpace(life) * 0.75, 6)]);
    // Where there is room for all of it, all of it stays.
    const few = six({ food: 5 });
    few.crop.push({ kind: 'water', amount: 10 });
    takeBack(few);
    expect(few.crop).toEqual([{ kind: 'water', amount: 10 }]);
  });

  it('is asked for in words that make sense, all of it or nothing', () => {
    expect(readAsk({ ask: 'spend', on: { health: 3, bite: 1 } })).toEqual({ ask: 'spend', on: { health: 3, bite: 1 } });
    expect(readAsk({ ask: 'respec', on: 7 })).toEqual({ ask: 'respec' });
    for (const on of [undefined, null, 'health', 3, [], ['health'], {}, { health: 0 }, { health: -1 }, { health: 1.5 }, { health: '3' }, { health: null }, { speed: 1 }, { health: 1, speed: 1 }, { health: 1, bite: -1 }, { health: 2 ** 60 }, JSON.parse('{"__proto__":1}'), { toString: 1 }]) {
      expect(readAsk({ ask: 'spend', on }), JSON.stringify(on)).toBeNull();
    }
  });

  it('says what a new level brought, and how it would be with them', () => {
    expect([levelWords(six()), levelWords(six({ bite: 4 })), levelWords(six({ bite: 5 })), levelWords(six(), true)]).toEqual(['Level 6 · 5 points to spend', 'Level 6 · 1 point to spend', 'Level 6', 'Level 6']);
    const life = six({ bite: 1 }), then = withPoints(life, { bite: 1, carry: 1 });
    expect([then.points, life.points]).toEqual([expect.objectContaining({ bite: 2, carry: 1 }), { bite: 1 }]);
  });
});

describe('what a point does', () => {
  const s = DEFAULT_SETTINGS, all = Object.fromEntries(STAT_IDS.map((id) => [id, 8])) as Points;
  const ant = (kind: 'worker' | 'flyer', points: Points, growth = 1): AntBody => Object.assign(newBody(kind, world(0, 0), 0), { growth, speciesId: 'solenopsis-geminata' as const, points });

  it('is the same wherever the stat is asked for: in her bars, her jaws, her grip, on her back and in her breath', () => {
    for (const growth of [0, 0.55, 1]) {
      const plain = ant('worker', {}, growth), her = ant('worker', all, growth), times = (id: StatId): number => trained({ points: all }, id), more = (of: (who: AntBody) => number, id: StatId, digits = 6): void => expect(of(her) / of(plain), `${id} at ${growth}`).toBeCloseTo(times(id), digits);
      more((who) => mostOf(who, 'health'), 'health');
      more(biteOf, 'bite');
      more((who) => holdsFor(who, 1, 1, s), 'bite');
      more((who) => mostFor(who, s), 'carry');
      more((who) => pieceFor(who, 'earthworm', 1e9, s)!.piece.mg, 'carry', 2);
      more((who) => mostOf(who, 'food'), 'food');
      more((who) => cropSpace({ caste: 'worker', growth, points: who.points! }), 'food');
      more((who) => mostOf(who, 'water'), 'water');
      for (const effort of [0, 1, 'fly', 'climb'] as const) more((who) => 1 / rateOf(who, effort, s), 'stamina');
      for (const who of [plain, her]) spend(who, 0.2);
      expect((1 - plain.stamina) / (1 - her.stamina)).toBeCloseTo(times('stamina'), 6);
      // The one record of all six says the same.
      const life = { ...grownLife('a1', 'worker', null, null, 'solenopsis-geminata'), growth, points: all };
      expect(statsOf(life)).toEqual(Object.fromEntries(STAT_IDS.map((id) => [id, statOf(her, id)])));
    }
  });

  it('is nothing for how fast she is, on foot or in the air, how far she hops or how big she is', () => {
    const plain = ant('flyer', {}), her = ant('flyer', all);
    for (const of of [sprintSpeedOf, flightSpeedOf, topSpeedOf, hopHeightOf, bodyLength]) expect(of(her, s)).toBe(of(plain, s));
  });

  it('is less with each one, and never more than its most', () => {
    for (const id of STAT_IDS) {
      const at = (n: number): number => statOf(ant('worker', { [id]: n }), id), one = at(1) - at(0);
      expect(at(2) - at(1), id).toBeLessThan(one);
      expect(at(2) - at(1), id).toBeGreaterThan(0);
      expect(at(100_000), id).toBeCloseTo(at(0) * growth.points[id].most, 6);
    }
  });
});

describe('the host', () => {
  const level = (p: Player, n: number): void => { p.own.life.level = n; };

  it('puts in what she asks for, writes it down, and does nothing at all about what she can’t have', () => {
    const w = new Talk({ alone: false, bornAs: 1 }), a = w.join('p-anna'), b = w.join('p-ben');
    level(a, 6);
    level(b, 6);
    const was = { ...a.own.life };
    a.ask({ ask: 'spend', on: { health: 2, bite: 1 } });
    expect([a.own.life.points, b.own.life.points, a.no]).toEqual([{ health: 2, bite: 1 }, {}, []]);
    expect(a.own.life).toMatchObject({ health: was.health, stamina: was.stamina, food: was.food, water: was.water, level: 6, xp: was.xp, growth: 1 });
    a.ask({ ask: 'spend', on: { carry: 3 } });
    // Each half of it could be had. Both can't, and so neither is.
    a.ask({ ask: 'spend', on: { carry: 2, bite: 2 } });
    for (const on of [{ carry: -1 }, { speed: 1 }, 'carry']) a.say({ kind: 'ask', ask: { ask: 'spend', on } });
    expect([a.own.life.points, a.no]).toEqual([{ health: 2, bite: 1 }, Array(2).fill('You have only 2 points to spend')]);
    w.restart(w.save());
    expect([a.own.life.points, pointsLeft(a.own.life)]).toEqual([{ health: 2, bite: 1 }, 2]);
    a.ask({ ask: 'spend', on: { carry: 2 } });
    a.ask({ ask: 'spend', on: { carry: 1 } });
    expect([a.own.life.points, a.no.at(-1)]).toEqual([{ health: 2, bite: 1, carry: 2 }, expect.stringMatching(/^No points left/)]);
  });

  it('gives them back once, and remembers that when the world was closed', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna');
    level(a, 4);
    a.ask({ ask: 'respec' });
    expect([a.no, 'resets' in a.own.life]).toEqual([['You haven’t spent any points yet'], false]);
    a.ask({ ask: 'spend', on: { stamina: 3 } });
    a.ask({ ask: 'respec' });
    a.ask({ ask: 'spend', on: { water: 2 } });
    expect([a.own.life.points, a.own.life.resets, pointsLeft(a.own.life)]).toEqual([{ water: 2 }, 1, 1]);
    w.restart(w.save());
    a.ask({ ask: 'respec' });
    expect([a.own.life.points, a.own.life.resets, a.no.at(-1)]).toEqual([{ water: 2 }, 1, 'You’ve taken your points back before']);
  });

  it('does neither for one who is dead or learning', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna'), school = new Talk({}, {}).join('p-ben');
    for (const p of [a, school]) level(p, 3);
    a.own.life.health = 0;
    for (const p of [a, school]) p.ask({ ask: 'spend', on: { health: 1 } });
    expect([a.own.life.points, a.no, school.own.life.points, school.no]).toEqual([{}, ['You can’t do that now'], {}, ['The Queen will tell you about your points a little later']]);
  });

  it('counts her bites for as much as they do', () => {
    const w = new Talk({ alone: false, bornAs: 1 }), a = w.join('p-anna'), b = w.join('p-ben', 'soldier'), bit = vi.spyOn(Merits.prototype, 'bit');
    level(a, 40);
    a.ask({ ask: 'spend', on: { bite: 20 } });
    for (const p of [a, b]) p.ask({ ask: 'ability', id: 'bite', does: 'does', target: { on: WORM, place: 12, at: [p.own.pose.x / STEPS_PER_CM, 200, p.own.pose.z / STEPS_PER_CM] }, stamina: 1 });
    const speciesId = SPECIES_IDS[0];
    expect(bit.mock.calls.map(([who, , points]) => [who.id, points])).toEqual([[a.own.life.name, biteOf({ kind: 'worker', growth: 1, speciesId, points: { bite: 20 } })], [b.own.life.name, biteOf({ kind: 'soldier', growth: 1, speciesId })]]);
    bit.mockRestore();
  });
});

describe('two phones', () => {
  it('reckon the same strength for one team, by what each had put into carrying when she took hold', async () => {
    const room = new Room(), a = room.phone('p-anna'), b = room.phone('p-ben', { kind: 'soldier' }), HOLD = holdFor({ at: v3(0.02, 0.05, 0.1), up: v3(0, 1, 0), forward: v3(0, 0, 1), yaw: 0, roll: 0 }, { grip: v3(0.1, -0.02, 0.3), facing: -2.5, over: -1 });
    await room.run(2500);
    const members = (room.host as unknown as { members: Map<string, { life: Life }> }).members;
    for (const id of ['p-anna', 'p-ben']) members.get(id)!.life.level = 30;
    a.link.ask({ ask: 'spend', on: { carry: 12 } });
    await room.run(300);
    const { at } = a.body!, name = nameOf(1, Math.floor(at.wx / spanOf(1)), Math.floor(at.wz / spanOf(1)), 5);
    a.link.grab(name, HOLD);
    b.link.grab(name, HOLD);
    await room.run(400);
    const by = (p: Phone): readonly Holder[] => p.link.things.get(name)?.by ?? [], strength = (p: Phone): number => strengthOf(by(p).map(({ ant, speciesId, grown, carry }) => ({ kind: ant, speciesId, growth: grown ?? 1, points: { carry } })), DEFAULT_SETTINGS);
    expect(by(a).map((h) => [h.ant, h.carry])).toEqual([['worker', 12], ['soldier', undefined]]);
    expect(by(b)).toEqual(by(a));
    const hers = { kind: 'worker', growth: 1, points: a.link.life.points } as const;
    expect([a.link.life.points, strength(a), strength(b)]).toEqual([{ carry: 12 }, ...Array<number>(2).fill(mostFor(hers, DEFAULT_SETTINGS) + mostFor('soldier', DEFAULT_SETTINGS))]);
    expect(strength(a)).toBeGreaterThan(strengthOf(['worker', 'soldier'], DEFAULT_SETTINGS));
  });

  it('take no nonsense for it', () => {
    const thing = (carry: unknown): unknown => ({ name: nameOf(1, 159_442, -57_171, 3), n: 1, by: [{ id: 'a1', ant: 'worker', hold: [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1], carry }] });
    expect(readThing(thing(12))?.by?.[0].carry).toBe(12);
    for (const bad of [0, -4, 1.5, '12', null, 1e9, Infinity]) expect(readThing(thing(bad))?.by?.[0], String(bad)).toEqual({ id: 'a1', ant: 'worker', hold: expect.anything() });
  });
});

describe('nestmates and those who go with her', () => {
  it('are of no species and have spent nothing, and what an older save says of them doesn’t change that', () => {
    for (const name of [mateName('n:0', 3), guardName('a1', 2)]) {
      const plain = statsOf({ caste: 'worker', growth: 1, points: {} });
      expect(statsOf(grownLife(name, 'worker')), name).toEqual(plain);
      // As v3.0.72 to 76 wrote it: the first species of the list, which was like any other.
      const old = readLife({ ...grownLife('a1', 'worker'), name, speciesId: 'solenopsis-invicta' }) as Life;
      expect(['speciesId' in old, statsOf(old)], name).toEqual([false, plain]);
    }
    expect(newLife('a1', 'worker').speciesId).toBe('solenopsis-invicta');
  });
});

// ---- Older saves ----------------------------------------------------------------------------

/** What the real v3.0.71 and v3.0.76 wrote of one and the same ant: she is a Soldier of level 9, not grown yet, with a full crop, quests begun and three who go with her. */
const oldSave = (version: 71 | 76, more: object = {}): RoomSave => {
  const her = (name: string, caste: string, life: object) => ({ name, ...(version === 71 ? {} : { caste, speciesId: 'solenopsis-invicta' }), owner: null, home: 'n:0', growth: 1, level: 1, xp: 0, firsts: [], points: {}, health: 1, stamina: 1, food: 0.999, water: 0.999, crop: [], lived: 3, ...life, species: caste });
  const guards = (['worker', 'worker', 'soldier'] as const).map((ant, i) => ({ n: i + 1, ant, life: her(`g:a1:${i + 1}`, ant, {}), doing: 'escorts', comes: 'home' }));
  const quest = (id: string) => ({ id, revision: 1, nest: 'n:0', done: 0, status: 'open', counted: [] });
  return JSON.parse(JSON.stringify({
    format: 1, at: 4000, lay: 1, bornAt: 1000, creator: JOSHUA, settings: OUTSIDE, joined: 1, things: [], sources: [], remains: { carcasses: [], tunnel: null }, pieces: 0,
    people: [{
      player: JOSHUA, id: 'a1', name: 'Ash', ant: 'soldier', seenAt: 4000, pose: { x: 1_306_151_424, z: -468_342_784, height: 102_400, turn: 3_757_571_583, speed: 0, mode: 0, repose: 0, growth: 158 },
      life: her('a1', 'soldier', { owner: JOSHUA, growth: 0.62, level: 9, xp: 40, firsts: ['eat:nectar', 'stage:juvenile'], health: 0.8, stamina: 0.7, food: 0.9, water: 0.5, crop: [{ kind: 'honeydew', amount: 200 }, { kind: 'water', amount: 90 }], lived: 900, ...more }),
      profile: {
        quests: ['morning-dew', 'wild-sweetness', 'above-the-grass'].map(quest), tally: { drunk: 12, drinks: 1, eaten: 0, meals: 0, walked: 5000, flown: 0, played: 900, longest: 900, delivered: 2, quests: 1, deaths: 0, felled: 0 },
        regions: [], found: [], school: { state: 'out', how: 'skipped', paid: false },
      },
      escort: { state: 'with', made: 3, calm: 3600, posts: [], guards },
    }],
  })) as RoomSave;
};

describe('whoever played before there was a page for it', () => {
  let kept: RoomSave | null = null;
  const links: WorldLink[] = [];
  const open = async (saved: RoomSave | null, speciesId?: SpeciesId): Promise<WorldLink> => {
    const link = openLocalWorld({ identity: { playerId: JOSHUA, name: 'Ash', kind: 'soldier', speciesId }, settings: OUTSIDE, saved, keep: (w) => { kept = JSON.parse(JSON.stringify(w)) as RoomSave; } });
    links.push(link);
    await link.ready;
    return link;
  };
  const asks = async (link: WorldLink, ...all: Parameters<WorldLink['ask']>[0][]): Promise<void> => {
    for (const ask of all) link.ask(ask);
    await settle();
  };
  beforeEach(() => {
    kept = null;
    localStorage.clear();
  });
  afterEach(() => {
    for (const link of links.splice(0)) link.close();
  });

  it.each([71, 76] as const)('keeps everything out of a save from v3.0.%i, has all the points she has earned, and can take them back once', async (version) => {
    const link = await open(oldSave(version)), was = oldSave(version).people[0].life as Life;
    const same = { name: 'a1', caste: 'soldier', speciesId: 'solenopsis-invicta', home: 'n:0', growth: 0.62, level: 9, xp: 40, firsts: was.firsts, health: 0.8, stamina: 0.7, food: 0.9, water: 0.5, crop: was.crop };
    expect(link.life).toMatchObject(same);
    expect([link.life.points, pointsLeft(link.life), 'resets' in link.life, link.life.crop.length]).toEqual([{}, 8, false, 2]);
    expect(link.profile).toMatchObject({ tally: { walked: 5000, delivered: 2, quests: 1 }, quests: expect.arrayContaining(['morning-dew', 'wild-sweetness', 'above-the-grass'].map((id) => expect.objectContaining({ id }))) });
    await asks(link, { ask: 'spend', on: { health: 5, bite: 3 } });
    // The first point she ever spends is what Stronger Every Level asks for, and that pays as any lesson does.
    const learned = { ...same, xp: same.xp + 10 };
    expect(link.life).toMatchObject({ ...learned, points: { health: 5, bite: 3 } });
    await asks(link, { ask: 'respec' });
    expect(link.life).toMatchObject({ ...learned, points: {}, resets: 1 });
    await asks(link, { ask: 'spend', on: { carry: 8 } });
    link.close();
    const again = await open(kept);
    await asks(again, { ask: 'respec' });
    expect(again.life).toMatchObject({ level: 9, points: { carry: 8 }, resets: 1 });
    expect(kept?.people[0].escort?.guards.map((g) => [g.life.name, g.life.caste, 'speciesId' in g.life])).toEqual([['g:a1:1', 'worker', false], ['g:a1:2', 'worker', false], ['g:a1:3', 'soldier', false]]);
  });

  it('is of the species her colour has become, by her numbers too, from the menu on', async () => {
    const colours = { natural: 'solenopsis-invicta', copper: 'solenopsis-xyloni', mahogany: 'solenopsis-geminata', dark: 'solenopsis-richteri' } as const;
    for (const [look, speciesId] of Object.entries(colours)) {
      localStorage.clear();
      localStorage.setItem('dominion.player', JOSHUA);
      localStorage.setItem('dominion.game', JSON.stringify({ format: 1, world: oldSave(71) }));
      localStorage.setItem('dominion.roster', JSON.stringify({ format: 1, name: 'Joshua', worlds: [{ id: FIRST_WORLD, name: 'Kauaʻi' }], made: {}, looks: { [JOSHUA]: look }, rooms: [], favourites: [], last: null }));
      const her = new Roster().characterIn({ mode: 'solo', world: FIRST_WORLD }, JOSHUA)!, link = await open(loadGame(), her.speciesId);
      expect([her.speciesId, her.look, link.life.speciesId]).toEqual([speciesId, look, speciesId]);
      // The page she is chosen on and the game have one and the same full bar.
      expect(mostOf(her.life as Life, 'health')).toBe(mostOf(link.life, 'health'));
      expect(link.life).toMatchObject({ growth: 0.62, level: 9, xp: 40, home: 'n:0', health: 0.8, food: 0.9, points: {} });
      expect([pointsLeft(link.life), 'resets' in link.life, inCrop(link.life)]).toEqual([8, false, 290]);
    }
  });

  it('never has more spent than she earned, whatever a broken save says, and what makes no sense is left out', () => {
    const read = (more: object): Life => readLife({ ...grownLife('a1', 'worker'), level: 4, ...more }) as Life, spent = (points: unknown): number => Object.values(read({ points }).points).reduce((n, v) => n + (v ?? 0), 0);
    for (const points of [{ health: 9000 }, { health: 2, bite: 2, carry: 2 }, { health: 3, stamina: 1e300 }, { bite: Infinity, water: 3 }]) expect([spent(points) <= 3, pointsLeft(read({ points })) >= 0], JSON.stringify(points)).toEqual([true, true]);
    for (const points of [null, 'all', [3], { speed: 3 }, { health: -3 }, { health: 1.5 }, { health: 'x' }]) expect(read({ points }).points, JSON.stringify(points)).toEqual({});
    // Less than nothing to spend is no reason to lose what else she has.
    expect(read({ level: 0, points: { health: 1 } })).toMatchObject({ level: 1, points: {}, growth: 1 });
    for (const resets of [undefined, null, 'once', -1, 0, 0.5, NaN]) expect('resets' in read({ resets }), String(resets)).toBe(false);
    expect([read({ resets: 1 }).resets, whyNoReset(read({ resets: 7, points: { bite: 1 } }))]).toEqual([1, 'You’ve taken your points back before']);
  });
});

describe('on her own phone', () => {
  it('her body has them as soon as she does, and a new level says once how many there are', async () => {
    const w = new Room({ alone: true }), a = w.phone('p-anna');
    await w.run(1500);
    const body = newBody('worker', a.body!.at, groundHeight(a.body!.at)), mine = new MyLife(a.link as unknown as WorldLink, body, () => w.t);
    const own = (w.host as unknown as { members: Map<string, { life: Life }> }).members.get('p-anna')!.life;
    expect(body.points).toBe(a.link.life.points);
    Object.assign(own, { level: 4, xp: 0 });
    a.link.ask({ ask: 'spend', on: { bite: 2 } });
    await w.run(300);
    mine.update(0.016, false);
    expect([body.points, biteOf(body)]).toEqual([{ bite: 2 }, biteOf({ ...body, points: { bite: 2 } })]);
    // One short of the next level, and she brings a worm down.
    own.xp = xpFor(4) - 1;
    for (let i = 0; i < 3; i += 1) {
      a.link.ask({ ask: 'ability', id: 'bite', does: 'does', target: { on: WORM, place: 30, at: [a.body!.at.wx, groundHeight(a.body!.at), a.body!.at.wz] }, stamina: 1 });
      await w.run(900);
    }
    a.link.ask({ ask: 'fell', prey: WORM });
    await w.run(300);
    const said: string[] = [];
    for (let words = mine.news(); words !== ''; words = mine.news()) said.push(words);
    expect([a.link.life.level, said.filter((words) => words.startsWith('Level'))]).toEqual([5, ['Level 5 · 2 points to spend']]);
    mine.dispose();
  });
});
