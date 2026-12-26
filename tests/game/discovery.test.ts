/**
 * WHAT SHE HAS DISCOVERED. The first half is v0's own tests of its fog (TRADDOMIUM-Micro-Battle, `tests/discovery.test.ts`), on
 * this game's grid: the edge of what is known is a circle in the world and not a square of cells, and what was written down
 * comes back the same or not at all. `packRuns` is an encoder of its own, small enough to be read, so that the reader can be handed
 * runs that no honest one would write.
 */
import { describe, expect, it } from 'vitest';
import { ISLAND_SPAN, world, type WorldPoint } from '../../src/engine/world/coords';
import { looseShelf, type Shelf } from '../../src/game/app/shelf';
import { Discovery } from '../../src/game/discovery/Discovery';
import { GroundFog } from '../../src/game/discovery/GroundFog';
import { IslandFog } from '../../src/game/discovery/IslandFog';
import { allOf, firstPiece } from '../../src/game/discovery/NestSense';
import { pack, unpack } from '../../src/game/discovery/packed';
import { NESTS } from '../../src/game/nest/catalog';
import type { NestPlan } from '../../src/game/nest/plan';
import { birthPlace, roomOf, wakePlace } from '../../src/game/nest/plan';
import { HOME } from '../../src/game/nest/site';
import { DISCOVERY } from '../../src/game/settings';
import { v3, type Vec3 } from '../../src/game/vec';
import { TERRITORIES_ACROSS, TERRITORY_SPAN } from '../../src/game/world/grid';
import { regionAt, REGIONS } from '../../src/game/world/regions';
import { nestPlace, wayThrough } from './nestPlace';

const TOTAL = TERRITORIES_ACROSS ** 2, CELL = TERRITORY_SPAN, RADIUS = DISCOVERY.island;
/** Cells are judged by their middles, so this is how wide the band is in which either answer is right. */
const SLACK = CELL * Math.SQRT1_2;

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const letters = (bytes: readonly number[]): string => {
  const bits = bytes.map((b) => b.toString(2).padStart(8, '0')).join('');
  return (bits.match(/.{1,6}/g) ?? []).map((six) => LETTERS[parseInt(six.padEnd(6, '0'), 2)]).join('');
};
const packRuns = (...runs: readonly number[]): string => `r${letters(runs.flatMap((run) => {
  const bytes: number[] = [];
  let left = run;
  for (; left >= 0x80; left >>>= 7) bytes.push((left & 0x7f) | 0x80);
  return [...bytes, left];
}))}`;

const seenOf = (fog: IslandFog): number => (unpack(fog.write(), TOTAL) as Uint8Array).reduce((sum, c) => sum + c, 0);
const reveal = (fog: IslandFog, wx: number, wz: number): boolean => fog.reveal(world(wx, wz), RADIUS);
const has = (fog: IslandFog, wx: number, wz: number): boolean => fog.has(world(wx, wz));

