/** The nests, the places to travel to and the coast as they are written down, held against the real survey and what really grows there. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { COARSE_STEP, HD_STEP, ISLAND_HALF_SPAN } from '../../src/engine/world/dem';
import { cellCentre, cellsWithin, type ObjectCellId } from '../../src/engine/world/objects/cells';
import { shareCloseBy } from '../../src/engine/world/objects/closeBy';
import { OBJECT_FAMILIES, type ObjectFamily } from '../../src/engine/world/objects/families';
import { plantPointOf, plantTransformOf } from '../../src/engine/world/objects/plantTransform';
import { GRASS_BROAD, populateCell, type FamilyBatch } from '../../src/engine/world/objects/populate';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { decodeHydro, indexHydro, lakeRings, lakesNear, runsNear } from '../../src/engine/world/water/hydro';
import nestFile from '../../src/game/data/nests.json';
import { newBody, STILL } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { mostFor } from '../../src/game/carry/weight';
import { FOODS } from '../../src/game/forage/foods';
import { FEEDING, offersOf } from '../../src/game/forage/offers';
import { loadOf } from '../../src/game/ground/load';
import { plantShapes } from '../../src/game/ground/plantShapes';
import { PlantSolids } from '../../src/game/ground/plantSolids';
import { GroundShape } from '../../src/game/ground/shape';
import { CombinedSurface, newHit, solidDistance, type Solid } from '../../src/game/ground/surface';
import { AT_LOOK, CLASSES, CRUMBS, LOOK, STRIDE, ThingMaker } from '../../src/game/ground/things';
import { sortOf, sourceParts } from '../../src/game/life/names';
import { FIRST_HOME, NESTS, nestsIn, siteOf, type NestSite } from '../../src/game/nest/catalog';
import { Nest } from '../../src/game/nest/Nest';
import { birthPlace, roomOf, wakePlace } from '../../src/game/nest/plan';
import { CLEARED, cleared, designOf, planOf } from '../../src/game/nest/site';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { BEACONS, beaconOf } from '../../src/game/travel/beacons';
import { cross, normalize, tangent, v3, type Vec3 } from '../../src/game/vec';
import { OUTLINE } from '../../src/game/world/outline';
import { RECOMMENDED, regionAt, regionOf, REGIONS } from '../../src/game/world/regions';
import { coarseGrid, fileBytes, fillAround } from '../engine/survey';
import { testIsland, type TestIsland } from './groundIsland';
import { wayThrough } from './nestPlace';

let island: TestIsland, shape: GroundShape;
const high = (wx: number, wz: number): number => island.baseHeight(world(wx, wz));
const apart = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
const found = NESTS.filter((n) => n.name !== FIRST_HOME);

beforeAll(() => {
  island = testIsland();
  shape = new GroundShape(island.habitatAt);
  for (const { at } of [...NESTS, ...BEACONS]) fillAround(island.field, at, 4_000);
}, 60_000);

/** Degrees from the lowest to the highest of what lies `r` round a point. */
function steepAt({ wx, wz }: WorldPoint, r: number): number {
  let most = 0;
  for (let i = 0; i < 12; i += 1) {
    const x = Math.cos((i / 12) * Math.PI) * r, z = Math.sin((i / 12) * Math.PI) * r;
    most = Math.max(most, Math.abs(high(wx + x, wz + z) - high(wx - x, wz - z)));
  }
  return (Math.atan(most / (2 * r)) * 180) / Math.PI;
}

