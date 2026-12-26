/**
 * WHICH ROOM, WHICH PIECE OF WHICH TUNNEL AND WHICH MOUTH a point in a nest is at, worked out from the nest's plan, and what
 * she gets to know there: the stretch of tunnel she is in and a little of it to either side, and in a room all of the room and
 * the beginning of every tunnel that opens into it.
 *
 * Centimetres, from the middle of the nest like the plan it is made from.
 *
 * Pure.
 */
import { DISCOVERY } from '../settings';
import type { Vec3 } from '../vec';
import type { NestPlan, Room } from '../nest/plan';

/** What she knows of a nest, being added to. */
export interface Learned {
  readonly rooms: Set<number>;
  readonly tunnels: Set<string>;
  readonly mouths: Set<number>;
}

/** Walls swell and have lumps (`nest/hollow.ts`), and her feet may be a little in them: so far past where the plan has them she is still inside, cm, and as a share of a room. */
const WALL = 0.5, ROOM = 1.15;

/** One piece of a tunnel: from, how far along x, y and z, half as wide, and over its length squared. */
interface Piece {
  readonly name: string;
  readonly from: Vec3;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly wide: number;
  readonly over: number;
  /** What is known when she is in this one. */
  readonly sees: readonly string[];
}

export const pieceName = (tunnel: number, piece: number): string => `${tunnel}:${piece}`;

/** The first piece of this tunnel that is under the ground: before a mouth its first one sticks out into the air. */
export const firstPiece = ({ tunnels, mouths }: NestPlan, tunnel: number): number => {
  const { points: [, p] } = tunnels[tunnel];
  return p !== undefined && mouths.some(({ at }) => Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z) < 1e-6) ? 1 : 0;
};

/** Is this point in the room, or in its wall by no more than a lump? */
const isIn = ({ at, wide, high }: Room, x: number, y: number, z: number): boolean => ((x - at.x) ** 2 + (z - at.z) ** 2) / (wide * wide) + ((y - at.y) / high) ** 2 < ROOM;

const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class NestSense {
  private readonly pieces: readonly Piece[];
  /** By room: the pieces that are known with it. */
  private readonly doors: readonly (readonly string[])[];

  constructor(readonly plan: NestPlan) {
    const { ahead, glimpse } = DISCOVERY.nest, { tunnels, rooms } = plan;
    /** Those of a tunnel that begin within so many cm along it from any that `is`. */
    const about = (tunnel: number, far: number, is: (piece: number) => boolean): string[] => {
      const { points } = tunnels[tunnel], along = [0], first = firstPiece(plan, tunnel);
      for (let i = 1; i < points.length; i += 1) along.push(along[i - 1] + apart(points[i], points[i - 1]));
      const all = Array.from({ length: points.length - 1 - first }, (_, i) => i + first), hits = all.filter(is);
      return all.filter((i) => hits.some((h) => (i <= h ? along[h] - along[i + 1] : along[i] - along[h + 1]) < far)).map((i) => pieceName(tunnel, i));
    };
    this.pieces = tunnels.flatMap(({ points, radii }, t) => points.slice(0, -1).flatMap((from, i) => {
      if (i < firstPiece(plan, t)) return [];
      const to = points[i + 1], x = to.x - from.x, y = to.y - from.y, z = to.z - from.z;
      return [{ name: pieceName(t, i), from, x, y, z, wide: Math.max(radii[i], radii[i + 1]) + WALL, over: 1 / Math.max(1e-9, x * x + y * y + z * z), sees: about(t, ahead, (p) => p === i) }];
    }));
    this.doors = rooms.map((room) => tunnels.flatMap(({ points }, t) => about(t, glimpse, (i) => [points[i], points[i + 1]].some((p) => isIn(room, p.x, p.y, p.z)))));
  }

  /** Learn what there is to know at this point. Is she in the nest there? */
  look(x: number, y: number, z: number, into: Learned): boolean {
    let within = false;
    for (const p of this.pieces) {
      const px = x - p.from.x, py = y - p.from.y, pz = z - p.from.z, t = Math.min(1, Math.max(0, (px * p.x + py * p.y + pz * p.z) * p.over));
      if ((px - p.x * t) ** 2 + (py - p.y * t) ** 2 + (pz - p.z * t) ** 2 > p.wide * p.wide) continue;
      within = true;
      for (const name of p.sees) into.tunnels.add(name);
    }
    const { rooms, mouths } = this.plan;
    for (let i = 0; i < rooms.length; i += 1) {
      if (!isIn(rooms[i], x, y, z)) continue;
      within = true;
      if (into.rooms.has(i)) continue;
      into.rooms.add(i);
      for (const name of this.doors[i]) into.tunnels.add(name);
    }
    for (let i = 0; i < mouths.length; i += 1) if (Math.hypot(x - mouths[i].at.x, y - mouths[i].at.y, z - mouths[i].at.z) < DISCOVERY.nest.mouth) into.mouths.add(i);
    return within;
  }
}

/** All there is to know of it: a worm's tunnel has no turnings, and nobody has to find her way in it. `dug`: only so many stretches of a tunnel's line are there yet. */
export function allOf(plan: NestPlan, dug = Infinity): Learned {
  return {
    rooms: new Set(plan.rooms.keys()), mouths: new Set(plan.mouths.keys()),
    tunnels: new Set(plan.tunnels.flatMap(({ points }, t) => points.slice(1).map((_, i) => pieceName(t, i)).slice(0, dug).slice(firstPiece(plan, t)))),
  };
}
