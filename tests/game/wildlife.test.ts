/** Who lives where: the workbook's data and ours beside it, which regions a place belongs to, how many live there and where, who is about when not everybody can be, and how many are awake at once. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { HABITAT_KINDS, type HabitatKind } from '../../src/engine/world/habitat';
import { CELL_SPAN, cellAt, cellCentre, type ObjectCellId } from '../../src/engine/world/objects/cells';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import ours from '../../src/game/data/wildlife-ours.json';
import workbook from '../../src/game/data/wildlife.json';
import { MATERIALS } from '../../src/game/ground/materials';
import { NESTS } from '../../src/game/nest/catalog';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { CREATURE_KEYS, CREATURES } from '../../src/game/wild/species';
import { Budget, nearestOf } from '../../src/game/wildlife/budget';
import { castOf, chosen, patchOf } from '../../src/game/wildlife/cast';
import { perHectareAt, timesIn } from '../../src/game/wildlife/density';
import { Grounds, isChoosy, suits } from '../../src/game/wildlife/grounds';
import { groupOf, homesIn, meanOf, wholeOf, type Home, type Land } from '../../src/game/wildlife/homes';
import { AWAKE, BORDERS, CAST, couldEat, KINDS, kindFor, kindOf, LIVE, manyOf, MORE, MOUND, mostOf, needsPrey, WORKBOOK, type Kind, type Written } from '../../src/game/wildlife/kinds';
import { blended, regionShares } from '../../src/game/wildlife/shares';
import { HECTARES, Wildlife } from '../../src/game/wildlife/Wildlife';
import { REGIONS, regionAt } from '../../src/game/world/regions';
import { PLACES, testIsland } from './groundIsland';

const { habitatAt, baseHeight } = testIsland(), REGION_IDS = REGIONS.map((r) => r.id);
const kind = (id: string): Kind => {
  const k = kindOf(id);
  if (k === null) throw new Error(`no ${id}`);
  return k;
};
const spider = kindFor('jumping-spider'), beetle = kindFor('stag-beetle'), worm = kindFor('earthworm');
const middle = (id: string): WorldPoint => REGIONS.find((r) => r.id === id)!.at;
const living = (more: Partial<WorldSettings> = {}, kinds?: readonly Kind[], most?: number): Wildlife => {
  const settings = { ...DEFAULT_SETTINGS, ...more };
  return new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => settings, kinds, most });
};
/** The squares round a place, so many to either side of its own. */
const squares = (p: WorldPoint, side: number): ObjectCellId[] => {
  const { cx, cz } = cellAt(p), out: ObjectCellId[] = [];
  for (let x = -side; x <= side; x += 1) for (let z = -side; z <= side; z += 1) out.push({ cx: cx + x, cz: cz + z });
  return out;
};

describe('what the workbook says', () => {
  const theirs = [...workbook.kinds, ...workbook.also] as unknown as readonly Written[], files = new Set(Object.values(MATERIALS).map((m) => m.file));

  it('is there for 64 kinds and one other name, each of them once', () => {
    expect(workbook.kinds).toHaveLength(64);
    expect(workbook.also.map((k) => k.id)).toEqual(['engine.aphid']);
    expect(new Set(theirs.map((k) => k.id)).size).toBe(65);
    for (const { id, name, group } of theirs) {
      expect(id).toMatch(/^[a-z]+(\.[a-z]+)+$/);
      expect(name.length, id).toBeGreaterThan(2);
      expect(group.length, id).toBeGreaterThan(1);
    }
    expect(WORKBOOK).toMatch(/^v\d+\.\d+/);
  });

  it('has a number for every kind of land, none of them less than nothing, and nobody lives in the sea', () => {
    for (const { id, perHectare } of theirs) {
      expect(Object.keys(perHectare), id).toEqual([...HABITAT_KINDS]);
      for (const [land, n] of Object.entries(perHectare)) expect(Number.isFinite(n) && n >= 0, `${id}, ${land}`).toBe(true);
      expect(perHectare.sea, id).toBe(0);
      expect(Object.values(perHectare).some((n) => n > 0), id).toBe(true);
    }
  });

  it('names only regions and grounds there are', () => {
    for (const { id, regions, grounds: { likes, takes } } of theirs) {
      for (const [region, times] of Object.entries(regions)) {
        expect(REGION_IDS, id).toContain(region);
        expect([0, 0.25, 0.5, 2, 3], `${id}, ${region}`).toContain(times);
      }
      for (const ground of [...likes, ...takes]) expect(files, id).toContain(ground);
      expect(new Set([...likes, ...takes]).size, id).toBe(likes.length + takes.length);
    }
  });

  it('says of each how dangerous it is, how many are met together and how long one is, and none of that is upside down', () => {
    for (const { id, danger, together: [least, usual, most], lengthMm: [short, mean, long], eats, about } of theirs) {
      expect([0, 1, 2, 3], id).toContain(danger);
      expect(least, id).toBeGreaterThanOrEqual(1);
      for (const n of [least, usual, most]) expect(Number.isInteger(n), id).toBe(true);
      expect(least <= usual && usual <= most && short > 0 && short <= mean && mean <= long, id).toBe(true);
      expect(eats.length, id).toBeGreaterThan(0);
      expect(['day', 'night', 'dusk', 'any', 'moist'], id).toContain(about);
    }
  });

  it('has somebody to eat for everybody who hunts', () => {
    for (const k of KINDS) if (needsPrey(k)) expect(KINDS.some((o) => couldEat(k, o)), k.id).toBe(true);
    expect(couldEat(spider, kind('fly.house'))).toBe(true);
    expect(couldEat(spider, worm)).toBe(false);
    expect(couldEat(kind('fly.house'), spider)).toBe(false);
  });
});

