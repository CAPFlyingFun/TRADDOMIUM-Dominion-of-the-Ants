import { ICONS } from '../../src/game/controls/icons';
import { isRideable } from '../../src/game/control/ride';
import { isHunter, RUSHES } from '../../src/game/hunters/acts';
import { CREATURE_KEYS } from '../../src/game/wild/species';
import { describe, expect, it, vi } from 'vitest';
import type { Equipped } from '../../src/game/abilities/loadout';
import { ABILITIES } from '../../src/game/abilities/table';
import { looseShelf } from '../../src/game/app/shelf';
import { SPECIES_IDS } from '../../src/game/ants/species';
import { broughtBars, itemOf, itemUse, readBars } from '../../src/game/hotbar/bar';
import { DEED_IDS, PAGE_IDS, SLOTS, type ItemUse } from '../../src/game/hotbar/contract';
import { Hotbar } from '../../src/game/hotbar/Hotbar';
import { ANT, menuOf, pickOf, setOf, STINGS } from '../../src/game/hotbar/sets';
import { FIGHT } from '../../src/game/settings';

const FIRST = ['sense', 'call', 'reserve', 'rest', 'travel', 'bag', 'map', 'journal', 'stats', null];
function bar(her: Partial<Equipped> = {}, shelf = looseShelf()) {
  const now = { her: { kind: 'worker', growth: 0, ...her } as Equipped, fought: Infinity, items: [] as ItemUse[] };
  return { now, shelf, box: new Hotbar({ shelf, who: () => now.her, world: () => ({ fantasyAbilities: 1 }), fought: () => now.fought, items: () => now.items }) };
}
const row = (...uses: (string | null)[]): (string | null)[] => Array.from({ length: SLOTS }, (_, i) => uses[i] ?? null);

describe('the hotbar', () => {
  it('has ten slots, begins with what is in the game, and leaves out what has a button of its own', () => {
    const { box } = bar();
    expect(box.now.slots).toEqual(FIRST);
    for (const use of box.now.slots) if (use !== null && use in ABILITIES) expect(ABILITIES[use as keyof typeof ABILITIES].ready).toBe(true);
    expect(box.choices).toEqual(['call', 'sense', ...DEED_IDS, ...PAGE_IDS]);
    // The rest is behind the three dots.
    expect(box.spare).toEqual(['abilities', 'chat', 'settings', 'edit']);
  });

  it('puts in, replaces, clears and changes round, tells whoever listens, and is still so the next time', () => {
    const { box, shelf } = bar(), heard = vi.fn();
    box.onChange(heard);
    expect([box.put(9, 'chat'), box.put(8, 'settings'), box.put(2, null), box.swap(0, 1)]).toEqual([null, null, null, null]);
    expect(box.now.slots).toEqual(['call', 'sense', null, 'rest', 'travel', 'bag', 'map', 'journal', 'settings', 'chat']);
    // It lies there only once: put somewhere else, it is gone from where it was.
    box.put(2, 'map');
    expect(box.now.slots).toEqual(['call', 'sense', 'map', 'rest', 'travel', 'bag', null, 'journal', 'settings', 'chat']);
    expect(box.spare).toEqual(['reserve', 'stats', 'abilities', 'edit']);
    expect(heard).toHaveBeenCalledTimes(5);
    expect(bar({}, shelf).box.now).toEqual(box.now);
    // Somebody else's is her own.
    expect(bar().box.now.slots).toEqual(FIRST);
    expect(box.reset()).toBeNull();
    expect(box.now.slots).toEqual(FIRST);
  });

  it('is another one for each creature', () => {
    const { box, shelf } = bar();
    box.put(0, 'chat');
    box.turnTo('wolf-spider');
    expect(box.now.slots).toEqual(row('call', 'bag', 'map', 'journal', 'stats'));
    // It can't lie down for her, nor smell with her feelers.
    expect([box.put(9, 'rest'), box.put(9, 'sense'), box.put(9, 'settings')]).toEqual(['strange', 'strange', null]);
    const again = bar({}, shelf).box, at = (creature: string): unknown => {
      again.turnTo(creature);
      return [again.now.slots[0], again.now.slots[9]];
    };
    expect([at(ANT), at('wolf-spider'), at('stag-beetle')]).toEqual([['chat', null], ['call', 'settings'], ['call', null]]);
  });

  it('holds kinds of things from her inventory, and keeps a slot for what she has run out of', () => {
    const { box, now, shelf } = bar(), seeds = itemUse({ look: 3, of: '' }), meat = itemUse({ look: 10, of: 'wolf-spider' });
    now.items = [seeds, meat];
    expect(box.spare.slice(-2)).toEqual([seeds, meat]);
    expect([box.put(9, seeds), box.put(8, meat)]).toEqual([null, null]);
    now.items = [];
    expect(bar({}, shelf).box.now.slots.slice(8)).toEqual([meat, seeds]);
    expect([itemOf(meat), itemOf('item:99:'), itemOf('item:3'), itemOf('item:3:<b>')]).toEqual([{ look: 10, of: 'wolf-spider' }, null, null, null]);
  });

  it('can’t be moved about in a fight, nor for a while after, but a button can be set to something else', () => {
    const { box, now } = bar();
    now.fought = FIGHT.peace - 0.1;
    expect([box.put(0, null), box.swap(0, 1), box.reset()]).toEqual(['fight', 'fight', 'fight']);
    box.pick('grab', 'collect');
    expect([box.now.slots, box.now.picks]).toEqual([FIRST, { grab: 'collect' }]);
    now.fought = FIGHT.peace;
    expect(box.put(0, null)).toBeNull();
  });

  it('takes nothing she hasn’t unlocked or has put away, and nothing that has a button of its own', () => {
    const { box, now } = bar({ unequipped: ['sense'] });
    expect([box.put(9, 'fireball'), box.put(9, 'bite'), box.put(9, 'sense'), box.put(9, 'call')]).toEqual(['locked', 'strange', 'unequipped', null]);
    expect(box.choices).not.toContain('sense');
    // What lies there already stays: it only doesn't work until she takes it up again.
    expect(box.now.slots[0]).toBe('sense');
    now.her = { kind: 'worker', growth: 0 };
    expect(box.choices).toContain('sense');
  });

  it.each([[-1], [SLOTS], [1.5], [NaN]])('knows no slot %d', (slot) => {
    const { box } = bar();
    box.put(slot, 'rest');
    box.swap(slot, 0);
    expect(box.now.slots).toEqual(FIRST);
  });

  it.each([null, 3, 'bar', [], {}, { creatures: 4 }, { creatures: { __proto__: [] } }, { creatures: { 'A b': { slots: [] } } }, { creatures: [1] }])('makes nothing of %j', (raw) => {
    expect(Object.values(readBars(raw)).every((own) => Object.keys(own).length === 0)).toBe(true);
  });

  it('reads strictly: ten of them, nothing twice, and nothing the game can’t do', () => {
    const { ant } = readBars({ creatures: { ant: { slots: ['sense', 'sense', 'map', 'constructor', 5, null, 'rest', 'fireball', 0, 'travel', 'call'], picks: { grab: 'collect', sting: 4, 'a b': 'c' } } } });
    expect(ant).toEqual({ slots: ['sense', null, 'map', null, null, null, 'rest', null, null, 'travel'], picks: { grab: 'collect' } });
  });
});

