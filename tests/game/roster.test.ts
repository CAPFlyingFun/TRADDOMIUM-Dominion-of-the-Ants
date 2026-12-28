// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { mostIn, Roster, shelfName, type Place } from '../../src/game/app/roster';
import { FIRST_WORLD, keepGame, loadGame } from '../../src/game/app/savedGame';
import { shelfOf } from '../../src/game/app/shelf';
import { loadWorldSettings, keepWorldSettings } from '../../src/game/app/savedWorld';
import { grownLife } from '../../src/game/life/life';
import type { RoomSave } from '../../src/game/net/Host';
import { DEFAULT_SETTINGS } from '../../src/game/settings';

const HOME: Place = { mode: 'solo', world: FIRST_WORLD }, ROOM: Place = { mode: 'room', room: 'red-ant-7' };
const JOSHUA = 'p-joshua0001';

/** The world as v3.0.50 wrote it: one ant in it, and the start screen's own words beside it. */
const asBefore = (more: Partial<RoomSave['people'][number]> = {}): string => {
  const save = { people: [{ player: JOSHUA, name: 'Ant', ant: 'flyer', at: { wx: 1, wz: 2 }, seenAt: 5, life: { ...grownLife(JOSHUA, 'flyer', null, 'n:41'), growth: 0.4, level: 3, caste: undefined, speciesId: undefined, species: 'flyer' }, ...more }] } as unknown as RoomSave;
  localStorage.setItem('dominion.player', JOSHUA);
  localStorage.setItem('dominion.menu', JSON.stringify({ name: 'Joshua', kind: 'flyer', room: 'old-room', rooms: ['old-room', 'NOT A ROOM'] }));
  localStorage.setItem('dominion.game', JSON.stringify({ format: 1, world: save }));
  return localStorage.getItem('dominion.game') as string;
};

beforeEach(() => localStorage.clear());

describe('a phone that had one ant', () => {
  it('finds her again as the first character of the first world, and nothing of hers is touched', () => {
    const before = asBefore(), roster = new Roster();
    expect(roster.worlds).toEqual([{ id: FIRST_WORLD, name: 'Kauaʻi' }]);
    expect(roster.name).toBe('Joshua');
    expect(roster.charactersIn(HOME)).toMatchObject([{ id: JOSHUA, name: 'Ant', kind: 'flyer', look: 'natural', nest: 'n:41', life: { level: 3 } }]);
    expect(roster.last).toMatchObject({ place: HOME, character: { id: JOSHUA } });
    expect(roster.rooms).toEqual(['old-room']);
    expect(localStorage.getItem('dominion.game')).toBe(before);
  });

  it('goes on with what the tutorial had taught her, and only she does', () => {
    asBefore();
    localStorage.setItem('dominion.lessons', '{"learned":["look"],"off":false}');
    localStorage.setItem('dominion.quests', '["first-drink"]');
    const roster = new Roster(), other = roster.add(HOME, { name: 'Brick', kind: 'soldier', speciesId: 'solenopsis-richteri', nest: 'n:0' });
    roster.play(HOME, JOSHUA);
    roster.play(HOME, other?.id ?? '');
    expect(shelfOf(shelfName(HOME, JOSHUA)).read('lessons')).toEqual({ learned: ['look'], off: false });
    expect(shelfOf(shelfName(HOME, JOSHUA)).read('quests')).toEqual(['first-drink']);
    expect(shelfOf(shelfName(HOME, other?.id ?? '')).read('lessons')).toBeNull();
    // What she learns from now on is hers, and the phone's old words don't come over it again.
    shelfOf(shelfName(HOME, JOSHUA)).write('lessons', { learned: ['look', 'walk'], off: false });
    new Roster().play(HOME, JOSHUA);
    expect(shelfOf(shelfName(HOME, JOSHUA)).read('lessons')).toEqual({ learned: ['look', 'walk'], off: false });
  });

  it('that was never played has nobody, and one world to begin in', () => {
    const roster = new Roster();
    expect([roster.worlds.length, roster.charactersIn(HOME), roster.last]).toEqual([1, [], null]);
  });
});