describe('what is ours beside it', () => {
  const said = Object.entries(ours.kinds) as [string, { readonly on?: boolean; readonly lengthMm?: readonly number[]; readonly times?: number }][];

  it('has the animals of the game switched on, and nobody else', () => {
    expect(LIVE.map((k) => k.game).sort()).toEqual([...CREATURE_KEYS].sort());
    expect(LIVE.map((k) => k.game).sort()).toEqual(['ant-mimic', 'aphid', 'black-widow', 'cane-spider', 'cellar-spider', 'earthworm', 'grass-spider', 'housefly', 'jumping-spider', 'orb-weaver', 'stag-beetle', 'wolf-spider']);
    for (const k of LIVE) {
      expect(Object.keys(CREATURES)).toContain(k.game);
      expect(Object.keys(DEFAULT_SETTINGS)).toContain(k.setting);
    }
    for (const [id] of said) expect(kindOf(id), id).not.toBeNull();
  });

  it('has kinds of its own that the workbook hasn’t got, written as the workbook would write them. IF THE WORKBOOK HAS ONE BY NOW: take it out of `more` in wildlife-ours.json', () => {
    expect(MORE.map((k) => k.id)).toEqual(['spider.grass']);
    for (const k of MORE) {
      expect(workbook.kinds.some(({ id, name }) => id === k.id || name === k.name), k.id).toBe(false);
      expect(Object.keys(k.perHectare), k.id).toEqual([...HABITAT_KINDS]);
      expect(kindOf(k.id)?.isAlias, k.id).toBe(false);
      for (const ground of [...k.grounds.likes, ...k.grounds.takes]) expect(workbook.kinds.some(({ grounds }) => [...grounds.likes, ...grounds.takes].includes(ground)), ground).toBe(true);
    }
    // They come after all of the workbook's, so everybody who was there before has the place it had.
    expect(KINDS.slice(-MORE.length).map((k) => k.id)).toEqual(MORE.map((k) => k.id));
    // The grass spider: a spider that hunts grown ants, alone, in the grass before anywhere.
    const grass = kindOf('spider.grass') as Kind;
    expect([grass.group, grass.danger, grass.together, grass.game, grass.on]).toEqual(['spider', 3, [1, 1, 1], 'grass-spider', true]);
    expect(Math.max(...Object.values(grass.perHectare))).toBe(grass.perHectare.grassland);
    expect(grass.perHectare.beach + grass.perHectare.sea).toBe(0);
  });

  it('stands in the table of docs/WILDLIFE.md. IF THIS FAILS: python3 -I scripts/wildlife.py --table', () => {
    const rows = new Map(readFileSync('docs/WILDLIFE.md', 'utf8').split('\n').filter((l) => l.startsWith('| ')).map((l) => l.split('|').map((c) => c.trim())).map((c) => [c[2]?.replaceAll('`', ''), c]));
    const three = ([least, usual, most]: readonly number[]): string => (least === most ? `${least}` : `${least} / ${usual} / ${most}`);
    for (const k of [...workbook.kinds, ...workbook.also]) {
      const own = (ours.kinds as Record<string, { on?: boolean; times?: number; most?: number; lengthMm?: number[] }>)[k.id] ?? {};
      const words = [own.on === true ? 'in the game' : '', own.times === undefined ? '' : `${own.times} times as many`, own.most === undefined ? '' : `${own.most} awake at the most`, own.lengthMm === undefined ? '' : `${three(own.lengthMm)} mm`];
      expect(rows.get(k.id)?.slice(1, 7), k.id).toEqual([k.name, `\`${k.id}\``, `${k.danger}`, three(k.together), three(k.lengthMm), words.filter((w) => w !== '').join(', ')]);
    }    for (const k of MORE) expect(rows.get(k.id)?.slice(1, 7), k.id).toEqual([k.name, `\`${k.id}\``, `${k.danger}`, three(k.together), three(k.lengthMm), 'ours: the workbook hasn’t got it, in the game']);
  });

  it('changes how many there are of nobody but the three that quests need', () => {
    expect(KINDS.filter((k) => k.times !== 1).map((k) => [k.game, k.times, k.most])).toEqual([['housefly', 50, 5], ['earthworm', 40, 3], ['aphid', 8, 14]]);
    for (const k of KINDS) if (k.times === 1) expect(k.most, k.id).toBe(Infinity);
  });

  it('corrects a length only as long as the workbook has another one. IF THIS FAILS the workbook has it by now: take the line out', () => {
    const lengths = said.filter(([, own]) => own.lengthMm !== undefined);
    expect(lengths.map(([id]) => id)).toEqual(['spider.huntsman', 'spider.widow', 'bee.carpenter']);
    for (const [id, { lengthMm = [] }] of lengths) {
      expect(kind(id).lengthMm).toEqual(lengthMm);
      expect((workbook.kinds.find((k) => k.id === id) as { lengthMm: number[] }).lengthMm, id).not.toEqual(lengthMm);
      expect(lengthMm[0] <= lengthMm[1] && lengthMm[1] <= lengthMm[2]).toBe(true);
    }
  });

  it('never has another name for an animal switched on beside a kind that is the same', () => {
    for (const alias of KINDS.filter((k) => k.isAlias && k.on)) expect(LIVE.filter((k) => !k.isAlias && k.group === alias.group).map((k) => k.id), alias.id).toEqual([]);
  });

  it('has more and fewer of them by the world’s settings, and those that hunt by one of their own', () => {
    const set = (more: Partial<WorldSettings>): WorldSettings => ({ ...DEFAULT_SETTINGS, ...more });
    for (const k of KINDS) expect(manyOf(k, DEFAULT_SETTINGS), k.id).toBe(1);
    const many = (more: Partial<WorldSettings>): number[] => [spider, beetle, worm, kind('dragonfly.skimmer')].map((k) => manyOf(k, set(more)));
    expect(many({ wildMany: 2 })).toEqual([2, 2, 2, 2]);
    expect(many({ wildPredators: 3 })).toEqual([3, 1, 1, 3]);
    expect(many({ wildMany: 2, wildPredators: 0.5, wildSpiders: 1.5, wildBeetles: 0 })).toEqual([1.5, 0, 2, 1]);
    // Everybody has a setting of its own, and it says something of nobody else.
    expect(new Set(LIVE.map((k) => k.setting)).size).toBe(LIVE.length);
    for (const k of LIVE) expect(LIVE.filter((o) => manyOf(o, set({ [k.setting as keyof WorldSettings]: 0 })) === 0), k.id).toEqual([k]);
    // How likely one is to begin a fight is no number of animals.
    expect(many({ wildAggression: 3 })).toEqual([1, 1, 1, 1]);
    expect([mostOf(worm, set({})), mostOf(worm, set({ wildWorms: 0.1 })), mostOf(worm, set({ wildWorms: 0 })), mostOf(spider, set({}))]).toEqual([3, 1, 0, Infinity]);
  });
});

