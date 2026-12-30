/** The quests that come again, on paper: what there is to choose from, what stands on whose board, what it pays, and how it is read out of a save. What a host makes of it is in `roundsHost.test.ts`. */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { decodeHdTile, hdTileAt, hdTileName, HD_TILE_SPAN } from '../../src/engine/world/dem';
import { repairGrid } from '../../src/engine/world/demRepair';
import { setOrigin } from '../../src/engine/world/origin';
import { FOODS } from '../../src/game/forage/foods';
import { offersOf } from '../../src/game/forage/offers';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { CombinedSurface } from '../../src/game/ground/surface';
import { HIGHEST_LEVEL, xpFor } from '../../src/game/life/life';
import { NESTS, siteOf } from '../../src/game/nest/catalog';
import { journalOf, type Here } from '../../src/game/quest/journal';
import { MOST_COUNTED, MOST_ROUNDS, newProfile, readProfile, type Profile, type RoundState } from '../../src/game/quest/profile';
import { WORLD_QUESTS } from '../../src/game/quest/quests';
import { boardOf, BOARDS, fits, goingOf, growsIn, hasBoards, isFull, isRoundName, payOf, placesIn, questOfRound, ROUND_KINDS, ROUND_LAYERS, roundAt, TEMPLATES, tidy, turnsAt, type RoundLayer, type RoundQuest } from '../../src/game/quest/rounds';
import { BEFORE, NEW_SCHOOLING } from '../../src/game/school/contract';
import { BEACONS } from '../../src/game/travel/beacons';
import { REGIONS } from '../../src/game/world/regions';
import { testIsland } from './groundIsland';

/** The world's quests with the first ones first: the lessons that wait until she meets something are no part of the introduction (`firsts.test.ts`). */
const INTRO = [...WORLD_QUESTS].sort((a, b) => Number(a.meets !== undefined) - Number(b.meets !== undefined));

const placesOf = (layer: RoundLayer): string[] => (layer === 'local' ? NESTS.map((n) => n.name) : REGIONS.map((r) => r.id));
const ids = (board: readonly RoundQuest[]): string[] => board.map((q) => q.is.id);
/** Somebody through with the introduction, or with so many of it still before her. */
const known = (open = 0, more: Partial<Profile> = {}): Profile => ({
  ...newProfile(), school: BEFORE, ...more,
  quests: INTRO.map(({ id }, i) => ({ id, revision: 1, nest: 'n:0', done: i < open ? 0 : 9, status: i < open ? 'open' as const : 'done' as const, counted: [] })),
});
const state = (id: string, place: string, round: number, more: Partial<RoundState> = {}): RoundState => ({ id, revision: 1, place, round, done: 0, status: 'open', counted: [], ...more });

