/**
 * WHAT THERE IS TO LEARN ON in the tutorial anthill, put in its place on the real floors and walls: the root, the raised soil,
 * the husks, the water that comes out of the wall, the fungus that gives light, and the grown ants who stand about. Where each
 * goes is in the plan (`nest/plan.ts`); what is in her way is a solid like any other, so her feet and the camera know of it.
 *
 * Centimetres from the middle of the nest, y from the ground over it, as in the plan.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { SolidList } from '../ground/solidBox';
import type { Solid } from '../ground/surface';
import type { Nest } from '../nest/Nest';
import { roomOf, through, type Room, type SchoolPlan } from '../nest/plan';
import type { Lying } from '../nest/rooms';
import { copy, normalize, set, v3, type Vec3 } from '../vec';

/** A husk hangs by a thread from the end of a thin root that stands beside it. */
export interface Husk {
  /** Its middle, and where its thread is tied. */
  readonly at: Vec3;
  readonly tied: Vec3;
  readonly stem: readonly Vec3[];
}
export interface Lamp {
  /** On the wall, and out of it. */
  readonly at: Vec3;
  readonly out: Vec3;
  readonly strong: number;
}
export interface Clod {
  /** On the floor. */
  readonly at: Vec3;
  readonly wide: number;
  readonly high: number;
}
export interface Companion {
  readonly at: WorldPoint;
  readonly height: number;
  readonly up: Vec3;
  readonly turn: number;
  readonly kind: 'worker' | 'soldier';
  readonly sleeps: boolean;
}

export interface Equipped {
  readonly plan: SchoolPlan;
  readonly soil: readonly Clod[];
  readonly husks: readonly Husk[];
  readonly lamps: readonly Lamp[];
  /** Down the wall to the floor, where the water runs. */
  readonly seep: readonly { readonly at: Vec3; readonly out: Vec3 }[];
  /** Drops to drink from, as `Furnished.honey`. */
  readonly water: readonly Lying[];
  readonly company: readonly Companion[];
  /** All of it that is in the way, by itself: the camera keeps out of this, where a plant outside only fades. */
  readonly solids: SolidList;
}

/** A husk: half as wide and half as high, cm, how high over the floor its lower end is, and how high its root goes. */
export const HUSK = Object.freeze({ wide: 0.3, high: 0.42, over: 0.05, root: 1.7, aside: 1.15, thick: 0.09 });
/** How thick its root is, half, so far along it, 0..1. */
export const stemThick = (t: number): number => HUSK.thick * (1 - 0.55 * t);
/** How far over the floor of its room the water comes out of the wall, cm, and how wide the drops are that lie below. */
const SEEPS = 2.1, DROPS = [0.62, 0.46, 0.38, 0.3] as const;
/** An ant's body as something to walk round: how wide, high and long, half, and how high its middle is, in her own lengths. */
const BODY = Object.freeze({ wide: 0.12, high: 0.1, long: 0.42, over: 0.15 });
/** Raised soil has steep sides: its middle is this share of its height over the floor. */
export const STEEP = 0.36;
const UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 });
const n = v3();

