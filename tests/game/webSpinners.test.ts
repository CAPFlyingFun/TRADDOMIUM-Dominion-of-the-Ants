/** Whose web hangs where near her: the same webs for everybody, a little work in every frame, and no spider where there is no place for one. */
import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { CELL_SPAN, cellAt, cellKey, cellsWithin, type ObjectCellId } from '../../src/engine/world/objects/cells';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { plantShapes } from '../../src/game/ground/plantShapes';
import { CombinedSurface, newHit, type Solid } from '../../src/game/ground/surface';
import { cleared, moundAt } from '../../src/game/nest/site';
import { GroundShape } from '../../src/game/ground/shape';
import { v3 } from '../../src/game/vec';
import { standBefore } from '../../src/game/webs/before';
import { sortOf, threadsIn, type Web } from '../../src/game/webs/contract';
import type { Stand } from '../../src/game/webs/places';
import { sheetOf, type Sheet } from '../../src/game/webs/sheet';
import { SpinGround } from '../../src/game/webs/SpinGround';
import { Spinners, type Spinner, type SpinnersOptions } from '../../src/game/webs/Spinners';
import { canLive, homesIn } from '../../src/game/wildlife/homes';
import { KINDS, type Kind } from '../../src/game/wildlife/kinds';
import { PLACES, testIsland } from './groundIsland';

/** True island coordinates: the middle of a square of 16 m. */
const CELL = { cx: 1500, cz: -260 }, MID = world((CELL.cx + 0.5) * CELL_SPAN, (CELL.cz + 0.5) * CELL_SPAN), HIGH = 730;
const at = (x: number, z: number): WorldPoint => world(MID.wx + x, MID.wz + z);
/** Boulders on flat ground, cm from the middle of that square. */
const boulder = (x: number, z: number, r = 26): Solid => ({ shape: 'ellipsoid', kind: 'rock', x: MID.wx + x, y: HIGH + r * 0.45, z: MID.wz + z, rx: r, ry: r, rz: r, up: v3(0, 1, 0), side: v3(1, 0, 0) });
const BOULDERS = [[100, 0], [-260, 180], [400, -420], [-500, -300]] as const;

interface Made {
  readonly ground: SpinnersOptions['ground'];
  high: number;
  /** How often a piece of the ground was asked for that wasn't there yet. */
  waits: number;
  cleared: number;
}
function flat(where: readonly (readonly [number, number])[] = BOULDERS): Made {
  const solids = where.map(([x, z]) => boulder(x, z)), stands: Stand[] = where.map(([x, z]) => ({ x: MID.wx + x, z: MID.wz + z, round: 26 })), known = new Set<string>();
  const made: Made = {
    high: HIGH, waits: 0, cleared: 0,
    ground: {
      surface: new CombinedSurface({ heightAt: () => made.high }, { solidsNear: () => solids }, () => null),
      stands: (p) => stands.filter((s) => cellKey(cellAt(world(s.x, s.z))) === cellKey(cellAt(p))),
      // Every piece of it has to be asked for once.
      isReady: ({ wx, wz }) => {
        const key = `${Math.floor(wx / 50)} ${Math.floor(wz / 50)}`;
        if (known.has(key)) return true;
        known.add(key);
        made.waits += 1;
        return false;
      },
      suits: () => true, forgets: () => {}, clear: () => { made.cleared += 1; },
    },
  };
  return made;
}
const lives = (homes: readonly (readonly [number, number])[]) => (cell: ObjectCellId): readonly Spinner[] => (cellKey(cell) === cellKey(CELL) ? homes.map(([x, z], n): Spinner => ({ name: `i:black-widow:${cell.cx}.${cell.cz}.${n}`, pattern: 'tangle', at: at(x, z) })) : []);
const HOMES = [[150, 60], [-200, 100], [380, -300], [120, -90]] as const, name = (n: number): string => `i:black-widow:${CELL.cx}.${CELL.cz}.${n}`;
/** A clock by which every look at it takes a tenth of a ms. */
const ticks = (): (() => number) => {
  let ms = 0;
  return () => (ms += 0.1);
};
const make = (more: Partial<SpinnersOptions> = {}, made = flat()): Spinners => new Spinners({ ground: made.ground, livesIn: lives(HOMES), settings: () => 'the same', isFine: () => true, clock: ticks(), ...more });
/** Until nothing is left to do, or so many frames. */
function until(s: Spinners, p: WorldPoint, ms = 5, most = 4000): number {
  for (let i = 1; i <= most; i += 1) {
    s.update(p, ms, 1 / 60);
    if (s.isReady(p)) return i;
  }
  throw new Error('never done');
}
const print = (web: Web | null | undefined): string => (web == null ? String(web) : `${web.at.x.toFixed(3)} ${web.at.y.toFixed(3)} ${web.at.z.toFixed(3)} ${threadsIn(web)} ${web.knots.reduce((a, b) => a + b, 0).toFixed(3)}`);

