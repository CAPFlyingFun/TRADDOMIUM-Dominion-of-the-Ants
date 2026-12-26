/**
 * WHERE THE NESTS AND THE PLACES TO TRAVEL TO ARE: looked for once, on the finest survey there is, and written down.
 *
 *   npx vite-node scripts/nests.ts           adds what is missing. What is written down stays where it is
 *   npx vite-node scripts/nests.ts --anew    forgets all but the first home and looks again
 *
 * It writes `src/game/data/nests.json`, `beacons.json` and `outline.json`, says what it found, and comes to the same
 * result on every machine. `tests/game/places.test.ts` checks what is written, without any of this.
 *
 * In each region it looks outward from the middle for a place with room for a ring of five nests, best places first, and
 * takes the first where all five are good. A region that has none gets fewer: no rule is bent for the number's sake.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { world, type WorldPoint } from '../src/engine/world/coords';
import { COARSE_SAMPLES, COARSE_STEP, decodeCoarse, decodeHdTile, hdTileName, hdTilesNear, ISLAND_HALF_SPAN } from '../src/engine/world/dem';
import { repairGrid } from '../src/engine/world/demRepair';
import { HabitatMap, type Habitat } from '../src/engine/world/habitat';
import { hasHdSquare } from '../src/engine/world/hdSquares';
import { Heightfield } from '../src/engine/world/heightfield';
import { decodeVeg } from '../src/engine/world/landcover';
import { cellAt, cellKey, CELL_SPAN } from '../src/engine/world/objects/cells';
import { OBJECT_FAMILIES } from '../src/engine/world/objects/families';
import { plantPointOf, plantTransformOf } from '../src/engine/world/objects/plantTransform';
import { GRASS_BROAD } from '../src/engine/world/objects/populate';
import { WORLD_SEED } from '../src/engine/world/objects/seed';
import { SpawnSites, type Environment } from '../src/engine/world/spawn';
import { decodeHydro, indexHydro, lakeRings, lakesNear, runsNear } from '../src/engine/world/water/hydro';
import { islandChannels } from '../src/engine/world/water/islandChannels';
import { newBody, STILL } from '../src/game/ants/body';
import type { AntKindId } from '../src/game/ants/kinds';
import { stepAnt } from '../src/game/ants/motion';
import { mostFor } from '../src/game/carry/weight';
import { FOODS } from '../src/game/forage/foods';
import { FEEDING, meet, offersOf } from '../src/game/forage/offers';
import { loadOf } from '../src/game/ground/load';
import { plantShapes } from '../src/game/ground/plantShapes';
import { PlantSolids, type Growing } from '../src/game/ground/plantSolids';
import { GroundShape } from '../src/game/ground/shape';
import { CombinedSurface, type Solid } from '../src/game/ground/surface';
import { AT_LOOK, CLASSES, CRUMBS, LOOK, STRIDE, ThingMaker } from '../src/game/ground/things';
import { beaconName, nestName, sourceName } from '../src/game/life/names';
import { Nest } from '../src/game/nest/Nest';
import { birthPlace, DESIGNS, wakePlace } from '../src/game/nest/plan';
import { CLEARED } from '../src/game/nest/site';
import { DEFAULT_SETTINGS } from '../src/game/settings';
import { cross, normalize, tangent, v3, type Vec3 } from '../src/game/vec';
import { regionAt, REGIONS, type Region } from '../src/game/world/regions';

// ---- What makes a place good. Centimetres and degrees. ------------------------------

/** Nests to a region, how far from the middle of the ring they lie, and from one to the next round it. */
const MANY = 5, RING = 2600, APART = [2000, 3500] as const;
/** How steep a nest's ground may be, best first, and how high over the sea it has to be. */
const STEEP = [10, 15] as const, HIGH = [400, 200] as const;
/** Nor may it be as level as water: then it is a pond the survey has only the surface of, or a field that floods. Over how far, cm. */
const LEVEL = 0.2, LEVEL_OVER = 1000;
/** Nothing within ten metres is steeper than this: no cliff. */
const CLIFF = 30, CLIFF_FROM = 1000;
/** From the edge of a river, a pond, or a square of the survey that gathers water. */
const FROM_WATER = 800;
/** How far from a nest its food is looked for, and how much of it there has to be. */
const SUGAR_WITHIN = 400, SUGARS = 2, SEEDS_WITHIN = 250, SEEDS = 40;
/** The blade to climb: how far off, how tall, and what would be best. */
const LANDMARK = { from: 55, to: 220, least: 8, most: 30, far: 100, tall: 18 } as const;
/** Before a mouth nothing big stands for so far from the middle, so far to each side. */
const VIEW = 100, VIEW_WIDE = 9;
/** How far from a region's middle a ring is looked for, and how many places are tried in earnest. */
const REACH = 350_000, STEP = 6_000, TRIES = 60;
/** The middle of Keālia’s ring lies so close to the first home, so that its beacon is within 40 m of it. */
const NEAR_HOME = 3_600;
/** An old spot is moved no farther than this, and lies at least so far from another place to travel to. */
const MOVED = 15_000, BEACONS_APART = 15_000;
/** Points of the coast's outline, and how big an islet has to be to be on it, m². */
const COAST_POINTS = 240, ISLET = 20_000;
/** Round a beacon nothing stands within `BARE`, and no trunk, stone or bush within `OPEN`. */
const BARE = 10, OPEN = 30;