describe('the fog on the island: a circle in the world', () => {
  it('knows nothing at first', () => {
    const fog = new IslandFog();
    expect(seenOf(fog)).toBe(0);
    expect(has(fog, 0, 0)).toBe(false);
    expect(has(fog, -412_345, 238_901)).toBe(false);
  });

  it('knows about the area of the circle round her and no more', () => {
    const fog = new IslandFog(), circle = Math.PI * (RADIUS / CELL) ** 2;
    expect(reveal(fog, 0, 0)).toBe(true);
    expect(seenOf(fog)).toBeGreaterThan(circle * 0.85);
    // The square round it would be 27% more.
    expect(seenOf(fog)).toBeLessThan(circle * 1.12);
  });

  it('is a circle in every direction, to within one cell', () => {
    const at = { wx: -1_234_567, wz: 890_123 }, fog = new IslandFog();
    reveal(fog, at.wx, at.wz);
    for (let i = 0; i < 64; i += 1) {
      const a = (i / 64) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), near = RADIUS - SLACK - 1, far = RADIUS + SLACK + 1;
      expect(has(fog, at.wx + x * near, at.wz + z * near), `in ${i}`).toBe(true);
      expect(has(fog, at.wx + x * far, at.wz + z * far), `out ${i}`).toBe(false);
    }
  });

  it('never knows the corner a square would', () => {
    const fog = new IslandFog();
    reveal(fog, 5_000, 5_000);
    expect(has(fog, 5_000 + RADIUS * 0.9, 5_000 + RADIUS * 0.9)).toBe(false);
  });

  it('learns nothing the second time in the same place, and keeps every step of a way', () => {
    const fog = new IslandFog();
    expect(reveal(fog, 120_000, -75_000)).toBe(true);
    expect(reveal(fog, 120_000, -75_000)).toBe(false);
    for (let wx = -500_000; wx <= 500_000; wx += CELL / 2) reveal(fog, wx, 0);
    for (let wx = -500_000; wx <= 500_000; wx += CELL / 3) expect(has(fog, wx, 0), `${wx}`).toBe(true);
    expect(has(fog, 0, RADIUS * 2)).toBe(false);
    expect(has(fog, 0, -RADIUS * 2)).toBe(false);
  });

  it('says no outside the island instead of throwing', () => {
    const fog = new IslandFog();
    reveal(fog, 0, 0);
    for (const [wx, wz] of [[3_000_000, 0], [0, 9_999_999], [-2_800_001, -2_800_001], [NaN, 0], [0, Infinity], [-Infinity, NaN]]) expect(has(fog, wx, wz)).toBe(false);
    expect(reveal(fog, 3_500_000, 0)).toBe(false);
    expect(reveal(fog, NaN, 0)).toBe(false);
  });
});

describe('a grid written down', () => {
  const grid = (fill: (i: number) => boolean): Uint8Array => Uint8Array.from({ length: TOTAL }, (_, i) => Number(fill(i)));
  const same = (a: Uint8Array | null, b: Uint8Array): boolean => a !== null && a.length === b.length && a.every((c, i) => c === b[i]);

  it('comes back the same: empty, full, one circle, a long way', () => {
    const one = new IslandFog(), way = new IslandFog();
    reveal(one, -412_345, 238_901);
    for (let i = 0; i <= 400; i += 1) reveal(way, -2_000_000 + i * 10_000, -300_000 + 200_000 * Math.sin(i / 20));
    for (const cells of [grid(() => false), grid(() => true), unpack(one.write(), TOTAL), unpack(way.write(), TOTAL)]) expect(same(unpack(pack(cells as Uint8Array), TOTAL), cells as Uint8Array)).toBe(true);
    expect(one.write().length).toBeLessThan(80);
    expect(way.write().length).toBeLessThan(2_000);
  });

  it('takes a bit for each cell where runs would be longer, and never more', () => {
    const worst = grid((i) => i % 2 === 0), text = pack(worst);
    expect(text.startsWith('b')).toBe(true);
    expect(text.length).toBeLessThan(TOTAL / 6 + 3);
    expect(same(unpack(text, TOTAL), worst)).toBe(true);
  });

  it('is written as it says it is', () => {
    expect(pack(new Uint8Array(TOTAL))).toBe(packRuns(TOTAL));
    expect(pack(Uint8Array.from({ length: 1024 }, (_, i) => Number(i >= 300 && i < 310)))).toBe(packRuns(300, 10, 714));
  });

  it('is refused when it is rubbish, cut short or too long', () => {
    const good = packRuns(1000, 24);
    expect(unpack(good, 1024)).not.toBeNull();
    for (const bad of [undefined, null, 7, {}, '', 'garbage', 'r', 'r!!!!', 'b', 'bAAAA', `x${good.slice(1)}`, good.slice(0, -1), packRuns(10), packRuns(1023), packRuns(1025), packRuns(1000, 24, 1), 'r'.padEnd(100_000, '_'), 'r________', `${good}é`]) {
      expect(unpack(bad, 1024), String(bad).slice(0, 20)).toBeNull();
    }
    expect(unpack(good, TOTAL)).toBeNull();
  });
});

