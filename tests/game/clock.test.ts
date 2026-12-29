/** What animals do where nobody is: that it is the same for everybody, that whoever was eaten isn't there, that they go by the hour and by their hunger, and that it is worked out one square at a time. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WorldPoint } from '../../src/engine/world/coords';
import { cellAt, cellCentre, cellOrigin, type ObjectCellId } from '../../src/engine/world/objects/cells';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import clock from '../../src/game/data/clock.json';
import { seatsBy } from '../../src/game/hunters/mind/lairs';
import { HUNTER_KEYS, isHunter } from '../../src/game/hunters/acts';
import { Minds } from '../../src/game/hunters/mind/Minds';
import { insectName, insectParts } from '../../src/game/life/names';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { CREATURE_KEYS, CREATURES, type CreatureKey } from '../../src/game/wild/species';
import { Wilds } from '../../src/game/wild/Wilds';
import { CLOCK, Clockwork, isThere, lightAt, type ClockNumbers, type Told } from '../../src/game/wildlife/clock';
import { habitsFor, habitsNamed, isAbout, likes, type Habits } from '../../src/game/wildlife/habits';
import { canLive } from '../../src/game/wildlife/homes';
import { kindFor } from '../../src/game/wildlife/kinds';
import { Wildlife } from '../../src/game/wildlife/Wildlife';
import { REGIONS } from '../../src/game/world/regions';
import { gameHour } from '../../src/game/world/time';
import { PLACES, testIsland } from './groundIsland';
import { handMade } from './hunterMindRig';

const { habitatAt, baseHeight } = testIsland(), land = { habitatAt, groundAt: baseHeight }, MINUTE = 60_000, SLOT = CLOCK.slot * MINUTE, BLOCK = SLOT * CLOCK.block, DAY = DEFAULT_SETTINGS.dayMinutes * MINUTE;
const START = cellAt(PLACES.start), GRASS = cellAt(PLACES.grass), HUNTERS: readonly CreatureKey[] = ['jumping-spider'];
const speciesOf = (name: string): CreatureKey => insectParts(name)!.species as CreatureKey;

/** A world with more of those that hunt than there are, so that few squares do. */
const MANY = { wildPredators: 4 } as const;
/** The habits this test goes by where it has to know them: those in the data are there to be tuned. */
const row = (key: CreatureKey, lasts: number, seeks: number, fills: number, roams: number, eats: Habits['eats']): Habits => {
  const h = habitsFor(key) as Habits;
  return { ...h, hunger: { ...h.hunger, lasts, seeks, fills }, territory: { ...h.territory, roams }, eats };
};
const ROWS: Readonly<Partial<Record<CreatureKey, Habits>>> = {
  'jumping-spider': row('jumping-spider', 60, 0.5, 1.1, 40, { fly: 1, aphid: 0.25 }), 'stag-beetle': row('stag-beetle', 200, 0.4, 0, 25, { sap: 1 }), aphid: row('aphid', 60, 0.2, 0, 6, { sap: 1 }), earthworm: row('earthworm', 200, 0.3, 0, 60, { litter: 1 }),
};
const rowOf = (key: CreatureKey): Habits | null => ROWS[key] ?? null;

const working = (more: Partial<WorldSettings> = {}, numbers?: Partial<ClockNumbers>, habits?: (key: CreatureKey) => Habits | null): Clockwork => {
  const settings = { ...DEFAULT_SETTINGS, ...more };
  return new Clockwork({ seed: WORLD_SEED, wildlife: new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => settings }), land, settings: () => settings, numbers, habits });
};
const squares = ({ cx, cz }: ObjectCellId, side: number): ObjectCellId[] => {
  const out: ObjectCellId[] = [];
  for (let x = -side; x <= side; x += 1) for (let z = -side; z <= side; z += 1) out.push({ cx: cx + x, cz: cz + z });
  return out;
};
/** Everybody who hunts in some squares, slot by slot through a day. */
const day = (c: Clockwork, cells: readonly ObjectCellId[], from = 40, slots = Math.round(DAY / SLOT)): { readonly ms: number; readonly cell: ObjectCellId; readonly all: readonly Told[] }[] =>
  Array.from({ length: slots }, (_, s) => (from + s) * SLOT + 1000).flatMap((ms) => cells.map((cell) => ({ ms, cell, all: c.of(cell, ms, HUNTERS) })));