describe('which regions a place belongs to', () => {
  const sum = (at: WorldPoint): number => regionShares(at).reduce((all, { share }) => all + share, 0);
  const shareOf = (at: WorldPoint, id: string): number => regionShares(at).find(({ region }) => region.id === id)?.share ?? 0;

  it('is one alone nearly everywhere, and what it has of all of them comes to 1', () => {
    let alone = 0, all = 0, most = 0;
    for (let x = -28; x <= 28; x += 1) for (let z = -28; z <= 28; z += 1) {
      const at = world(x * 100_000 + 37, z * 100_000 - 11), shares = regionShares(at);
      all += 1;
      if (shares.length === 1) alone += 1;
      most = Math.max(most, shares.length);
      expect(sum(at)).toBeCloseTo(1, 12);
      for (const { share } of shares) expect(share).toBeGreaterThan(0);
      // For a name and a quest it is still the nearest one, and that is the one it has most of.
      expect(shares[0].region).toBe(regionAt(at));
    }
    expect(alone / all).toBeGreaterThan(0.75);
    expect(most).toBeGreaterThanOrEqual(3);
    for (const r of REGIONS) expect(regionShares(r.at)).toEqual([{ region: r, share: 1 }]);
  });

  it('goes over evenly at a border: half of each on it, and never more than a little with a step', () => {
    // From the middle of one region to the next and on to a third, metre by metre, over every border there is on the way.
    const way = ['kealia', 'anahola', 'kapaa', 'wailua-forest', 'waialeale', 'alakai', 'kokee', 'kalalau-lookout', 'napali-rim', 'polihale', 'mana', 'kekaha'].filter((id) => REGION_IDS.includes(id)).map(middle);
    let borders = 0, steepest = 0;
    for (let i = 1; i < way.length; i += 1) {
      const from = way[i - 1], to = way[i], far = Math.hypot(to.wx - from.wx, to.wz - from.wz), steps = Math.ceil(far / 100);
      let was = regionShares(from);
      for (let s = 1; s <= steps; s += 1) {
        const at = world(from.wx + ((to.wx - from.wx) * s) / steps, from.wz + ((to.wz - from.wz) * s) / steps), now = regionShares(at);
        if (now[0].region !== was[0].region) {
          borders += 1;
          expect(now[0].share - (now[1]?.share ?? 0)).toBeLessThan(0.02);
        }
        for (const { region: { id }, share } of [...was, ...now]) steepest = Math.max(steepest, Math.abs(shareOf(at, id) - (was.find((w) => w.region.id === id)?.share ?? 0)), share > 1 ? 1 : 0);
        was = now;
      }
    }
    expect(borders).toBeGreaterThan(9);
    // Over a belt of 600 m it goes from 0 to 1, in its middle half as fast again, and somewhat faster where three meet.
    expect(steepest).toBeLessThan((1.5 / (2 * BORDERS.belt)) * 1.5);
    expect(steepest).toBeGreaterThan(0.5 / (2 * BORDERS.belt));
  }, 60_000);

  it('leaves room for every region to be itself: the belts of two borders never fill one', () => {
    for (const a of REGIONS) for (const b of REGIONS) if (a !== b) expect(Math.hypot(a.at.wx - b.at.wx, a.at.wz - b.at.wz) / 100, `${a.id}, ${b.id}`).toBeGreaterThan(2 * BORDERS.belt);
  });

  it('makes nothing of what is the same everywhere, to the last digit', () => {
    for (const v of [1, 3, 0.1, 1 / 3]) for (const at of [PLACES.start, world(123_456, 789_012), world(-1_000_000, 300_000)]) expect(blended(regionShares(at), () => v)).toBe(v);
  });
});

