/** What a player reads in her journal. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Landmark } from '../../src/game/nest/catalog';
import { roomOf } from '../../src/game/nest/plan';
import { homeOf, planOf } from '../../src/game/nest/site';
import { journalOf } from '../../src/game/quest/journal';
import { newProfile, type Profile, type QuestStatus } from '../../src/game/quest/profile';
import { inWords } from '../../src/game/quest/words';

const landmarks = vi.hoisted(() => new Map<string, unknown>());
vi.mock('../../src/game/nest/catalog', async (original) => {
  const real = await original<typeof import('../../src/game/nest/catalog')>();
  return { ...real, siteOf: (name: string) => { const site = real.siteOf(name); return site === null ? null : { ...site, landmark: landmarks.get(name) ?? null }; } };
});
const FLOWER: Landmark = { name: 's:flower:1.2.3', what: 'flower', at: world(100, 200), height: 20, tall: 12 };
beforeEach(() => { landmarks.clear(); landmarks.set('n:0', FLOWER); });

const having = (quests: [string, number, QuestStatus][]): Profile =>
  ({ ...newProfile(), quests: quests.map(([id, done, status]) => ({ id, revision: 1, nest: 'n:0', done, status, counted: [] })) });

describe('the journal', () => {
  it('has the open ones first, in the order they come, then the finished, and nothing it doesn’t know', () => {
    const { quests } = journalOf(having([['above-the-grass', 0, 'open'], ['find-the-raft', 1, 'open'], ['first-drink', 1, 'done'], ['stock-the-nursery', 1, 'open'], ['sweet-discovery', 1, 'done']]), 'n:0');
    expect(quests.map((q) => [q.id, q.finished, q.done, q.of])).toEqual([
      ['stock-the-nursery', false, 1, 3], ['above-the-grass', false, 0, 1], ['first-drink', true, 1, 1], ['sweet-discovery', true, 1, 1],
    ]);
    expect(quests[0]).toMatchObject({ title: 'Stock the Nursery', task: 'Bring seeds to the food store', layer: 'local', xp: 100 });
    for (const q of quests) expect(q.why.length).toBeGreaterThan(20);
    expect(journalOf(newProfile(), 'n:0').quests).toEqual([]);
    expect(journalOf(newProfile(), 'n:0').milestones).toHaveLength(10);
  });

  it('says where to go, when that is one place: to the plant, and to the store, wherever the nest has it', () => {
    const rows = (p: Profile, design?: number) => Object.fromEntries(journalOf(p, 'n:0', design).quests.map((q) => [q.id, q]));
    const open = having([['first-drink', 0, 'open'], ['sweet-discovery', 0, 'open'], ['stock-the-nursery', 0, 'open'], ['above-the-grass', 0, 'open']]);
    expect(rows(open)['above-the-grass']).toMatchObject({ task: 'Climb to the top of the flower', to: { at: { wx: 100, wz: 200 }, what: 'flower' } });
    expect(rows(open)['first-drink'].to).toBeNull();
    expect(rows(open)['sweet-discovery'].to).toBeNull();
    for (const design of [1, 2, 3]) {
      const site = homeOf('n:0'), { at } = roomOf(planOf(site, design), 'food'), { to } = rows(open, design)['stock-the-nursery'];
      expect(to!.what).toBe('food store');
      expect(Math.hypot(to!.at.wx - site.at.wx - at.x, to!.at.wz - site.at.wz - at.z)).toBeLessThan(1e-6);
    }
    // Nowhere any more, once it is done.
    expect(rows(having([['stock-the-nursery', 3, 'done']]))['stock-the-nursery']).toMatchObject({ to: null, done: 3 });
    // A plant that has gone from the catalog is no reason to fall over.
    landmarks.clear();
    expect(rows(open)['above-the-grass']).toMatchObject({ to: null, task: 'Climb to the top of the plant' });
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