describe('what there is to choose from', () => {
  it('is enough for a week, of every approved kind but the story, and pays between what was approved', () => {
    expect(Object.values(ROUND_KINDS).map((k) => k.pays)).toEqual([[1, 3], [5, 10], [10, 15], [15, 20], [20, 30]]);
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(14);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const { id, kind, count: [few, many], share: [least, most] } of TEMPLATES) {
      const [from, to] = ROUND_KINDS[kind].pays;
      expect(least >= from && most <= to && least <= most, id).toBe(true);
      // What has counted is written down by name, and there has to be room for all of it.
      expect(few >= 1 && many >= few && many <= MOST_COUNTED, id).toBe(true);
    }
    // The storyline is on hold: its kind is there, and nothing of it.
    expect(new Set(TEMPLATES.map((t) => t.kind))).toEqual(new Set(['small', 'standard', 'explore', 'hunt']));
  });

  it('is said in few and plain words', () => {
    for (const { id, title, why, task, goal, count } of TEMPLATES) {
      expect(isRoundName(`${id}/n:0/0`), id).toBe(true);
      expect(title.length, id).toBeLessThanOrEqual(24);
      // It has to fit in one line under the small map, with a number after it where there is one.
      expect(task.length, id).toBeLessThanOrEqual(count[1] > 1 ? 22 : 26);
      expect(why.length > 40 && why.length <= 105, `${id} ${why.length}`).toBe(true);
      expect(`${title}${why}${task}`, id).not.toMatch(/[—–;…"']/);
      if (goal.do === 'eat' || goal.do === 'drink') for (const food of goal.of) expect(FOODS[food].fills, id).toBe(goal.do === 'eat' ? 'food' : 'water');
    }
  });

  it('stands on a board of the kind it is, and every one of them has its turn', () => {
    for (const layer of ROUND_LAYERS) {
      const kinds = BOARDS[layer].slots.flat();
      for (const t of TEMPLATES) if (t.layer === layer) expect(kinds, t.id).toContain(t.kind);
    }
    const seen = new Set<string>();
    for (const layer of ROUND_LAYERS) for (const place of placesOf(layer).slice(0, 30)) for (let r = 0; r < 24; r += 1) for (const id of ids(boardOf(layer, place, r, true))) seen.add(id);
    expect([...seen].sort()).toEqual(TEMPLATES.map((t) => t.id).sort());
  });
});

describe('a board', () => {
  it('is the same for whoever looks, in whatever order, and another one elsewhere and half an hour later', () => {
    const one = boardOf('local', 'n:42', 118, true);
    for (const round of [0, 500, 117, 119]) boardOf('local', 'n:42', round, true);
    expect(boardOf('local', 'n:42', 118, true)).toEqual(one);
    expect(one.map((q) => q.name)).toEqual(one.map((q) => `${q.is.id}/n:42/118`));
    const boards = NESTS.map((n) => ids(boardOf('local', n.name, 118, true)).join());
    expect(new Set(boards).size).toBeGreaterThan(60);
    expect([roundAt(0), roundAt(turnsAt(0) - 1), roundAt(turnsAt(0)), turnsAt(3) - turnsAt(2)]).toEqual([0, 0, 1, 30 * 60_000]);
  });

  it('has as many as there are places on it, of the kinds they are for, none twice, and none twice running', () => {
    for (const wild of [true, false]) for (const layer of ROUND_LAYERS) for (const place of placesOf(layer).filter((_, i) => i % 7 === 0)) {
      let was: string[] = [];
      for (let r = 0; r < 48; r += 1) {
        const board = boardOf(layer, place, r, wild), now = ids(board);
        expect(board.every((q, i) => BOARDS[layer].slots[i].includes(q.is.kind)) && board.length === BOARDS[layer].slots.length, `${place} ${r}`).toBe(true);
        expect(new Set(now).size).toBe(now.length);
        expect(now.filter((id) => was.includes(id)), `${place} ${r}`).toEqual([]);
        for (const { count, share, is: { count: [few, many], share: [least, most] } } of board) expect(count >= few && count <= many && share >= least && share <= most).toBe(true);
        was = now;
      }
    }
  });

  it('asks for no hunt where there are no wild insects, and nowhere for what doesn’t grow there', () => {
    for (const layer of ROUND_LAYERS) for (const place of placesOf(layer)) for (let r = 0; r < 12; r += 1) {
      for (const { is } of boardOf(layer, place, r, false)) expect(is.wild, is.id).toBeUndefined();
      const region = layer === 'local' ? siteOf(place)!.region : place;
      for (const { is } of boardOf(layer, place, r, true)) if (is.grows !== undefined) expect(is.grows).toBe(growsIn(region));
    }
  });

  it('has something else on it all evening: in seven hours at one nest a dozen different ones', () => {
    for (const place of ['n:0', 'n:35', 'n:120']) {
      const seen = new Set<string>();
      for (let r = 20; r < 34; r += 1) for (const id of ids(boardOf('local', place, r, true))) seen.add(id);
      expect(seen.size, place).toBeGreaterThanOrEqual(11);
    }
  });
});

describe('what there really is round the nests', () => {
  it('is what they are asked for: sweet plants an ant gets at on foot, or grass with ripe seeds', () => {
    const island = testIsland(), sites = [siteOf('n:0')!, NESTS.find((n) => n.region === 'hanalei-bay')!, NESTS.find((n) => n.region === 'koloa')!, NESTS.find((n) => n.region === 'mana')!];
    for (const { name, region, at } of sites) {
      for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const id = hdTileAt(world(at.wx + dx * HD_TILE_SPAN * 0.4, at.wz + dz * HD_TILE_SPAN * 0.4)), path = resolve('public', `kauai-hd/${hdTileName(id)}.bin`);
        if (island.field.hasTile(id) || !existsSync(path)) continue;
        const b = readFileSync(path);
        island.field.addTile(id, repairGrid(decodeHdTile(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).grid);
      }
      setOrigin(at);
      const detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() }), surface = new CombinedSurface(detail, detail), oil = growsIn(region) === 'oil';
      const there = offersOf(detail.growing(at, oil ? 300 : 500, new Set(oil ? ['grass'] : ['tree', 'shrub', 'broadleaf'])), surface, island.habitatAt).filter((o) => o.food !== 'nectar');
      // As many as she is ever asked for, each of them another one.
      expect(new Set(there.map((o) => o.name)).size, `${name} in ${region}`).toBeGreaterThanOrEqual(3);
    }
    setOrigin(world(0, 0));
  }, 60_000);

  it('is another nest to go to in every region, each with something to climb', () => {
    for (const { id } of REGIONS) expect(NESTS.filter((n) => n.region === id && n.landmark !== null).length, id).toBeGreaterThanOrEqual(3);
  });
});

