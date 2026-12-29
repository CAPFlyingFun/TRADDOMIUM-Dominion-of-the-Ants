/** What a player reads in her journal. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Landmark } from '../../src/game/nest/catalog';
import { journalOf } from '../../src/game/quest/journal';
import { SERIES } from '../../src/game/quest/milestones';
import { newProfile, type Profile, type QuestStatus } from '../../src/game/quest/profile';
import { BEFORE, NEW_SCHOOLING } from '../../src/game/school/contract';
import { inWords } from '../../src/game/quest/words';

const landmarks = vi.hoisted(() => new Map<string, unknown>());
vi.mock('../../src/game/nest/catalog', async (original) => {
  const real = await original<typeof import('../../src/game/nest/catalog')>();
  return { ...real, siteOf: (name: string) => { const site = real.siteOf(name); return site === null ? null : { ...site, landmark: landmarks.get(name) ?? null }; } };
});
const FLOWER: Landmark = { name: 's:flower:1.2.3', what: 'flower', at: world(100, 200), height: 20, tall: 12 };
beforeEach(() => { landmarks.clear(); landmarks.set('n:0', FLOWER); });

const having = (quests: [string, number, QuestStatus][]): Profile =>
  ({ ...newProfile(), school: BEFORE, quests: quests.map(([id, done, status]) => ({ id, revision: 1, nest: 'n:0', done, status, counted: [] })) });

describe('the journal', () => {
  it('has the open ones first, in the order they come, then the finished, and nothing it doesn’t know', () => {
    const { quests } = journalOf(having([['above-the-grass', 0, 'open'], ['find-the-raft', 1, 'open'], ['first-drink', 1, 'done'], ['stock-the-nursery', 1, 'open'], ['sweet-discovery', 1, 'done']]), 'n:0');
    expect(quests.map((q) => [q.id, q.finished, q.done, q.of])).toEqual([
      ['stock-the-nursery', false, 1, 3], ['above-the-grass', false, 0, 1], ['sweet-discovery', true, 1, 1], ['first-drink', true, 1, 1],
    ]);
    expect(quests[0]).toMatchObject({ title: 'Stock the Nursery', task: 'Bring seeds home', layer: 'local', xp: 100 });
    for (const q of quests) expect(q.why.length).toBeGreaterThan(20);
    expect(journalOf(newProfile(), 'n:0').quests).toEqual([]);
    expect(journalOf(newProfile(), 'n:0').milestones.map((m) => m.id)).toEqual(SERIES.map((s) => s.id));
  });

  it('says what to look for: food and water by what they are, seeds and whose store they are for, and the top of the plant', () => {
    const rows = (p: Profile) => Object.fromEntries(journalOf(p, 'n:0').quests.map((q) => [q.id, q]));
    const open = having([['first-drink', 0, 'open'], ['sweet-discovery', 0, 'open'], ['stock-the-nursery', 0, 'open'], ['above-the-grass', 0, 'open']]);
    expect(rows(open)['above-the-grass']).toMatchObject({ task: 'Climb the flower', seeks: { sort: 'climb', at: { wx: 100, wz: 200 }, what: 'flower' } });
    expect(rows(open)['first-drink'].seeks).toEqual({ sort: 'water', of: ['spring', 'dew'] });
    expect(rows(open)['sweet-discovery'].seeks).toEqual({ sort: 'food', of: ['nectar', 'sap', 'honeydew', 'store'] });
    expect(rows(open)['stock-the-nursery'].seeks).toEqual({ sort: 'seed', nest: 'n:0' });
    // What there is to do first at home leads to what that nest has in its own store.
    const home = rows(having([['home-water', 0, 'open'], ['home-meal', 0, 'open']]));
    expect([home['home-water'].seeks, home['home-meal'].seeks]).toEqual([{ sort: 'water', of: ['pool'], nest: 'n:0' }, { sort: 'food', of: ['store'], nest: 'n:0' }]);
    // In the tutorial anthill only its lessons are hers, and they lead to its rooms. On a visit they pay nothing.
    const lesson = (id: string, school: Profile['school'], more: Partial<Profile> = {}) => journalOf({ ...having([['above-the-grass', 0, 'open']]), school, ...more }, 'n:0').quests.find((q) => q.id === id), state = (id: string) => [{ id, revision: 1, nest: 'n:1', done: 0, status: 'open' as const, counted: [] }];
    expect(lesson('above-the-grass', NEW_SCHOOLING)).toBeUndefined();
    expect(lesson('first-steps', NEW_SCHOOLING, { quests: state('first-steps') })).toMatchObject({ intro: true, xp: 10, seeks: { sort: 'place', nest: 'n:1', what: 'Food store' } });
    expect(lesson('first-steps', { ...BEFORE, state: 'in' }, { visit: state('first-steps') })).toMatchObject({ intro: true, xp: 0 });
    // Two of them are done wherever she stands.
    for (const id of ['five-speeds', 'catch-your-breath']) expect(lesson(id, NEW_SCHOOLING, { quests: state(id) })).toMatchObject({ intro: true, xp: 10, seeks: null });
    // Nothing any more, once it is done.
    expect(rows(having([['stock-the-nursery', 3, 'done']]))['stock-the-nursery']).toMatchObject({ seeks: null, done: 3 });
    // A plant that has gone from the catalog is no reason to fall over.
    landmarks.clear();
    expect(rows(open)['above-the-grass']).toMatchObject({ seeks: null, task: 'Climb the plant' });
  });
});

describe('numbers in words', () => {
  it('are short, and never say more than there is', () => {
    const said = (unit: Parameters<typeof inWords>[0], all: Record<string, number>): void => { for (const [words, n] of Object.entries(all)) expect(inWords(unit, n)).toBe(words); };
    said('number', { 0: 0, 7: 7.9, 999: 999, '1,204': 1204.6, '1,000,000': 1e6 });
    said('cm', { '0 cm': 0.4, '99 cm': 99.99, '1 m': 100, '1.2 m': 129, '10 m': 1000, '99.9 m': 9_999, '100 m': 10_000, '999 m': 99_999, '1 km': 100_000, '1.2 km': 129_999, '100 km': 1e7, '1,234 km': 123_456_789 });
    said('seconds', { '0 s': 0.9, '59 s': 59.9, '5 min': 300, '59 min': 3599, '1 h': 3600, '3 h 20 min': 12_000, '24 h': 86_400, '47 h 59 min': 172_799, '2 days': 172_800, '5 days 3 h': 442_800, '1 year': 31_536_000, '1 year 1 day': 31_622_400, '2 years 10 days': 63_936_000 });
  });
});