describe('the clockwork', () => {
  it('says the same to everybody, in whichever order squares and moments are asked, and however often', () => {
    const a = working(), b = working(), cells = squares(START, 2), moments = [0, 3.3, 7.9, 40.2, 141.5, 1000.7].map((s) => s * SLOT), asks = cells.flatMap((cell) => moments.map((ms) => ({ cell, ms })));
    const first = asks.map(({ cell, ms }) => a.of(cell, ms)), backwards = [...asks].reverse().map(({ cell, ms }) => b.of(cell, ms)).reverse();
    expect(backwards).toEqual(first);
    expect(asks.map(({ cell, ms }) => a.of(cell, ms))).toEqual(first);
    // And one by one the same as all of them together.
    for (const { cell, ms } of asks.slice(0, 12)) for (const told of a.of(cell, ms).filter((_, i) => i % 53 === 0)) expect(b.told(told.name, ms)).toEqual(told);
  });

  it('has nothing in it but plain arithmetic, which comes out the same on every phone', () => {
    const code = readFileSync('src/game/wildlife/clock.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).toMatch(/Math\.floor/);
    expect(code).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|exp|log|pow|hypot|cbrt|random)|\*\*|Date|performance/);
  });

  it('goes by lots that stand for good', () => {
    // IF THIS FAILS, don't write new words in here: a question or its salt has been changed, and with it what everybody has ever been at. Other numbers in the data or other habits don't make it fail.
    const numbers: ClockNumbers = { slot: 10, block: 18, before: 24, goes: 3, least: 1, grazes: 0.25, rests: 0.4, grows: { sap: 2, nectar: 0.3, litter: 3, carrion: 0.02 }, web: { ground: 5, ants: 0.08, keeps: 3, lasts: 12 }, light: { dawn: [6.1, 6.8], dusk: [18.4, 19.1] } };
    const c = working({}, numbers, rowOf), said = [41, 44, 47, 50, 53, 56].map((s) => c.of(START, s * SLOT, [...HUNTERS, 'stag-beetle']).map(({ name, doing, on, hunger }) => `${speciesOf(name).split('-')[0]} ${insectParts(name)?.n} ${doing}${on === null ? '' : ` ${on.replace('i:', '').replace('1594.-572.', '')}`} ${hunger.toFixed(3)}`).join(', '));
    expect(said).toEqual(GOLDEN);
  });

  it('hardly notices where one block gives way to the next', () => {
    // Played from twice as long before, about nine of ten are at the same.
    const a = working(MANY), b = working(MANY, { before: 2 * CLOCK.before });
    let same = 0, all = 0;
    for (const { ms, all: told } of day(a, squares(START, 4))) for (const t of told) {
      const o = b.told(t.name, ms);
      all += 1;
      if (o?.doing === t.doing && o.on === t.on) same += 1;
    }
    expect(all).toBeGreaterThan(2000);
    expect(same / all).toBeGreaterThan(0.85);
  });
});