describe('how many live there', () => {
  /** The same land everywhere, so that only the region counts. */
  const times = (k: Kind, id: string): number => perHectareAt(k, middle(id), 'forest') / k.perHectare.forest;

  it('is what the workbook says, as many times as it says for the region', () => {
    expect(perHectareAt(spider, middle('wailua-forest'), 'grassland')).toBe(120);
    expect([times(beetle, 'kokee'), times(beetle, 'alakai'), times(beetle, 'mana'), times(beetle, 'kealia')]).toEqual([3, 2, 0, 1]);
    // And 40 times as many worms, for quests need them.
    expect([times(worm, 'kealia'), times(worm, 'hanalei-valley')]).toEqual([40, 80]);
    for (const k of KINDS) for (const r of REGIONS) expect(timesIn({ ...k, times: 1, hunts: false }, regionShares(r.at)), `${k.id}, ${r.id}`).toBe(k.regions[r.id] ?? 1);
  });

  it('is half as many of those that hunt in an easy region and twice as many in a hard one, and no other of anybody else', () => {
    const hunters = KINDS.filter((k) => k.hunts), others = KINDS.filter((k) => !k.hunts);
    expect(hunters.map((k) => k.danger).filter((d) => d < 2)).toEqual([]);
    expect([spider.hunts, beetle.hunts, worm.hunts]).toEqual([true, false, false]);
    expect([hunters.length > 10, others.length > 10]).toEqual([true, true]);
    for (const { id, difficulty, at } of REGIONS) {
      const shares = regionShares(at);
      for (const k of hunters) expect(timesIn(k, shares) / k.times, `${k.id}, ${id}`).toBe((k.regions[id] ?? 1) * [0.5, 1, 2][difficulty - 1]);
      for (const k of others) expect(timesIn(k, shares) / k.times, `${k.id}, ${id}`).toBe(k.regions[id] ?? 1);
    }
    expect(new Set(REGIONS.map((r) => r.difficulty))).toEqual(new Set([1, 2, 3]));
  });

  it('goes over from one region into the next without a jump', () => {
    const from = middle('kokee'), to = middle('waimea-rim');
    let was = perHectareAt(beetle, from, 'forest'), jump = 0;
    for (let s = 1; s <= 4000; s += 1) {
      const now = perHectareAt(beetle, world(from.wx + ((to.wx - from.wx) * s) / 4000, from.wz + ((to.wz - from.wz) * s) / 4000), 'forest');
      jump = Math.max(jump, Math.abs(now - was) / beetle.perHectare.forest);
      was = now;
    }
    expect(jump).toBeGreaterThan(0);
    expect(jump).toBeLessThan(0.02);
  });

  it('is the same in whichever order anybody asks, and for two who know nothing of each other', () => {
    const cells = Object.values(PLACES).flatMap((p) => squares(p, 3)), one = living(), other = living(), all = (w: Wildlife, order: readonly ObjectCellId[]): Map<string, number[]> => new Map(order.map((c) => [`${c.cx},${c.cz}`, LIVE.map((k) => w.expected(k, c))]));
    const there = all(one, cells), back = all(other, [...cells].reverse());
    for (const [cell, n] of there) expect(back.get(cell), cell).toEqual(n);
    // The land is looked at in five places of a square, so one on a border is as much of either as it is.
    const mixed = cells.find((c) => new Set(one.square(c).lands).size > 1)!, { lands, shares } = one.square(mixed);
    expect(one.expected(spider, mixed)).toBeCloseTo((lands.reduce((s, l) => s + spider.perHectare[l], 0) / 5) * timesIn(spider, shares) * HECTARES, 12);
  });

  it('changes at once with the world’s settings, and with none of a kind there is none anywhere', () => {
    let settings: WorldSettings = DEFAULT_SETTINGS;
    const w = new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => settings }), cell = cellAt(PLACES.forest), was = LIVE.map((k) => w.expected(k, cell));
    settings = { ...settings, wildMany: 2 };
    expect(LIVE.map((k) => w.expected(k, cell))).toEqual(was.map((n) => 2 * n));
    settings = { ...DEFAULT_SETTINGS, wildSpiders: 0 };
    expect(w.expected(spider, cell)).toBe(0);
    expect(w.kinds).not.toContain(spider);
    settings = DEFAULT_SETTINGS;
    expect(LIVE.map((k) => w.expected(k, cell))).toEqual(was);
  });

  it('costs far less than a millisecond for a square nobody has asked about yet, with all 64 kinds as well', () => {
    for (const kinds of [LIVE, KINDS]) {
      const w = living({}, kinds), ms = squares(PLACES.forest, 14).map((c) => {
        const t = performance.now();
        w.square(c);
        return performance.now() - t;
      }).sort((a, b) => a - b);
      // The middle one of 841: a machine that has other things to do as well is slow now and then.
      expect(ms[Math.floor(ms.length / 2)]).toBeLessThan(0.5);
    }
  });
});