describe('several of them', () => {
  it('are there with their species and its colours before they have hatched, and are still there the next time', () => {
    asBefore();
    const roster = new Roster(), her = roster.add(HOME, { name: ' Brick ', kind: 'soldier', speciesId: 'solenopsis-richteri', nest: 'n:293' });
    expect(her).toMatchObject({ name: 'Brick', kind: 'soldier', speciesId: 'solenopsis-richteri', look: 'dark', nest: 'n:293', life: null });
    expect(new Roster().charactersIn(HOME).map((c) => [c.name, c.look])).toEqual([['Brick', 'dark'], ['Ant', 'natural']]);
    expect(roster.last?.character.id).toBe(JOSHUA);
    roster.play(HOME, her?.id ?? '');
    expect(new Roster().last?.character.name).toBe('Brick');
  });

  it('can be given another name, which the save hears of when she is played', () => {
    asBefore();
    const roster = new Roster();
    roster.change(HOME, JOSHUA, { name: 'Cinder' });
    expect(new Roster().characterIn(HOME, JOSHUA)).toMatchObject({ name: 'Cinder', speciesId: 'solenopsis-invicta', look: 'natural', life: { level: 3 } });
    expect(new Roster().nameOf(HOME, JOSHUA)).toBe('Cinder');
    expect(loadGame()?.people[0].name).toBe('Ant');
  });

  it('go one at a time: the world and the others stay', () => {
    asBefore();
    const roster = new Roster(), brick = roster.add(HOME, { name: 'Brick', kind: 'soldier', speciesId: 'solenopsis-richteri', nest: 'n:0' })?.id ?? '';
    shelfOf(shelfName(HOME, brick)).write('quests', []);
    roster.play(HOME, brick);
    roster.forget(HOME, brick);
    expect(roster.charactersIn(HOME).map((c) => c.id)).toEqual([JOSHUA]);
    expect([localStorage.getItem(`dominion.her.${brick}.quests`), roster.last?.character.id]).toEqual([null, JOSHUA]);
    roster.forget(HOME, JOSHUA);
    expect([roster.charactersIn(HOME), roster.last, loadGame()?.people]).toEqual([[], null, []]);
  });

  it('are no more than there is room for', () => {
    const roster = new Roster(), more = { name: 'Ant', kind: 'worker', speciesId: 'solenopsis-invicta', nest: 'n:0' } as const;
    for (let i = 0; i < mostIn(HOME); i += 1) expect(roster.add(HOME, more)).not.toBeNull();
    expect(roster.add(HOME, more)).toBeNull();
    expect(new Set(roster.charactersIn(HOME).map((c) => c.id)).size).toBe(mostIn(HOME));
  });

  it('in a room are whoever this phone always was there, first of all', () => {
    asBefore();
    const roster = new Roster(), more = { name: 'Ant', kind: 'worker', speciesId: 'solenopsis-invicta', nest: 'n:0' } as const;
    expect(roster.add(ROOM, more)?.id).toBe(JOSHUA);
    expect(roster.add(ROOM, more)?.id).not.toBe(JOSHUA);
    // She has a shelf of her own there: what she knows of one island isn't known of the other.
    expect(shelfName(ROOM, JOSHUA)).not.toBe(shelfName(HOME, JOSHUA));
  });
});

describe('several worlds', () => {
  it('each have their own save and settings, and the first keeps its old place', () => {
    const before = asBefore(), roster = new Roster(), world = roster.addWorld('Test colony');
    expect(world?.name).toBe('Test colony');
    const id = world?.id ?? '';
    keepGame({ ...(loadGame() as RoomSave), people: [] }, id);
    keepWorldSettings({ ...DEFAULT_SETTINGS, dayMinutes: 100 }, id);
    expect([loadGame(id)?.people, loadGame()?.people.length, localStorage.getItem('dominion.game')]).toEqual([[], 1, before]);
    expect([loadWorldSettings(id).dayMinutes, loadWorldSettings(FIRST_WORLD).dayMinutes]).toEqual([100, DEFAULT_SETTINGS.dayMinutes]);
    roster.nameWorld(id, 'Second');
    expect(new Roster().worlds.map((w) => w.name)).toEqual(['Kauaʻi', 'Second']);
    roster.forgetWorld(id);
    expect([loadGame(id), new Roster().worlds.length, loadGame()?.people.length]).toEqual([null, 1, 1]);
  });

  it('there is always one to begin in', () => {
    asBefore();
    const roster = new Roster();
    roster.forgetWorld(FIRST_WORLD);
    expect([roster.worlds, loadGame(), roster.last]).toEqual([[{ id: FIRST_WORLD, name: 'Kauaʻi' }], null, null]);
  });
});