const water = indexHydro(decodeHydro(fileBytes('public/kauai-hydro.bin')));
/** How far the nearest surveyed river's or pond's edge is, cm, if it is within `reach`. */
function toWater(at: WorldPoint, reach: number): number {
  const { hydro } = water;
  let least = Infinity;
  const line = (ax: number, az: number, bx: number, bz: number, wide: number): void => {
    // A point every half metre is near enough.
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 50);
    for (let i = 0; i <= n; i += 1) least = Math.min(least, Math.hypot(ax + ((bx - ax) * i) / Math.max(1, n) - at.wx, az + ((bz - az) * i) / Math.max(1, n) - at.wz) - wide);
  };
  for (const r of runsNear(water, at, reach)) {
    const { firstPoint: a, pointCount: n } = hydro.runs[r];
    for (let i = a + 1; i < a + n; i += 1) if (Math.hypot(hydro.x[i] - at.wx, hydro.z[i] - at.wz) < reach + 4_000) line(hydro.x[i - 1], hydro.z[i - 1], hydro.x[i], hydro.z[i], hydro.width[i] / 2);
  }
  for (const l of lakesNear(water, at, reach)) {
    const [shore] = lakeRings(hydro, hydro.lakes[l]);
    if (within(shore.map((p) => [p.wx, p.wz] as const), at)) return 0;
    shore.forEach((p, i) => line(p.wx, p.wz, shore[(i + 1) % shore.length].wx, shore[(i + 1) % shore.length].wz, 0));
  }
  return least;
}

function within(ring: readonly (readonly [number, number])[], { wx, wz }: WorldPoint): boolean {
  let is = false;
  ring.forEach(([x, z], i) => {
    const [u, w] = ring[(i + 1) % ring.length];
    if (z > wz !== w > wz && wx < x + ((u - x) * (wz - z)) / (w - z)) is = !is;
  });
  return is;
}

/** Dry, not bare, not the beach, and higher than the sea ever comes. */
function expectDry(name: string, at: WorldPoint): void {
  const { kind, bare, lake, channel } = island.habitatAt(at);
  expect(['sea', 'beach', 'wetland', 'rocky'], name).not.toContain(kind);
  expect(bare, name).toBeLessThan(0.45);
  expect(lake, name).toBeLessThan(0.05);
  expect(channel, name).toBe(false);
  expect(high(at.wx, at.wz), name).toBeGreaterThanOrEqual(200);
  expect(toWater(at, 1_000), name).toBeGreaterThan(700);
}

describe('the names', () => {
  it('are each nest’s own, say which region it is in, and leave the first home as it was', () => {
    expect(new Set(NESTS.map((n) => n.name)).size).toBe(NESTS.length);
    expect(NESTS.length).toBeGreaterThanOrEqual(1 + 140);
    for (const n of found) {
      const number = Number(/^n:(\d+)$/.exec(n.name)?.[1]);
      expect(sortOf(n.name)).toBe('nest');
      expect(number % 10).toBeGreaterThanOrEqual(1);
      expect(number % 10).toBeLessThanOrEqual(5);
      expect(REGIONS[Math.floor(number / 10) - 1].id, n.name).toBe(n.region);
    }
    for (const n of NESTS) expect(regionAt(n.at).id, n.name).toBe(n.region);
    const { landmark, ...home } = nestFile.nests[0];
    expect(home).toEqual({ name: 'n:0', region: 'kealia', wx: 2551077, wz: -914732, seed: 1, faces: -0.35, design: null });
    expect(landmark).not.toBeNull();
  });

  it('go with a shape of their own, and all three designs are about as common', () => {
    expect(new Set(NESTS.map((n) => n.seed)).size).toBe(NESTS.length);
    const many = [1, 2, 3].map((design) => found.filter((n) => n.design === design).length);
    expect(many[0] + many[1] + many[2]).toBe(found.length);
    expect(Math.max(...many) - Math.min(...many)).toBeLessThan(found.length * 0.15);
  });

  it('of places to travel to are each their own, with a main one in every region that has nests', () => {
    expect(new Set(BEACONS.map((b) => b.name)).size).toBe(BEACONS.length);
    for (const b of BEACONS) {
      expect(sortOf(b.name), b.name).toBe('beacon');
      expect(b.name).toMatch(new RegExp(`^b:${b.region}\\.[0-3]$`));
      expect(regionAt(b.at).id, b.name).toBe(b.region);
    }
    for (const { id } of REGIONS) if (nestsIn(id).length > 0) expect(beaconOf(`b:${id}.0`)?.main, id).toBe(true);
  });
});