// ---- The island ---------------------------------------------------------------------

const bytes = (path: string): ArrayBuffer => {
  const b = readFileSync(path);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const coarse = repairGrid(decodeCoarse(bytes('public/kauai-1025.bin'))).grid, field = new Heightfield(coarse), channels = islandChannels(coarse);
const map = new HabitatMap({ landcover: decodeVeg(bytes('public/kauai-veg.bin')), coarse, isChannel: channels.isChannel });
const hydro = decodeHydro(bytes('public/kauai-hydro.bin')), rivers = indexHydro(hydro), shape = new GroundShape((at) => map.at(at));

/** Have the fine survey there round a point. */
function bring(wx: number, wz: number, reach: number): void {
  for (const id of hdTilesNear(world(wx, wz), reach)) if (hasHdSquare(id.col, id.row) && !field.hasTile(id)) field.addTile(id, repairGrid(decodeHdTile(bytes(`public/kauai-hd/${hdTileName(id)}.bin`))).grid);
}

const TAU = Math.PI * 2, DEGREES = 180 / Math.PI;
const round = (many: number, turn = 0): (readonly [number, number])[] => Array.from({ length: many }, (_, i) => [Math.cos((i / many) * TAU + turn), Math.sin((i / many) * TAU + turn)] as const);
const EIGHT = round(8);
const high = (wx: number, wz: number): number => field.heightAt(world(wx, wz));
/** Up the slope: how much it rises for every cm along x and along z, measured `r` to each side. */
const rise = (wx: number, wz: number, r: number): readonly [number, number] => [(high(wx + r, wz) - high(wx - r, wz)) / (2 * r), (high(wx, wz + r) - high(wx, wz - r)) / (2 * r)];
const steep = (wx: number, wz: number, r = 30): number => Math.atan(Math.hypot(...rise(wx, wz, r))) * DEGREES;
/** The steepest of the ground under a mound and of a few metres round it. */
const steepest = (wx: number, wz: number): number => Math.max(steep(wx, wz), ...[150, 300].flatMap((r) => EIGHT.map(([x, z]) => steep(wx + x * r, wz + z * r))));

/** From a point to a piece of a line. */
function toLine(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const ex = bx - ax, ez = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / Math.max(1e-9, ex * ex + ez * ez)));
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
}

/** Is any fresh water the survey knows of within `reach`? */
function wetWithin(wx: number, wz: number, reach: number): boolean {
  const at = world(wx, wz);
  if ([[0, 0] as const, ...EIGHT].some(([x, z]) => channels.isChannel(world(wx + x * reach, wz + z * reach)))) return true;
  for (const r of runsNear(rivers, at, reach + 2000)) {
    const { firstPoint: a, pointCount: n } = hydro.runs[r];
    for (let i = a + 1; i < a + n; i += 1) if (toLine(wx, wz, hydro.x[i - 1], hydro.z[i - 1], hydro.x[i], hydro.z[i]) < reach + hydro.width[i] / 2) return true;
  }
  return lakesNear(rivers, at, reach).some((l) => {
    const [shore] = lakeRings(hydro, hydro.lakes[l]);
    let inside = false, near = false;
    shore.forEach((p, i) => {
      const q = shore[(i + 1) % shore.length];
      near ||= toLine(wx, wz, p.wx, p.wz, q.wx, q.wz) < reach;
      if (p.wz > wz !== q.wz > wz && wx < p.wx + ((q.wx - p.wx) * (wz - p.wz)) / (q.wz - p.wz)) inside = !inside;
    });
    return inside || near;
  });
}

/** Can an ant live here? Not in the wet, not on bare rock, not where the sea comes. */
const livable = ({ kind, bare, wet, lake }: Habitat): boolean => kind !== 'sea' && kind !== 'wetland' && kind !== 'rocky' && kind !== 'beach' && bare < 0.45 && wet < 0.4 && lake < 0.05;

/** What the survey says of a place: how steep, or null when nobody could live there. */
function groundOf(wx: number, wz: number, most: number, least: number): number | null {
  if (high(wx, wz) < least || steep(wx, wz) > most || steep(wx, wz, LEVEL_OVER) < LEVEL || !livable(map.at(world(wx, wz)))) return null;
  const much = steepest(wx, wz);
  if (much > most || EIGHT.some(([x, z]) => steep(wx + x * CLIFF_FROM, wz + z * CLIFF_FROM, 100) > CLIFF || steep(wx + x * CLIFF_FROM * 0.6, wz + z * CLIFF_FROM * 0.6, 100) > CLIFF)) return null;
  return wetWithin(wx, wz, FROM_WATER) ? null : much;
}

/** How far from the sort of land the region is known for this is: 0 just that, 1 nothing like it. */
function strange(environment: Environment, wx: number, wz: number): number {
  const { coastDistance, forest, grass } = map.at(world(wx, wz)), up = high(wx, wz) / 100, sea = coastDistance / 100, share = (much: number): number => Math.min(1, Math.max(0, much));
  switch (environment) {
    case 'coast': return share(Math.max((30 - sea) / 30, (sea - 350) / 1000, (up - 14) / 30));
    case 'grass': return share(Math.max(1 - 2 * grass, (up - 190) / 200));
    case 'jungle': return share(1 - forest / 0.6);
    case 'foothill': return share(Math.max(1 - up / 420, (up - 1200) / 200));
    case 'mountain': return share(Math.max(1 - up / 900, (up - 1400) / 200));
  }
}