describe('a bar from up to v3.0.110, with its three pages and one big button', () => {
  /** As v3.0.110 wrote them down. */
  const old = (more: object = {}): object => ({ page: 'combat', main: 'bite', since: 2, pages: { combat: row('bite', 'grip', 'call', 'sense', 'sting'), survival: row('reserve', 'rest', 'travel', 'sense'), colony: row('call', 'travel') }, ...more });
  const from = (raw: unknown) => {
    const shelf = looseShelf();
    shelf.write('hotbar', raw);
    return { shelf, now: bar({}, shelf).box.now };
  };
  it('is today’s first one if nothing in it was ever moved, whichever version wrote it', () => {
    const before = { page: 'survival', main: 'bite', pages: { combat: row('bite', 'grip', 'call'), survival: row('reserve', 'rest', 'travel'), colony: row('call', 'travel') } };
    for (const raw of [null, old(), old({ page: 'colony' }), before]) expect(from(raw).now.slots).toEqual(FIRST);
  });
  it('is one bar in the order of the pages, each thing once, without what is a button now', () => {
    const { now, shelf } = from(old({ pages: { combat: row('grip', 'bite', null, 'call', 'sting'), survival: row('rest', 'reserve', 'bag'), colony: row('travel', 'call') } }));
    expect(now.slots).toEqual(row('call', 'rest', 'reserve', 'bag', 'travel'));
    // The old one lies where it lay, for an older version of the game.
    expect(shelf.read('hotbar')).toMatchObject({ main: 'bite', since: 2 });
    // And from now on it is hers: nothing is brought along a second time.
    shelf.write('hotbar', old({ main: 'grip' }));
    expect(bar({}, shelf).box.now.slots).toEqual(now.slots);
  });
  it('has what was on the big button first of all, unless that has a button now', () => {
    expect(from(old({ main: 'call' })).now.slots).toEqual(row('call', 'sense', 'reserve', 'rest', 'travel'));
    expect(from(old({ main: 'sting' })).now.slots).toEqual(row('call', 'sense', 'reserve', 'rest', 'travel'));
  });
  it('without Grip in it is somebody’s own, and one with Grip has lost nothing but that', () => {
    expect(from(old({ pages: { combat: row('bite', 'call', 'sense', 'sting'), survival: row('reserve', 'rest', 'travel', 'sense'), colony: row('call', 'travel') } })).now.slots).toEqual(row('call', 'sense', 'reserve', 'rest', 'travel'));
    expect(from(old({ main: 'grip', pages: { combat: row('travel', 'grip', 'bag'), survival: row('rest'), colony: row() } })).now.slots).toEqual(row('travel', 'bag', 'rest'));
    // And one of today's with such a thing in a slot has an empty one there, and the others stay.
    expect(readBars({ creatures: { ant: { slots: ['sense', 'grip', 'map'] } } }).ant.slots!.slice(0, 3)).toEqual(['sense', null, 'map']);
  });
  it.each([3, 'bar', [], {}, { pages: 4 }, { main: 'fireball', pages: { combat: 'bite' } }])('makes the first bar of %j', (raw) => {
    expect(broughtBars(raw)).toEqual({});
  });
});