describe('whoever was eaten', () => {
  const c = working(MANY), cells = squares(START, 3), meals = day(c, cells).flatMap(({ ms, cell, all }) => all.filter((t) => t.doing === 'eats' && insectParts(t.on ?? '') !== null).map((t) => ({ ms, cell, by: t.name, on: t.on as string })));

  it('is an animal of the same square and of a kind it likes to eat, never itself, and nobody is eaten twice', () => {
    expect(meals.length).toBeGreaterThan(300);
    const seen = new Set<string>();
    for (const { ms, cell, by, on } of meals) {
      const { cx, cz } = insectParts(on)!;
      expect({ cx, cz }).toEqual(cell);
      expect(on).not.toBe(by);
      expect(likes(habitsFor(speciesOf(by)) as Habits, speciesOf(on))).toBeGreaterThan(0);
      expect(seen.has(`${on} ${ms}`)).toBe(false);
      seen.add(`${on} ${ms}`);
    }
    // Flies before anything.
    const flies = meals.filter(({ on }) => speciesOf(on) === 'housefly').length, aphids = meals.filter(({ on }) => speciesOf(on) === 'aphid').length;
    expect(flies).toBeGreaterThan(1.5 * aphids);
    expect(aphids).toBeGreaterThan(0);
  });

  it('isn’t there for anybody until its kind’s time has come again, and then somebody is', () => {
    for (const { ms, cell, on } of meals.filter((_, i) => i % 9 === 0)) {
      const from = Math.floor(ms / SLOT) * SLOT, wait = CREATURES[speciesOf(on)].wait * MINUTE;
      // Where one block gives way to the next some few are at something else by the new one (docs/ARCHITECTURE.md).
      for (const at of [from, ms, from + wait - 1].filter((t) => Math.floor(t / SLOT / CLOCK.block) === Math.floor(from / SLOT / CLOCK.block))) {
        expect(c.isIn(on, at)).toBe(false);
        expect(c.told(on, at)).toBeNull();
        expect(c.of(cell, at, [speciesOf(on)]).some((t) => t.name === on)).toBe(false);
      }
      // Unless somebody has caught the next one at once. Of several caught in one slot only the last is said.
      const again = [1, 2, 3].some((k) => !c.isIn(on, from + k * SLOT) && from + k * SLOT >= from + wait);
      if (!again) expect(c.isIn(on, from + wait)).toBe(true);
    }
  });

  it('is gone for as long as the world says', () => {
    const slow = working({ ...MANY, wildWait: 4 }), quick = working({ ...MANY, wildWait: 0.1 }), there = (w: Clockwork): number => cells.slice(0, 12).reduce((sum, cell) => sum + [48, 50, 52, 54].reduce((n, s) => n + w.of(cell, (s + 0.5) * SLOT, ['aphid', 'housefly']).length, 0), 0);
    expect(there(slow)).toBeLessThan(there(c));
    expect(there(c)).toBeLessThan(there(quick));
  });

  it('is nobody where nobody hunts, and where there is nobody to eat whoever hunts goes hungry', () => {
    const calm = working({ wildPredators: 0 }), bare = working({ ...MANY, wildFlies: 0, wildAphids: 0 }, {}, rowOf);
    for (const cell of cells.slice(0, 10)) {
      expect(calm.of(cell, 50 * SLOT, HUNTERS)).toEqual([]);
      const all = calm.of(cell, 50 * SLOT, ['housefly']);
      expect(all.map((t) => insectParts(t.name)?.n)).toEqual(all.map((_, i) => i));
    }
    const said = day(bare, cells).flatMap(({ all }) => all);
    expect(said.length).toBeGreaterThan(500);
    expect(said.every((t) => t.doing !== 'eats' && t.on === null)).toBe(true);
    expect(said.filter((t) => t.hunger === 1).length / said.length).toBeGreaterThan(0.95);
  });

  it('is nobody it knows nothing of', () => {
    // One that was brought near for trying out sits in a seat nobody has there.
    expect(c.isIn(insectName('jumping-spider', START.cx, START.cz, 93), 50 * SLOT)).toBe(true);
    expect(c.told(insectName('jumping-spider', START.cx, START.cz, 93), 50 * SLOT)).toBeNull();
    for (const name of ['', 'a1', 'i:', 'c:n:0:7', insectName('dragon', 1, 2, 3)]) {
      expect(c.isIn(name, 50 * SLOT)).toBe(true);
      expect(c.told(name, 50 * SLOT)).toBeNull();
    }
  });
});

describe('who is there to wake up', () => {
  it('says the book first, and only of whoever nobody has touched the clockwork', () => {
    const c = working(MANY), ms = 56 * SLOT, name = c.gone(START, ms)[0], other = c.of(START, ms, ['housefly'])[0].name, wild = new Wilds(), there = (n: string, at = ms): boolean => isThere(n, at, wild, c);
    expect([there(name), there(other)]).toEqual([false, true]);
    // Somebody has bitten it since, so it can't have been eaten; and when that has healed nobody knows it any more.
    wild.put({ name, generation: 0, left: 0.5, at: ms - MINUTE });
    expect([wild.knows(name, ms), there(name)]).toEqual([true, true]);
    expect([wild.knows(name, ms + DAY), wild.knows(other, ms)]).toEqual([false, false]);
    // Dead is dead, whatever the clockwork says.
    wild.falls(other, ms, { wildWait: 1 });
    expect(there(other)).toBe(false);
    expect(c.isIn(other, ms)).toBe(true);
  });
});

