/**
 * WHAT IS IN THE ROOMS, and where: the queen in hers, larvae and eggs along the
 * walls of the nursery, seeds and drops of honeydew in the store. The ways through a room are left
 * clear, and so is the middle of the nursery, where lives begin.
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';
import { SolidList } from '../ground/solidBox';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { world, type WorldPoint } from '../../engine/world/coords';
import { copy, cross, normalize, set, tangent, v3, type Vec3 } from '../vec';
import type { Nest } from './Nest';
import { birthPlace, roomOf, type Room } from './plan';

/** Somebody or something lying on a floor. */
export interface Lying {
  readonly at: WorldPoint;
  readonly height: number;
  readonly up: Vec3;
  readonly forward: Vec3;
  /** cm, along `forward`. */
  readonly long: number;
  /** 0..1, its own number, for its color and its clock. */
  readonly dice: number;
}

export interface Furnished {
  readonly queen: Lying;
  readonly larvae: readonly Lying[];
  readonly eggs: readonly Lying[];
  readonly seeds: readonly Lying[];
  /** Drops on the floor of the store, `long` across: what nestmates have brought home for everybody (`forage/Forage.ts` draws them, and they get smaller as it is eaten). */
  readonly honey: readonly Lying[];
  /** What of that she walks round or climbs over. */
  readonly solids: SolidList;
}

/** cm. A way through a room is kept this clear on either side. */
const CLEAR = 1.7;
const SALT = 0x517;

/** How thick a larva, a seed and an egg are against how long. */
export const LARVA_THICK = 0.36, SEED_THICK = 0.62, EGG_THICK = 0.62;