describe('where they are', () => {
  it('is dry, gentle ground with no cliff near, a good walk from one nest to the next', () => {
    for (const { name, region, at } of found) {
      expectDry(name, at);
      // Under the mound, and over a few metres round it.
      for (const r of [30, 150, 300]) expect(steepAt(at, r), `${name}: ${r} cm round it`).toBeLessThanOrEqual(15);
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        for (const far of [500, 1_000]) expect(steepAt(world(at.wx + Math.cos(a) * far, at.wz + Math.sin(a) * far), 100), `${name}: ${far} cm off`).toBeLessThan(33);
      }
      const others = NESTS.filter((n) => n.name !== name).map((n) => apart(n.at, at)).sort((p, q) => p - q);
      expect(others[0], name).toBeGreaterThanOrEqual(2_000);
      expect(others[0], name).toBeLessThanOrEqual(3_500);
      const main = beaconOf(`b:${region}.0`)!;
      expect(apart(main.at, at), name).toBeLessThan(3_300);
    }
  });

  it('for the places to travel to is dry, gentle and open, and none is close to another', () => {
    const plants = new PlantSolids({ seed: WORLD_SEED, habitatAt: island.habitatAt, baseHeight: island.baseHeight, cleared, shapes: plantShapes() });
    for (const [i, { name, region, at, main }] of BEACONS.entries()) {
      expectDry(name, at);
      expect(steepAt(at, 30), name).toBeLessThanOrEqual(15);
      expect(steepAt(at, 200), name).toBeLessThanOrEqual(15);
      for (const b of BEACONS) if (b.name !== name) expect(apart(b.at, at), `${name} and ${b.name}`).toBeGreaterThan(14_000);
      for (const n of NESTS) expect(apart(n.at, at), `${name} and ${n.name}`).toBeGreaterThan(60);
      const round = nestsIn(region).filter((n) => n.name !== FIRST_HOME);
      if (main) expect(apart(at, world(round.reduce((s, n) => s + n.at.wx, 0) / round.length, round.reduce((s, n) => s + n.at.wz, 0) / round.length)), `${name} in the middle of its nests`).toBeLessThan(1_000);
      // What grows there takes a while to work out: the main ones all, and some of the others.
      if (!main && i % 3 > 0) continue;
      plants.forget(at.wx, at.wz);
      for (const { source } of plants.growing(at, 30, new Set<string>(OBJECT_FAMILIES))) expect(apart(source.at, at), `${name}: ${source.family}`).toBeGreaterThan(source.family === 'tree' || source.family === 'shrub' ? 30 : 9.9);
    }
    expect(apart(beaconOf('b:kealia.0')!.at, siteOf(FIRST_HOME)!.at)).toBeLessThanOrEqual(4_000);
  }, 30_000);
});

/** One nest dug into the ground that is there, and what grows round it with every nest's circle cleared, as in the game. */
function landOf(site: NestSite) {
  const nest = new Nest(site.at, designOf(site, 1), site.seed, site.faces);
  nest.base = high(site.at.wx, site.at.wz);
  const ground = (wx: number, wz: number): number => high(wx, wz) + shape.rise(wx, wz) + nest.mound(wx, wz);
  const plants = new PlantSolids({ seed: WORLD_SEED, habitatAt: island.habitatAt, baseHeight: island.baseHeight, groundAt: ground, cleared, shapes: plantShapes() });
  const solidsNear = ({ wx, wz }: WorldPoint, height: number, reach: number): Solid[] => {
    const out: Solid[] = [];
    plants.gather(wx - reach, height - reach, wz - reach, wx + reach, height + reach, wz + reach, out);
    return out;
  };
  return { nest, ground, plants, solidsNear, surface: new CombinedSurface({ heightAt: (at) => ground(at.wx, at.wz) }, { solidsNear }) };
}
type Land = ReturnType<typeof landOf>;

