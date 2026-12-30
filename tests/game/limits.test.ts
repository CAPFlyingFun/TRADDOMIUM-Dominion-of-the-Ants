// @vitest-environment jsdom
/** How many there may be, a long list in order, and creatures that a save can hold before there are any. */
import { beforeEach, describe, expect, it } from 'vitest';
import { arrange } from '../../src/game/app/arrange';
import { limitsOf, MOST_WORLDS } from '../../src/game/app/limits';
import { Roster, type Character } from '../../src/game/app/roster';
import { FIRST_WORLD, forgetGame, forgetPerson, keepGame, loadGame } from '../../src/game/app/savedGame';
import { gainedBy, hasRoom, keptRecruited, levelBy, readAllRecruited, readRecruited, wildLevelOf, type Recruited } from '../../src/game/life/recruited';
import { Host, type RoomSave } from '../../src/game/net/Host';

beforeEach(() => localStorage.clear());

describe('how many there may be', () => {
  it('is fifty characters and ten worlds of one’s own, and what a private server says there', () => {
    expect([limitsOf('own').characters, limitsOf('room').characters, limitsOf('server').characters, MOST_WORLDS]).toEqual([50, 50, 200, 10]);
    expect(limitsOf('server', { characters: 350, recruited: 'many' })).toEqual({ characters: 350, recruited: limitsOf('server').recruited });
    expect(limitsOf('server', { characters: 1e9 }).characters).toBeLessThanOrEqual(2000);
    expect(limitsOf('server', { characters: -3 }).characters).toBe(200);
    // Nobody but a server has a say of its own.
    expect(limitsOf('own', { characters: 999 }).characters).toBe(50);
  });

  it('holds in the roster, and fifty of one kind are fifty different ants', () => {
    const roster = new Roster(), place = { mode: 'solo', world: 'first' } as const;
    for (let i = 0; i < 50; i += 1) roster.add(place, { name: `Ant ${i}`, kind: 'worker', speciesId: i % 2 === 0 ? 'solenopsis-richteri' : 'solenopsis-xyloni', nest: 'n:0' });
    expect(roster.add(place, { name: 'One more', kind: 'worker', speciesId: 'solenopsis-richteri', nest: 'n:0' })).toBeNull();
    const all = new Roster().charactersIn(place);
    expect([all.length, new Set(all.map((c) => c.id)).size, new Set(all.map((c) => c.name)).size]).toEqual([50, 50, 50]);
    for (let i = 1; i < 10; i += 1) expect(roster.addWorld(`World ${i}`)).not.toBeNull();
    expect([roster.addWorld('One more'), roster.worlds.length]).toEqual([null, 10]);
  });
});

describe('a long list', () => {
  const ant = (name: string, kind: Character['kind'], level: number, seenAt: number, favourite = false): Character => ({ id: `p-${name}`, name, kind, speciesId: 'solenopsis-invicta', look: 'natural', nest: 'n:0', life: { level } as Character['life'], seenAt, favourite });
  const all = [ant('Ash 10', 'worker', 3, 50), ant('ash 2', 'flyer', 9, 90), ant('Brick', 'soldier', 3, 10, true), ant('Dot', 'worker', 1, 0)];
  const names = (list: readonly Character[]): string[] => list.map((c) => c.name);

  it('goes by when they were played, by name, level or kind', () => {
    expect(names(arrange(all, { by: 'played' }))).toEqual(['Dot', 'ash 2', 'Ash 10', 'Brick']);
    expect(names(arrange(all, { by: 'name' }))).toEqual(['ash 2', 'Ash 10', 'Brick', 'Dot']);
    expect(names(arrange(all, { by: 'level' }))).toEqual(['ash 2', 'Ash 10', 'Brick', 'Dot']);
    expect(names(arrange(all, { by: 'kind', kinds: ['worker', 'soldier'] }))).toEqual(['Ash 10', 'Dot', 'Brick']);
    expect(names(all)[0]).toBe('Ash 10');
  });

  it('can have favourites first, or only those, and the roster remembers them', () => {
    expect(names(arrange(all, { by: 'name', favouritesFirst: true }))[0]).toBe('Brick');
    expect(names(arrange(all, { by: 'name', favouritesOnly: true }))).toEqual(['Brick']);
    const place = { mode: 'solo', world: 'first' } as const, roster = new Roster(), her = roster.add(place, { name: 'Brick', kind: 'soldier', speciesId: 'solenopsis-richteri', nest: 'n:0' });
    roster.favour(her?.id ?? '', true);
    expect(new Roster().charactersIn(place)[0].favourite).toBe(true);
    roster.forget(place, her?.id ?? '');
    expect(JSON.parse(localStorage.getItem('dominion.roster') ?? '{}').favourites).toEqual([]);
  });
});

