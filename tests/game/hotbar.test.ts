import { describe, expect, it, vi } from 'vitest';
import type { Equipped } from '../../src/game/abilities/loadout';
import { ABILITIES } from '../../src/game/abilities/table';
import { looseShelf } from '../../src/game/app/shelf';
import { FIRST_BAR, pageAfter, readBar } from '../../src/game/hotbar/bar';
import { DEED_IDS, PAGE_IDS, SLOTS, type PageId } from '../../src/game/hotbar/contract';
import { Hotbar } from '../../src/game/hotbar/Hotbar';
import { FIGHT } from '../../src/game/settings';

function bar(her: Partial<Equipped> = {}, shelf = looseShelf()) {
  const now = { her: { kind: 'worker', growth: 0, ...her } as Equipped, fought: Infinity };
  return { now, shelf, box: new Hotbar({ shelf, who: () => now.her, world: () => ({ fantasyAbilities: 1 }), fought: () => now.fought }) };
}
const filled = (box: Hotbar, page: PageId): unknown[] => box.now.pages[page].filter((use) => use !== null);

describe('the hotbar', () => {
  it('begins with what is in the game, and with nothing that isn’t', () => {
    const { box } = bar();
    expect(PAGE_IDS.map((page) => filled(box, page))).toEqual([['bite', 'grip', 'call', 'sense', 'sting'], ['reserve', 'rest', 'travel', 'sense'], ['call', 'travel']]);
    expect([box.now.page, box.now.main]).toEqual(['combat', 'bite']);
    for (const page of PAGE_IDS) {
      expect(box.now.pages[page]).toHaveLength(SLOTS);
      for (const use of box.now.pages[page]) if (use !== null && use in ABILITIES) expect(ABILITIES[use as keyof typeof ABILITIES].ready).toBe(true);
    }
    expect(box.choices).toEqual(['bite', 'grip', 'sting', 'call', 'sense', ...DEED_IDS]);
  });

  it('puts in, takes out and changes round, tells whoever listens, and is still so the next time', () => {
    const { box, shelf } = bar(), heard = vi.fn();
    box.onChange(heard);
    expect([box.put('combat', 4, 'rest'), box.put('combat', 2, null), box.swap('combat', 0, 1), box.setMain('grip')]).toEqual([null, null, null, null]);
    // It lies on a page only once: put somewhere else, it is gone from where it was.
    expect(box.put('combat', 9, 'grip')).toBeNull();
    expect(box.now.pages.combat).toEqual([null, 'bite', null, 'sense', 'rest', null, null, null, null, 'grip']);
    box.turn('survival');
    expect(heard).toHaveBeenCalledTimes(6);
    expect(bar({}, shelf).box.now).toEqual(box.now);
    // Somebody else's is her own.
    expect(bar().box.now).toEqual(FIRST_BAR);
    box.reset();
    expect(box.now).toEqual({ ...FIRST_BAR, page: 'survival' });
  });

  it('has the sense by itself on a bar nobody has arranged, and leaves every other as it is', () => {
    /** What v3.0.81 wrote down as soon as a page was turned. */
    const row = (...uses: string[]): (string | null)[] => Array.from({ length: SLOTS }, (_, i) => uses[i] ?? null);
    const before = { page: 'survival', main: 'bite', pages: { combat: row('bite', 'grip', 'call'), survival: row('reserve', 'rest', 'travel'), colony: row('call', 'travel') } };
    const from = (raw: unknown) => {
      const shelf = looseShelf();
      shelf.write('hotbar', raw);
      return bar({}, shelf);
    };
    expect(from(before).box.now).toEqual({ ...FIRST_BAR, page: 'survival' });
    // Anything at all that she has moved, and nothing is changed for her.
    for (const [pages, main] of [[{ ...before.pages, colony: row('call') }, 'bite'], [{ ...before.pages, combat: row('grip', 'bite', 'call') }, 'bite'], [before.pages, 'grip']] as const) {
      const { now } = from({ page: 'combat', main, pages }).box;
      // But for the sting, which came with v3.0.100: into the first slot of the fight page that was empty.
      expect([now.main, now.pages]).toEqual([main, { ...pages, combat: row(...pages.combat.filter((u): u is string => u !== null), 'sting') }]);
    }
    // Taken out, it stays out, and she can have it back.
    const { box, shelf } = bar();
    box.put('combat', 3, null);
    box.put('combat', 4, null);
    box.put('survival', 3, null);
    expect(bar({}, shelf).box.now.pages).toEqual(before.pages);
    box.reset();
    expect(bar({}, shelf).box.now.pages).toEqual(FIRST_BAR.pages);
    for (const since of [null, '1', {}, NaN]) expect(from({ ...before, since }).box.now.pages).toEqual(FIRST_BAR.pages);
  });

  it('can’t be moved about in a fight, nor for a while after, but its pages can be turned', () => {
    const { box, now } = bar();
    now.fought = FIGHT.peace - 0.1;
    expect([box.put('combat', 0, null), box.swap('combat', 0, 1), box.setMain('grip')]).toEqual(['fight', 'fight', 'fight']);
    box.reset();
    box.turn(pageAfter(box.now.page));
    expect(box.now).toEqual({ ...FIRST_BAR, page: 'survival' });
    now.fought = FIGHT.peace;
    expect(box.put('combat', 0, null)).toBeNull();
  });

  it('takes nothing she hasn’t unlocked or has put away', () => {
    const { box, now } = bar({ unequipped: ['grip'] });
    expect([box.put('colony', 5, 'fireball'), box.put('colony', 5, 'sting'), box.put('colony', 5, 'grip'), box.setMain('grip'), box.put('colony', 5, 'bite')]).toEqual(['locked', null, 'unequipped', 'unequipped', null]);
    expect(box.choices).not.toContain('grip');
    // What lies there already stays: it only doesn't work until she takes it up again.
    expect(box.now.pages.combat[1]).toBe('grip');
    now.her = { kind: 'worker', growth: 0 };
    expect(box.choices).toContain('grip');
  });

  it.each([[-1], [SLOTS], [1.5], [NaN]])('knows no slot %d', (slot) => {
    const { box } = bar();
    box.put('combat', slot, 'rest');
    box.swap('combat', slot, 0);
    expect(box.now).toEqual(FIRST_BAR);
  });

  it.each([null, 3, 'bar', [], {}, { page: 'war', main: 'toString', pages: 4 }, { pages: { combat: 'bite' } }, { main: 'fireball', pages: { __proto__: [] } }])('makes the first bar of %j', (raw) => {
    expect(readBar(raw)).toEqual(FIRST_BAR);
  });

  it('reads strictly: ten to a page, nothing twice, and nothing the game can’t do', () => {
    const { pages, page, main } = readBar({ page: 'colony', main: 'call', pages: { combat: ['bite', 'bite', 'sting', 'constructor', 5, null, 'rest', 0, 0, 'travel', 'call', 'grip'], war: ['bite'] } });
    expect(pages.combat).toEqual(['bite', null, 'sting', null, null, null, 'rest', null, null, 'travel']);
    expect([page, main, pages.survival, Object.keys(pages)]).toEqual(['colony', 'call', FIRST_BAR.pages.survival, [...PAGE_IDS]]);
  });
});