/** A nest that can be lived in: soil round every room and over it, mouths open to the sky and looking downhill, ways to everything, floors. */
function expectWhole(site: NestSite, { nest, ground }: Land, ways: boolean): void {
  const { name, at } = site, { plan } = nest, { rooms, mouths } = plan;
  rooms.forEach((a, i) => rooms.slice(i + 1).forEach((b) => {
    expect(Math.max(Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) - a.wide - b.wide, Math.abs(a.at.y - b.at.y) - a.high - b.high), `${name}: ${a.name} and ${b.name}`).toBeGreaterThan(1.4);
  }));
  for (const m of mouths) {
    const wx = at.wx + m.at.x, wz = at.wz + m.at.z, top = ground(wx, wz);
    expect(nest.outside(wx, top - 0.7, wz), `${name}: a mouth is open`).toBeLessThan(-0.45);
    expect(nest.floorUnder(wx, top + 3, wz, top), name).toBeLessThan(top - 1);
    if (ways) for (const room of ['food', 'nursery', 'queen'] as const) expect(wayThrough(plan, m.at, roomOf(plan, room).at).length, `${name}: to the ${room}`).toBeGreaterThan(3);
  }
  let thin = Infinity;
  for (let x = -40; x <= 40; x += 2) {
    for (let z = -40; z <= 40; z += 2) if (mouths.every((m) => Math.hypot(m.at.x - x, m.at.z - z) > 7)) thin = Math.min(thin, nest.outside(at.wx + x, ground(at.wx + x, at.wz + z), at.wz + z));
  }
  expect(thin, `${name}: soil over the rooms`).toBeGreaterThan(1.2);
  for (const { x, z, floor } of [birthPlace(plan, 0), wakePlace(plan, 0)]) expect(Math.abs((nest.floorUnder(at.wx + x, nest.base + floor + 1, at.wz + z, ground(at.wx + x, at.wz + z)) ?? Infinity) - nest.base - floor), name).toBeLessThan(0.7);
  const way = mouths[0].at, far = Math.hypot(way.x, way.z), down = (high(at.wx - way.x * 15, at.wz - way.z * 15) - high(at.wx + way.x * 15, at.wz + way.z * 15)) / (30 * far), most = Math.tan((steepAt(at, 200) * Math.PI) / 180);
  // It looks down: along it the ground falls nearly as fast as it does anywhere.
  if (most > 0.01) expect(down / most, `${name}: its mouth looks downhill`).toBeGreaterThan(0.85);
}

/** What was thrown on one square of land, with every nest's circle cleared, as the game does it. */
const thrown = (cell: ObjectCellId, families: readonly ObjectFamily[]): readonly FamilyBatch[] => {
  const { batches } = populateCell(cell, { seed: WORLD_SEED, habitatAt: island.habitatAt, families, cleared });
  return families.map((f) => batches[f]);
};

/** No tree and no rock so close that it reaches into the cleared circle. */
function expectNoTrunk({ name, at }: NestSite): void {
  // The thickest trunk is 1.3 m from its middle to its bark, and half the biggest rock 1.4 m.
  for (const cell of cellsWithin(at, CLEARED + 140)) {
    for (const { family, count, wx, wz, size } of thrown(cell, ['tree', 'rock'])) {
      for (let i = 0; i < count; i += 1) expect(Math.hypot(wx[i] - at.wx, wz[i] - at.wz), `${name}: a ${family}`).toBeGreaterThan(CLEARED + size[i] * (family === 'tree' ? 0.05 : 0.55));
    }
  }
}