describe('what it pays', () => {
  it('is its share of what her next level takes, whatever her level, and nothing once there is no next one', () => {
    expect([payOf(10, 1), payOf(10, 50), payOf(2.5, 50)]).toEqual([Math.round(xpFor(1) * 0.1), Math.round(xpFor(50) * 0.1), Math.round(xpFor(50) * 0.025)]);
    expect(payOf(1, 1)).toBeGreaterThanOrEqual(1);
    expect(payOf(20, HIGHEST_LEVEL)).toBe(0);
  });

  it('is more for more of the same', () => {
    const runs = [...Array(200).keys()].flatMap((r) => boardOf('local', 'n:0', r, true)).filter((q) => q.is.id === 'seed-run');
    const by = new Map(runs.map((q) => [q.count, q.share]));
    expect([...by].sort((a, b) => a[0] - b[0])).toEqual([[4, 7], [5, 8], [6, 9], [7, 10]]);
  });
});

describe('those that are hers', () => {
  const here = { home: 'n:0', region: 'kealia', wild: true };

  it('are none in the tutorial anthill or while there is more than one of the first quests before her', () => {
    expect([hasBoards({ ...newProfile(), school: NEW_SCHOOLING }, 'n:0'), hasBoards(known(2), 'n:0'), hasBoards(known(1), 'n:0'), hasBoards(known(), 'n:0')]).toEqual([false, false, true, true]);
    expect(goingOf(known(2), { ...here, round: 3 })).toEqual([]);
  });

  it('are first what she says she is at, then what is on the boards, and last what she only began by the way, whatever has come since and wherever she goes', () => {
    const [a, b, c] = boardOf('local', 'n:0', 3, true), [theirs, far] = boardOf('regional', 'kealia', 3, true), names = (of: readonly { quest: RoundQuest }[]): string[] => of.map((g) => g.quest.name);
    const p = known(0, { rounds: [state(c.is.id, 'n:0', 3, { done: 1 }), state(theirs.is.id, 'kealia', 3, { took: true }), state(b.is.id, 'n:0', 3, { took: true })] });
    const now = goingOf(p, { ...here, round: 3 });
    expect(names(now)).toEqual([theirs, b, a, c, far].map((q) => q.name));
    expect(now.map((g) => [g.late, g.state?.done])).toEqual([[false, 0], [false, 0], [false, undefined], [false, 1], [false, undefined]]);
    const later = goingOf(p, { ...here, region: 'poipu', round: 4 });
    expect(names(later)).toEqual([theirs, b, ...boardOf('local', 'n:0', 4, true), ...boardOf('regional', 'poipu', 4, true), c].map((q) => q.name));
    expect(later.map((g) => g.late)).toEqual([true, true, false, false, false, false, false, true]);
    // On the sea, or before anybody knows where she is, only her nest asks for anything.
    expect(goingOf(known(), { ...here, region: '', round: 3 })).toHaveLength(3);
  });

  it('never ask whoever has discovered everything to discover something', () => {
    const everything = [...NESTS.flatMap((n) => n.landmark?.name ?? []), ...BEACONS.filter((b) => !b.main).map((b) => b.name)];
    const asks = (p: Profile): boolean => [...Array(48).keys()].some((round) => goingOf(p, { ...here, round }).some((g) => g.quest.is.goal.do === 'discover'));
    expect([asks(known()), asks(known(0, { found: everything.slice(1) })), asks(known(0, { found: everything }))]).toEqual([true, true, false]);
  });

  it('are forgotten when nothing can come of them any more: paid ones once they are on no board, and of those she has begun the oldest, but never before the others what she says she is at', () => {
    const states = [1, 2, 3, 4, 5, 6, 7, 8].map((r) => state('seed-run', 'n:0', r, r === 1 ? { took: true } : {}));
    states.push(state('dew-round', 'n:0', 7, { status: 'done', at: 8 }), state('lookout', 'n:0', 8, { status: 'done', at: 8 }));
    // While its round lasts everything of it stays, and six from before.
    expect(tidy(states, 8)).toBe(true);
    expect(states.map((s) => s.round)).toEqual([1, 3, 4, 5, 6, 7, 8, 7, 8]);
    expect(tidy(states, 8)).toBe(false);
    tidy(states, 9);
    expect(states.map((s) => [s.id, s.round])).toEqual([1, 4, 5, 6, 7, 8].map((r) => ['seed-run', r]));
    // One from a round that hasn't been yet is out of no real save.
    const ahead = [state('seed-run', 'n:0', 900)];
    tidy(ahead, 7);
    expect(ahead).toEqual([]);
  });

  it('are enough when so many have been paid: then there is nothing more until the next round', () => {
    const { most } = BOARDS.regional, paid = Array.from({ length: most }, (_, i) => state('far-and-wide', REGIONS[i].id, 7, { status: 'done', at: 7 }));
    expect([isFull('regional', paid.slice(1), 7), isFull('regional', paid, 7), isFull('regional', paid, 8), isFull('local', paid, 7)]).toEqual([false, true, false, false]);
  });
});

