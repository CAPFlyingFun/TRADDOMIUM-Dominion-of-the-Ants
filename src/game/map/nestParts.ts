/**
 * THE NEST AS A MAP DRAWS IT, seen from above: its rooms and the pieces of its tunnels, the deepest first, each with those it
 * opens into; and where a tunnel goes on that she hasn't walked yet.
 *
 * Centimetres, from the middle of the nest like the plan it is made from.
 *
 * Pure.
 */
import type { NestKnown } from './contract';
import { firstPiece, pieceName } from '../discovery/NestSense';
import type { NestPlan, Room, Tunnel } from '../nest/plan';
import type { Vec3 } from '../vec';

/** A place along the middle of a tunnel: which way is straight to its side there, and half as wide. */
export interface Slice {
  readonly at: Vec3;
  readonly sideX: number;
  readonly sideZ: number;
  readonly wide: number;
}

/** One piece of a tunnel, or a room. `y`: how high its middle is. */
export interface Part {
  readonly y: number;
  /** As `NestKnown` calls it: a piece by its name, a room by its number. */
  readonly name: string | number;
  readonly room: Room | null;
  /** A piece's ends. A room is one point. */
  readonly a: Vec3;
  readonly b: Vec3;
  /** A piece from end to end in a soft bend. The next one begins as this one ends, to the same side, so that nothing shows between them. */
  readonly line: readonly Slice[];
  /** Those there is a way into from here, by their place in the list. */
  readonly beside: readonly number[];
  /** Those of them that aren't the same tunnel going on: its edges would lie across them. */
  readonly across: readonly number[];
  /** The room it lies in with both its ends: when that is drawn there is nothing of this one to be seen. */
  readonly within: number | null;
}

/** Where a tunnel goes on unseen: from the last place she knows of it. */
export interface Stub {
  readonly points: readonly Vec3[];
  readonly wide: number;
}

/** Two tunnels meet where the end of one is no farther than this from the other, cm (`nest/ways.ts`). */
const MEETS = 3;
/** And so far round there the one is open to the other, edges, shade and all, cm. */
const OPEN = 4.5;
/** A piece is drawn in so many. */
const SLICES = 3;
/** Of its width, at the end of a tunnel that runs into another, one point before that, and so on. */
const NARROW: readonly number[] = [0.72, 0.84, 0.95];

const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const inside = ({ at, wide, high }: Room, p: Vec3): boolean => Math.hypot(p.x - at.x, p.z - at.z) < wide && Math.abs(p.y - at.y) < high;

/** Half as wide as it is drawn, point by point: narrower at the last where it runs into another one, or its edges would stand out beyond that one's. */
function widths({ tunnels }: NestPlan, tunnel: number): readonly number[] {
  const { points, radii } = tunnels[tunnel], last = points.length - 1;
  const runsIn = (e: Vec3): boolean => tunnels.some(({ points: ps }, t) => t !== tunnel && ps.some((p, i) => i < ps.length - 1 && near(e, { a: p, b: ps[i + 1] }) <= MEETS));
  const ends = [...(runsIn(points[0]) ? [0] : []), ...(runsIn(points[last]) ? [last] : [])];
  return radii.map((r, i) => r * ends.reduce((least, e) => Math.min(least, NARROW[Math.abs(i - e)] ?? 1), 1));
}

/** The piece from one point of a tunnel to the next, along the same soft line that the points are on. */
function bent({ points }: Tunnel, radii: readonly number[], piece: number): Slice[] {
  const last = points.length - 1, closed = apart(points[0], points[last]) < 1e-6;
  const get = (i: number): Vec3 => points[closed ? (i + last) % last : Math.min(last, Math.max(0, i))];
  const a = get(piece - 1), b = points[piece], c = points[piece + 1], d = get(piece + 2);
  const on = (p: number, q: number, r: number, s: number, t: number): number => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
  const slope = (p: number, q: number, r: number, s: number, t: number): number => 0.5 * (r - p + 2 * (2 * p - 5 * q + 4 * r - s) * t + 3 * (3 * q - p - 3 * r + s) * t * t);
  return Array.from({ length: SLICES + 1 }, (_, i) => {
    const t = i / SLICES, x = slope(a.x, b.x, c.x, d.x, t), z = slope(a.z, b.z, c.z, d.z, t), long = Math.hypot(x, z) || 1;
    return { at: { x: on(a.x, b.x, c.x, d.x, t), y: on(a.y, b.y, c.y, d.y, t), z: on(a.z, b.z, c.z, d.z, t) }, sideX: -z / long, sideZ: x / long, wide: radii[piece] + (radii[piece + 1] - radii[piece]) * t };
  });
}