describe('whose web hangs where', () => {
  it('everybody near her has hers, hung on a boulder nearby, and none beside another', () => {
    const s = make();
    until(s, at(0, 0));
    const webs = HOMES.map((_, n) => s.webOf(name(n)));
    for (const [n, web] of webs.entries()) {
      expect(web, name(n)).toBeTruthy();
      const { at: { x, y, z } } = web!, near = Math.min(...BOULDERS.map(([bx, bz]) => Math.hypot(x - MID.wx - bx, z - MID.wz - bz) - 26));
      expect(near).toBeLessThan(12);
      expect(y - HIGH).toBeGreaterThan(4);
      expect(y - HIGH).toBeLessThan(9);
      expect(Math.hypot(x - MID.wx - HOMES[n][0], z - MID.wz - HOMES[n][1])).toBeLessThan(850);
      expect(Array.from({ length: threadsIn(web!) }, (_, i) => sortOf(web!, i)).filter((sort) => sort === 'foot').length).toBeGreaterThan(5);
      for (const other of webs.slice(0, n)) expect(Math.hypot(x - other!.at.x, z - other!.at.z)).toBeGreaterThan(55);
    }
  });

  it('they are the same however the work is cut up and from wherever she comes', () => {
    const [a, b, c] = [make(), make(), make()];
    until(a, at(0, 0), 1000);
    // In crumbs, and from far off, by a way round.
    for (let i = 0; i < 40; i += 1) b.update(at(-1400 + 35 * i, 900 - 20 * i), 0.15, 1 / 60);
    until(b, at(0, 0), 0.15, 60_000);
    until(c, at(700, 700), 3);
    until(c, at(0, 0), 3);
    for (const [n] of HOMES.entries()) {
      expect(print(b.webOf(name(n)))).toBe(print(a.webOf(name(n))));
      expect(print(c.webOf(name(n)))).toBe(print(a.webOf(name(n))));
    }
  });

  it('no frame does more than it has time for, but for the step it is in', () => {
    let looks = 0;
    const s = make({ clock: () => (looks += 1) * 0.1 });
    for (let i = 0; i < 300; i += 1) {
      const was = looks;
      s.update(at(0, 0), 1, 1 / 60);
      expect(looks - was).toBeLessThanOrEqual(12);
    }
  });

  it('a funnel hangs anywhere there is ground, and beside a boulder near her home by choice: there are the threads over its sheet, and none of it goes through the stone', () => {
    // One whose home is a metre and a half from a boulder, and one who has none within reach.
    const made = flat(), homes = [[230, 60], [-700, -700]] as const, funnels = (cell: ObjectCellId): readonly Spinner[] => (cellKey(cell) === cellKey(CELL) ? homes.map(([x, z], n): Spinner => ({ name: `i:grass-spider:${cell.cx}.${cell.cz}.${n}`, pattern: 'funnel', at: at(x, z) })) : []);
    const s = make({ livesIn: funnels }, made), hers = (n: number): Web => { until(s, at(homes[n][0], homes[n][1])); return s.webOf(`i:grass-spider:${CELL.cx}.${CELL.cz}.${n}`) as Web; };
    const over = (web: Web): number => {
      const sheet = sheetOf(web) as Sheet, { at: { x, y, z }, knots, from, to } = web;
      return Array.from({ length: threadsIn(web) }, (_, t) => t).filter((t) => {
        if (sortOf(web, t) !== 'tangle') return false;
        const a = from[t] * 3, b = to[t] * 3, top = sheet.topAt(x + (knots[a] + knots[b]) / 2, z + (knots[a + 2] + knots[b + 2]) / 2);
        return top !== null && y + (knots[a + 1] + knots[b + 1]) / 2 > top + 0.3;
      }).length;
    };
    const [beside, open] = [hers(0), hers(1)], [bx, bz] = BOULDERS[0], hit = newHit();
    expect(beside).toBeTruthy();
    expect(open).toBeTruthy();
    // Beside the boulder, its rim a hand from the stone, and nothing of its cloth in it.
    const off = Math.hypot(beside.at.x - MID.wx - bx, beside.at.z - MID.wz - bz);
    expect(off).toBeLessThan(26 + beside.across / 2 + 4);
    expect(over(beside)).toBeGreaterThan(0);
    for (const k of new Set(beside.cloth!.of)) expect(made.ground.surface.nearest(world(beside.at.x + beside.knots[k * 3], beside.at.z + beside.knots[k * 3 + 2]), beside.at.y + beside.knots[k * 3 + 1], hit).distance).toBeGreaterThan(-1);
    // Out in the open it is pegged to the ground alone, and nothing is over it.
    expect(Math.hypot(open.at.x - MID.wx + 700, open.at.z - MID.wz + 700)).toBeLessThan(100);
    expect(over(open)).toBe(0);
    for (const web of [beside, open]) expect(web.at.y - HIGH).toBeGreaterThan(6.5);
  });

  it('whoever finds no place for one has none, and nobody is waiting for it', () => {
    const s = make({}, flat([]));
    until(s, at(0, 0));
    expect(HOMES.map((_, n) => s.webOf(name(n)))).toEqual([null, null, null, null]);
    expect(s.near).toEqual([]);
    expect(s.webOf('i:black-widow:1.1.0')).toBeUndefined();
  });

  it('she can walk into those within a few metres; they stay the same ones until she is well away', () => {
    const s = make(), { near } = s;
    until(s, at(0, 0));
    expect(near.length).toBe(4);
    const [first] = near, { x, z } = first.web.at, away = (cm: number): WorldPoint => world(x + cm, z), has = (): boolean => s.near.some((h) => h === first);
    for (const [cm, there] of [[600, true], [700, true], [800, false], [700, false], [600, true]] as const) {
      s.update(away(cm), 0, 1 / 60);
      expect(has(), `${cm} cm`).toBe(there);
    }
    expect(s.near).toBe(near);
  });

  it('says where the nearest one is, and where to stand before it: on the ground, with nothing before her eyes', () => {
    const made = flat(), s = make({}, made), { surface } = made.ground, hit = newHit();
    expect(s.nearestTo(at(0, 0), 'black-widow')).toBeNull();
    until(s, at(0, 0));
    expect(s.nearestTo(at(0, 0), 'orb-weaver')).toBeNull();
    for (const [x, z] of [[0, 0], [-500, 100], [420, -500]] as const) {
      const from = at(x, z), far = (p: { readonly x: number; readonly z: number }): number => Math.hypot(p.x - from.wx, p.z - from.wz), web = s.nearestTo(from, 'black-widow')!, to = standBefore(web, surface)!;
      expect(far(web.at)).toBeCloseTo(Math.min(...HOMES.map((_, n) => far(s.webOf(name(n))!.at))), 6);
      expect(to.y).toBe(HIGH);
      expect(Math.hypot(to.x - web.at.x, to.z - web.at.z)).toBeCloseTo(web.across / 2 + 14, 6);
      // In a straight line from her eyes to just before its middle nothing comes near.
      for (let t = 0; t <= 0.85; t += 0.05) expect(surface.nearest(world(to.x + (web.at.x - to.x) * t, to.z + (web.at.z - to.z) * t), to.y + 1.2 + (web.at.y - to.y - 1.2) * t, hit).distance).toBeGreaterThan(0.35);
    }
    // A ball of rock all round it leaves no way.
    const { at: mid, across } = s.nearestTo(at(0, 0), 'black-widow')!;
    expect(standBefore({ at: mid, across }, { groundAt: () => HIGH, nearest: (_, __, out) => Object.assign(out, { distance: 0.1 }) })).toBeNull();
  });

  it('nothing is looked for before the ground is there as it will stay', () => {
    let isFine = false;
    const made = flat(), s = make({ isFine: () => isFine }, made);
    for (let i = 0; i < 60; i += 1) s.update(at(0, 0), 5, 1 / 60);
    expect([made.waits, s.webOf(name(0)), s.isReady(at(0, 0))]).toEqual([0, undefined, false]);
    isFine = true;
    until(s, at(0, 0));
    expect(s.webOf(name(0))).toBeTruthy();
  });

  it('when the ground turns out to be another one all the same, they are hung anew where it is now', () => {
    const made = flat(), s = make({}, made);
    until(s, at(0, 0));
    const was = s.webOf(name(0))!;
    made.high = HIGH - 1.4;
    for (let i = 0; i < 80; i += 1) s.update(at(0, 0), 0, 1 / 60);
    expect(made.cleared).toBe(1);
    until(s, at(0, 0));
    expect(s.webOf(name(0))).not.toBe(was);
    expect(s.webOf(name(0))!.at.y).toBeLessThan(was.at.y + 2);
  });

  it('when the world has more or fewer of them, nobody else’s web changes', () => {
    let many = 3, now = {};
    const s = make({ livesIn: (cell) => lives(HOMES)(cell).slice(0, many), settings: () => now });
    until(s, at(0, 0));
    const was = [0, 1, 2].map((n) => print(s.webOf(name(n)))), { web: kept } = s.near[0];
    // A setting that has nothing to do with it: the very same web.
    now = {};
    for (let i = 0; i < 80; i += 1) s.update(at(0, 0), 1, 1 / 60);
    expect(s.near[0].web).toBe(kept);
    many = 4;
    now = {};
    for (let i = 0; i < 80; i += 1) s.update(at(0, 0), 1, 1 / 60);
    until(s, at(0, 0));
    expect([0, 1, 2].map((n) => print(s.webOf(name(n))))).toEqual(was);
    expect(s.webOf(name(3))).toBeTruthy();
  });
});