describe('where it counts', () => {
  const home = siteOf('n:0')!, far = (dx: number): { wx: number; wz: number } => ({ wx: home.at.wx + dx, wz: home.at.wz });
  const quest = (id: string, place: string): Pick<RoundQuest, 'is' | 'place'> => ({ is: TEMPLATES.find((t) => t.id === id)!, place });

  it('is near her nest for what is asked near it, well away from it for what is asked far off, and only in the region that asks', () => {
    const dew = quest('dew-round', 'n:0'), other = quest('water-elsewhere', 'kealia'), word = quest('word-from-elsewhere', 'n:0');
    expect([fits(dew, far(1400), 'kealia', home, []), fits(dew, far(1600), 'kealia', home, [])]).toEqual([true, false]);
    expect([fits(other, far(1900), 'kealia', home, []), fits(other, far(2100), 'kealia', home, []), fits(other, far(2100), 'poipu', home, [])]).toEqual([false, true, false]);
    expect([fits(word, far(2100), 'kealia', home, []), fits(word, far(2100), 'poipu', home, []), fits(word, far(2100), '', home, [])]).toEqual([false, true, false]);
  });

  it('is somewhere else each time, for whoever is to look round', () => {
    const walk = quest('border-walk', 'n:0'), been = placesIn([`${home.at.wx + 500}_${home.at.wz}`, 's:dew:1.2.0', 'n:3']);
    expect(been).toHaveLength(1);
    expect([fits(walk, far(300), 'kealia', home, []), fits(walk, far(500), 'kealia', home, been), fits(walk, far(880), 'kealia', home, been), fits(walk, far(920), 'kealia', home, been)]).toEqual([false, false, false, true]);
  });
});

