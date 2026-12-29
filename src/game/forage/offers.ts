/**
 * WHAT THERE IS TO EAT AND DRINK ROUND HER, and exactly where her mouth has to be for it.
 *
 * The plants are the ones that stand there for everybody (`ground/plantSolids.ts`); what they offer is the engine's
 * ecology to say (`derivePlantSites`), so a rule that changes there changes here. Then it is put where it can be seen:
 * a flower is a flower and a seed head a seed head, sap comes out of the bark where the ecology says, and honeydew hangs
 * from the tips of broad leaves and sits low on the stem of a bush, where an ant finds it.
 *
 * Pure. No two phones differ in any of it.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { derivePlantSites } from '../../engine/world/ecology/derive';
import type { ResourceSite } from '../../engine/world/ecology/resources';
import { plantSurfaceAt } from '../../engine/world/ecology/plantSurface';
import type { Habitat } from '../../engine/world/habitat';
import { cellKey } from '../../engine/world/objects/cells';
import { FLOWER_UNIT_HEAD, plantDirectionOf, plantPointOf, plantTransformOf } from '../../engine/world/objects/plantTransform';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { stableHash } from '../../engine/world/random';
import type { Growing } from '../ground/plantSolids';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { sourceName } from '../life/names';
import { copy, dot, normalize, set, v3, type Vec3 } from '../vec';
import { FOOD_IDS, FOODS, foodOfPlant, type FoodId } from './foods';

export interface Offer {
  readonly name: string;
  readonly food: FoodId;
  /** Its middle: x = wx, y = height, z = wz, cm. */
  readonly at: Vec3;
  /** Out of what it is on, unit. */
  readonly out: Vec3;
  /** How far round its middle it goes, cm: a ball for a drop, and for a flower or a seed head how wide that is. */
  readonly round: number;
  /** It is a flat thing, lying across `out`: anywhere on it will do. Toward its rim it goes down by `falls`, cm. */
  readonly flat: boolean;
  readonly falls: number;
  /** How high it is against how wide, for a drop that has run flat: the pool. Left out: as drops are (`DROPS.flat`). */
  readonly squat?: number;
  /** It lies in a basin: so much lower it is by the time it is all but empty, cm. */
  readonly sinks?: number;
  /** It has to be drawn: it is a drop. */
  readonly drop: boolean;
  /** Under the ground, in the nest. */
  readonly inside: boolean;
  /** Of a dead animal: which part of its body that is, 0 the head .. 1 the end (`harvest/`). */
  readonly along?: number;
}

/** The families that offer something. */
export const FEEDING: ReadonlySet<string> = new Set(FOOD_IDS.flatMap((id) => FOODS[id].plants));

/** How wide drops of honeydew and sap are, half, cm. */
const HONEYDEW = [0.16, 0.26] as const, SAP = [0.3, 0.5] as const;
/** How high on the stem of a bush honeydew sits, cm. */
const LOW = [1, 2.2] as const;
/** From this far off the bark the way in is felt for, and in so many steps at the most, cm. */
const OFF = 1.2, STEPS = 24;
const SALT = 0x0f00d;

const hit = newHit();
const UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 });

const lerp = ([a, b]: readonly [number, number], t: number): number => a + (b - a) * t;

/** From a point along a way until something is met. Leaves the way out of that in `out`. Null: nothing within `far`. */
export function meet(surface: SurfaceWorld, from: Vec3, way: Vec3, far: number, out: Vec3): Vec3 | null {
  const p = copy(v3(), from);
  for (let i = 0, gone = 0; i < STEPS; i += 1) {
    const { distance, normal } = surface.nearest(world(p.x, p.z), p.y, hit);
    if (distance < 0.01) {
      copy(out, normal);
      return p;
    }
    // A pebble's distance is an estimate, so not quite all of it.
    const step = Math.min(2, distance * 0.9);
    if ((gone += step) > far) return null;
    set(p, p.x + way.x * step, p.y + way.y * step, p.z + way.z * step);
  }
  return null;
}

/** A lot of a plant's own, 0..1, the same on every phone. */
const rollOf = ({ cell: { cx, cz }, site }: Pick<Growing, 'cell' | 'site'>, question: number): number => stableHash(cx * 4096 + site, cz, SALT + question);
/** Which of the three leaves of a broadleaf has honeydew on it: the way that one goes out from the middle, radians. */
export const honeyLeaf = (plant: Pick<Growing, 'cell' | 'site'>): number => 0.5 + Math.floor(rollOf(plant, 1) * 3) * ((Math.PI * 2) / 3);

/** All that these plants offer. `habitatAt` is only asked about the middle of a square. */
export function offersOf(plants: readonly Growing[], surface: SurfaceWorld, habitatAt: (at: WorldPoint) => Habitat): Offer[] {
  const out: Offer[] = [], cells = new Map<string, Growing[]>();
  for (const p of plants) {
    const key = cellKey(p.cell), list = cells.get(key);
    if (list === undefined) cells.set(key, [p]);
    else list.push(p);
  }
  for (const list of cells.values()) {
    const { cx, cz } = list[0].cell, by = new Map(list.map((p) => [p.source.id, p]));
    for (const site of derivePlantSites(cx, cz, list.map((p) => p.source), { habitatAt, plantsOf: () => null, water: null }, WORLD_SEED)) {
      const plant = by.get(site.ownerId), food = plant === undefined ? null : foodOfPlant(plant.source.family);
      if (plant === undefined || food === null || FOODS[food].site !== site.kind) continue;
      const offer = offerOn(plant, food, site, surface);
      if (offer !== null) out.push(offer);
    }
  }
  return out;
}

