/**
 * WHERE THERE IS SOMETHING TO EAT FOR A FLY OR A WORM, and how one sits there: on the head of a flower, on the bark where sap comes out, on a leaf with honeydew at its tip, on a dead leaf, on the back of an animal that lies there dead, and on
 * a piece of one that somebody has put down. What each of them likes is in `data/habits.json` (`eats`), and who goes where is `insects/Meals.ts`.
 *
 * WHAT GROWS THERE offers what the engine's ecology says (`derivePlantSites`), and where an ant finds it as well (`forage/offers.ts`), so whoever sits there sits on something that can be seen. It is worked out ahead of need, one sort of food in one
 * square of 16 m at a call (`nears`), and never because somebody asks: a square that hasn't had its turn offers nothing yet.
 * WHAT LIES THERE DEAD comes and goes and gets less, so that is looked at whenever somebody asks.
 *
 * NOTHING IS TAKEN from any of it. There is enough for all of them, and what she finds there is hers.
 *
 * Pure.
 */
import { headingOn } from '../../engine/creatures/surface';
import { distance, world, type WorldPoint } from '../../engine/world/coords';
import { derivePlantSites } from '../../engine/world/ecology/derive';
import { plantSurfaceAt } from '../../engine/world/ecology/plantSurface';
import type { PlantSource, ResourceKind, ResourceSite } from '../../engine/world/ecology/resources';
import type { Habitat } from '../../engine/world/habitat';
import type { Normal } from '../../engine/world/heightfield';
import { cellCentre, cellsWithin, type ObjectCellId } from '../../engine/world/objects/cells';
import { plantPointOf, plantTransformOf } from '../../engine/world/objects/plantTransform';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { stableHash } from '../../engine/world/random';
import { FOODS } from '../forage/foods';
import { honeyLeaf, meet, offerOn } from '../forage/offers';
import type { Growing } from '../ground/plantSolids';
import { newHit, type SurfaceWorld } from '../ground/surface';
import type { DeadLeaf } from '../ground/thingStore';
import type { Bite } from '../harvest/contract';
import { cross, normalize, tangent, v3, type Vec3 } from '../vec';
import type { FoodWord } from './habits';

/** How one sits at a place: how high that is, cm, the way out of what is under it, and which way its body lies, radians: that way or the other way round. Null: however it came. */
export interface On {
  readonly height: number;
  readonly up: Vec3;
  readonly along: number | null;
}

/** A place where one of them can eat. */
export interface Place {
  /** `nectar:flower:12,-7:31`, `carrion:i:earthworm:12.-7.3:0.42` */
  readonly id: string;
  readonly what: FoodWord;
  /** Whose it is: the plant's name among the engine's, or that of whatever lies there dead. */
  readonly of: string;
  /** The same object as long as somebody is there: by that it is known who has arrived. */
  readonly at: WorldPoint;
  /** It goes so far round that, cm: a leaf does. Anything else is only the one spot. */
  readonly round: number;
  /** Null: on whatever lies on top there. */
  readonly on: On | null;
  /** What it is a part of, if that is something dead: as long as that is the same one nothing has changed. */
  readonly from?: Dead;
}

/** Something that lies there dead: an animal, with every place where something is to be had of it, or a piece of one, which is one place. */
export interface Dead {
  readonly name: string;
  readonly bites: readonly Bite[];
  /** Only its middle is known, and one sits on top of it. */
  readonly isPiece?: boolean;
}

export interface LarderOptions {
  /** What grows in that square, or null: nothing has been laid out there yet. */
  readonly plantsOf: (cx: number, cz: number) => readonly PlantSource[] | null;
  /** The ground that plants are rooted in: how high it is, cm, and the way out of it. */
  readonly rootsAt: (at: WorldPoint) => number;
  readonly normalAt: (at: WorldPoint) => Normal;
  /** All that stands and lies there. Null: that hasn't been laid out yet. `far`: it is too far off to be looked at. */
  readonly surfaceAt: (at: WorldPoint, height: number) => SurfaceWorld | 'far' | null;
  /** What lies about dead. Left out: nothing does. */
  readonly dead?: () => readonly Dead[];
  /** The scraps of dead leaves on the ground within so many cm of there. Left out: there are none. */
  readonly leaves?: (at: WorldPoint, within: number) => Iterable<DeadLeaf>;
}

/** What there is of it on which plants, and what the engine calls that. A dead leaf is nothing for an ant, so that one isn't in `data/foods.json`. */
const GROWS: readonly { readonly what: FoodWord; readonly site: ResourceKind | null; readonly plants: readonly string[] }[] = [
  { what: 'nectar', ...FOODS.nectar }, { what: 'litter', site: 'litter', plants: ['leaf'] }, { what: 'sap', ...FOODS.honeydew }, { what: 'sap', ...FOODS.sap },
];