describe('where each of them lives', () => {
  const grounds = new Grounds(habitatAt), land: Land = { habitatAt, groundAt: baseHeight, suits: (k, at) => grounds.suits(k, at) }, plain: Land = { habitatAt, groundAt: baseHeight };
  const homes = (k: Kind, cell: ObjectCellId, expected: number, on: Land = land): readonly Home[] => homesIn(k, cell, expected, WORLD_SEED, on);
  /** Somebody who may live anywhere, alone or with others. */
  const some = (together: Kind['together'], more: Partial<Kind> = {}): Kind => ({ ...spider, together, steepest: 90, ...more });

  it('is the same every time and for everybody, and more of them are only more seats behind the others', () => {
    for (const k of [spider, beetle, some([3, 8, 16]), some([1, 2, 3], { id: 'fly.house' })]) for (const cell of squares(PLACES.forest, 3)) {
      const all = homes(k, cell, 40), few = homes(k, cell, 7), none = homes(k, cell, 0);
      expect(homes(k, cell, 40)).toEqual(all);
      expect(none).toEqual([]);
      expect(all.slice(0, few.length)).toEqual(few);
      expect(new Set(all.map((h) => h.n)).size).toBe(all.length);
      for (const { at } of all) expect(cellAt(at)).toEqual(cell);
    }
  });

  it('is as many as were meant, however many of them live together', () => {
    // Groups are a part of those there are. Eight in one spot means eight times fewer such spots.
    const cells = squares(PLACES.grass, 12);
    for (const together of [[1, 1, 1], [1, 2, 4], [3, 8, 16], [10, 24, 60]] as const) for (const expected of [0.4, 3.07, 20]) {
      const k = some(together), all = cells.flatMap((c) => homes(k, c, expected, plain)), groups = new Set(all.map((h) => `${cellAt(h.at).cx},${cellAt(h.at).cz},${h.beside}`));
      const off = Math.abs(all.length / (cells.length * expected) - 1), roughly = 3.5 * Math.sqrt(meanOf(together) / (cells.length * expected));
      expect(off, `${together}, ${expected}`).toBeLessThan(Math.max(0.03, roughly));
      if (expected === 20) expect(all.length / groups.size, `${together}`).toBeGreaterThan(meanOf(together) * 0.85);
    }
    const sizes = Array.from({ length: 4000 }, (_, i) => groupOf([3, 8, 16], ((i * 0.618_034) % 1), ((i * 0.754_878) % 1)));
    expect([Math.min(...sizes), Math.max(...sizes)]).toEqual([3, 16]);
    expect(sizes.reduce((a, b) => a + b, 0) / sizes.length).toBeCloseTo(meanOf([3, 8, 16]), 0);
    expect([wholeOf(2.3, 0.29), wholeOf(2.3, 0.31), wholeOf(0, 0), wholeOf(5, 0.999)]).toEqual([3, 2, 0, 5]);
  });

  it('has those that live together close by each other', () => {
    const k = some([3, 8, 16]);
    let met = 0;
    for (const cell of squares(PLACES.grass, 3)) {
      const all = homes(k, cell, 30, plain);
      for (const h of all) {
        const first = all.find((o) => o.n === h.beside);
        if (first === undefined || first === h) continue;
        met += 1;
        // Eight times as long as they are to either side.
        expect(Math.hypot(h.at.wx - first.at.wx, h.at.wz - first.at.wz)).toBeLessThanOrEqual(8 * Math.SQRT2 * (k.lengthMm[1] / 10) + 1e-6);
      }
    }
    expect(met).toBeGreaterThan(500);
  });

  it('is never on the mound of a nest, and right beside it all the same: a nest keeps nobody away', () => {
    let near = 0;
    for (const { at } of NESTS) for (const cell of squares(at, 1)) for (const k of [spider, beetle]) for (const { at: home } of homes(k, cell, 60, plain)) {
      const m = Math.hypot(home.wx - at.wx, home.wz - at.wz) / 100;
      expect(m).toBeGreaterThanOrEqual(MOUND);
      if (m < 5) near += 1;
    }
    expect(MOUND).toBe(0.5);
    // 60 in 256 square metres are 18 within 5 m of each, less those that would live in water or on a slope.
    expect(near / (2 * NESTS.length)).toBeGreaterThan(12);
  });

  it('is never in the water nor where it is too steep', () => {
    let many = 0;
    for (const p of [...Object.values(PLACES), middle('napali-rim'), middle('hanalei-bay')]) for (const cell of squares(p, 6)) for (const k of [spider, beetle]) for (const { at } of homes(k, cell, 8, plain)) {
      many += 1;
      const { kind: there, slopeDegrees, lake } = habitatAt(at);
      expect(there).not.toBe('sea');
      expect(slopeDegrees).toBeLessThanOrEqual(k.steepest);
      expect(lake).toBeLessThanOrEqual(0.4);
      expect(baseHeight(at)).toBeGreaterThan(40);
    }
    expect(many).toBeGreaterThan(5000);
  });

  it('is on ground it likes where there is some near, and the others stay where they were', () => {
    const cells = squares(PLACES.start, 6), liked = (on: Land): number[] => cells.flatMap((c) => homes(spider, c, 20, on)).map((h) => grounds.suits(spider, h.at));
    const share = (all: readonly number[]): number => all.filter((s) => s >= 0.5).length / all.length, [chosen, thrown] = [liked(land), liked(plain)];
    // Two of three as the seed has it, and nearly nine of ten after a look round.
    expect(share(thrown)).toBeLessThan(0.75);
    expect(share(chosen)).toBeGreaterThan(share(thrown) + 0.15);
    for (const c of cells) {
      const were = new Map(homes(spider, c, 20, plain).map((h) => [h.n, h.at]));
      for (const { n, at } of homes(spider, c, 20)) {
        const was = were.get(n);
        if (was !== undefined && grounds.suits(spider, was) >= 0.5) expect(at).toEqual(was);
        if (was !== undefined) expect(Math.max(Math.abs(at.wx - was.wx), Math.abs(at.wz - was.wz))).toBeLessThanOrEqual(400);
      }
    }
  });
});