/** Nothing wooden or of stone in it at all, twigs and pebbles neither. */
function expectClear({ name, at }: NestSite, { ground, plants }: Land): void {
  const solids: Solid[] = [], out = v3(), base = high(at.wx, at.wz);
  plants.gather(at.wx - CLEARED, base - 30, at.wz - CLEARED, at.wx + CLEARED, base + 60, at.wz + CLEARED, solids);
  for (const s of solids) {
    if (s.kind !== 'wood' && s.kind !== 'rock') continue;
    for (let i = 0; i < 60; i += 1) {
      const a = i * 2.4, r = (CLEARED - 2) * Math.sqrt(i / 60), wx = at.wx + Math.cos(a) * r, wz = at.wz + Math.sin(a) * r;
      for (const up of [0.5, 5, 20]) expect(solidDistance(s, wx, ground(wx, wz) + up, wz, out), `${name}: ${s.kind} on the mound`).toBeGreaterThan(0);
    }
  }
}

interface Blade { readonly root: WorldPoint; readonly middle: (y: number) => Vec3 }

/** The blade of that name stands there on every phone, thick enough and as tall as it says, and that is its real top. */
function expectLandmark({ name, at, landmark }: NestSite, ground: (wx: number, wz: number) => number): Blade {
  expect(landmark, name).not.toBeNull();
  const l = landmark!, parts = sourceParts(l.name)!, [batch] = thrown({ cx: parts.x, cz: parts.z }, ['grass']), i = batch.site.indexOf(parts.i);
  expect(parts.of).toBe('grass');
  expect(i, `${name}: ${l.name} grows there`).toBeGreaterThanOrEqual(0);
  expect(batch.rank[i], `${name}: every phone draws it`).toBeLessThan(shareCloseBy('grass', batch.count));
  expect(batch.variant[i], `${name}: a broad one`).toBe(GRASS_BROAD);
  expect(l.what).toBe('grass blade');
  const root = world(batch.wx[i], batch.wz[i]), foot = high(root.wx, root.wz), middle = cellCentre({ cx: parts.x, cz: parts.z });
  const x = (high(middle.wx - HD_STEP, middle.wz) - high(middle.wx + HD_STEP, middle.wz)) / (2 * HD_STEP), z = (high(middle.wx, middle.wz - HD_STEP) - high(middle.wx, middle.wz + HD_STEP)) / (2 * HD_STEP), long = Math.hypot(x, 1, z), up = { x: x / long, y: 1 / long, z: z / long };
  const t = plantTransformOf({ family: 'grass', size: batch.size[i], variant: batch.variant[i], girth: batch.girth[i], spin: batch.spin[i], lean: batch.lean[i], leanDir: batch.leanDir[i] }, { ground: up, cell: up });
  const place = (px: number, py: number, pz: number): Vec3 => {
    const p = plantPointOf(t, { x: px, y: py, z: pz });
    return v3(root.wx + p.x, foot + p.y, root.wz + p.z);
  };
  for (const p of [root, l.at]) {
    expect(apart(p, at), name).toBeGreaterThanOrEqual(55);
    expect(apart(p, at), name).toBeLessThanOrEqual(220);
  }
  const { corners } = plantShapes().grass[1];
  let top = v3(0, -Infinity, 0), wide = 0;
  for (let k = 0; k < corners.length; k += 3) {
    const p = place(corners[k], corners[k + 1], corners[k + 2]);
    if (p.y > top.y) top = p;
    if (corners[k + 1] < 0.02) wide = Math.max(wide, Math.hypot(p.x - root.wx, p.z - root.wz) * 2);
  }
  expect(Math.hypot(l.at.wx - top.x, l.height - top.y, l.at.wz - top.z), `${name}: its top`).toBeLessThan(0.4);
  expect(wide, `${name}: how wide it is`).toBeGreaterThan(0.8);
  expect(Math.abs(l.height - ground(root.wx, root.wz) - l.tall), name).toBeLessThan(0.1);
  expect(l.tall, name).toBeGreaterThanOrEqual(8);
  expect(l.tall, name).toBeLessThanOrEqual(30);
  return { root, middle: (y) => place(-0.0085 * y, y, -0.0155 * y) };
}