describe('the ground she has seen close to', () => {
  const { cell, radius, squares } = DISCOVERY.ground, SQUARE = cell * 32;
  const fresh = (most: number = squares): GroundFog => new GroundFog(cell, radius, most);
  const at = (fog: GroundFog, wx: number, wz: number): boolean => fog.reveal(fog.cellOf(wx), fog.cellOf(wz));

  it('is a circle round her, over the edges of its squares too', () => {
    for (const [wx, wz] of [[3, 7], [HOME.wx, HOME.wz], [-SQUARE, SQUARE - 1]]) {
      const fog = fresh();
      expect(at(fog, wx, wz)).toBe(true);
      expect(at(fog, wx, wz)).toBe(false);
      for (let i = 0; i < 48; i += 1) {
        const a = (i / 48) * Math.PI * 2, near = radius - cell * 1.5, far = radius + cell * 1.5;
        expect(fog.has(world(wx + Math.cos(a) * near, wz + Math.sin(a) * near)), `in ${i}`).toBe(true);
        expect(fog.has(world(wx + Math.cos(a) * far, wz + Math.sin(a) * far)), `out ${i}`).toBe(false);
      }
    }
  });

  it('keeps only so much, and forgets where she hasn’t been for the longest', () => {
    const fog = fresh(12);
    at(fog, 0, 0);
    for (let i = 1; i <= 30; i += 1) {
      at(fog, i * SQUARE, 0);
      // She comes home between two ways.
      at(fog, 0, 0);
      expect(fog.many).toBeLessThanOrEqual(12);
    }
    expect(fog.has(world(0, 0))).toBe(true);
    expect(fog.has(world(30 * SQUARE, 0))).toBe(true);
    expect(fog.has(world(2 * SQUARE, 0))).toBe(false);
  });

  it('comes back in the same order, and rubbish among it is left out', () => {
    const fog = fresh(12), back = fresh(12);
    for (let i = 0; i < 9; i += 1) at(fog, i * SQUARE, -i * SQUARE);
    const text = JSON.parse(JSON.stringify(fog.write())) as unknown[];
    back.read([null, 7, [], ['a', 0, 'r'], [0.5, 0, packRuns(0, 1024)], [3, 3, 'rubbish'], [1e9, 0, packRuns(0, 1024)], ...text]);
    expect(JSON.stringify(back.write())).toBe(JSON.stringify(fog.write()));
    back.read('rubbish');
    expect(back.many).toBe(fog.many);
  });
});

/** Where she is, moved by hand, in the first home of a design. */
function walker(design = 1, shelf: Shelf = looseShelf()) {
  const { nest } = nestPlace(design), site = NESTS[0], her = { at: HOME as WorldPoint, height: nest.base };
  const known = new Discovery(shelf);
  const to = ({ x, y, z }: Vec3, dt = 1 / 60): void => {
    her.at = world(nest.at.wx + x, nest.at.wz + z);
    her.height = nest.base + y;
    known.update(her, { site, nest }, dt);
  };
  /** On the floor all along the shortest way, as she would walk. */
  const walk = (from: Vec3, goal: Vec3): void => {
    const way = wayThrough(nest.plan, from, goal);
    for (let i = 1; i < way.length; i += 1) for (let k = 1; k <= 8; k += 1) {
      const a = way[i - 1], b = way[i], t = k / 8, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
      to(v3(x, (nest.floorUnder(nest.at.wx + x, nest.base + y, nest.at.wz + z, Infinity) ?? nest.base + y) - nest.base, z));
    }
  };
  return { nest, plan: nest.plan, site, her, known, to, walk, shelf, now: () => known.nest(site.name) };
}
const roomAt = (plan: NestPlan, name: 'food' | 'nursery' | 'queen'): Vec3 => {
  const { at, floor } = roomOf(plan, name);
  return v3(at.x, floor + 0.05, at.z);
};
const indexOf = (plan: NestPlan, name: string): number => plan.rooms.findIndex((r) => r.name === name);
/** The mouth, and a step out of it. */
const outOf = ({ mouths: [{ at, out }] }: NestPlan, far: number): Vec3 => v3(at.x + out.x * far, at.y + out.y * far, at.z + out.z * far);

