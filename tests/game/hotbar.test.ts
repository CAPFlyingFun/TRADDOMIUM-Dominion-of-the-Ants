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
    expect(PAGE_IDS.map((page) => filled(box, page))).toEqual([['bite', 'grip', 'call'], ['reserve', 'rest', 'travel'], ['call', 'travel']]);
    expect([box.now.page, box.now.main]).toEqual(['combat', 'bite']);
    for (const page of PAGE_IDS) {
      expect(box.now.pages[page]).toHaveLength(SLOTS);
      for (const use of box.now.pages[page]) if (use !== null && use in ABILITIES) expect(ABILITIES[use as keyof typeof ABILITIES].ready).toBe(true);
    }
    expect(box.choices).toEqual(['bite', 'grip', 'call', ...DEED_IDS]);
  });

  it('puts in, takes out and changes round, tells whoever listens, and is still so the next time', () => {
    const { box, shelf } = bar(), heard = vi.fn();
    box.onChange(heard);
    expect([box.put('combat', 4, 'rest'), box.put('combat', 2, null), box.swap('combat', 0, 1), box.setMain('grip')]).toEqual([null, null, null, null]);
    // It lies on a page only once: put somewhere else, it is gone from where it was.
    expect(box.put('combat', 9, 'grip')).toBeNull();
    expect(box.now.pages.combat).toEqual([null, 'bite', null, null, 'rest', null, null, null, null, 'grip']);
    box.turn('survival');
    expect(heard).toHaveBeenCalledTimes(6);
    expect(bar({}, shelf).box.now).toEqual(box.now);
    // Somebody else's is her own.
    expect(bar().box.now).toEqual(FIRST_BAR);
    box.reset();
    expect(box.now).toEqual({ ...FIRST_BAR, page: 'survival' });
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
    expect([box.put('colony', 5, 'fireball'), box.put('colony', 5, 'sting'), box.put('colony', 5, 'grip'), box.setMain('grip'), box.put('colony', 5, 'bite')]).toEqual(['locked', 'locked', 'unequipped', 'unequipped', null]);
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
    expect(pages.combat).toEqual(['bite', null, null, null, null, null, 'rest', null, null, 'travel']);
    expect([page, main, pages.survival, Object.keys(pages)]).toEqual(['colony', 'call', FIRST_BAR.pages.survival, [...PAGE_IDS]]);
  });
});