// ---- What is written down -----------------------------------------------------------

interface Landmark { readonly name: string; readonly what: string; readonly wx: number; readonly wz: number; readonly height: number; readonly tall: number }
interface WrittenNest { readonly name: string; readonly region: string; readonly wx: number; readonly wz: number; readonly seed: number; readonly faces: number; readonly design: number | null; landmark: Landmark | null }
interface WrittenBeacon { readonly name: string; readonly region: string; readonly wx: number; readonly wz: number }
type Spot = { readonly wx: number; readonly wz: number };

const DATA = 'src/game/data', anew = process.argv.includes('--anew');
const read = <T>(file: string): T => JSON.parse(readFileSync(`${DATA}/${file}`, 'utf8')) as T;
const nests = read<{ nests: WrittenNest[] }>('nests.json').nests.filter((n) => !anew || n.name === 'n:0');
const beacons = anew ? [] : read<{ beacons: WrittenBeacon[] }>('beacons.json').beacons;
const apart = (a: Spot, b: Spot): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
const to = (value: number, step: number): number => Number((Math.round(value / step) * step).toFixed(2));

// ---- What stands and lies there -------------------------------------------------------

/** A stretch of land with these nests on it: its ground, mounds and all, and what grows there. */
class Land {
  readonly plants: PlantSolids;
  readonly surface: CombinedSurface;

  constructor(readonly homes: readonly Spot[], readonly mounds: readonly Nest[]) {
    const cleared = (wx: number, wz: number): boolean => homes.some((h) => (wx - h.wx) ** 2 + (wz - h.wz) ** 2 < CLEARED * CLEARED);
    this.plants = new PlantSolids({ seed: WORLD_SEED, habitatAt: (at) => map.at(at), baseHeight: (at) => field.heightAt(at), groundAt: this.ground, cleared, shapes: plantShapes() });
    this.surface = new CombinedSurface({ heightAt: (at) => this.ground(at.wx, at.wz) }, { solidsNear: (at, height, reach) => this.solids(at, height, reach) });
  }

  readonly ground = (wx: number, wz: number): number => high(wx, wz) + shape.rise(wx, wz) + this.mounds.reduce((sum, m) => sum + m.mound(wx, wz), 0);

  solids({ wx, wz }: WorldPoint, height: number, reach: number, over = reach): Solid[] {
    const out: Solid[] = [];
    this.plants.gather(wx - reach, height - reach, wz - reach, wx + reach, height + over, wz + reach, out);
    return out;
  }
}

/** How near a plate of something comes to a point, seen from above. */
function besides(s: Solid, wx: number, wz: number): number {
  if (s.shape !== 'slab' || s.corners === undefined) return s.shape === 'capsule' ? toLine(wx, wz, s.ax, s.az, s.bx, s.bz) : 0;
  const axis = cross(v3(), s.side, s.up), c = s.corners, at = [0, 2, 4].map((i) => [s.x + s.side.x * c[i] + axis.x * c[i + 1], s.z + s.side.z * c[i] + axis.z * c[i + 1]] as const);
  const turns = at.map(([x, z], i) => (at[(i + 1) % 3][0] - x) * (wz - z) - (at[(i + 1) % 3][1] - z) * (wx - x));
  // Right over it or under it.
  if (turns.every((t) => t >= 0) || turns.every((t) => t <= 0)) return 0;
  return Math.min(...at.map(([x, z], i) => toLine(wx, wz, x, z, ...at[(i + 1) % 3])));
}

/** Trunks, stones and twigs: what an ant can't push aside. */
const isHard = (s: Solid): boolean => s.kind === 'wood' || s.kind === 'rock';

/** Does nothing hard reach into the cleared circle, and nothing big stand before a mouth? */
function isClear(land: Land, nest: Nest): boolean {
  const { at } = nest, ground = high(at.wx, at.wz);
  // Not even one that would be gone once the ants have cleared the place.
  if (WILD.growing(at, 200, new Set(['tree', 'rock'])).some((p) => apart(p.source.at, at) < CLEARED + p.source.size * (p.source.family === 'tree' ? 0.06 : 0.6))) return false;
  if (land.solids(at, ground, CLEARED, 80).some((s) => isHard(s) && besides(s, at.wx, at.wz) < CLEARED)) return false;
  return nest.plan.mouths.every(({ at: mouth }) => {
    const far = Math.hypot(mouth.x, mouth.z), x = mouth.x / far, z = mouth.z / far, inWay = (wx: number, wz: number, wide: number): boolean => {
      const dx = wx - at.wx, dz = wz - at.wz, along = dx * x + dz * z;
      return along > 0 && along < VIEW && Math.abs(dx * z - dz * x) < wide;
    };
    if (land.plants.growing(at, VIEW + 40, new Set(['shrub', 'coastal', 'reed', 'fern'])).some((p) => inWay(p.source.at.wx, p.source.at.wz, VIEW_WIDE * 2))) return false;
    for (let along = CLEARED; along < VIEW; along += VIEW_WIDE) {
      const spot = world(at.wx + x * along, at.wz + z * along), floor = land.ground(spot.wx, spot.wz);
      if (land.solids(spot, floor, VIEW_WIDE, 40).some((s) => isHard(s) && besides(s, spot.wx, spot.wz) < VIEW_WIDE && s.shape === 'slab' && s.y > floor + 1.5)) return false;
    }
    return true;
  });
}