/** Level 12 in the wild, 4 points on top, and 3 levels she has gained since, two of them spent. */
const SPIDER = {
  id: 'o:7', owner: 'p-joshua0001', species: 'jumping-spider', name: 'Hopper', home: 'n:41', steered: 'away', since: 1234, born: { seat: 'i:jumping-spider:12.-7.3', generation: 2 }, size: 1.12,
  points: { wild: { health: 6, bite: 5 }, bonus: { stamina: 3, bite: 1 }, earned: { health: 2 } }, told: { no: 4, by: 'a1', mode: 'assist', duty: 'stay', at: { x: 5, y: 1, z: -3 }, far: 'normal' }, at: { x: 5, y: 1, z: -3 }, until: 9000, gave: 700,
  life: { growth: 0.6, level: 19, xp: 40, health: 0.5, stamina: 1, food: 0.7, water: 0.2, lived: 900 }, abilities: ['pounce', 'silk-line'],
} satisfies Recruited;
/** As games up to v3.0.87 wrote it, and all they kept of one. */
const old = (raw: unknown): Record<string, unknown> => {
  const { id, owner, species, name, home, steered, since, life, abilities } = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>, { growth, level, xp, points, health, stamina, food, water, lived } = life as Record<string, unknown>;
  return { id, owner, species, name, home, steered, since, life: { growth, level, xp, points, health, stamina, food, water, lived }, abilities };
};