/** `inRooms`: what there is in the rooms already. What of this she can walk into is added to it. `longOf`: how long a grown one is, cm. */
export function equip(nest: Nest, plan: SchoolPlan, inRooms: SolidList, longOf: (kind: 'worker' | 'soldier') => number): Equipped {
  const { at: site, base, hollow, plan: { rooms } } = nest;
  const roomAt = (x: number, z: number): Room => [...rooms].sort((a, b) => Math.hypot(a.at.x - x, a.at.z - z) - Math.hypot(b.at.x - x, b.at.z - z))[0];
  const floor = (x: number, z: number): number => (nest.floorUnder(site.wx + x, base + roomAt(x, z).at.y, site.wz + z, base) ?? base + roomAt(x, z).floor) - base;
  /** From a point along a way to the wall. */
  const wall = (from: Vec3, way: Vec3): { at: Vec3; out: Vec3 } => {
    const p = copy(v3(), from);
    for (let i = 0; i < 60; i += 1) {
      const room = -hollow.distance(p.x, p.y, p.z, n);
      if (room < 0.01) break;
      set(p, p.x + way.x * room * 0.9, p.y + way.y * room * 0.9, p.z + way.z * room * 0.9);
    }
    hollow.distance(p.x, p.y, p.z, n);
    return { at: p, out: v3(-n.x, -n.y, -n.z) };
  };

  const solids = new SolidList(), add = (solid: Solid): void => {
    inRooms.add(solid);
    solids.add(solid);
  };
  const bar = (points: readonly Vec3[], radii: (i: number) => number): void => points.slice(1).forEach((b, i) => {
    const a = points[i];
    add({ shape: 'capsule', kind: 'wood', ax: site.wx + a.x, ay: base + a.y, az: site.wz + a.z, bx: site.wx + b.x, by: base + b.y, bz: site.wz + b.z, ra: radii(i), rb: radii(i + 1) });
  });
  const ball = (kind: 'soil' | 'plant', { x, y, z }: Vec3, rx: number, ry: number, rz: number, turn = 0): void => add({ shape: 'ellipsoid', kind, x: site.wx + x, y: base + y, z: site.wz + z, rx, ry, rz, up: UP, side: v3(Math.cos(turn), 0, -Math.sin(turn)) });

  bar(plan.root.points, (i) => plan.root.radii[i]);
  const soil = plan.soil.map(({ x, z, wide, high }): Clod => ({ at: v3(x, floor(x, z), z), wide, high }));
  for (const { at, wide, high } of soil) ball('soil', v3(at.x, at.y + high * STEEP, at.z), wide, high * (1 - STEEP), wide);

  const husks = plan.husks.map(({ x, z }): Husk => {
    const under = floor(x, z), { at: { x: mx, z: mz } } = roomAt(x, z), away = Math.hypot(x - mx, z - mz), ox = (x - mx) / away, oz = (z - mz) / away, fx = x + ox * HUSK.aside, fz = z + oz * HUSK.aside;
    const at = v3(x, under + HUSK.over + HUSK.high, z), top = under + HUSK.root, tied = v3(x, top - 0.12, z), foot = floor(fx, fz);
    // Out of the floor on the side of the wall, up, and bent over the husk.
    const stem = through([v3(fx + ox * 0.15, foot - 0.3, fz + oz * 0.15), v3(fx, foot + 0.5, fz), v3(fx - ox * 0.12, foot + (top - foot) * 0.75, fz - oz * 0.12), v3(x + ox * 0.55, top + 0.04, z + oz * 0.55), tied], false, 0.25);
    bar(stem, (i) => stemThick(i / (stem.length - 1)));
    ball('plant', at, HUSK.wide, HUSK.high, HUSK.wide);
    return { at, tied, stem };
  });

  const lamps = plan.lamps.map(({ from, way, rise, strong }): Lamp => ({ ...wall(from, normalize(v3(Math.cos(way), rise, Math.sin(way)))), strong }));

  const { spring } = plan, room = roomOf(nest.plan, 'spring'), out = v3(Math.cos(spring), 0, Math.sin(spring)), seep: { at: Vec3; out: Vec3 }[] = [];
  for (let y = room.floor + SEEPS; ; y -= 0.25) {
    const spot = wall(v3(room.at.x, y, room.at.z), out), low = floor(spot.at.x + spot.out.x * 0.3, spot.at.z + spot.out.z * 0.3);
    if (y < low + 0.1 || spot.out.y > 0.75) break;
    seep.push(spot);
  }
  const foot = seep[seep.length - 1].at, side = v3(-out.z, 0, out.x);
  const water = DROPS.flatMap((long, i): Lying[] => {
    // The biggest right below, the others round it, each on the floor as it is there.
    const off = [0, 0.75, -0.7, 0.35][i], back = [0.75, 0.95, 1.05, 1.5][i], x = foot.x - out.x * back + side.x * off, z = foot.z - out.z * back + side.z * off;
    hollow.distance(x, floor(x, z), z, n);
    return [{ at: world(site.wx + x, site.wz + z), height: base + floor(x, z), up: normalize(v3(-n.x, -n.y, -n.z)), forward: v3(1, 0, 0), long, dice: i / 4 }];
  });

  const company = plan.company.map(({ x, z, turn, kind, sleeps = false }): Companion => {
    const height = floor(x, z), long = longOf(kind);
    hollow.distance(x, height, z, n);
    ball('plant', v3(x, height + long * BODY.over, z), long * BODY.wide, long * BODY.high, long * BODY.long, turn);
    return { at: world(site.wx + x, site.wz + z), height: base + height, up: normalize(v3(-n.x, -n.y, -n.z)), turn, kind, sleeps };
  });
  return { plan, soil, husks, lamps, seep, water, company, solids };
}