describe('one that fights back', () => {
  it('goes on from where the clockwork has it, and whoever was eaten has no seat', () => {
    const settings: WorldSettings = { ...DEFAULT_SETTINGS, ...MANY }, c = working(MANY), wild = new Wilds();
    // Late in the morning, when some of them have caught something and others are after it.
    const ms = [...Array(40).keys()].map((s) => (40 + s) * SLOT + 1000).find((t) => gameHour(t, settings) > 10 && gameHour(t, settings) < 12)!, wildlife = new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => settings });
    const seats = seatsBy({ seed: WORLD_SEED, ...land, wildlife, settings: () => settings, told: (name) => c.told(name, ms), sitters: { generationOf: (name) => wild.generationOf(name), isIn: (name) => isThere(name, ms, wild, c) } });
    const all = seats(PLACES.start, 3000), there = new Map(squares(START, 2).flatMap((cell) => c.of(cell, ms)).filter(({ name }) => isHunter(speciesOf(name))).map((t) => [t.name, t]));
    expect(all.length).toBeGreaterThan(20);
    expect(new Set(all.map(({ species }) => species)).size).toBe(HUNTER_KEYS.length);
    for (const { name, species, now, at } of all) {
      expect(now).toEqual(there.get(name));
      expect(Math.hypot(now!.at.wx - at.wx, now!.at.wz - at.wz)).toBeLessThanOrEqual((habitsFor(species) as Habits).territory.roams);
    }
    expect(new Set(all.map(({ now }) => now!.doing)).size).toBeGreaterThan(2);
    // Whoever has been away from its place wakes up away from it, and nobody is anywhere else than that a moment later.
    const minds = new Minds({ ground: handMade(), seats }), { at } = all.find(({ now, at: home }) => now!.at.wx !== home.wx) ?? all[0];
    minds.update({ at, all: [], light: 1, dt: 1 / 60, left: () => 1 });
    expect(minds.moved.length).toBeGreaterThan(0);
    for (const { name, at: is } of minds.moved) expect(Math.hypot(is.wx - there.get(name)!.at.wx, is.wz - there.get(name)!.at.wz)).toBeLessThan(1);
  });
});