describe('what ground suits whom', () => {
  it('is all of what it likes there and half of what will do', () => {
    const k = { grounds: { likes: ['leaf-litter', 'tree-bark'], takes: ['forest-soil'] } };
    expect(suits(k, { soil: 0.5, sand: 0.25, rock: 0, litter: 0.25 })).toBeCloseTo(0.5, 12);
    expect(suits(k, { soil: 0, sand: 1, rock: 0, litter: 0 })).toBe(0);
  });

  it('matters to nobody who likes only what grows, for where that is can’t be asked', () => {
    expect(isChoosy({ grounds: { likes: ['green-leaf', 'grass-blade'], takes: ['forest-soil'] } })).toBe(false);
    expect(isChoosy({ grounds: { likes: ['forest-soil', 'moss'], takes: [] } })).toBe(true);
    expect(isChoosy({ grounds: { likes: ['forest-soil', 'sand', 'lava-rock', 'leaf-litter'], takes: [] } })).toBe(false);
    for (const k of KINDS.filter((k) => !isChoosy(k))) expect(k.grounds.likes.filter((g) => ['forest-soil', 'sand', 'lava-rock', 'leaf-litter'].includes(g)), k.id).toEqual([]);
  });
});

describe('who is about in one place', () => {
  it('is everybody who lives there by the workbook, as it is delivered', () => {
    expect(CAST.most).toBe(0);
    const w = living({}, KINDS), { cast, perHectare, lands } = w.square(cellAt(PLACES.forest));
    expect(new Set(lands)).toEqual(new Set(['forest']));
    expect(cast).toEqual(KINDS);
    for (const k of KINDS) expect(perHectare.has(k), k.id).toBe(k.perHectare.forest > 0 && (k.regions.wainiha ?? 1) > 0);
  });

  it('can be so many kinds at the most, another cast in every patch, and nobody in it who would find nothing to eat', () => {
    const w = living({}, KINDS, 12), casts = new Set<string>();
    for (const p of [PLACES.forest, PLACES.grass, PLACES.start, middle('kokee')]) for (const cell of squares(p, 2)) {
      const { cast, perHectare } = w.square(cell);
      expect(cast.length).toBeLessThanOrEqual(12);
      expect(cast.length).toBeGreaterThan(6);
      for (const k of cast) if (needsPrey(k)) expect(cast.some((o) => couldEat(k, o)), k.id).toBe(true);
      for (const k of perHectare.keys()) expect(cast).toContain(k);
      casts.add(cast.map((k) => k.id).sort().join());
    }
    expect(casts.size).toBeGreaterThan(3);
    // The same for somebody who asks about nothing else.
    const cell = cellAt(PLACES.grass);
    expect(living({}, KINDS, 12).square(cell).cast).toEqual(w.square(cell).cast);
    expect(castOf(patchOf(cell, WORLD_SEED), [...KINDS].reverse(), 12, WORLD_SEED, habitatAt)).toEqual(w.square(cell).cast);
  });

  it('keeps those it has when there is room for one more', () => {
    const order = [spider, kind('fly.house'), worm, beetle, kind('aphid.pea')];
    // The spider brings the first that it could eat, and alone it doesn’t come.
    expect(chosen(order, 2)).toEqual([kind('fly.house'), spider]);
    expect(chosen(order, 1)).toEqual([kind('fly.house')]);
    for (let most = 2; most < 5; most += 1) for (const k of chosen(order, most)) expect(chosen(order, most + 1)).toContain(k);
  });
});