/** Is a nest dug here whole? Soil between its rooms and over them on this slope, its mouths open, and floors to be born and to wake on. */
function isSound(ground: (wx: number, wz: number) => number, nest: Nest): boolean {
  const { plan, at } = nest, { rooms, mouths } = plan;
  for (const [i, a] of rooms.entries()) {
    const out = Math.hypot(a.at.x, a.at.z) + a.wide;
    if (a.at.y + a.high > -0.1 * out - 1 || out > CLEARED - 5) return false;
    for (const b of rooms.slice(i + 1)) if (Math.max(Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) - a.wide - b.wide, Math.abs(a.at.y - b.at.y) - a.high - b.high) < 1.5) return false;
  }
  for (const m of mouths) {
    const wx = at.wx + m.at.x, wz = at.wz + m.at.z, top = ground(wx, wz);
    if (nest.outside(wx, top - 0.7, wz) > -0.5 || (nest.floorUnder(wx, top + 3, wz, top) ?? Infinity) > top - 1) return false;
  }
  for (let x = -CLEARED; x <= CLEARED; x += 1) {
    for (let z = -CLEARED; z <= CLEARED; z += 1) {
      if (mouths.every((m) => Math.hypot(m.at.x - x, m.at.z - z) > 7) && nest.outside(at.wx + x, ground(at.wx + x, at.wz + z), at.wz + z) < 1.3) return false;
    }
  }
  return [birthPlace, wakePlace].every((place) => Array.from({ length: 16 }, (_, i) => place(plan, i)).every(({ x, z, floor }) => {
    const under = nest.floorUnder(at.wx + x, nest.base + floor + 1, at.wz + z, ground(at.wx + x, at.wz + z));
    return under !== null && Math.abs(under - nest.base - floor) < 0.7;
  }));
}

/** The sources of something sweet close by, by what they are. One plant at a time, as she finds them. */
const sweets = (land: Land, at: WorldPoint): string[] => land.plants.growing(at, SUGAR_WITHIN, FEEDING).flatMap((p) => offersOf([p], land.surface, (q) => map.at(q))).filter((o) => FOODS[o.food].kind === 'sugar').map((o) => o.food);

/** How many plants stand there that have something sweet where an ant gets on foot: sap low on a trunk, honeydew on a bush or a leaf. A flower's head is hard to get onto from its stem. */
const onFoot = (wx: number, wz: number): number => WILD.growing(world(wx, wz), SUGAR_WITHIN - 10, new Set(['tree', 'shrub', 'broadleaf'])).filter((p) => apart(p.source.at, { wx, wz }) > CLEARED).length;

/** What the weakest of the newly hatched can lift, mg. */
const LIFTS = Math.min(...(['worker', 'soldier', 'flyer'] as const).map((kind) => mostFor({ kind, growth: 0 }, DEFAULT_SETTINGS)));

/** How many seeds a hatchling can carry home lie close by, off the mound. */
function seedsNear(land: Land, { wx, wz }: WorldPoint): number {
  const make = new ThingMaker(shape, land.ground, (x, z) => land.plants.under(x, z)), span = CLASSES[CRUMBS].pitch * CLASSES[CRUMBS].places, r = SEEDS_WITHIN;
  let count = 0;
  for (let iz = Math.floor((wz - r) / span); iz <= Math.floor((wz + r) / span); iz += 1) {
    for (let ix = Math.floor((wx - r) / span); ix <= Math.floor((wx + r) / span); ix += 1) {
      const sq = make.square(CRUMBS, ix, iz);
      for (let i = 0; i < sq.count; i += 1) {
        if (sq.data[i * STRIDE + AT_LOOK] !== LOOK.seed) continue;
        const load = loadOf(sq, i, ''), far = load === null ? Infinity : Math.hypot(load.home.wx - wx, load.home.wz - wz);
        if (load !== null && load.mg <= LIFTS && far < r && far > 34) count += 1;
      }
    }
  }
  return count;
}

// ---- Something to climb ----------------------------------------------------------------

/**
 * It is a broad blade of grass: thick enough for the biggest of them, and there are some nearly everywhere. A plain one is
 * too thin. A flower's head and the leaves of a leafy plant look better, but few ants find the way onto those from below.
 * Its middle at so many shares of its height, in its shape's own units: it leans a little (`bladeGeometry.ts`).
 */
const BLADE: readonly Vec3[] = [0.1, 0.35, 0.6, 0.85, 1].map((y) => v3(-0.0085 * y, y, -0.0155 * y));
/** From so many sides a hatchling has to get up it, and the big ones from the nest's and the far side. Each sets out so far from its foot, cm. */
const SIDES = 8, OFF = 8;

const DOWN = v3(0, -1, 0);