describe('out of a save', () => {
  it('come back as they were', () => {
    const rounds = [state('seed-run', 'n:0', 5, { done: 2, counted: ['1.2.3.4', '1.2.3.5'], took: true }), state('far-and-wide', 'kealia', 6, { done: 7, status: 'done', paid: 850, at: 6 })];
    expect(readProfile(JSON.parse(JSON.stringify(known(0, { rounds })))).rounds).toEqual(rounds);
    expect(questOfRound(rounds[0])).toMatchObject({ name: 'seed-run/n:0/5', place: 'n:0', round: 5 });
  });

  it('there are none in one from before there were any, and all the rest of it is whole', () => {
    const old = JSON.parse(JSON.stringify(known(1, { regions: ['kealia'], found: ['s:grass:1.2.3'] }))) as Record<string, unknown> & { tally: Record<string, number> };
    delete old.rounds;
    old.tally = { drunk: 1234.5, drinks: 31, eaten: 20, meals: 4, walked: 99_000, flown: 0, played: 7200, longest: 5000, delivered: 12, quests: 9, deaths: 2, felled: 3 };
    const p = readProfile(old);
    expect(p.quests).toEqual(known(1).quests);
    expect(p).toMatchObject({ rounds: [], regions: ['kealia'], found: ['s:grass:1.2.3'], tally: { ...old.tally, seeds: 0, meat: 0, cut: 0, slept: 0, journeys: 0, bites: 0, together: 0, local: 0, regional: 0, tamed: 0 } });
  });

  it('rubbish is left out, and never too much of anything', () => {
    const read = (rounds: unknown): RoundState[] => readProfile({ ...known(), rounds }).rounds, good = state('seed-run', 'n:0', 5);
    for (const bad of [null, 7, 'x', {}, [null, 3, 'n:0', []], [{ ...good, id: '../etc' }], [{ ...good, id: 5 }], [{ ...good, place: 'n:one' }], [{ ...good, place: 'atlantis' }], [{ ...good, round: -1 }], [{ ...good, round: 1.5 }], [{ ...good, round: '5' }], [{ ...good, status: 'paid' }]]) expect(read(bad)).toEqual([]);
    expect(read([good, good, { ...good, round: 6 }])).toHaveLength(2);
    expect(read([{ ...good, done: 'many', counted: [1, null, 'a', 'b'.repeat(200)], revision: 'x', took: 'yes', paid: 1e9, at: 3 }])).toEqual([{ ...good, counted: ['a'] }]);
    // One that is done stays done, whatever else is wrong with it: it never pays again.
    expect(read([{ ...good, status: 'done', paid: 'lots', at: null }])).toEqual([{ ...good, status: 'done', paid: 0, at: 5 }]);
    expect(read(Array.from({ length: 99 }, (_, i) => ({ ...good, round: i })))).toHaveLength(MOST_ROUNDS);
    expect(read([{ ...good, counted: Array.from({ length: 99 }, (_, i) => `t${i}`) }])[0].counted).toHaveLength(MOST_COUNTED);
  });

  it('names are read as carefully, for a phone sends them', () => {
    expect(['seed-run/n:0/118', 'far-and-wide/kilauea-pasture/0'].every(isRoundName)).toBe(true);
    for (const bad of [null, 5, '', 'seed-run', 'seed-run/n:0', 'seed-run/n:0/1/2', 'Seed/n:0/1', 'seed-run/n:0/-1', 'seed-run/n:0/1e9', `${'a'.repeat(90)}/n:0/1`]) expect(isRoundName(bad)).toBe(false);
    // One that nobody knows any more is left alone, and one of a place it can't be of.
    expect([questOfRound(state('long-gone', 'n:0', 1)), questOfRound(state('seed-run', 'kealia', 1)), questOfRound(state('far-and-wide', 'n:0', 1))]).toEqual([null, null, null]);
    expect(goingOf(known(0, { rounds: [state('long-gone', 'n:0', 1)] }), { home: 'n:0', region: '', wild: true, round: 1 })).toHaveLength(3);
  });
});