describe('the nest she walks through', () => {
  for (const design of [1, 2, 3]) {
    it(`design ${design}: hatched, she knows the queen’s room and the beginning of its tunnel`, () => {
      const { plan, to, now } = walker(design), { x, z, floor } = birthPlace(plan, 0);
      to(v3(x, floor + 0.05, z));
      expect([...now().rooms]).toEqual([indexOf(plan, 'queen')]);
      expect(now().mouths.size).toBe(0);
      const all = allOf(plan).tunnels.size;
      expect(now().tunnels.size).toBeGreaterThan(2);
      expect(now().tunnels.size).toBeLessThan(all * 0.25);
    });

    it(`design ${design}: she gets to know what she comes through and nothing else, and in the end all of it`, () => {
      const { plan, walk, now, known } = walker(design), queen = roomAt(plan, 'queen'), food = roomAt(plan, 'food'), nursery = roomAt(plan, 'nursery'), all = allOf(plan);
      walk(queen, plan.mouths[0].at);
      expect(now().mouths.has(0)).toBe(true);
      expect(now().rooms.has(indexOf(plan, 'queen'))).toBe(true);
      expect(now().rooms.has(indexOf(plan, 'food'))).toBe(false);
      expect(now().rooms.has(indexOf(plan, 'nursery'))).toBe(false);
      expect(now().tunnels.size).toBeLessThan(all.tunnels.size);
      const { nests } = known.versions;
      walk(plan.mouths[0].at, food);
      expect(now().rooms.has(indexOf(plan, 'food'))).toBe(true);
      expect(known.versions.nests).toBeGreaterThan(nests);
      walk(food, nursery);
      walk(nursery, queen);
      for (const { at } of plan.mouths.slice(1)) walk(food, at);
      expect([...now().rooms].sort()).toEqual([...all.rooms]);
      expect([...now().mouths].sort()).toEqual([...all.mouths]);
      // Round the ring there are two ways, and she has taken the shorter ones.
      if (design !== 3) expect([...now().tunnels].sort()).toEqual([...all.tunnels].sort());
      else expect(now().tunnels.size).toBeGreaterThan(all.tunnels.size * 0.7);
      for (const name of now().tunnels) expect(all.tunnels.has(name), name).toBe(true);
    });
  }

  it('wakes in the nursery and knows that and nothing of the rest', () => {
    const { plan, to, now } = walker(2), { x, z, floor } = wakePlace(plan, 0);
    to(v3(x, floor + 0.05, z));
    expect([...now().rooms]).toEqual([indexOf(plan, 'nursery')]);
  });

  it('sees a mouth from outside when she stands at it, and none of the nest from on top of it', () => {
    const { plan, to, now, known } = walker(1);
    for (let i = 0; i < 20; i += 1) to(v3(-10 + i * 0.6, plan.mound.height + 0.2, 0));
    expect(now().tunnels.size + now().rooms.size + now().mouths.size).toBe(0);
    expect(known.versions.nests).toBe(0);
    to(outOf(plan, 4));
    expect([...now().mouths]).toEqual([0]);
  });

  it('knows nothing of the ground overhead while she is in it, and sees it as she comes out', () => {
    const { plan, walk, to, known, nest } = walker(1), over = nest.at;
    walk(roomAt(plan, 'queen'), plan.mouths[0].at);
    expect(known.versions.ground).toBe(0);
    expect(known.ground(over)).toBe(false);
    for (let i = 1; i < 30; i += 1) to(outOf(plan, i));
    expect(known.ground(over)).toBe(true);
    // But which part of the island that is she knows from the start.
    expect(known.island(over)).toBe(true);
  });

  it('dug to another design it is another nest', () => {
    const shelf = looseShelf(), one = walker(1, shelf);
    one.walk(roomAt(one.plan, 'queen'), one.plan.mouths[0].at);
    one.known.save();
    const two = walker(2, shelf), { x, z, floor } = birthPlace(two.plan, 0);
    expect(two.now().tunnels.size).toBe(one.now().tunnels.size);
    two.to(v3(x, floor + 0.05, z));
    expect([...two.now().rooms]).toEqual([indexOf(two.plan, 'queen')]);
    expect(two.now().mouths.size).toBe(0);
  });

  it('all of a plan is every piece of it under the ground', () => {
    const { plan } = walker(3), { tunnels } = allOf(plan);
    expect(tunnels.size).toBe(plan.tunnels.reduce((sum, t, i) => sum + t.points.length - 1 - firstPiece(plan, i), 0));
    expect(plan.tunnels.map((_, i) => firstPiece(plan, i)).reduce((a, b) => a + b)).toBe(2);
  });
});