describe('a creature that was won over', () => {
  it('comes out of a save as it went in, whatever she is', () => {
    expect(readRecruited(JSON.parse(JSON.stringify(SPIDER)))).toEqual(SPIDER);
    // Nobody steers her when a world is opened.
    expect(readRecruited({ ...SPIDER, steered: 'player' })?.steered).toBe('itself');
  });

  it('keeps three sets of points apart, and none of them has more in it than there can be', () => {
    expect([wildLevelOf(SPIDER), levelBy(SPIDER.points), gainedBy(SPIDER)]).toEqual([12, 18, 3]);
    const much = readRecruited({ ...SPIDER, points: { wild: { health: 500 }, bonus: { bite: 500 }, earned: { health: 500, bite: 9 } }, life: { ...SPIDER.life, level: 900 } })!;
    expect([much.points, much.life.level]).toEqual([{ wild: { health: 149 }, bonus: { bite: 75 }, earned: { health: 150 } }, 375]);
    // Its level is never lower than its points say.
    expect(readRecruited({ ...SPIDER, life: { ...SPIDER.life, level: 2 } })?.life.level).toBe(18);
    expect(readRecruited({ ...SPIDER, points: { wild: { wings: 5, bite: -2 }, bonus: 'x' } })?.points).toEqual({ wild: {}, bonus: {}, earned: {} });
  });

  it('goes on in an older game and comes back out of it: as strong as it was, though that one doesn’t know which points were which', () => {
    const written = JSON.parse(JSON.stringify(keptRecruited(SPIDER))) as Record<string, unknown>;
    expect(readRecruited(written)).toEqual(SPIDER);
    const back = readRecruited(old(written))!;
    expect(back).toMatchObject({ id: SPIDER.id, name: SPIDER.name, species: SPIDER.species, points: { wild: { health: 8, stamina: 3, bite: 6 }, bonus: {}, earned: {} }, size: 1, life: { ...SPIDER.life, level: 19 } });
    // From before there were three.
    expect(readRecruited({ ...old(SPIDER), life: { ...SPIDER.life, level: 12, points: { bite: 3 } } })).toMatchObject({ points: { wild: { bite: 3 } }, life: { level: 12 } });
  });

  it('keeps what a newer game has written beside it, unless that is out of all measure', () => {
    const newer = { ...SPIDER, saddle: { of: 'leaf', worn: 0.2 }, mate: 'o:9' };
    expect(readRecruited(JSON.parse(JSON.stringify(keptRecruited(readRecruited(newer)!))))).toEqual(newer);
    expect(readRecruited({ ...newer, mate: 'x'.repeat(5000) })).toEqual(SPIDER);
  });

  it('is none when it makes no sense, and is there once', () => {
    for (const bad of [null, 5, {}, { ...SPIDER, id: 'o:0' }, { ...SPIDER, owner: 'joshua' }, { ...SPIDER, species: '<b>' }]) expect(readRecruited(bad)).toBeNull();
    expect(readRecruited({ ...SPIDER, home: 'moon', life: { level: -4, health: 7 }, abilities: ['fly', 5, 'X Y'] })).toMatchObject({ home: null, life: { level: 18, health: 1, growth: 1 }, abilities: ['fly'] });
    expect(readAllRecruited([SPIDER, SPIDER, 'x', { ...SPIDER, id: 'o:8' }]).map((r) => r.id)).toEqual(['o:7', 'o:8']);
    expect(readAllRecruited('x')).toEqual([]);
  });

  it('is counted by herself: she takes no character’s place', () => {
    const many = Array.from({ length: 3 }, (_, i): Recruited => ({ ...SPIDER, id: `o:${i + 1}`, owner: i < 2 ? 'p-joshua0001' : 'p-other00001' }));
    expect([hasRoom(many, 'p-joshua0001', 2), hasRoom(many, 'p-joshua0001', 3), hasRoom(many, 'p-other00001', 2)]).toEqual([false, true, true]);
    expect(limitsOf('own').recruited).toBeGreaterThan(0);
  });

  it('is kept by the host from one save to the next', () => {
    const host = new Host(0, { alone: true, saved: { format: 1, at: 5, bornAt: 0, creator: 'p-joshua0001', settings: {}, joined: 1, people: [], things: [], recruited: [SPIDER, { id: 'rubbish' }] } });
    const save = JSON.parse(JSON.stringify(host.save(9))) as RoomSave;
    expect(readAllRecruited(save.recruited)).toEqual([SPIDER]);
    expect(JSON.parse(JSON.stringify(new Host(9, { alone: true, saved: save }).save(20)))).toMatchObject({ recruited: [SPIDER] });
    // A world without any has no word of it.
    expect(new Host(0, { alone: true, saved: { ...save, recruited: [] } }).save(9)).not.toHaveProperty('recruited');
  });

  it('is not lost on this phone when an older game writes the world down, with half of her or without her', () => {
    const world = { format: 1, at: 500, bornAt: 100, creator: SPIDER.owner, settings: {}, joined: 1, people: [], recruited: [keptRecruited(SPIDER)], won: 7, trusting: [{ name: 'i:housefly:1.1', generation: 0, by: SPIDER.owner, trust: 90, meals: 1, well: 1, at: 300 }] } as unknown as RoomSave;
    const { recruited, won, trusting, ...rest } = world, older = (more: object): void => localStorage.setItem('dominion.game', JSON.stringify({ format: 1, world: { ...rest, at: 900, ...more } }));
    expect(keepGame(world)).toBe(true);
    for (const more of [{}, { recruited: [old(keptRecruited(SPIDER))] }]) {
      older(more);
      expect(loadGame()).toEqual({ ...world, at: 900 });
      expect(readAllRecruited(loadGame()?.recruited)).toEqual([SPIDER]);
    }
    // Another world that was begun in its place is younger, and she never was in it.
    older({ at: 900, bornAt: 800 });
    expect(loadGame()).not.toHaveProperty('recruited');
    // What a game that knows of them has written counts, and one she has let go doesn't come back.
    keepGame({ ...rest, won: 7 } as unknown as RoomSave);
    expect(loadGame()).not.toHaveProperty('recruited');
    older({});
    expect(loadGame()).toEqual({ ...rest, at: 900, won: 7 });
    // Rubbish in the copy costs nobody the world itself.
    for (const rubbish of ['{"age":', '"abc"', '{"recruited":[5]}', '7']) {
      localStorage.setItem('dominion.hers', rubbish);
      expect(loadGame(), rubbish).toEqual({ ...rest, at: 900 });
    }
    keepGame(world);
    forgetGame(FIRST_WORLD);
    expect([loadGame(), localStorage.length]).toEqual([null, 0]);
  });

  it('goes with the character it belongs to when that one is deleted, and those of the others stay', () => {
    const other = 'p-other00001', person = (player: string): object => ({ player, name: player }), trust = (by: string): object => ({ name: 'i:housefly:1.1', generation: 0, by, trust: 90, meals: 1, well: 1, at: 300 });
    const world = { format: 1, at: 500, bornAt: 100, creator: other, settings: {}, joined: 2, people: [person(SPIDER.owner), person(other)], recruited: [SPIDER, { ...SPIDER, id: 'o:8', owner: other }].map(keptRecruited), won: 8, trusting: [trust(SPIDER.owner), trust(other)] } as unknown as RoomSave;
    keepGame(world);
    forgetPerson(SPIDER.owner);
    // Its number is never given again.
    expect(loadGame()).toEqual({ ...world, people: [person(other)], recruited: [keptRecruited({ ...SPIDER, id: 'o:8', owner: other })], trusting: [trust(other)] });
    // Nor does it come back out of the copy.
    const { recruited: _, won: __, trusting: ___, ...rest } = world;
    localStorage.setItem('dominion.game', JSON.stringify({ format: 1, world: { ...rest, at: 900 } }));
    expect(readAllRecruited(loadGame()?.recruited).map(({ id }) => id)).toEqual(['o:8']);
    // A world from before there were any has no word of it afterwards either.
    keepGame({ ...rest } as unknown as RoomSave);
    forgetPerson(SPIDER.owner);
    expect(Object.keys(loadGame() ?? {})).not.toEqual(expect.arrayContaining(['recruited']));
  });
});