/** All of a plan, the deepest first. */
export function partsOf(plan: NestPlan): readonly Part[] {
  const { tunnels, rooms } = plan;
  type Made = Omit<Part, 'beside' | 'across'> & { readonly tunnel: number; readonly piece: number; readonly end: readonly Vec3[] };
  const pieces = tunnels.flatMap((line, tunnel): Made[] => {
    const { points } = line, wide = widths(plan, tunnel), first = firstPiece(plan, tunnel), last = points.length - 2;
    return points.slice(first, -1).map((a, k) => {
      const piece = first + k, b = points[piece + 1], within = rooms.findIndex((r) => inside(r, a) && inside(r, b));
      return { y: (a.y + b.y) / 2, name: pieceName(tunnel, piece), room: null, a, b, line: bent(line, wide, piece), within: within < 0 ? null : within, tunnel, piece, end: [...(piece === first ? [a] : []), ...(piece === last ? [b] : [])] };
    });
  });
  // On a level with its tunnels' middles, or the way in would lie under its floor.
  const all: Made[] = [...pieces, ...rooms.map((room, i) => ({ y: room.floor + 1.75, name: i, room, a: room.at, b: room.at, line: [], within: null, tunnel: -1, piece: 0, end: [] }))].sort((p, q) => p.y - q.y);
  const joined = (p: Made, q: Made): boolean => {
    if (p.room !== null || q.room !== null) {
      const { room } = p.room !== null ? p : q, piece = p.room !== null ? q : p;
      return room !== null && piece.room === null && [piece.a, piece.b].some((e) => inside(room, e));
    }
    if (p.tunnel === q.tunnel && Math.abs(p.piece - q.piece) === 1) return true;
    // Close to where one of them ends in the other, or in a third one.
    return (p.tunnel !== q.tunnel || (p.end.length > 0 && q.end.length > 0)) && [...p.end, ...q.end].some((e) => (near(e, p) <= MEETS && near(e, q) <= OPEN) || (near(e, q) <= MEETS && near(e, p) <= OPEN));
  };
  return all.map(({ tunnel, piece: _p, end: _e, ...part }, i) => {
    const beside = all.flatMap((q, k) => (k !== i && joined(all[i], q) ? [k] : []));
    return { ...part, beside, across: beside.filter((k) => all[k].tunnel !== tunnel) };
  });
}

/** How far a point is from the middle of a piece, anywhere along it. */
function near(p: Vec3, { a, b }: Pick<Part, 'a' | 'b'>): number {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, t = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / Math.max(1e-9, x * x + y * y + z * z)));
  return apart(p, { x: a.x + x * t, y: a.y + y * t, z: a.z + z * t });
}

/** Does she know this one, and is there anything of it to be drawn? */
export const isShown = ({ name, within }: Part, { rooms, tunnels }: NestKnown): boolean => (typeof name === 'number' ? rooms.has(name) : tunnels.has(name) && (within === null || !rooms.has(within)));

/** The first `far` cm of every way that she knows of and hasn't gone. */
export function stubsOf(plan: NestPlan, { rooms, tunnels }: NestKnown, far: number): readonly Stub[] {
  const out: Stub[] = [];
  plan.tunnels.forEach(({ points, radii }, t) => {
    const first = firstPiece(plan, t), last = points.length - 1, knows = (i: number): boolean => i >= first && i < last && tunnels.has(pieceName(t, i));
    /** From a point on, one way or the other, as far as it goes unseen. */
    const go = (from: number, way: 1 | -1): void => {
      const line = [points[from]];
      for (let i = from, long = 0; long < far && !knows(way > 0 ? i : i - 1); i += way) {
        const next = points[i + way];
        if (next === undefined || i + way < first) break;
        long += apart(points[i], next);
        line.push(next);
      }
      if (line.length > 1) out.push({ points: line, wide: radii[from] });
    };
    let any = false;
    for (let i = first; i < last; i += 1) {
      if (!knows(i)) continue;
      any = true;
      if (!knows(i + 1) && i + 1 < last) go(i + 1, 1);
      if (!knows(i - 1) && i > first) go(i, -1);
    }
    // Nothing of it, but it opens into something she knows.
    if (any) return;
    const opens = (e: Vec3): boolean => plan.rooms.some((r, i) => rooms.has(i) && inside(r, e))
      || plan.tunnels.some(({ points: ps }, u) => u !== t && ps.some((p, i) => i < ps.length - 1 && tunnels.has(pieceName(u, i)) && near(e, { a: p, b: ps[i + 1] }) <= MEETS));
    if (opens(points[first])) go(first, 1);
    if (opens(points[last])) go(last, -1);
  });
  return out;
}
