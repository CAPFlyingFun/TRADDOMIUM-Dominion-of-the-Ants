// @vitest-environment jsdom
/** The page of her inventory, the stats of an animal of hers: what it lifts stands beside what it has room for, each with its own button. */
import { describe, expect, it } from 'vitest';
import { bearsOf, liftsOf } from '../../src/game/bag/bag';
import { BagPage, type BagDoes, type BagNow } from '../../src/game/controls/BagPage';
import { readRecruited, type Recruited } from '../../src/game/life/recruited';
import { DEFAULT_SETTINGS } from '../../src/game/settings';

describe('the stats of one that is hers', () => {
  it('show Carrying and Inventory in mg, as this world has them, and a point goes into the one that was tapped', () => {
    const settings = { ...DEFAULT_SETTINGS, carryTimes: 2 }, own = readRecruited({ id: 'o:1', owner: 'p-anna01', species: 'wolf-spider', name: 'Shadow', size: 1, given: 5, points: { wild: {}, bonus: {}, earned: {} }, life: { level: 6 } }) as Recruited, did: BagDoes[] = [];
    const now: BagNow = { bag: [], jaws: null, most: 80, lifts: 40, food: 0, water: 0, settings, others: [{ id: own.id, title: own.name, sort: 'creature', bag: [], most: bearsOf(own, {}, settings), why: '', own }] };
    const page = new BagPage({ now: () => now, on: (what) => void did.push(what), onBack: () => undefined, onResume: () => undefined });
    page.show(true);
    page.element.querySelector<HTMLElement>('[data-bag="stats on"]')!.click();
    const row = (stat: string): string => page.element.querySelector(`[data-bag="train ${stat}"]`)!.closest('.stat')!.textContent ?? '';
    expect(row('carry')).toContain(`Carrying${Math.round(liftsOf(own, {}, settings))} mg`);
    expect(row('pack')).toContain(`Inventory${Math.round(bearsOf(own, {}, settings))} mg`);
    page.element.querySelector<HTMLElement>('[data-bag="train carry"]')!.click();
    expect(did).toEqual([{ does: 'train', stat: 'carry', with: 'o:1' }]);
  });
});
