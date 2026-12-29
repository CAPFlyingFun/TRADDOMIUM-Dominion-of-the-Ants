/**
 * WHOEVER SITS IN A SEAT IS THE SAME ANIMAL ON THE SAME SPOT AS BEFORE THERE WAS `wildlife/`. A seat's name is in people's saves: how hurt that very worm is, who has been killed and who came after. So the seats of 17 squares all over
 * the island were written down from the code as it was in v3.0.82, and what is there now is held against that, to the hundred thousandth of a centimeter.
 *
 * IF ONE OF THESE FAILS, don't write new numbers in here: something has moved every aphid, worm and fly there is.
 */
import { describe, expect, it } from 'vitest';
import { idsIn, populateCreatures } from '../../src/engine/creatures/population';
import type { CreatureState } from '../../src/engine/creatures/state';
import type { ObjectCellId } from '../../src/engine/world/objects/cells';
import { PLANT_FAMILIES, plantSourcesOf } from '../../src/engine/world/objects/plants';
import { populateCell } from '../../src/engine/world/objects/populate';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { WILD, WILD_IDS } from '../../src/game/insects/wild';
import { cleared } from '../../src/game/nest/site';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { homesIn } from '../../src/game/wildlife/homes';
import { kindFor, kindOf } from '../../src/game/wildlife/kinds';
import { Wildlife } from '../../src/game/wildlife/Wildlife';
import { testIsland } from './groundIsland';

/** How many there were, and a number made of every one of them: its name, where it lives, how high and which way, how long it is, its phase, how hungry and how tired, and its plant. */
const THEN = [
  { place: 'start', cx: 1594, cz: -572, aphid: [389, '971819fd'], earthworm: [148, '86d12094'], housefly: [256, '359cd606'] },
  { place: 'beach', cx: -1569, cz: -82, aphid: [24, 'b27cee97'], earthworm: [0, '811c9dc5'], housefly: [331, 'a85e3a26'] },
  { place: 'forest', cx: -85, cz: -1148, aphid: [245, '3c59e279'], earthworm: [327, '32787e27'], housefly: [192, 'f013d9a2'] },
  { place: 'rocky', cx: -1360, cz: -265, aphid: [12, 'e0f8fab5'], earthworm: [21, 'c9f85f43'], housefly: [39, '01501cc3'] },
  { place: 'grass', cx: 573, cz: -1165, aphid: [307, 'b15526a7'], earthworm: [246, 'e64ec904'], housefly: [256, '72f62b83'] },
  { place: 'polihale', cx: -1379, cz: -279, aphid: [0, '811c9dc5'], earthworm: [0, '811c9dc5'], housefly: [0, '811c9dc5'] },
  { place: 'mana', cx: -1347, cz: 46, aphid: [410, '85c4fcee'], earthworm: [123, 'b73f2eee'], housefly: [256, '8675e925'] },
  { place: 'wailua-forest', cx: 974, cz: -2, aphid: [246, '5a6df6a8'], earthworm: [328, '5e1aa681'], housefly: [192, '4454c967'] },
  { place: 'hanalei-valley', cx: 491, cz: -984, aphid: [245, '88e94b16'], earthworm: [328, '6c5854ac'], housefly: [192, '266cf581'] },
  { place: 'huleia', cx: 974, cz: 606, aphid: [308, '87e29b08'], earthworm: [246, '343612bf'], housefly: [256, '4c51115a'] },
  { place: 'alakai', cx: -348, cz: -500, aphid: [246, 'd332c2f9'], earthworm: [327, 'c112bc55'], housefly: [192, '05ad90d1'] },
  { place: 'waialeale', cx: 297, cz: -189, aphid: [20, '94ca902b'], earthworm: [10, '3ec2a60f'], housefly: [26, '786daa27'] },
  { place: 'kokee', cx: -702, cz: -603, aphid: [246, 'b942961a'], earthworm: [327, '7e2fc2d1'], housefly: [192, '9eef53dd'] },
  { place: 'kapaa', cx: 1336, cz: -237, aphid: [246, '1bb7cdc6'], earthworm: [327, '1d5936b8'], housefly: [192, 'fb1c515c'] },
  { place: 'koloa', cx: 491, cz: 938, aphid: [410, 'dabb868a'], earthworm: [123, 'bfe932ca'], housefly: [256, 'e7b0fe62'] },
  { place: 'poipu', cx: 575, cz: 1166, aphid: [307, 'a6793ecd'], earthworm: [246, 'fc476296'], housefly: [256, 'a9504414'] },
  { place: 'hanalei-bay', cx: 291, cz: -1115, aphid: [245, '7f8cc55c'], earthworm: [328, 'f6dc3e52'], housefly: [192, 'dd17ab67'] },
] as const;

const { habitatAt, baseHeight } = testIsland(), PLANTS = new Map<string, ReturnType<typeof plantSourcesOf>>();
const plantsOf = (cx: number, cz: number): ReturnType<typeof plantSourcesOf> => {
  const key = `${cx},${cz}`, known = PLANTS.get(key) ?? plantSourcesOf(populateCell({ cx, cz }, { seed: WORLD_SEED, habitatAt, cleared }), PLANT_FAMILIES);
  PLANTS.set(key, known);
  return known;
};