/** Does this ant get to the top on her own feet? The camera is always behind her, and she goes from point to point up the middle. */
function climbs(kind: AntKindId, growth: number, land: Land, from: WorldPoint, way: readonly Vec3[]): boolean {
  const body = newBody(kind, from, land.ground(from.wx, from.wz)), ahead = v3(), right = v3(), last = way.length - 1;
  body.growth = growth;
  for (let i = 0, next = 0; i < 30 * 30; i += 1) {
    const { at, height, up } = body, gap = (k: number): number => Math.hypot(way[k].x - at.wx, way[k].y - height, way[k].z - at.wz);
    while (next < last && gap(next) < 1.2) next += 1;
    if (next === last && gap(last) < 0.3) return true;
    normalize(tangent(ahead, v3(way[next].x - at.wx, way[next].y - height, way[next].z - at.wz), up), body.forward);
    normalize(cross(right, ahead, up));
    stepAnt(body, { ...STILL, moveX: 0, moveY: 1, look: ahead, right, pace: 3 }, land.surface, DEFAULT_SETTINGS, 1 / 30);
    if (body.mode !== 'surface') return false;
  }
  return false;
}

/** The best blade to climb near a nest, or null. */
function landmarkFor(land: Land, at: WorldPoint): Landmark | null {
  const found: { readonly plant: Growing; readonly way: Vec3[]; readonly worse: number }[] = [];
  for (const plant of land.plants.growing(at, LANDMARK.to, new Set(['grass']))) {
    const { source: { at: root, variant }, foot, normals } = plant;
    if (variant !== GRASS_BROAD) continue;
    const t = plantTransformOf(plant.source, normals), way = BLADE.map((b) => {
      const p = plantPointOf(t, b);
      return v3(root.wx + p.x, foot + p.y, root.wz + p.z);
    });
    const tip = way[4], tall = tip.y - land.ground(root.wx, root.wz), far = [Math.hypot(tip.x - at.wx, tip.z - at.wz), apart(root, at)];
    if (tall < LANDMARK.least + 0.5 || tall > LANDMARK.most - 0.5 || Math.min(...far) < LANDMARK.from || Math.max(...far) > LANDMARK.to) continue;
    found.push({ plant, way, worse: Math.abs(tall - LANDMARK.tall) / 10 + Math.abs(far[0] - LANDMARK.far) / 100 });
  }
  found.sort((a, b) => a.worse - b.worse || a.plant.site - b.plant.site);
  for (const { plant: { source: { at: root }, cell, site }, way } of found.slice(0, 16)) {
    // Where her feet are when she is up there: straight down onto the tip, at a place that can be written down.
    const tip = way[4], wx = to(tip.x, 0.01), wz = to(tip.z, 0.01), top = meet(land.surface, v3(wx, tip.y + 1.5, wz), DOWN, 2.2, v3());
    if (top === null || Math.abs(top.y - tip.y) > 0.25) continue;
    way[4] = v3(wx, top.y, wz);
    const sides = round(SIDES, Math.atan2(at.wz - root.wz, at.wx - root.wx)).map(([x, z]) => world(root.wx + x * OFF, root.wz + z * OFF)), across = [sides[0], sides[SIDES / 2]];
    if (!sides.every((from) => climbs('worker', 0, land, from, way)) || !(['soldier', 'flyer'] as const).every((kind) => across.every((from) => climbs(kind, 1, land, from, way)))) continue;
    return { name: sourceName('grass', cell.cx, cell.cz, site), what: 'grass blade', wx, wz, height: to(top.y, 0.01), tall: to(top.y - land.ground(root.wx, root.wz), 0.1) };
  }
  return null;
}

// ---- Nests ---------------------------------------------------------------------------------

/** What grows while there are no nests but the first. */
const WILD = new Land(nests.filter((n) => n.name === 'n:0'), []).plants;

/** The squares plants are thrown in that a nest clears something of. Two nests never share one: clearing it for one would change it for the other. */
const cellsOf = ({ wx, wz }: Spot): string[] => [...new Set([-CLEARED, CLEARED].flatMap((x) => [-CLEARED, CLEARED].map((z) => cellKey(cellAt(world(wx + x, wz + z))))))];

/** Why places were turned down, for whoever reads along. */
const why = new Map<string, number>();
const no = (reason: string): null => {
  why.set(reason, (why.get(reason) ?? 0) + 1);
  return null;
};

/** The nest of this number at this place, or null when it wouldn't be a good one. */
function nestAt(region: Region, number: number, wx: number, wz: number, most: number, least: number, others: readonly WrittenNest[], walked: number): WrittenNest | null {
  if (regionAt(world(wx, wz)).id !== region.id || groundOf(wx, wz, most, least) === null) return no('ground');
  const taken = new Set([...nests, ...others].filter((n) => apart(n, { wx, wz }) < CELL_SPAN * 3).flatMap(cellsOf));
  if (cellsOf({ wx, wz }).some((c) => taken.has(c))) return no('shared square');
  WILD.forget(wx, wz);
  if (onFoot(wx, wz) < walked) return no('no sugar on foot');
  const [x, z] = rise(wx, wz, 200), faces = to(Math.atan2(-z, -x), 0.01), at = world(wx, wz), base = high(wx, wz), all = [...nests, ...others];
  // The design there are the fewest of, here and then anywhere, so that all three are about as common. On a slope not every one is whole.
  const here = all.filter((n) => n.region === region.id), used = (list: readonly WrittenNest[], design: number): number => list.filter((n) => n.design === design).length;
  const designs = DESIGNS.map((_, i) => i + 1).sort((a, b) => used(here, a) - used(here, b) || used(all, a) - used(all, b));
  // Its own seed, and if that gives a bad nest a thousand more, which is nobody else's either.
  for (const design of designs) {
    for (let seed = number; seed < 3000; seed += 1000) {
      const nest = Object.assign(new Nest(at, design, seed, faces), { base });
      if (!isSound((px, pz) => high(px, pz) + shape.rise(px, pz) + nest.mound(px, pz), nest)) continue;
      const land = new Land(all.filter((n) => apart(n, { wx, wz }) < CELL_SPAN * 3).concat([{ wx, wz } as WrittenNest]), [nest]);
      if (!isClear(land, nest)) return no('something in the way');
      const sweet = sweets(land, at);
      if (sweet.length < SUGARS || sweet.filter((food) => food !== 'nectar').length < walked) return no('no sugar');
      const landmark = landmarkFor(land, at);
      if (landmark === null) return no('nothing to climb');
      if (seedsNear(land, at) < SEEDS) return no('no seeds');
      return { name: nestName(number), region: region.id, wx, wz, seed, faces, design, landmark };
    }
  }
  return no('not whole on this slope');
}