describe('going about', () => {
  const FAR = 400;
  const start = (shelf: Shelf = looseShelf()) => {
    const w = walker(1, shelf);
    w.to(v3(FAR, 1, 0));
    return w;
  };

  it('does nothing while she stands', () => {
    const { known, to, shelf } = start();
    let written = 0;
    const { write } = shelf;
    shelf.write = (...a) => {
      written += 1;
      write(...a);
    };
    to(v3(FAR, 1, 0), 5);
    expect(written).toBe(1);
    const was = { ...known.versions };
    // Her feet never stand quite still.
    for (let i = 0; i < 5_000; i += 1) to(v3(FAR + 0.1 * Math.sin(i), 1, 0.1 * Math.cos(i)));
    expect(known.versions).toEqual(was);
    expect(written).toBe(1);
  });

  it('knows all along the way she walks and flies', () => {
    for (const speed of [2, 16, 70, 300]) {
      const { known, to, nest, plan } = start(), r = plan.mound.radius;
      for (let x = FAR; x < FAR + 1_500; x += speed / 20) to(v3(x, r, x * 0.3), 1 / 20);
      for (let x = FAR; x < FAR + 1_490; x += 7) for (const side of [-80, 0, 80]) expect(known.ground(world(nest.at.wx + x, nest.at.wz + x * 0.3 + side)), `${speed} cm/s at ${x}`).toBe(true);
      expect(known.ground(world(nest.at.wx + FAR + 700, nest.at.wz + 600))).toBe(false);
    }
  });

  it('draws no line across a journey', () => {
    const { known, to, nest: { at } } = start(), { island, ground } = known.versions, far = -300_000;
    to(v3(far, 1, 0));
    expect(known.versions.island).toBe(island + 1);
    expect(known.versions.ground).toBe(ground + 1);
    expect(known.ground(world(at.wx + far, at.wz))).toBe(true);
    expect(known.island(world(at.wx + far, at.wz))).toBe(true);
    expect(known.ground(world(at.wx + far / 2, at.wz))).toBe(false);
    expect(known.island(world(at.wx + far / 2, at.wz))).toBe(false);
  });

  it('lifts the fog a little every few minutes in the air', () => {
    const { known, to } = start(), { island } = known.versions, minutes = 12, cm = 70;
    for (let s = 0; s <= minutes * 60; s += 0.5) to(v3(FAR + s * cm, 500, 0), 0.5);
    expect(known.versions.island - island).toBeGreaterThanOrEqual(3);
    expect(known.versions.island - island).toBeLessThanOrEqual(6);
  });

  it('knows a region once she has been in it', () => {
    const { known, to, nest: { at } } = start(), home = regionAt(at), other = REGIONS.find((r) => r !== home) as (typeof REGIONS)[number];
    expect(known.region(home.id)).toBe(true);
    expect(known.region(other.id)).toBe(false);
    to(v3(other.at.wx - at.wx, 1, other.at.wz - at.wz));
    expect(known.region(other.id)).toBe(true);
    expect(known.region('atlantis')).toBe(false);
  });

  it('takes over what the host knows of her', () => {
    const known = new Discovery(looseShelf(), { regions: ['mana', 'atlantis'], home: HOME });
    expect(known.region('mana')).toBe(true);
    expect(known.region('atlantis')).toBe(false);
    expect(known.island(HOME)).toBe(true);
    expect(known.ground(HOME)).toBe(false);
  });
});