describe('what each creature has buttons for', () => {
  it('is two for a fight, Carry and Hop for an ant, and with wings Fly and Land', () => {
    expect(setOf({ creature: ANT }).buttons).toEqual(['bite', 'sting', 'grab', 'hop']);
    expect(setOf({ creature: ANT, wings: true }).buttons).toEqual(['bite', 'sting', 'grab', 'hop', 'fly', 'land']);
  });
  it('has the name and the picture of what each animal really does, and not the same for all', () => {
    const main = Object.fromEntries(CREATURE_KEYS.filter((key) => isRideable(key, 'steer')).map((key) => [key, setOf({ creature: key }).deeds?.bite]));
    expect(Object.fromEntries(Object.entries(main).map(([key, deed]) => [key, deed?.word]))).toEqual({
      'jumping-spider': 'Pounce', 'stag-beetle': 'Charge', 'wolf-spider': 'Charge', 'cane-spider': 'Dart', 'grass-spider': 'Bite', 'ant-mimic': 'Lunge', 'black-widow': 'Lunge', 'orb-weaver': 'Bite', 'cellar-spider': 'Bite', housefly: 'Feed',
    });
    for (const [key, deed] of Object.entries(main)) {
      expect(Object.hasOwn(ICONS, deed!.icon), key).toBe(true);
      // What it is called is what its mind begins with.
      if (!isHunter(key)) continue;
      const rush = RUSHES[key], says = { leaps: 'Leap', charges: 'Charge', darts: 'Dart', lunges: 'Lunge' }[rush as 'leaps'];
      if (says !== undefined && key !== 'grass-spider') expect(deed!.says.startsWith(says), key).toBe(true);
    }
    // Only the beetle throws whoever is at its sides, and nobody has a button for silk: one that is somebody's has no web.
    expect(Object.keys(main).filter((key) => Object.values(setOf({ creature: key }).deeds ?? {}).some(({ does }) => does === 'shakes'))).toEqual(['stag-beetle']);
  });
  it('is for an animal only what it can do', () => {
    expect([setOf({ creature: 'stag-beetle' }).buttons, setOf({ creature: 'jumping-spider', leaps: true }).buttons]).toEqual([['bite', 'sting', 'grab'], ['bite', 'grab', 'hop']]);
    // Whoever can carry her own ant has the button for that, and nobody else (`control/hold.ts`).
    expect(CREATURE_KEYS.filter((key) => setOf({ creature: key }).buttons.includes('grab')).sort()).toEqual(CREATURE_KEYS.filter((key) => isHunter(key)).sort());
    expect(setOf({ creature: 'housefly' }).buttons).toEqual(['bite', 'fly', 'land']);
    expect(setOf({ creature: 'wolf-spider' }).may).not.toContain('sense');
  });
  it('opens a submenu only where there are two things to choose from', () => {
    const set = setOf({ creature: ANT, species: 'solenopsis-invicta' });
    expect(menuOf(set, 'grab')?.map((c) => c.word)).toEqual(['Carry', 'Collect']);
    expect(['bite', 'hop'].map((id) => menuOf(set, id))).toEqual([null, null]);
    expect([pickOf(set, {}, 'grab'), pickOf(set, { grab: 'collect' }, 'grab'), pickOf(set, { grab: 'gone' }, 'grab')]).toEqual(['carry', 'collect', 'carry']);
    expect(Object.keys(STINGS).sort()).toEqual([...SPECIES_IDS].sort());
    // Every fire ant has two stings of her own, her signature first, and the button asks which (v3.0.113).
    // One word on the button, and the whole name in what she hears read out.
    expect(menuOf(set, 'sting')?.map((c) => [c.id, c.word])).toEqual([['sting', 'Venom'], ['calmSting', 'Calm']]);
    expect(menuOf(set, 'sting')?.map((c) => c.says.split('.')[0])).toEqual(['Venom Sting', 'Tranquilizing Sting']);
    expect(menuOf(setOf({ creature: ANT, species: 'solenopsis-geminata' }), 'sting')?.map((c) => c.word)).toEqual(['Calm', 'Mark']);
    for (const species of SPECIES_IDS) for (const { word } of STINGS[species]) expect(word.length, word).toBeLessThanOrEqual(6);
    for (const species of SPECIES_IDS) expect(STINGS[species].every(({ icon, tint, says }) => icon !== undefined && tint !== undefined && says !== ''), species).toBe(true);
    // What she chose is kept; her signature is what she has until she chooses, and whatever isn't hers.
    expect([pickOf(set, {}, 'sting'), pickOf(set, { sting: 'calmSting' }, 'sting'), pickOf(set, { sting: 'markSting' }, 'sting')]).toEqual(['sting', 'calmSting', 'sting']);
  });
});