const told = (c: CreatureState): string => [c.id, ...[c.at.wx, c.at.wz, c.height, c.heading, c.lengthMm, c.phase, c.hunger, c.fatigue].map((v) => v.toFixed(5)), c.hostId ?? '-'].join(' ');
function numberOf(all: readonly string[]): string {
  const words = all.join('\n');
  let h = 0x811c_9dc5;
  for (let i = 0; i < words.length; i += 1) h = Math.imul(h ^ words.charCodeAt(i), 0x0100_0193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** All of a kind in a square. `settings`: as many as `wildlife/` has there in a world that is set like that. Left out: as many as were laid out. */
const seated = (id: (typeof WILD_IDS)[number], cell: ObjectCellId, wildlife?: Wildlife): readonly CreatureState[] =>
  populateCreatures(cell, WILD[id], { seed: WORLD_SEED, habitatAt, plantsOf, groundAt: baseHeight, expectedIn: wildlife === undefined ? undefined : (_, there) => wildlife.expected(kindFor(id), there) });
const world = (more: Partial<WorldSettings> = {}): Wildlife => {
  const settings = { ...DEFAULT_SETTINGS, ...more };
  return new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => settings });
};

describe('whoever sits in a seat', () => {
  it('that is not the engine’s lives where it did in v3.0.84: the spider and the beetle, and whoever comes after them by the same rule', () => {
    // By lot alone, without a look at the ground: twenty that are meant for each of the squares.
    const homes = (id: string): readonly [number, string] => {
      const kind = kindOf(id)!, all = THEN.flatMap(({ cx, cz }) => homesIn(kind, { cx, cz }, 20, WORLD_SEED, { habitatAt, groundAt: baseHeight })).map(({ n, at, beside }) => `${n} ${at.wx.toFixed(4)} ${at.wz.toFixed(4)} ${beside}`);
      return [all.length, numberOf(all)];
    };
    expect(['spider.jumping', 'beetle.stag', 'ant.fire.tropical', 'dragonfly.skimmer'].map(homes)).toEqual([[315, '7d9daeb3'], [315, 'fd2f0198'], [321, '450105b9'], [317, 'afac9e47']]);
  });

  it('is who it was, where it was', () => {
    for (const { place, cx, cz, ...then } of THEN) for (const id of WILD_IDS) {
      const all = seated(id, { cx, cz });
      expect([all.length, numberOf(all.map(told))], `${id}, ${place}`).toEqual([...then[id]]);
    }
  });

  it('is there however many there are to be: fewer leave out the last, and more come behind', () => {
    const worlds = [world(), world({ wildMany: 0.25 }), world({ wildMany: 3 }), world({ wildMany: 5, wildAphids: 5, wildWorms: 5, wildFlies: 5 })];
    let fewer = 0, more = 0;
    for (const { cx, cz } of THEN) for (const id of WILD_IDS) {
      const was = seated(id, { cx, cz }).map(told);
      for (const w of worlds) {
        const now = seated(id, { cx, cz }, w).map(told), same = Math.min(was.length, now.length);
        expect(now.slice(0, same)).toEqual(was.slice(0, same));
        if (now.length < was.length) fewer += 1;
        if (now.length > was.length) more += 1;
      }
    }
    expect(fewer).toBeGreaterThan(20);
    expect(more).toBeGreaterThan(40);
  }, 60_000);

  it('has a number that can be known without laying anybody out, for whoever only wants to know who there is (`wildlife/clock.ts`)', () => {
    let missing = 0;
    for (const w of [world(), world({ wildMany: 0.3 })]) for (const { cx, cz } of THEN) for (const id of WILD_IDS) {
      const all = seated(id, { cx, cz }, w), many = idsIn(id, WORLD_SEED, { cx, cz }, w.expected(kindFor(id), { cx, cz }));
      for (const c of all) expect(Number(c.id.split(':')[2])).toBeLessThan(many);
      // Of a few the engine finds that their spot is in the sea.
      missing += many - all.length;
      expect(many - all.length).toBeLessThanOrEqual(0.2 * many + 1);
    }
    expect(missing).toBeLessThan(200);
  });

  it('is as many as ever where the workbook makes nothing of the region, and as many times as many as it says where it does', () => {
    // Kealia, where everybody begins, is one of the first sort. In the wet valleys there are twice as many worms, and on the dry side a quarter.
    const now = world(), times = { start: 1, forest: 2, 'hanalei-valley': 2, mana: 0.25 };
    for (const [place, t] of Object.entries(times)) {
      const { cx, cz, ...then } = THEN.find((r) => r.place === place)!;
      expect(Math.abs(seated('earthworm', { cx, cz }, now).length - then.earthworm[0] * t), place).toBeLessThanOrEqual(1);
      expect(seated('aphid', { cx, cz }, now).map(told)).toEqual(seated('aphid', { cx, cz }).map(told));
    }
  });
});