interface Growth {
  readonly site: ResourceSite;
  readonly plant: PlantSource;
  /** Where one sits on it, once somebody wanted to know. */
  place: Place | null;
}

interface Square {
  readonly cell: ObjectCellId;
  /** So many of `GROWS` have been worked out. */
  done: number;
  readonly grown: Map<FoodWord, Growth[]>;
}

/** So near to her, cm, squares are worked out: nobody is awake farther off than about 5 m, and goes for something farther on. She goes so many cm until that is looked at again. */
const NEAR = 700, MOVED = 50;
/** So many squares are remembered. */
const KEPT = 12;
/** How far from the middle of a flower one sits, of how wide it is, and how far along its leaf from the honeydew at the tip. And cm: so far below a drop on the bark, and so far over the middle of a petal or a leaf, or it would hang from the underside. */
const ASIDE = 0.55, SHORT_OF = 0.9, BELOW = 0.3, OVER = 0.05;
/** How far a leaf goes round its middle, and how high it is curled up at the most, of how long it is. And cm: so far over that there has to be nothing. */
const LEAF = 0.35, CURLED = 0.4, CLEAR = 1;
/** So far to each side of its middle a fly has its feet, cm. */
const FEET = 0.25;
/** What is left of something dead gives way under whoever eats of it. Farther off than this, cm, it is another place. */
const GIVES = 0.8;
const SALT = 0x6_1d40;
const UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 }), DOWN: Vec3 = Object.freeze({ x: 0, y: -1, z: 0 });
/** Only leaves that can be seen count, and not that the ground of a forest is full of rotten ones (`FOREST_FLOOR_ABOVE` in the engine's `derive.ts`). */
const BARE = Object.freeze({ forest: 0 }) as unknown as Habitat;
const ECOLOGY = Object.freeze({ habitatAt: () => BARE, plantsOf: () => null, water: null });

const hit = newHit();
const upOf = ({ nx, ny, nz }: Normal): Vec3 => v3(nx, ny, nz);
const keyOf = ({ cx, cz }: ObjectCellId): number => (cx + 4096) * 8192 + cz + 4096;

export class Larder {
  /** How many sorts of food have been worked out in how many squares, for whoever wants to know what it costs. */
  made = 0;
  private readonly squares = new Map<number, Square>();
  /** Where she was when it was last looked at which squares are near her, and which those are, the nearest first. */
  private asked: WorldPoint | null = null;
  private near: readonly ObjectCellId[] = [];
  /** What lies there dead in this frame, once somebody has asked. */
  private lies: readonly Dead[] | null = null;

  constructor(private readonly options: LarderOptions) {}

  /** Once a frame: one more sort of food in one more square near her. Where nothing new has come near, that is nothing. */
  nears(at: WorldPoint): void {
    const { squares, options: { plantsOf } } = this;
    this.lies = null;
    if (this.asked === null || Math.abs(at.wx - this.asked.wx) > MOVED || Math.abs(at.wz - this.asked.wz) > MOVED) {
      this.asked = at;
      this.near = cellsWithin(at, NEAR);
      if (squares.size > KEPT) {
        const here = new Set(this.near.map(keyOf));
        for (const key of [...squares.keys()]) if (!here.has(key)) squares.delete(key);
      }
    }
    for (const cell of this.near) {
      const key = keyOf(cell), square = squares.get(key);
      if (square !== undefined && square.done === GROWS.length) continue;
      const plants = plantsOf(cell.cx, cell.cz);
      if (plants === null) continue;
      const now = square ?? { cell, done: 0, grown: new Map<FoodWord, Growth[]>() };
      if (square === undefined) squares.set(key, now);
      this.grow(now, plants);
      return;
    }
  }

  /** Has all been worked out that there is round there? */
  knows(at: WorldPoint, within: number): boolean {
    return cellsWithin(at, within).every((cell) => this.squares.get(keyOf(cell))?.done === GROWS.length);
  }

  /** The nearest place with something of that on a plant, no farther from there than so many cm, that is free for whoever asks. */
  nearest(what: FoodWord, at: WorldPoint, within: number, isFree: (place: Place) => boolean): Place | null {
    const some: { readonly far: number; readonly growth: Growth; readonly cell: ObjectCellId }[] = [];
    for (const cell of cellsWithin(at, within)) {
      for (const growth of this.squares.get(keyOf(cell))?.grown.get(what) ?? []) {
        const far = distance(growth.site.at, at);
        if (far < within) some.push({ far, growth, cell });
      }
    }
    for (const { growth, cell } of some.sort((a, b) => a.far - b.far)) {
      const place = growth.place ?? this.placeOn(growth, cell);
      if (place !== null && isFree(place)) return place;
    }
    return null;
  }

