// @vitest-environment jsdom
/** The page of her inventory, the stats of an animal of hers: what it lifts stands beside what it has room for, each with its own button. */
import { describe, expect, it } from 'vitest';
import { bearsOf, isRotting, liftsOf, type Item } from '../../src/game/bag/bag';
import { BagPage, type BagDoes, type BagNow } from '../../src/game/controls/BagPage';
import { LOOK } from '../../src/game/ground/things';
import { foodWord, OF_CROP, OF_LITTER, takesFood } from '../../src/game/knock/numbers';
import { readRecruited, type Recruited } from '../../src/game/life/recruited';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import type { CreatureKey } from '../../src/game/wild/species';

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

describe('one that sleeps beside her', () => {
  const settings = DEFAULT_SETTINGS, leaf: Item = { name: '1.2.3.4', mg: 2, look: LOOK.leaf }, stone: Item = { name: '1.2.3.5', mg: 9, look: LOOK.stone }, meat: Item = { name: 'm:4', mg: 10, look: LOOK.meat, piece: { of: 'stag-beetle', mg: 10, worth: 20 } as never };
  /** What can be done with that heap, with this one before her. */
  const page = (species: CreatureKey, bag: readonly Item[] = []): { readonly may: (it: Item) => boolean; readonly words: string } => {
    const other = { id: `i:${species}:1.2.3`, title: 'One', sort: 'sleeper' as const, most: 0, why: '', bag, wants: foodWord(species), eats: (h: { look: number; of: string }) => (h.of !== '' ? takesFood(species, h.of) : isRotting(h.look) && takesFood(species, OF_LITTER)), drinks: takesFood(species, OF_CROP) };
    const now: BagNow = { bag: [leaf, stone, meat], jaws: null, most: 80, lifts: 40, food: 200, water: 0, settings, others: [other] }, it = new BagPage({ now: () => now, on: () => undefined, onBack: () => undefined, onResume: () => undefined });
    it.show(true);
    return {
      words: it.element.textContent ?? '',
      may: ({ look, piece }) => {
        const pick = (): HTMLElement => it.element.querySelector(`[data-bag="pick me|${look}|${piece?.of ?? ''}"]`)!;
        pick().click();
        const can = it.element.querySelector('[data-bag^="gives"]') !== null;
        pick().click();
        return can;
      },
    };
  };
  it('a worm can be given a leaf, and neither a pebble nor meat nor anything out of her reserve', () => {
    const worm = page('earthworm'), wolf = page('wolf-spider');
    expect([leaf, stone, meat].map(worm.may)).toEqual([true, false, false]);
    expect([leaf, stone, meat].map(wolf.may)).toEqual([false, false, true]);
    expect([worm.words.includes('Give it dead leaves'), worm.words.includes('Feed it'), wolf.words.includes('Give it meat'), wolf.words.includes('Feed it')]).toEqual([true, false, true, true]);
    // What lies before it is a leaf, and not some meat.
    expect(page('earthworm', [{ name: '0 0', mg: 10, look: LOOK.leaf }]).words).toMatch(/Leaf/);
  });
});
