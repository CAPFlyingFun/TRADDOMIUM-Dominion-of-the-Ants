/**
 * WHAT AN ANT CAN STAND ON.
 *
 * One question answers walking, climbing, ceilings and edges alike: from this
 * point, how far is the nearest surface, and which way is out of it? The
 * terrain, a pebble, a twig, a grass stem and a tree trunk all answer it, and
 * the nearest wins. The movement code never learns what kind of thing it is on.
 *
 * Distances are SIGNED: positive outside, negative inside. Positions are a
 * WorldPoint and a height in cm, kept in full precision, never in the
 * renderer's moving local frame.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { cross, dot, normalize, set, v3, type Vec3 } from '../vec';

export type SurfaceKind = 'soil' | 'sand' | 'rock' | 'wood' | 'leaf' | 'plant';

/** A tapering round bar: a twig, a stem, a trunk, a root. */
export interface CapsuleSolid {
  readonly shape: 'capsule';
  readonly kind: SurfaceKind;
  readonly ax: number; readonly ay: number; readonly az: number;
  readonly bx: number; readonly by: number; readonly bz: number;
  /** Radius at the A end and the B end, cm. */
  readonly ra: number; readonly rb: number;
}

/** A pebble or a rock: a squashed ball with its own three axes. */
export interface EllipsoidSolid {
  readonly shape: 'ellipsoid';
  readonly kind: SurfaceKind;
  readonly x: number; readonly y: number; readonly z: number;
  /** Half-sizes along the axes below, cm. */
  readonly rx: number; readonly ry: number; readonly rz: number;
  /** Unit axes: local y is `up`, local x is `side`. Local z is side × up. */
  readonly up: Vec3; readonly side: Vec3;
}

/** A leaf or a slab: a box with its own axes and rounded edges. */
export interface SlabSolid {
  readonly shape: 'slab';
  readonly kind: SurfaceKind;
  readonly x: number; readonly y: number; readonly z: number;
  readonly hx: number; readonly hy: number; readonly hz: number;
  readonly up: Vec3; readonly side: Vec3;
  readonly round: number;
}

/** Solid positions are x = wx, y = height, z = wz, all in cm. */
export type Solid = CapsuleSolid | EllipsoidSolid | SlabSolid;

export interface SurfaceHit {
  distance: number;
  /** Unit, pointing out of the surface. */
  readonly normal: Vec3;
  kind: SurfaceKind;
}

export const newHit = (): SurfaceHit => ({ distance: Infinity, normal: v3(0, 1, 0), kind: 'soil' });

/** Everything the movement code may ask about the world. */
export interface SurfaceWorld {
  /** Walkable ground under a point, pebbles and twigs NOT included. */
  groundAt(at: WorldPoint): number;
  /** The nearest surface of any sort. Writes into `out` and returns it. */
  nearest(at: WorldPoint, height: number, out: SurfaceHit): SurfaceHit;
  /** Water's surface height over a point, or null where it's dry. */
  waterAt(at: WorldPoint): number | null;
}

/** Where the solids come from. The ground-detail code supplies them. */
export interface SolidSource {
  /** Solids that might be within `reach` cm of the point. Extra ones are fine; missing ones are not. */
  solidsNear(at: WorldPoint, height: number, reach: number): readonly Solid[];
}

const axis = v3();
const n = v3();