  /** The same of the scraps of dead leaves on the ground, for whoever crawls there and finds only what lies right round it. */
  scrap(at: WorldPoint, within: number, isFree: (place: Place) => boolean): Place | null {
    const all = [...(this.options.leaves?.(at, within) ?? [])].map((leaf) => ({ leaf, far: distance(leaf.at, at) }));
    for (const { leaf: { name, at: there, long } } of all.sort((a, b) => a.far - b.far)) {
      const place: Place = { id: `litter:${name}`, what: 'litter', of: name, at: there, round: long * LEAF, on: null };
      if (isFree(place)) return place;
    }
    return null;
  }

  // ---- What lies there dead -------------------------------------------------------------------

  /** Whatever lies there dead, no farther from there than so many cm, the nearest first. */
  dead(at: WorldPoint, within: number): readonly Dead[] {
    const farOf = ({ bites }: Dead): number => bites.reduce((least, b) => Math.min(least, Math.hypot(b.at.x - at.wx, b.at.z - at.wz)), Infinity);
    return this.all.map((one) => ({ one, far: farOf(one) })).filter(({ far }) => far < within).sort((a, b) => a.far - b.far).map(({ one }) => one);
  }

  private get all(): readonly Dead[] {
    return (this.lies ??= this.options.dead?.() ?? []);
  }

  /** A place as it is by now: whoever has eaten something of it has made it lower. Null: there is nothing any more. What grows stays as it is. */
  again(place: Place): Place | null {
    if (place.what !== 'carrion') return place;
    const one = this.all.find(({ name }) => name === place.of);
    if (one !== undefined && one === place.from) return place;
    const i = one?.bites.findIndex(({ along }) => idOf(place.of, along) === place.id) ?? -1;
    if (one === undefined || i < 0) return null;
    const { at } = one.bites[i], aside = Math.hypot(at.x - place.at.wx, at.z - place.at.wz);
    // A piece that lies somewhere else has been carried there.
    if (aside > GIVES) return null;
    return aside < 1e-3 && Math.abs((place.on?.height ?? at.y) - at.y) < 1e-3 ? { ...place, from: one } : placeAt(one, i);
  }

  // ---- What grows there -----------------------------------------------------------------------

  private grow(square: Square, all: readonly PlantSource[]): void {
    const { cell: { cx, cz }, grown } = square, { what, site: kind, plants } = GROWS[square.done], some = all.filter(({ family }) => plants.includes(family)), by = new Map(some.map((p) => [p.id, p]));
    const list = grown.get(what) ?? [];
    for (const site of some.length === 0 ? [] : derivePlantSites(cx, cz, some, ECOLOGY, WORLD_SEED)) {
      const plant = by.get(site.ownerId);
      if (site.kind === kind && plant !== undefined && plant.id !== null) list.push({ site, plant, place: null });
    }
    grown.set(what, list);
    square.done += 1;
    this.made += 1;
  }