describe('how many are awake at once', () => {
  const roll = (i: number): number => (i * 0.618_033_988_75 + 0.37) % 1;

  it('are the nearest of them all, whatever they are', () => {
    const near = new Map([['a', [1, 5, 9]], ['b', [2, 3]], ['c', []], ['d', [4, 4, 4, 4]]]);
    expect([...nearestOf(near, 4)].sort()).toEqual([['a', 1], ['b', 2], ['d', 1]]);
    expect([...nearestOf(near, 100)].sort()).toEqual([['a', 3], ['b', 2], ['d', 4]]);
    expect(nearestOf(near, 0).size).toBe(0);
  });

  it('are never more than so many, not even for a moment, and it settles on the nearest', () => {
    const budget = new Budget(20), kinds = KINDS.slice(0, 7);
    let asks = 0;
    for (let round = 0; round < 60; round += 1) {
      // Each kind asks when it likes, about other distances every time: she walks on.
      for (const k of kinds) {
        const far = Array.from({ length: Math.floor(roll(asks += 1) * 14) }, (_, i) => roll(asks * 31 + i) * 500).sort((a, b) => a - b);
        const room = budget.room(k, far);
        expect(room).toBeLessThanOrEqual(far.length);
        expect(room).toBe(budget.awake(k));
        expect(budget.all).toBeLessThanOrEqual(20);
      }
    }
    const last = new Map(kinds.map((k, i) => [k, Array.from({ length: 9 }, (_, j) => 10 * j + i)]));
    // Who has too many lies down first, and then the others get up.
    for (let round = 0; round < 2; round += 1) for (const [k, far] of last) budget.room(k, far);
    expect(new Map(kinds.map((k) => [k, budget.awake(k)]))).toEqual(nearestOf(last, 20));
    expect(budget.all).toBe(20);
  });

  it('are all of them as long as there are no more than so many, as with those the game has', () => {
    const budget = new Budget();
    expect(budget.most).toBe(AWAKE);
    expect(AWAKE).toBeGreaterThanOrEqual(50);
    // Within 6 m there are at the most as many aphids, worms and flies as may be awake of each, and on the fullest land of a hard region so many of those that fight back. Half of the wheels at the most find a place to hang in (docs/WEBS.md), and without a web nobody is there. Twice that would still do.
    const within = Math.PI * 36 / 10_000, fights = LIVE.filter((k) => k.most === Infinity), inHard = (k: Kind, l: HabitatKind): number => k.perHectare[l] * Math.max(1, ...Object.values(k.regions).map((t) => t ?? 1)) * (k.hunts ? 2 : 1) * (k.game === 'orb-weaver' ? 0.5 : 1) * within;
    expect(14 + 3 + 5 + 2 * Math.max(...HABITAT_KINDS.map((l) => fights.reduce((sum, k) => sum + inHard(k, l), 0)))).toBeLessThan(AWAKE);
    for (const k of LIVE) {
      const far = Array.from({ length: 5 }, (_, i) => i * 40);
      expect(budget.room(k, far)).toBe(5);
    }
  });
});

describe('a square of land', () => {
  it('is 16 m by 16 m, and its middle is of the region the whole square is of', () => {
    expect(CELL_SPAN).toBe(1600);
    expect(HECTARES).toBeCloseTo(0.0256, 12);
    const w = living(), cell = cellAt(PLACES.start);
    expect(w.square(cell).shares).toEqual(regionShares(cellCentre(cell)));
    expect(w.square(cell)).toBe(w.square(cell));
  });
});