/** Does she get up the blade on her own feet, with the camera behind her? `side`: from where, radians round from the nest's side. */
function climbs(kind: AntKindId, growth: number, side: number, site: NestSite, { ground, surface }: Land, { root, middle }: Blade): boolean {
  const l = site.landmark!, a = Math.atan2(site.at.wz - root.wz, site.at.wx - root.wx) + side, from = world(root.wx + Math.cos(a) * 7, root.wz + Math.sin(a) * 7);
  const body = newBody(kind, from, ground(from.wx, from.wz)), way = [...[0.1, 0.35, 0.6, 0.85].map(middle), v3(l.at.wx, l.height, l.at.wz)], ahead = v3(), right = v3();
  body.growth = growth;
  for (let i = 0, next = 0; i < 900; i += 1) {
    const { x, y, z } = way[next], gap = Math.hypot(x - body.at.wx, y - body.height, z - body.at.wz);
    if (next === way.length - 1 && gap < 0.35) return true;
    if (next < way.length - 1 && gap < 1.2) {
      next += 1;
      continue;
    }
    normalize(tangent(ahead, v3(x - body.at.wx, y - body.height, z - body.at.wz), body.up), body.forward);
    normalize(cross(right, ahead, body.up));
    stepAnt(body, { ...STILL, moveX: 0, moveY: 1, look: ahead, right, pace: 3 }, surface, DEFAULT_SETTINGS, 1 / 30);
    if (body.mode !== 'surface') return false;
  }
  return false;
}

/** Are there so many seeds a hatchling can lift within two and a half metres? Stops counting when there are. */
function seedsReach(many: number, { at }: NestSite, { ground, plants }: Land): boolean {
  const lifts = mostFor({ kind: 'worker', growth: 0 }, DEFAULT_SETTINGS), make = new ThingMaker(shape, ground, (wx, wz) => plants.under(wx, wz)), span = CLASSES[CRUMBS].pitch * CLASSES[CRUMBS].places;
  let count = 0;
  // Here and there, not only on one side.
  for (let i = 0; i < 600 && count < many; i += 1) {
    const r = 40 + 200 * Math.sqrt(i / 600), sq = make.square(CRUMBS, Math.floor((at.wx + Math.cos(i * 2.4) * r) / span), Math.floor((at.wz + Math.sin(i * 2.4) * r) / span));
    for (let k = 0; k < sq.count; k += 1) if (sq.data[k * STRIDE + AT_LOOK] === LOOK.seed && (loadOf(sq, k, '')?.mg ?? Infinity) <= lifts) count += 1;
  }
  return count >= many;
}

describe('every nest', () => {
  it('is whole where it is dug, clear of trunks and stones, with something sweet, seeds and a blade to climb close by', () => {
    NESTS.forEach((site, i) => {
      const land = landOf(site), { plants, surface } = land, closely = i % 5 === 1;
      expect(land.nest.plan).toEqual(planOf(site, 1));
      if (site.name !== FIRST_HOME) {
        expectWhole(site, land, closely);
        expectNoTrunk(site);
      }
      const blade = expectLandmark(site, land.ground);
      // The rest takes longer: one nest of every region.
      if (!closely) return;
      expectClear(site, land);
      expect(Math.abs(surface.nearest(site.landmark!.at, site.landmark!.height, newHit()).distance), `${site.name}: her feet are on it`).toBeLessThan(0.05);
      const sweet = plants.growing(site.at, 400, FEEDING).flatMap((p) => offersOf([p], surface, island.habitatAt)).filter((o) => FOODS[o.food].kind === 'sugar').map((o) => o.food);
      // A small ant hardly gets onto a flower from its stem: what counts is what she can walk to.
      expect(sweet.filter((food) => food !== 'nectar').length, `${site.name}: sap and honeydew`).toBeGreaterThanOrEqual(2);
      expect(seedsReach(40, site, land), `${site.name}: seeds`).toBe(true);
      // One side may be awkward, with another blade in the way. She would go round it.
      for (const [kind, growth] of [['worker', 0], ['soldier', 1]] as const) expect([0, 2, 4].filter((side) => climbs(kind, growth, side, site, land, blade)).length, `${site.name}: a ${kind} climbs it`).toBeGreaterThanOrEqual(2);
    });
  }, 60_000);
});