/** Signed distance to one solid; the outward normal goes in `out`. */
export function solidDistance(s: Solid, x: number, y: number, z: number, out: Vec3): number {
  if (s.shape === 'capsule') {
    const dx = s.bx - s.ax, dy = s.by - s.ay, dz = s.bz - s.az;
    const len2 = dx * dx + dy * dy + dz * dz;
    const t = len2 < 1e-12 ? 0 : Math.min(1, Math.max(0, ((x - s.ax) * dx + (y - s.ay) * dy + (z - s.az) * dz) / len2));
    set(out, x - (s.ax + dx * t), y - (s.ay + dy * t), z - (s.az + dz * t));
    const d = Math.hypot(out.x, out.y, out.z);
    normalize(out);
    return d - (s.ra + (s.rb - s.ra) * t);
  }
  const up = s.up, side = s.side;
  cross(axis, side, up);
  const px = x - s.x, py = y - s.y, pz = z - s.z;
  const lx = px * side.x + py * side.y + pz * side.z;
  const ly = px * up.x + py * up.y + pz * up.z;
  const lz = px * axis.x + py * axis.y + pz * axis.z;
  let d: number;
  if (s.shape === 'ellipsoid') {
    // The standard bounded estimate: exact on the surface, close to it nearby.
    const k0 = Math.hypot(lx / s.rx, ly / s.ry, lz / s.rz);
    set(n, lx / (s.rx * s.rx), ly / (s.ry * s.ry), lz / (s.rz * s.rz));
    const k1 = Math.hypot(n.x, n.y, n.z);
    d = k1 < 1e-9 ? -Math.min(s.rx, s.ry, s.rz) : (k0 * (k0 - 1)) / k1;
    normalize(n);
  } else {
    const qx = Math.abs(lx) - s.hx, qy = Math.abs(ly) - s.hy, qz = Math.abs(lz) - s.hz;
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
    const outside = Math.hypot(ox, oy, oz);
    if (outside > 1e-9) {
      set(n, Math.sign(lx) * ox, Math.sign(ly) * oy, Math.sign(lz) * oz);
      d = outside - s.round;
    } else {
      if (qx >= qy && qx >= qz) set(n, Math.sign(lx) || 1, 0, 0);
      else if (qy >= qz) set(n, 0, Math.sign(ly) || 1, 0);
      else set(n, 0, 0, Math.sign(lz) || 1);
      d = Math.max(qx, qy, qz) - s.round;
    }
    normalize(n);
  }
  set(out,
    side.x * n.x + up.x * n.y + axis.x * n.z,
    side.y * n.x + up.y * n.y + axis.y * n.z,
    side.z * n.x + up.z * n.y + axis.z * n.z);
  return d;
}

export interface GroundSource {
  heightAt(at: WorldPoint): number;
  kindAt?(at: WorldPoint): SurfaceKind;
}

/** The terrain and the solids together, answering as one. */
export class CombinedSurface implements SurfaceWorld {
  private readonly probe = v3();

  constructor(
    private readonly ground: GroundSource,
    private readonly solids: SolidSource | null,
    private readonly water: (at: WorldPoint) => number | null = () => null,
    /** How far out solids are asked for, cm. */
    private readonly reach = 3,
  ) {}

  groundAt(at: WorldPoint): number {
    return this.ground.heightAt(at);
  }

  waterAt(at: WorldPoint): number | null {
    return this.water(at);
  }

  nearest(at: WorldPoint, height: number, out: SurfaceHit): SurfaceHit {
    // The ground as a gentle slope: the height gap, shortened by how steep it is.
    const e = 0.1;
    const h = this.ground.heightAt(at);
    const gx = (this.ground.heightAt({ wx: at.wx + e, wz: at.wz } as WorldPoint) - this.ground.heightAt({ wx: at.wx - e, wz: at.wz } as WorldPoint)) / (2 * e);
    const gz = (this.ground.heightAt({ wx: at.wx, wz: at.wz + e } as WorldPoint) - this.ground.heightAt({ wx: at.wx, wz: at.wz - e } as WorldPoint)) / (2 * e);
    normalize(set(out.normal, -gx, 1, -gz));
    out.distance = (height - h) * out.normal.y;
    out.kind = this.ground.kindAt?.(at) ?? 'soil';
    if (this.solids !== null) {
      for (const s of this.solids.solidsNear(at, height, this.reach)) {
        const d = solidDistance(s, at.wx, height, at.wz, this.probe);
        if (d < out.distance) {
          out.distance = d;
          out.kind = s.kind;
          set(out.normal, this.probe.x, this.probe.y, this.probe.z);
        }
      }
    }
    return out;
  }
}

/** True when two directions are within `degrees` of each other. */
export const within = (a: Vec3, b: Vec3, degrees: number): boolean => dot(a, b) >= Math.cos((degrees * Math.PI) / 180);