describe('what they are at', () => {
  const c = working(MANY), hourAt = (ms: number): number => gameHour((Math.floor(ms / SLOT) + 0.5) * SLOT, DEFAULT_SETTINGS);

  it('goes by the hour: by day those rest who are about by night, and the other way round', () => {
    for (const { ms, cell } of day(c, squares(GRASS, 1))) for (const t of c.of(cell, ms)) {
      // To whoever sits in a web her meals come by day as well.
      if (!isAbout(kindFor(speciesOf(t.name)).about, lightAt(hourAt(ms))) && habitsFor(speciesOf(t.name))?.hunts !== 'web') expect(t.doing, `${t.name} at ${hourAt(ms)}`).toBe('rests');
    }
    // It is night at midnight and day at noon, and light comes and goes in no jump.
    expect([0, 5, 12, 21, 23.9].map((h) => lightAt(h))).toEqual([0, 0, 1, 0, 0]);
    for (let h = 0; h < 24; h += 0.05) expect(Math.abs(lightAt(h + 0.05) - lightAt(h))).toBeLessThan(0.1);
  });

  it('goes by hunger: it gets hungrier evenly, looks for food when it is hungry enough, and is less hungry for a meal', () => {
    // Whoever is switched off lives nowhere.
    for (const key of CREATURE_KEYS.filter((k) => kindFor(k).on)) {
      const { hunger: { lasts, seeks } } = habitsFor(key) as Habits, cells = key === 'stag-beetle' || key === 'cellar-spider' ? squares(cellAt(PLACES.forest), 3) : key === 'black-widow' ? squares(START, 1) : [START];
      let met = 0, ate = 0;
      for (const cell of cells) for (const { name } of c.of(cell, 40 * SLOT, [key]).slice(0, 12)) for (let s = 40; s < 57; s += 1) {
        const now = c.told(name, s * SLOT), late = c.told(name, (s + 1) * SLOT - 1), next = c.told(name, (s + 1) * SLOT);
        if (now === null || late === null || next === null) continue;
        met += 1;
        expect(now.hunger).toBeGreaterThanOrEqual(0);
        expect(late.hunger).toBeLessThanOrEqual(1);
        if (now.doing === 'eats') ate += 1;
        else expect(late.hunger, name).toBeCloseTo(Math.min(1, now.hunger + CLOCK.slot / lasts), 3);
        if (now.doing === 'hunts') expect(now.hunger, name).toBeGreaterThanOrEqual(seeks);
        if (now.doing === 'about') expect(now.hunger, name).toBeLessThan(seeks);
        if (next.doing !== 'eats' && (s + 1) % CLOCK.block !== 0) expect(next.hunger, name).toBeCloseTo(Math.min(1, now.hunger + CLOCK.slot / lasts), 3);
      }
      expect(met, key).toBeGreaterThan(40);
      expect(ate, key).toBeGreaterThan(0);
    }
  });

  it('is somewhere it can be: at home while it rests, and never farther from there than it roams', () => {
    let out = 0;
    for (const region of REGIONS.slice(0, 12)) for (const key of HUNTER_KEYS) for (const ms of [41, 44, 48, 52].map((s) => s * SLOT)) for (const t of c.of(cellAt(region.at), ms, [key])) {
      expect(canLive(kindFor(key), t.at, land), t.name).toBe(true);
      const home = Array.from({ length: 18 }, (_, i) => c.told(t.name, ms + i * SLOT)).find((o) => o?.doing === 'rests')?.at;
      if (home === undefined) continue;
      const far = Math.hypot(home.wx - t.at.wx, home.wz - t.at.wz);
      expect(far).toBeLessThanOrEqual((habitsFor(key) as Habits).territory.roams);
      if (t.doing === 'rests') expect(far).toBe(0);
      else if (far > 0) out += 1;
    }
    expect(out).toBeGreaterThan(10);
    // Where exactly those sit whom the engine lays out is for the engine to say.
    expect(c.of(START, 40 * SLOT, ['aphid'])[0].at).toEqual(cellCentre(START));
  });

  it('is nothing to whoever they don’t eat, however many of them hunt', () => {
    const none = working({ wildPredators: 0 }), many = working({ wildPredators: 5 });
    for (const ms of [41, 46, 55].map((s) => s * SLOT)) expect(many.of(GRASS, ms, ['earthworm'])).toEqual(none.of(GRASS, ms, ['earthworm']));
  });

  it('holds with any length of a day', () => {
    for (const dayMinutes of [2, 60, 1440]) {
      const said = day(working({ ...MANY, dayMinutes }), [START, GRASS], 7, 200).flatMap(({ all }) => all);
      expect(said.length).toBeGreaterThan(40);
      for (const t of said) expect(t.hunger >= 0 && t.hunger <= 1).toBe(true);
      // However short it is, it is day some of the time.
      expect(said.some((t) => t.doing === 'eats'), `${dayMinutes} min`).toBe(true);
    }
  });
});

describe('one who hunts with a web', () => {
  /** The game's own animals have none yet: here the jumping spider has a black widow's ways. */
  const WIDOW = habitsNamed('spider.widow') as Habits, spins = (key: CreatureKey): Habits | null => (key === 'jumping-spider' ? { ...WIDOW, kind: kindFor(key) } : rowOf(key));
  const c = working(MANY, undefined, spins), cells = squares(START, 4), all = day(c, cells), seen = all.flatMap(({ ms, cell, all: told }) => told.map((t) => ({ ms, cell, t })));

  it('stays in it, by day and by night, and whoever comes finds something hanging there or her at a meal', () => {
    expect(seen.length).toBeGreaterThan(100);
    const homes = new Map<string, WorldPoint>();
    for (const { t } of seen) {
      const at = homes.get(t.name) ?? t.at;
      homes.set(t.name, at);
      expect(t.at).toEqual(at);
    }
    const eats = seen.filter(({ t }) => t.doing === 'eats'), larder = seen.filter(({ t }) => t.keeps !== undefined);
    expect([eats.length / seen.length > 0.05, eats.length / seen.length < 0.6, larder.length / seen.length > 0.15]).toEqual([true, true, true]);
    for (const { t } of seen) expect(t.keeps?.length ?? 0).toBeLessThanOrEqual(CLOCK.web.keeps);
    // By night as well as by day.
    const dark = eats.filter(({ ms }) => lightAt(gameHour(ms, DEFAULT_SETTINGS)) === 0).length;
    expect([dark > 0, dark < eats.length]).toEqual([true, true]);
    // Most of what she lives on are ants, and she is hardly ever starving.
    expect(eats.filter(({ t }) => t.on === 'ant').length).toBeGreaterThan(eats.length * 0.6);
    expect(seen.filter(({ t }) => t.hunger > 0.9).length).toBeLessThan(seen.length * 0.1);
    expect(eats.every(({ t }) => t.on !== null)).toBe(true);
  });

  it('has only what nobody else has any more', () => {
    let many = 0;
    for (const { ms, cell, t } of seen) for (const name of [...(t.keeps ?? []), ...(t.on === null ? [] : [t.on])]) {
      if (name === 'ant') continue;
      many += 1;
      expect(insectParts(name)).not.toBeNull();
      // Somebody new may have come in its place, by the time she eats what has hung there for long.
      if (CREATURES[speciesOf(name)].wait * MINUTE >= CLOCK.web.lasts * SLOT) expect(c.gone(cell, ms)).toContain(name);
    }
    expect(many).toBeGreaterThan(10);
  });

  it('is said the same to everybody, and nobody else has anything hanging anywhere', () => {
    const other = working(MANY, undefined, spins);
    for (const { ms, t } of seen.filter((_, i) => i % 41 === 0).reverse()) expect(other.told(t.name, ms)).toEqual(t);
    for (const { all: told } of day(working(MANY), squares(START, 2))) for (const t of told) expect(t).not.toHaveProperty('keeps');
  });
});