describe('in her journal', () => {
  const here = (more: Partial<Here> = {}): Here => ({ round: 3, region: 'kealia', wild: true, level: 10, ...more });

  it('they come after those that are asked once, with what they pay and how long they stay', () => {
    const { quests, boards } = journalOf(known(1), 'n:0', here());
    expect(quests.filter((q) => !q.finished).map((q) => q.again !== undefined)).toEqual([false, true, true, true, true, true]);
    expect(boards).toEqual([
      { layer: 'local', title: 'Local', place: 'Keālia Strand · First nest', turnsAt: turnsAt(3), full: false }, { layer: 'regional', title: 'Regional', place: 'Keālia Strand', turnsAt: turnsAt(3), full: false },
    ]);
    for (const { xp, again } of quests.filter((q) => q.again !== undefined)) expect(xp).toBe(Math.round((xpFor(10) * again!.share) / 100));
    // A plant has its name in it.
    for (const q of quests) expect(q.task).not.toContain('{');
  });

  it('there is a word on how to come by them before there are any, and none at all in the tutorial anthill or where nobody knows of them', () => {
    expect(journalOf(known(2), 'n:0', here())).toMatchObject({ boards: [] });
    expect(journalOf({ ...known(), school: { ...BEFORE, state: 'in' }, visit: [] }, 'n:0', here()).boards).toBeUndefined();
    expect(journalOf(known(), 'n:0').boards).toBeUndefined();
  });

  it('say what one has paid, however much more it would pay by now, and nothing of what there is no more pay for', () => {
    const { most } = BOARDS.regional, [one] = boardOf('local', 'n:0', 3, true);
    const paid = journalOf(known(0, { rounds: [state(one.is.id, 'n:0', 3, { status: 'done', done: one.count, paid: 77, at: 3 })] }), 'n:0', here({ level: 99 }));
    expect(paid.quests.find((q) => q.id === one.name)).toMatchObject({ finished: true, xp: 77, done: one.count, of: one.count, seeks: null });
    const full = journalOf(known(0, { rounds: Array.from({ length: most }, (_, i) => state('far-and-wide', REGIONS[i + 4].id, 3, { status: 'done', at: 3, paid: 5 })) }), 'n:0', here());
    expect(full.boards?.map((b) => b.full)).toEqual([false, true]);
    expect(full.quests.filter((q) => !q.finished).map((q) => q.layer)).toEqual(['local', 'local', 'local']);
  });

  it('each says what to look for', () => {
    const rows = new Map<string, ReturnType<typeof journalOf>['quests'][number]>();
    for (const region of ['kealia', 'koloa']) {
      const home = NESTS.find((n) => n.region === region)!.name;
      for (let round = 0; round < 60; round += 1) for (const q of journalOf(known(), home, here({ round, region })).quests) if (q.again !== undefined) rows.set(q.id.split('/')[0], q);
    }
    expect([...rows.keys()].sort()).toEqual(TEMPLATES.map((t) => t.id).sort());
    const seeks = Object.fromEntries([...rows].map(([id, q]) => [id, q.seeks]));
    for (const [id, s] of Object.entries(seeks)) expect(s, id).not.toBeNull();
    expect(seeks['news-for-the-queen']).toMatchObject({ sort: 'home', room: 'queen' });
    expect(seeks['good-neighbors']).toMatchObject({ sort: 'seed', there: true });
    expect(seeks['meat-for-the-brood']).toMatchObject({ sort: 'food', of: ['meat'] });
    expect(seeks['all-of-us']).toEqual({ sort: 'prey' });
    expect(seeks['border-walk']).toMatchObject({ sort: 'explore', only: { from: 405, to: 1495, apart: 405, first: { what: 'Home' } } });
    expect(seeks['far-and-wide']).toMatchObject({ sort: 'explore', only: { first: { what: 'Next nest' } } });
    expect(seeks['view-from-there']).toMatchObject({ sort: 'climb' });
  });

  it('whoever is to climb is shown the next lookout she hasn’t climbed for it, and whoever is to discover one she doesn’t know', () => {
    const others = NESTS.filter((n) => n.region === 'kealia' && n.name !== 'n:0'), at = (id: string, more: Partial<RoundState>, found: string[] = []) => {
      const round = [...Array(60).keys()].find((r) => ids(boardOf('regional', 'kealia', r, true)).includes(id))!;
      return journalOf(known(0, { found, rounds: [state(id, 'kealia', round, more)] }), 'n:0', here({ round })).quests.find((q) => q.id.startsWith(id))!.seeks as { name: string };
    };
    const first = at('view-from-there', {}).name, site = others.find((n) => n.landmark?.name === first)!;
    expect(site).toBeDefined();
    expect(at('view-from-there', { counted: [site.name] }).name).not.toBe(first);
    expect(at('first-footprints', {}).name).toBe(first);
    expect(at('first-footprints', {}, [first]).name).not.toBe(first);
    // With all of this region behind her there is still the rest of the island.
    expect(at('first-footprints', {}, NESTS.filter((n) => n.region === 'kealia').map((n) => n.landmark!.name))).toEqual({ sort: 'explore' });
  });
});