describe('what is suggested to somebody new', () => {
  it('is a few easy, gentle regions with all their nests, Keālia first, on all sides of the island', () => {
    expect(RECOMMENDED[0]).toBe('kealia');
    expect(RECOMMENDED.length).toBeGreaterThanOrEqual(3);
    expect(RECOMMENDED.length).toBeLessThanOrEqual(5);
    expect(new Set(RECOMMENDED).size).toBe(RECOMMENDED.length);
    for (const id of RECOMMENDED) {
      expect(regionOf(id)?.difficulty, id).toBe(1);
      expect(nestsIn(id).length, id).toBeGreaterThanOrEqual(5);
      for (const n of nestsIn(id)) expect(steepAt(n.at, 200), n.name).toBeLessThan(6);
      for (const other of RECOMMENDED) if (other !== id) expect(apart(regionOf(id)!.at, regionOf(other)!.at), `${id} and ${other}`).toBeGreaterThan(1_000_000);
    }
  });
});

describe('the outline', () => {
  it('is the coast of the survey: land in it, sea out of it, simple, and never across itself', () => {
    const [main] = OUTLINE, grid = coarseGrid();
    expect(main.length).toBeGreaterThanOrEqual(120);
    expect(main.length).toBeLessThanOrEqual(260);
    for (const ring of OUTLINE) for (const [x, z] of ring) for (const v of [x, z]) expect(Number.isInteger(v / 100)).toBe(true);
    // Land and sea both within a hundred metres and a bit of every point of it: that is the shore.
    const isLand = (col: number, row: number): boolean => (grid.samples[row * grid.side + col] ?? -1) >= 0;
    for (const [x, z] of main) {
      const col = Math.round((x + ISLAND_HALF_SPAN) / COARSE_STEP), row = Math.round((z + ISLAND_HALF_SPAN) / COARSE_STEP);
      const round = [-2, -1, 0, 1, 2].flatMap((c) => [-2, -1, 0, 1, 2].map((r) => isLand(col + c, row + r)));
      expect(new Set(round).size, `${x}, ${z} is on the shore`).toBe(2);
    }
    let wrong = 0, land = 0;
    for (let row = 0; row < grid.side; row += 8) {
      for (let col = 0; col < grid.side; col += 8) {
        const at = world(col * COARSE_STEP - ISLAND_HALF_SPAN, row * COARSE_STEP - ISLAND_HALF_SPAN), is = grid.samples[row * grid.side + col] >= 0;
        if (is) land += 1;
        if (is !== OUTLINE.some((ring) => within(ring, at))) wrong += 1;
      }
    }
    expect(wrong / land).toBeLessThan(0.015);
    for (const { name, at } of [...NESTS, ...BEACONS]) expect(within(main, at), name).toBe(true);
    const turn = (a: readonly [number, number], b: readonly [number, number], c: readonly [number, number]): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (let i = 0; i < main.length; i += 1) {
      for (let k = i + 2; k < main.length; k += 1) {
        if (i === 0 && k === main.length - 1) continue;
        const a = main[i], b = main[i + 1], c = main[k], d = main[(k + 1) % main.length];
        expect(turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0, `${i} crosses ${k}`).toBe(false);
      }
    }
  });
});