describe('what is kept', () => {
  const lived = (shelf: Shelf): ReturnType<typeof walker> => {
    const w = walker(1, shelf), { plan } = w;
    w.walk(roomAt(plan, 'queen'), plan.mouths[0].at);
    for (let i = 1; i < 300; i += 1) w.to(outOf(plan, i));
    w.to(v3(-300_000, 1, 0));
    return w;
  };
  const checks = [(k: Discovery) => k.island(HOME), (k: Discovery) => k.ground(HOME), (k: Discovery) => k.region('kealia'), (k: Discovery) => k.nest('n:0').tunnels.size > 20, (k: Discovery) => k.nest('n:0').mouths.has(0)];

  it('is there again the next time, all of it', () => {
    const shelf = looseShelf(), { known } = lived(shelf);
    known.save();
    const back = new Discovery(shelf);
    for (const check of checks) expect(check(back)).toBe(true);
    expect(back.nest('n:0').rooms).toEqual(known.nest('n:0').rooms);
    expect(new Set(back.nest('n:0').tunnels)).toEqual(new Set(known.nest('n:0').tunnels));
    // And written again it is the same.
    const first = JSON.stringify(shelf.read('known'));
    back.update({ at: HOME, height: 5_000 }, { site: NESTS[0], nest: nestPlace(1).nest }, 1);
    back.save();
    expect(JSON.stringify(shelf.read('known')).length).toBeGreaterThan(first.length * 0.9);
  });

  it('is written every few seconds at the most, and at once when asked for', () => {
    const shelf = looseShelf(), { to } = walker(1, shelf);
    to(v3(400, 1, 0), 1);
    expect(shelf.read('known')).toBeNull();
    to(v3(400, 1, 0), DISCOVERY.every);
    expect(shelf.read('known')).not.toBeNull();
  });

  it('survives rubbish and later versions, and a broken part costs only that part', () => {
    for (const raw of [null, 7, 'rubbish', [], {}, { v: 0 }, { v: 99, regions: ['kealia'] }, { v: 1 }, { v: 1, regions: 5, island: {}, ground: [], nests: 'x' }, { v: 1, nests: { 'n:0': [1, 'x', null, [null, 5, 'rAAAA']], 'n:11': 7, 'n:12': [] } }]) {
      const shelf = looseShelf();
      shelf.write('known', raw);
      const known = new Discovery(shelf);
      expect(known.island(HOME)).toBe(false);
      expect(known.nest('n:0').tunnels.size).toBe(0);
      expect(known.region('kealia')).toBe(false);
    }
    const good = looseShelf();
    lived(good).known.save();
    const whole = good.read('known') as Record<string, unknown>, { ground } = whole as { ground: object };
    const parts: readonly [Record<string, unknown>, readonly number[]][] = [[{ island: 'rubbish' }, [0]], [{ ground: { ...ground, cell: 7 } }, [1]], [{ ground: null }, [1]], [{ regions: 'kealia' }, [2]], [{ nests: [] }, [3, 4]]];
    for (const [broken, lost] of parts) {
      const shelf = looseShelf();
      shelf.write('known', { ...whole, ...broken });
      const known = new Discovery(shelf);
      checks.forEach((check, i) => expect(check(known), `${Object.keys(broken)[0]} ${i}`).toBe(!lost.includes(i)));
    }
  });

  it('is never more than a few tens of kB', () => {
    const shelf = looseShelf(), { known, to, nest } = walker(1, shelf), size = (): number => JSON.stringify(shelf.read('known')).length;
    lived(shelf);
    const hour = size();
    expect(hour).toBeLessThan(1_500);
    // Every nest there is, known well, and as much ground as is kept, wound about as badly as it can be.
    const { nest: { plan } } = nestPlace(2);
    for (const site of NESTS) for (const { points } of plan.tunnels) for (const p of points) known.update({ at: world(site.at.wx + p.x, site.at.wz + p.z), height: p.y - 1.5 }, { site, nest: { at: site.at, base: 0, plan } }, 0);
    let seed = 7, a = 0, x = 1e6, z = 1e6;
    for (let i = 0; i < 60_000; i += 1) {
      seed = (seed * 48_271) % 2_147_483_647;
      a += (seed / 2_147_483_647 - 0.5) * 0.7;
      x += Math.cos(a) * 60;
      z += Math.sin(a) * 60;
      to(v3(x, 500, z), 0);
    }
    known.save();
    console.log(`written: ${hour} letters after a first way out, ${size()} with all nests and all the ground there is room for; ${ISLAND_SPAN / TERRITORY_SPAN} cells across`);
    expect(size()).toBeLessThan(45_000);
    const back = new Discovery(shelf);
    expect(back.ground(world(nest.at.wx + x, nest.at.wz + z))).toBe(true);
    expect(back.nest(NESTS[NESTS.length - 1].name).tunnels.size).toBeGreaterThan(50);
  });
});