describe('its cost', () => {
  it('is one square at a time, ahead of need, and nothing where all of it is known', () => {
    // Three meters from the corner of a square the three others that meet there are near as well.
    const c = working(), corner = cellOrigin(START), at = { ...corner, wx: corner.wx + 300, wz: corner.wz + 300 } as typeof corner, ms = 41 * SLOT;
    for (let was = -1; was !== c.played;) {
      was = c.played;
      c.nears(at, ms);
      expect(c.played - was).toBeLessThanOrEqual(1);
    }
    const known = c.played;
    expect(known).toBe(4);
    for (const cell of [START, { cx: START.cx - 1, cz: START.cz - 1 }]) for (const { name } of c.of(cell, ms)) c.isIn(name, ms);
    for (let i = 0; i < 100; i += 1) c.nears(at, ms + i);
    expect(c.played).toBe(known);
    // Soon the next block begins, and it is there before that.
    for (let i = 0; i < 20; i += 1) c.nears(at, 3 * BLOCK - 30_000 + i * 16);
    const then = c.played;
    for (const { name } of c.of(START, 3 * BLOCK + 5)) c.isIn(name, 3 * BLOCK + 5);
    expect(c.played).toBe(then);
  });

  it('begins anew when the world is set otherwise', () => {
    let settings: WorldSettings = DEFAULT_SETTINGS;
    const c = new Clockwork({ seed: WORLD_SEED, wildlife: new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => settings }), land, settings: () => settings });
    expect(c.of(START, 41 * SLOT, HUNTERS).length).toBeGreaterThan(0);
    settings = { ...DEFAULT_SETTINGS, wildPredators: 0 };
    expect(c.of(START, 41 * SLOT, HUNTERS)).toEqual([]);
  });

  it('is told in the data, every number with a line beside it', () => {
    const lines = (raw: unknown, path: string): void => {
      if (typeof raw === 'string') return;
      if (Array.isArray(raw)) {
        expect(raw, path).toHaveLength(2);
        expect(typeof raw[1], path).toBe('string');
        return;
      }
      expect(typeof raw, path).toBe('object');
      for (const [key, value] of Object.entries(raw as object)) lines(value, `${path}.${key}`);
    };
    lines(clock, 'clock');
  });
});

const GOLDEN: readonly string[] = [
  'stag 0 rests 0.769, jumping 0 eats housefly:230 0.286, jumping 1 eats housefly:200 0.286',
  'stag 0 eats sap 0.169, jumping 0 rests 0.786, jumping 1 rests 0.786',
  'stag 0 about 0.319, jumping 0 rests 1.000, jumping 1 rests 1.000',
  'stag 0 about 0.219, jumping 0 rests 1.000, jumping 1 rests 1.000',
  'stag 0 rests 0.369, jumping 0 eats housefly:183 0.070, jumping 1 eats housefly:197 0.216',
  'stag 0 rests 0.456, jumping 0 eats housefly:148 0.084, jumping 1 about 0.251',
];