/** Round where a nest of the ring should be, nearest first: how much farther out, cm, and farther round, degrees. */
const ROUND_ABOUT = [0, -250, 250, -500, 500, -750].flatMap((out) => [0, -4, 4, -8, 8, -12, 12].map((turn) => [out, turn] as const)).sort((a, b) => Math.hypot(a[0], a[1] * 45) - Math.hypot(b[0], b[1] * 45));

/** The nests a ring round this place would have, besides those that are there. */
function ringAt(region: Region, k: number, centre: Spot, { turn, most, least }: Place, walked: number): WrittenNest[] {
  const mine = Array.from({ length: MANY }, (_, i) => nests.find((n) => n.name === nestName((k + 1) * 10 + i + 1)) ?? null), found: WrittenNest[] = [];
  for (let i = 0; i < MANY; i += 1) {
    if (mine[i] !== null) continue;
    for (const [out, more] of ROUND_ABOUT) {
      const a = (i / MANY) * TAU + turn + more / DEGREES, wx = Math.round(centre.wx + Math.cos(a) * (RING + out)), wz = Math.round(centre.wz + Math.sin(a) * (RING + out));
      const beside = [mine[(i + 1) % MANY], mine[(i + MANY - 1) % MANY]];
      if (beside.some((n) => n !== null && apart(n, { wx, wz }) > APART[1]) || [...mine, ...nests].some((n) => n !== null && apart(n, { wx, wz }) < APART[0])) continue;
      const nest = nestAt(region, (k + 1) * 10 + i + 1, wx, wz, most, least, mine.filter((n) => n !== null), walked);
      if (nest === null) continue;
      mine[i] = nest;
      found.push(nest);
      break;
    }
    // Where it was only to be if all five have it, one without is enough to know.
    if (mine[i] === null && walked > 0) return [];
  }
  return found;
}

interface Place extends Spot { readonly turn: number; readonly most: number; readonly least: number; readonly rank: number }

/** Where a ring could be, best first: the region's own sort of land, gentle, well over the sea, and near its middle. */
function placesFor(region: Region): Place[] {
  const { at, environment, id } = region, home = id === 'kealia' ? nests.find((n) => n.name === 'n:0') as Spot : null, step = home === null ? STEP : 400, reach = home === null ? REACH : NEAR_HOME, middle = home ?? at, out: Place[] = [];
  bring(middle.wx, middle.wz, reach + 10_000);
  for (let ring = 0; ring * step <= reach; ring += 1) {
    for (const [x, z] of ring === 0 ? [[0, 0] as const] : round(ring * 8)) {
      const wx = Math.round(middle.wx + x * ring * step), wz = Math.round(middle.wz + z * ring * step);
      if (regionAt(world(wx, wz)).id !== id || high(wx, wz) < HIGH[1] || steep(wx, wz, 200) > STEEP[1] || !livable(map.at(world(wx, wz)))) continue;
      let best: Place | null = null;
      for (let t = 0; t < 6; t += 1) {
        const turn = (t / 6 / MANY) * TAU, five = round(MANY, turn).map(([a, b]) => ({ wx: wx + a * RING, wz: wz + b * RING }));
        if (home !== null && five.some((p) => apart(p, home) < APART[0])) continue;
        const much = five.map((p) => groundOf(p.wx, p.wz, STEEP[1], HIGH[1]));
        if (much.some((m) => m === null)) continue;
        const most = Math.max(...much as number[]), lowest = Math.min(...five.map((p) => high(p.wx, p.wz))), odd = home !== null ? 0 : Math.max(...five.map((p) => strange(environment, p.wx, p.wz)));
        // All of it in kilometres she would rather go for it.
        const rank = odd * 5 + (most > STEEP[0] ? 3 : 0) + Math.max(0, (HIGH[0] - lowest) / 100) + (ring * step) / 100_000 + most / 8;
        if (best === null || rank < best.rank) best = { wx, wz, turn, most: most > STEEP[0] ? STEEP[1] : STEEP[0], least: lowest < HIGH[0] ? HIGH[1] : HIGH[0], rank };
      }
      if (best !== null) out.push(best);
    }
  }
  return out.sort((a, b) => a.rank - b.rank);
}

// ---- Places to travel to ------------------------------------------------------------------

const EVERYTHING = new Set<string>(OBJECT_FAMILIES);