export function furnish(nest: Nest, surface: SurfaceWorld, queenLong: number): Furnished {
  const { plan, at: site } = nest, hit = newHit(), solids = new SolidList();
  const roll = (what: number, i: number): number => stableHash(what, i, SALT + plan.design);
  const paths = plan.tunnels.flatMap((t) => t.points);

  /** Set down on the floor of a room at a point measured from the nest's middle, looking a way round. Null: something else is there, or a way through. */
  const lay = (room: Room, x: number, z: number, turn: number, long: number, dice: number, clear = CLEAR): Lying | null => {
    if (paths.some((p) => Math.abs(p.y - room.at.y) < 4 && Math.hypot(p.x - x, p.z - z) < clear)) return null;
    const at = world(site.wx + x, site.wz + z), from = nest.base + room.at.y;
    if (nest.outside(at.wx, from, at.wz) > -0.3) return null;
    const height = surface.groundAt(at, from);
    surface.nearest(at, height, hit);
    if (hit.normal.y < 0.55) return null;
    const up = copy(v3(), hit.normal), forward = normalize(tangent(v3(), v3(Math.sin(turn), 0, Math.cos(turn)), up));
    return { at, height, up, forward, long, dice };
  };
  /**
   * Kept in heaps, as ants do: the middle of each somewhere along the wall, one next to the other round it, and where they may
   * lie on top of each other a few more on those.
   */
  const heaps = (room: Room, what: number, many: number, each: number, out: number, long: (d: number) => number, apart: number, stacks: boolean, thick: number): Lying[] => {
    const all: Lying[] = [];
    for (let h = 0, tried = 0; h < many && tried < 60; tried += 1) {
      const a = (h / many + (roll(what, tried) - 0.5) * (tried > many ? 1 : 0.3)) * Math.PI * 2 + what, r = room.wide * out, x = room.at.x + Math.cos(a) * r, z = room.at.z + Math.sin(a) * r;
      if (lay(room, x, z, 0, 0.1, 0) === null || all.some((o) => Math.hypot(o.at.wx - site.wx - x, o.at.wz - site.wz - z) < 1.6)) continue;
      h += 1;
      const wide = long(0.5) * apart, below = stacks ? Math.ceil(each * 0.62) : each;
      for (let i = 0; i < each; i += 1) {
        const upper = i >= below, k = upper ? i - below : i, turn = k * 2.399963 + h, off = wide * Math.sqrt(k + (upper ? 0.6 : 0.15)) * 0.62, die = what * 100 + h * 61 + i;
        const size = long(roll(1, die)), one = lay(room, x + Math.cos(turn) * off, z + Math.sin(turn) * off, roll(2, die) * Math.PI * 2, size, roll(3, die), CLEAR * 0.75);
        if (one !== null) all.push(upper ? { ...one, height: one.height + size * thick * 0.72 } : one);
      }
    }
    return all;
  };

  const chamber = roomOf(plan, 'queen'), nursery = roomOf(plan, 'nursery'), store = roomOf(plan, 'food'), birth = birthPlace(plan, 0);
  // She faces whoever comes in: the last of the tunnel before the room.
  const door = plan.tunnels.flatMap((t) => (Math.hypot(t.points[t.points.length - 1].x - chamber.at.x, t.points[t.points.length - 1].z - chamber.at.z) < 0.5 ? [t.points[Math.max(0, t.points.length - 5)]] : []))[0];
  const way = normalize(v3(door.x - chamber.at.x, 0, door.z - chamber.at.z), v3(1, 0, 0)), back = chamber.wide * 0.3;
  const queen = lay(chamber, chamber.at.x - way.x * back, chamber.at.z - way.z * back, Math.atan2(way.x, way.z), queenLong, 0.5, 0) as Lying;
  const larvae = heaps(nursery, 20, 4, 9, 0.72, (d) => 0.16 + 0.17 * d, 1.05, false, LARVA_THICK).filter((l) => Math.hypot(l.at.wx - site.wx - birth.x, l.at.wz - site.wz - birth.z) > 2.6);
  const eggs = [...heaps(nursery, 31, 2, 34, 0.62, () => 0.055, 0.8, true, EGG_THICK), ...heaps(chamber, 42, 2, 34, 0.55, () => 0.055, 0.8, true, EGG_THICK)];
  const seeds = heaps(store, 50, 4, 20, 0.64, (d) => 0.14 + 0.2 * d * d, 1.15, true, SEED_THICK);
  // Between the seeds, toward the middle, where nobody has to look for them.
  const honey = heaps(store, 63, 3, 3, 0.4, (d) => 0.42 + 0.28 * d, 1.5, false, 1).filter((l) => !seeds.some((s) => Math.hypot(s.at.wx - l.at.wx, s.at.wz - l.at.wz) < (s.long + l.long) / 2));

  const side = v3();
  const ball = (l: Lying, wide: number, high: number, long: number, ahead: number, over: number): void => {
    cross(side, l.up, l.forward);
    solids.add({
      shape: 'ellipsoid', kind: 'plant', x: l.at.wx + l.forward.x * ahead + l.up.x * over, y: l.height + l.forward.y * ahead + l.up.y * over, z: l.at.wz + l.forward.z * ahead + l.up.z * over,
      rx: wide, ry: high, rz: long, up: copy(v3(), l.up), side: normalize(set(v3(), side.x, side.y, side.z)),
    });
  };
  for (const l of larvae) ball(l, (l.long * LARVA_THICK) / 2, (l.long * LARVA_THICK) / 2, l.long / 2, 0, (l.long * LARVA_THICK) / 2);
  for (const l of seeds) ball(l, (l.long * SEED_THICK) / 2, (l.long * SEED_THICK) / 2, l.long / 2, 0, l.long * SEED_THICK * 0.42);
  // Her abdomen, and the rest of her.
  ball(queen, queenLong * 0.13, queenLong * 0.12, queenLong * 0.22, -queenLong * 0.27, queenLong * 0.16);
  ball(queen, queenLong * 0.09, queenLong * 0.11, queenLong * 0.25, queenLong * 0.2, queenLong * 0.16);
  return { queen, larvae, eggs, seeds, honey, solids };
}