describe('what is written down', () => {
  it('may be rubbish, and a world whose name got lost is still a world', () => {
    asBefore();
    localStorage.setItem('dominion.roster', JSON.stringify({ format: 1, name: 5, worlds: [{ id: 'x1', name: 'Mine' }, { id: '../..' }, 7], made: { x1: [{ id: 'p-abcd1234', kind: 'wasp' }, { id: 'p-abcd1235', kind: 'worker', nest: 'n:99999' }], y: 3 }, looks: { a: 'plaid' }, rooms: [5, 'ok-room'], last: { place: { mode: 'moon' }, id: 'p-abcd1235' } }));
    const roster = new Roster();
    expect(roster.worlds).toEqual([{ id: FIRST_WORLD, name: 'Kauaʻi' }, { id: 'x1', name: 'Mine' }]);
    expect(roster.charactersIn({ mode: 'solo', world: 'x1' })).toMatchObject([{ id: 'p-abcd1235', name: 'Ant', nest: 'n:0' }]);
    expect([roster.name, roster.rooms, roster.last?.character.id]).toEqual(['Ant', ['ok-room'], JOSHUA]);
    localStorage.setItem('dominion.roster', '{{{');
    expect(new Roster().charactersIn(HOME)).toHaveLength(1);
  });
});

describe('a phone from before there were species', () => {
  /** As v3.0.71 wrote it: a colour for each, by id. */
  const coloured = (looks: Record<string, string>, made: readonly { id: string; name: string; kind: string }[] = []): void => {
    asBefore();
    localStorage.setItem('dominion.roster', JSON.stringify({ format: 1, name: 'Joshua', worlds: [{ id: FIRST_WORLD, name: 'Kauaʻi' }], made: { [FIRST_WORLD]: made.map((m) => ({ ...m, nest: 'n:0' })) }, looks, rooms: [], favourites: [], last: null }));
  };

  it('has each ant be of the species her colour has become, and nothing else about her changes', () => {
    const made = [['p-aaaa1111', 'natural'], ['p-aaaa2222', 'copper'], ['p-aaaa3333', 'mahogany'], ['p-aaaa4444', 'dark'], ['p-aaaa5555', 'pink']] as const;
    coloured(Object.fromEntries([...made, [JOSHUA, 'mahogany']]), made.map(([id]) => ({ id, name: id, kind: 'soldier' })));
    const before = localStorage.getItem('dominion.game'), roster = new Roster();
    expect(made.map(([id]) => roster.characterIn(HOME, id)).map((c) => [c?.speciesId, c?.look, c?.kind])).toEqual([
      ['solenopsis-invicta', 'natural', 'soldier'], ['solenopsis-xyloni', 'copper', 'soldier'], ['solenopsis-geminata', 'mahogany', 'soldier'], ['solenopsis-richteri', 'dark', 'soldier'], ['solenopsis-invicta', 'natural', 'soldier'],
    ]);
    expect(roster.characterIn(HOME, JOSHUA)).toMatchObject({ kind: 'flyer', speciesId: 'solenopsis-geminata', look: 'mahogany', nest: 'n:41', life: { caste: 'flyer', speciesId: 'solenopsis-geminata', level: 3, growth: 0.4 } });
    expect(localStorage.getItem('dominion.game')).toBe(before);
  });

  it('keeps what she is where she is when the same phone has another ant in a room', () => {
    coloured({ [JOSHUA]: 'mahogany' });
    const roster = new Roster(), there = roster.add(ROOM, { name: 'Coal', kind: 'worker', speciesId: 'solenopsis-richteri', nest: 'n:0' });
    expect(there?.id).toBe(JOSHUA);
    const again = new Roster();
    expect([again.characterIn(ROOM, JOSHUA)?.speciesId, again.characterIn(HOME, JOSHUA)?.speciesId]).toEqual(['solenopsis-richteri', 'solenopsis-geminata']);
    again.forget(ROOM, JOSHUA);
    expect(new Roster().characterIn(HOME, JOSHUA)?.speciesId).toBe('solenopsis-geminata');
  });

  it('shows new ones in their colours in an older version too, and finds them again if that has thrown their species away', () => {
    asBefore();
    const her = new Roster().add(HOME, { name: 'Coral', kind: 'worker', speciesId: 'solenopsis-xyloni', nest: 'n:0' })?.id ?? '', kept = JSON.parse(localStorage.getItem('dominion.roster') as string) as { looks: Record<string, string>; species?: unknown };
    expect(kept.looks[her]).toBe('copper');
    delete kept.species;
    localStorage.setItem('dominion.roster', JSON.stringify(kept));
    expect(new Roster().characterIn(HOME, her)?.speciesId).toBe('solenopsis-xyloni');
  });
});