  /** Where one sits on a plant, or null: nobody can say, or not yet. What is certain is kept. */
  private placeOn(growth: Growth, cell: ObjectCellId): Place | null {
    const { site: { above, id }, plant } = growth, { family, at } = plant, { rootsAt, normalAt, surfaceAt } = this.options, name = plant.id ?? id, foot = rootsAt(at);
    const normals = { ground: upOf(normalAt(at)), cell: upOf(normalAt(cellCentre(cell))) }, growing: Growing = { source: plant, cell, site: Number(name.slice(name.lastIndexOf(':') + 1)), foot, normals };
    const roll = (question: number): number => stableHash(cell.cx * 4096 + growing.site, cell.cz, SALT + question);
    /** `p`: from there so many cm out of what it is on. */
    const made = (what: FoodWord, p: Vec3, up: Vec3, out: number, along: number | null): Place => ({ id: `${what}:${name}`, what, of: name, at: world(p.x + up.x * out, p.z + up.z * out), round: 0, on: { height: p.y + up.y * out, up, along } });
    switch (family) {
      case 'leaf': {
        const { x, z } = plantPointOf(plantTransformOf(plant, normals), { x: 0, y: 0.5, z: 0 }), here = world(at.wx + x, at.wz + z), surface = surfaceAt(here, foot);
        const place: Place = { id: `litter:${name}`, what: 'litter', of: name, at: here, round: plant.size * LEAF, on: null };
        if (surface === null || surface === 'far') return surface === null ? null : place;
        // It is curled, and its middle stands high. One that has fallen where a trunk or a stone stands lies in there, and nobody gets at it.
        const over = foot + plant.size * CURLED + CLEAR, on = surface.nearest(here, over, hit).distance <= 0 ? null : topOf(surface, here, over);
        return on === null ? null : (growth.place = { ...place, on });
      }
      case 'flower': {
        const offer = offerOn(growing, 'nectar', { above }, NOTHING);
        if (offer === null) return null;
        // Somewhere on its head, which goes down a little toward the rim.
        const { at: top, out, round, falls } = offer, side = normalize(cross(v3(), out, Math.abs(out.x) > 0.9 ? v3(0, 0, 1) : v3(1, 0, 0))), over = cross(v3(), side, out), turn = roll(1) * Math.PI * 2, aside = ASIDE * Math.sqrt(roll(2));
        const a = Math.cos(turn) * round * aside, b = Math.sin(turn) * round * aside;
        return growth.place = made('nectar', v3(top.x + side.x * a + over.x * b, top.y + side.y * a + over.y * b, top.z + side.z * a + over.z * b), out, OVER - falls * aside, null);
      }
      case 'broadleaf': {
        const { point, normal, tangent: way } = plantSurfaceAt(plant, SHORT_OF, honeyLeaf(growing), normals), k = normal.y < 0 ? -1 : 1, up = v3(normal.x * k, normal.y * k, normal.z * k);
        return growth.place = made('sap', v3(at.wx + point.x, foot + point.y, at.wz + point.z), up, OVER, headingOn(up, way));
      }
      default: {
        // On the bark, right below the drop there.
        const surface = surfaceAt(at, foot + above), drop = surface === null || surface === 'far' ? null : offerOn(growing, family === 'tree' ? 'sap' : 'honeydew', { above }, surface);
        if (drop === null) return null;
        const way = normalize(tangent(v3(), UP, drop.out)), low = drop.round + BELOW;
        return growth.place = made('sap', v3(drop.at.x - way.x * low, drop.at.y - way.y * low, drop.at.z - way.z * low), drop.out, 0, headingOn(drop.out, way));
      }
    }
  }
}

/** How high whatever lies on top there is, looked for from so high, and how that leans from one side of a fly to the other. Null: there is nothing. */
function topOf(surface: SurfaceWorld, { wx, wz }: WorldPoint, from: number): On | null {
  const high = (x: number, z: number): number => meet(surface, v3(wx + x, from, wz + z), DOWN, CLEAR * 20, out)?.y ?? NaN, out = v3(), height = high(0, 0);
  const lean = (a: number, b: number): number => (Number.isNaN(a - b) ? 0 : Math.max(-1, Math.min(1, (b - a) / (2 * FEET)))), x = lean(high(FEET, 0), high(-FEET, 0)), z = lean(high(0, FEET), high(0, -FEET));
  return Number.isNaN(height) ? null : { height, up: normalize(v3(x, 1, z)), along: null };
}

/** For what is asked about nothing but the plant itself. */
const NOTHING: SurfaceWorld = Object.freeze({ nearest: () => { throw new Error('wildlife/larder: a flower has asked what lies round it'); } }) as unknown as SurfaceWorld;

const idOf = (name: string, along: number): string => `carrion:${name}:${along.toFixed(3)}`;

/** A piece of something dead that lies there. */
export const pieceAt = (name: string, { wx, height, wz }: { readonly wx: number; readonly height: number; readonly wz: number }): Dead => ({ name, bites: [{ at: v3(wx, height, wz), out: UP, along: 0 }], isPiece: true });

/** One of the places on something dead. */
export function placeAt(from: Dead, i: number): Place {
  const { name, bites, isPiece } = from, { at, out, along } = bites[i], place = { id: idOf(name, along), what: 'carrion', of: name, at: world(at.x, at.z), round: 0, from } as const;
  if (isPiece === true) return { ...place, on: null };
  // It sits lengthwise, or on something as thin as a worm its legs would stand in the air.
  const before = bites[Math.max(0, i - 2)].at, after = bites[Math.min(bites.length - 1, i + 2)].at, way = tangent(v3(), v3(after.x - before.x, after.y - before.y, after.z - before.z), out);
  return { ...place, on: { height: at.y, up: out, along: Math.hypot(way.x, way.y, way.z) < 1e-6 ? null : headingOn(out, way) } };
}