/** Where on the plant it is. `above`: how high the engine's site is, cm. Null: nothing was met there. */
export function offerOn(plant: Growing, food: FoodId, { above }: Pick<ResourceSite, 'above'>, surface: SurfaceWorld): Offer | null {
  const { source, site, cell, foot, normals } = plant, { family, at: { wx, wz }, size, girth = 0 } = source, t = plantTransformOf(source, normals), name = sourceName(family, cell.cx, cell.cz, site);
  const roll = (question: number): number => rollOf(plant, question);
  const place = (p: { readonly x: number; readonly y: number; readonly z: number }): Vec3 => v3(wx + p.x, foot + p.y, wz + p.z);
  switch (family) {
    case 'flower': {
      // The head is a shallow cone (`flowerGeometry`) with six sides, lower in the middle of a side than at a corner: halfway between the two.
      const top = place(plantPointOf(t, { x: 0.03, y: 0.96, z: 0 })), rim = place(plantPointOf(t, { x: 0.03, y: 0.9, z: 0 }));
      return { name, food, at: top, out: copy(v3(), plantDirectionOf(t, UP)), round: FLOWER_UNIT_HEAD * t.scaleX * 0.9, flat: true, falls: Math.hypot(top.x - rim.x, top.y - rim.y, top.z - rim.z) * 0.96, drop: false, inside: false };
    }
    case 'grass':
      return { name, food, at: place(plantPointOf(t, { x: 0, y: 0.93, z: 0 })), out: copy(v3(), plantDirectionOf(t, { x: 1, y: 0, z: 0 })), round: Math.max(0.05 * t.scaleX, 0.06 * size), flat: false, falls: 0, drop: false, inside: false };
    case 'broadleaf': {
      // The tip of one of its three leaves, and a drop hanging from it.
      const round = lerp(HONEYDEW, roll(2)), tip = place(plantSurfaceAt(source, 0.985, honeyLeaf(plant), normals).point);
      tip.y -= round * 0.85;
      return { name, food, at: tip, out: v3(0, -1, 0), round, flat: false, falls: 0, drop: true, inside: false };
    }
    default: {
      // On the bark, met from outside at that height.
      const tree = family === 'tree', turn = roll(1) * Math.PI * 2, high = tree ? above : lerp(LOW, roll(3)), thick = tree ? size * girth * 0.5 : t.scaleX * 0.04, round = lerp(tree ? SAP : HONEYDEW, roll(2));
      const way = v3(-Math.cos(turn), 0, -Math.sin(turn)), far = thick * 1.6 + OFF, normal = v3();
      const met = meet(surface, v3(wx - way.x * far, foot + high, wz - way.z * far), way, far, normal);
      return met === null ? null : { name, food, at: v3(met.x + normal.x * round * 0.35, met.y + normal.y * round * 0.35, met.z + normal.z * round * 0.35), out: copy(v3(), normal), round, flat: false, falls: 0, drop: true, inside: false };
    }
  }
}

/** How high the middle of a drop is that has shrunk to so much of its size: in a basin the water goes down. */
export const levelOf = ({ at, sinks = 0 }: Pick<Offer, 'at' | 'sinks'>, scale: number): number => at.y - sinks * (1 - scale);

const away = v3();

/** How far a mouth is from it, cm: 0 or less when it is at it. */
export function gapTo({ at, out, round, flat, falls }: Offer, mouth: Vec3): number {
  set(away, mouth.x - at.x, mouth.y - at.y, mouth.z - at.z);
  if (!flat) return Math.hypot(away.x, away.y, away.z) - round;
  const over = dot(away, out), aside = Math.hypot(away.x - out.x * over, away.y - out.y * over, away.z - out.z * over);
  return Math.hypot(over + falls * Math.min(1, aside / round), Math.max(0, aside - round));
}

/** The spot on it that is nearest to a mouth: where her head goes, and the marker. */
export function touchOf({ at, out, round, flat, falls }: Offer, mouth: Vec3, into: Vec3): Vec3 {
  set(away, mouth.x - at.x, mouth.y - at.y, mouth.z - at.z);
  if (flat) {
    const over = dot(away, out);
    set(away, away.x - out.x * over, away.y - out.y * over, away.z - out.z * over);
    const far = Math.hypot(away.x, away.y, away.z), k = far > round ? round / far : 1, low = falls * Math.min(1, far / round);
    return set(into, at.x + away.x * k - out.x * low, at.y + away.y * k - out.y * low, at.z + away.z * k - out.z * low);
  }
  normalize(away, UP);
  return set(into, at.x + away.x * round, at.y + away.y * round, at.z + away.z * round);
}