/** The nearest open spot to a place, within `reach`, or null. */
function openSpot(near: Spot, reach: number): Spot | null {
  const land = new Land(nests, []);
  for (let ring = 0; ring * 20 <= reach; ring += 1) {
    for (const [x, z] of ring === 0 ? [[0, 0] as const] : round(ring * 6)) {
      const wx = Math.round(near.wx + x * ring * 20), wz = Math.round(near.wz + z * ring * 20), at = world(wx, wz), ground = land.ground(wx, wz);
      if (nests.some((n) => apart(n, at) < CLEARED + OPEN) || groundOf(wx, wz, STEEP[1], HIGH[1]) === null) continue;
      if (land.plants.growing(at, OPEN, EVERYTHING).some((p) => apart(p.source.at, at) < (p.source.family === 'shrub' || p.source.family === 'tree' ? OPEN : BARE))) continue;
      if (land.solids(at, ground, OPEN, 60).every((s) => besides(s, wx, wz) >= (isHard(s) && s.kind !== 'rock' ? OPEN : BARE))) return { wx, wz };
    }
  }
  return null;
}

/** Good dry ground near an old spot, the gentle kind if there is any. */
function movedTo(old: Spot, id: string): Spot | null {
  for (const most of STEEP) {
    for (let ring = 0; ring * 500 <= MOVED; ring += 1) {
      for (const [x, z] of ring === 0 ? [[0, 0] as const] : round(ring * 8)) {
        const p = { wx: old.wx + x * ring * 500, wz: old.wz + z * ring * 500 };
        if (regionAt(world(p.wx, p.wz)).id !== id || beacons.some((b) => apart(b, p) < BEACONS_APART) || groundOf(p.wx, p.wz, most, HIGH[1]) === null) continue;
        const spot = openSpot(p, 300);
        if (spot !== null) return spot;
      }
    }
  }
  return null;
}

// ---- The coast -----------------------------------------------------------------------------

/** The line between land and sea in the whole-island survey, as closed rings of points in metres, simple enough for a small map. */
function coastline(): [number, number][][] {
  const n = COARSE_SAMPLES, isLand = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < n && r < n && coarse.samples[r * n + c] >= 0;
  const value = (c: number, r: number): number => (c >= 0 && r >= 0 && c < n && r < n ? coarse.samples[r * n + c] : -1);
  // Every side of a square of four samples that the coast crosses is a point, by its own number; each square joins two of them.
  const next = new Map<number, number>(), place = new Map<number, [number, number]>();
  const side = (c: number, r: number, down: boolean): number => {
    const key = ((r + 1) * (n + 2) + c + 1) * 2 + (down ? 1 : 0);
    if (!place.has(key)) {
      const a = value(c, r), b = down ? value(c, r + 1) : value(c + 1, r), t = Math.min(0.98, Math.max(0.02, a / (a - b)));
      place.set(key, [((c + (down ? 0 : t)) * COARSE_STEP - ISLAND_HALF_SPAN) / 100, ((r + (down ? t : 0)) * COARSE_STEP - ISLAND_HALF_SPAN) / 100]);
    }
    return key;
  };
  for (let r = -1; r < n; r += 1) {
    for (let c = -1; c < n; c += 1) {
      const nw = isLand(c, r), ne = isLand(c + 1, r), se = isLand(c + 1, r + 1), sw = isLand(c, r + 1);
      const north = (): number => side(c, r, false), south = (): number => side(c, r + 1, false), west = (): number => side(c, r, true), east = (): number => side(c + 1, r, true);
      // Land on the left all the way round.
      if (nw !== ne || ne !== se || se !== sw) {
        const crossings: [boolean, boolean, () => number][] = [[nw, ne, north], [ne, se, east], [se, sw, south], [sw, nw, west]];
        const goesOut = crossings.filter(([a, b]) => a && !b).map(([, , f]) => f()), comesIn = crossings.filter(([a, b]) => !a && b).map(([, , f]) => f());
        goesOut.forEach((key, i) => next.set(key, comesIn[(i + (nw && se ? 0 : comesIn.length - 1)) % comesIn.length]));
      }
    }
  }
  const rings: [number, number][][] = [];
  while (next.size > 0) {
    const [first] = next.keys(), ring: [number, number][] = [];
    for (let k: number | undefined = first; k !== undefined; ) {
      ring.push(place.get(k) as [number, number]);
      const following: number | undefined = next.get(k);
      next.delete(k);
      k = following !== undefined && next.has(following) ? following : undefined;
    }
    rings.push(ring);
  }
  return rings;
}

/** How much lies in a ring, m². Less than nothing for a hole in the land. */
const areaOf = (ring: readonly (readonly [number, number])[]): number => ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0) / 2;

/** Leave out what changes the shape least, over and over, until so few points are left. */
function simpler(ring: readonly [number, number][], many: number): [number, number][] {
  const out = ring.slice();
  const worth = (i: number): number => Math.abs(areaOf([out[(i + out.length - 1) % out.length], out[i], out[(i + 1) % out.length]]));
  while (out.length > many) {
    let least = 0, much = Infinity;
    for (let i = 0; i < out.length; i += 1) {
      const w = worth(i);
      if (w < much) [least, much] = [i, w];
    }
    out.splice(least, 1);
  }
  return out;
}

// ---- Do it -----------------------------------------------------------------------------------