describe('on the island', () => {
  it('most black widows find a place among rocks and in the forest, and what they hang on is nothing anybody could carry off', () => {
    const island = testIsland(), shape = new GroundShape(island.habitatAt), widow = KINDS.find(({ id }) => id === 'spider.widow') as Kind, land = { habitatAt: island.habitatAt, groundAt: island.baseHeight };
    const ground = new SpinGround({
      seed: WORLD_SEED, land, cleared, shapes: plantShapes(), heightAt: (p) => island.baseHeight(p) + shape.rise(p.wx, p.wz) + moundAt(p.wx, p.wz),
    });
    for (const [place, many] of [['rocky', 1.5], ['forest', 1.3]] as const) {
      const p = PLACES[place], s = new Spinners({ ground, livesIn: (cell) => homesIn(widow, cell, many, WORLD_SEED, land).map(({ n, at: home }) => ({ name: `i:black-widow:${cell.cx}.${cell.cz}.${n}`, pattern: 'tangle', at: home })), settings: () => 1, isFine: () => true });
      until(s, p, 200);
      const all = cellsWithin(p, 1250).flatMap((cell) => homesIn(widow, cell, many, WORLD_SEED, land).map(({ n }) => `i:black-widow:${cell.cx}.${cell.cz}.${n}`)), found = all.filter((who) => s.webOf(who) !== null);
      expect(all.length, place).toBeGreaterThan(3);
      expect(found.length / all.length, place).toBeGreaterThan(0.6);
      for (const { web: { held, at: { x, y, z } } } of s.near) {
        expect(held.filter((h) => h >= 0).length).toBeGreaterThan(20);
        expect(canLive({ steepest: 45 }, world(x, z), land)).toBe(true);
        expect(y - ground.surface.groundAt(world(x, z))).toBeGreaterThan(3);
      }
    }
  }, 60_000);
});