/** One entry to a line, so that a change shows as the line it is. */
const write = (file: string, list: string, entries: readonly unknown[]): void => writeFileSync(`${DATA}/${file}`, `{\n  "revision": 1,\n  "${list}": [\n${entries.map((e) => `    ${JSON.stringify(e)}`).join(',\n')}\n  ]\n}\n`);
const byName = <T extends { readonly name: string }>(list: readonly T[], order: (name: string) => number): T[] => [...list].sort((a, b) => order(a.name) - order(b.name));
const orderOf = (name: string): number => {
  const [, region, i] = /^b:(.+)\.(\d)$/.exec(name) ?? [];
  return region === undefined ? Number(name.slice(2)) : REGIONS.findIndex((r) => r.id === region) * 10 + Number(i);
};
function save(): void {
  write('nests.json', 'nests', byName(nests, orderOf));
  write('beacons.json', 'beacons', byName(beacons, orderOf));
}

const began = performance.now(), minutes = (): string => `${((performance.now() - began) / 60_000).toFixed(1)} min`;
const first = nests.find((n) => n.name === 'n:0') as WrittenNest;
bring(first.wx, first.wz, 10_000);
first.landmark ??= landmarkFor(new Land([first], []), world(first.wx, first.wz));

for (const [k, region] of REGIONS.entries()) {
  const mine = (): WrittenNest[] => nests.filter((n) => n.region === region.id && n !== first), main = beacons.find((b) => b.name === beaconName(region.id, 0));
  why.clear();
  if (mine().length < MANY || main === undefined) {
    // Where there is a beacon already the ring goes round it.
    const all = placesFor(region), places = main === undefined ? all : all.filter((p) => apart(p, main) < STEP);
    let best: { readonly found: readonly WrittenNest[]; readonly middle: Spot } | null = null, tried = 0;
    // First only where all of them have two sources of something sweet that she can walk to, then wherever flowers have it.
    for (const [walked, tries] of [[SUGARS, places.length < TRIES ? places.length : TRIES / 2], [0, TRIES]] as const) {
      for (const place of places.slice(0, tries)) {
        if (best !== null && mine().length + best.found.length >= MANY) break;
        const middle = main ?? openSpot(place, 400);
        if (middle === null) continue;
        tried += 1;
        const found = ringAt(region, k, main ?? place, place, walked);
        if (found.length > (best?.found.length ?? 0)) best = { found, middle };
      }
    }
    nests.push(...best?.found ?? []);
    if (main === undefined && best !== null) beacons.push({ name: beaconName(region.id, 0), region: region.id, ...best.middle });
    save();
    console.log(`${region.id}: ${mine().length} nests, ${tried} of ${all.length} places tried, ${minutes()}. Turned down: ${[...why].map(([reason, n]) => `${n} ${reason}`).join(', ')}`);
  }
}

// The old spots after all the main ones, so that none lies on top of another region's.
for (const { id, candidates } of new SpawnSites(new Heightfield(coarse)).regions()) {
  for (const [i, { at }] of candidates.entries()) {
    const name = [1, 2, 3].map((n) => beaconName(id, n)).find((n) => beacons.every((b) => b.name !== n));
    if (name === undefined) break;
    if (beacons.some((b) => apart(b, at) <= MOVED)) continue;
    bring(at.wx, at.wz, MOVED + 5_000);
    const spot = movedTo(at, id);
    if (spot === null) console.log(`${id}: nothing good within ${MOVED / 100} m of old spot ${i + 1}, or another beacon is there`);
    else beacons.push({ name, region: id, ...spot });
  }
}
save();

const [island, ...islets] = coastline().sort((a, b) => areaOf(b) - areaOf(a));
write('outline.json', 'rings', [simpler(island, COAST_POINTS), ...islets.filter((r) => areaOf(r) > ISLET).map((r) => simpler(r, 8))].map((ring) => ring.map(([x, z]) => [Math.round(x), Math.round(z)])));

// What there is, for whoever reads along.
console.log(['region', 'nests', 'up, m', 'steepest', 'habitat', 'sweet on foot', 'flowers', 'seeds', 'beacons'].join(' | '));
for (const { id } of REGIONS) {
  const mine = nests.filter((n) => n.region === id), range = (values: readonly number[]): string => `${Math.min(...values)}..${Math.max(...values)}`;
  for (const n of mine) bring(n.wx, n.wz, 5_000);
  const lands = mine.map((n) => new Land(nests, [Object.assign(new Nest(world(n.wx, n.wz), n.design ?? 1, n.seed, n.faces), { base: high(n.wx, n.wz) })])), sweet = mine.map((n, i) => sweets(lands[i], world(n.wx, n.wz)));
  console.log([id, mine.length, range(mine.map((n) => to(high(n.wx, n.wz) / 100, 0.1))), `${Math.max(...mine.map((n) => steepest(n.wx, n.wz))).toFixed(1)}°`, [...new Set(mine.map((n) => map.at(world(n.wx, n.wz)).kind))].join(' '),
    range(sweet.map((s) => s.filter((f) => f !== 'nectar').length)), range(sweet.map((s) => s.filter((f) => f === 'nectar').length)), range(mine.map((n, i) => seedsNear(lands[i], world(n.wx, n.wz)))), beacons.filter((b) => b.region === id).length].join(' | '));
}
console.log(minutes());
