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

/** `silk`: the close sheet of a funnel web (`webs/sheet.ts`). */
export type SurfaceKind = 'soil' | 'sand' | 'rock' | 'wood' | 'leaf' | 'plant' | 'drop' | 'silk';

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
  /**
   * When given, the plate is a triangle and not a box: three corners as x, z
   * pairs in the plate's own axes, `hy` thick either way. `hx` and `hz` are then
   * only how far the corners reach. One flat face of a stone or a stem is this.
   */
  readonly corners?: readonly number[];
}

/** Solid positions are x = wx, y = height, z = wz, all in cm. */
export type Solid = CapsuleSolid | EllipsoidSolid | SlabSolid;

export interface SurfaceHit {
  distance: number;
  /** Unit, pointing out of the surface. */
  readonly normal: Vec3;
  kind: SurfaceKind;
}

/** A drop holds her where it looks up at least so much, the cosine of how steep it is: on top. */
const DROP_HOLDS = 0.25;

/** Water or honey that hangs over or stands steep. Nobody walks on that (Joshua, 2026-12-25: "it shouldn't let me crawl on it on the downside"). */
export const slips = ({ kind, normal }: SurfaceHit): boolean => kind === 'drop' && normal.y < DROP_HOLDS;

export const newHit = (): SurfaceHit => ({ distance: Infinity, normal: v3(0, 1, 0), kind: 'soil' });

/** Everything the movement code may ask about the world. */
export interface SurfaceWorld {
  /** Walkable ground under a point, pebbles and twigs NOT included. With `from`, straight down from that height, which in a nest is its floor. */
  groundAt(at: WorldPoint, from?: number): number;
  /** The nearest surface of any sort. Writes into `out` and returns it. */
  nearest(at: WorldPoint, height: number, out: SurfaceHit): SurfaceHit;
  /** Water's surface height over a point, or null where it's dry. */
  waterAt(at: WorldPoint): number | null;
  /**
   * The same for whoever has many questions about one small spot: only what comes within so many cm of it counts, so each of them is answered sooner. Ask them now: the next spot is told in the same object.
   * Left out: every question is answered from everything there is.
   */
  about?(at: WorldPoint, height: number, within: number): Pick<SurfaceWorld, 'nearest'>;
}

/**
 * Is everything that lies and stands within so many cm of a place ready for whoever asks about it (`SolidIndex.ts`)? The first question about a place takes milliseconds. With `makes` a piece of what is missing is made now, so somebody
 * who isn't in a hurry can have it made a piece in a frame.
 */
export type IsLaidOut = (at: WorldPoint, height: number, within: number, makes?: boolean) => boolean;

/** Where the solids come from. The ground-detail code supplies them. */
export interface SolidSource {
  /** Solids that might be within `reach` cm of the point. Extra ones are fine; missing ones are not. */
  solidsNear(at: WorldPoint, height: number, reach: number): readonly Solid[];
}

const axis = v3();
const n = v3();

/** Signed distance from (x, z) to a triangle in its own plane; which way is out goes in `n.x`, `n.z`. */
function triangleDistance(c: readonly number[], x: number, z: number): number {
  let best = Infinity, inside = true;
  const turn = (c[2] - c[0]) * (c[5] - c[1]) - (c[3] - c[1]) * (c[4] - c[0]) < 0 ? -1 : 1;
  for (let i = 0; i < 6; i += 2) {
    const j = i === 4 ? 0 : i + 2;
    const ex = c[j] - c[i], ez = c[j + 1] - c[i + 1];
    const px = x - c[i], pz = z - c[i + 1];
    const t = Math.min(1, Math.max(0, (px * ex + pz * ez) / Math.max(1e-12, ex * ex + ez * ez)));
    const dx = px - ex * t, dz = pz - ez * t;
    const d = dx * dx + dz * dz;
    if ((ex * pz - ez * px) * turn < 0) inside = false;
    if (d < best) {
      best = d;
      n.x = dx;
      n.z = dz;
      if (d < 1e-14) {
        n.x = ez * turn;
        n.z = -ex * turn;
      }
    }
  }
  const l = Math.sqrt(n.x * n.x + n.z * n.z) || 1;
  const way = inside && best >= 1e-14 ? -1 : 1;
  n.x *= way / l;
  n.z *= way / l;
  return Math.sqrt(best) * (inside ? -1 : 1);
}

/** Signed distance to one solid; the outward normal goes in `out`. */
export function solidDistance(s: Solid, x: number, y: number, z: number, out: Vec3): number {
  if (s.shape === 'capsule') {
    const dx = s.bx - s.ax, dy = s.by - s.ay, dz = s.bz - s.az;
    const len2 = dx * dx + dy * dy + dz * dz;
    const t = len2 < 1e-12 ? 0 : Math.min(1, Math.max(0, ((x - s.ax) * dx + (y - s.ay) * dy + (z - s.az) * dz) / len2));
    set(out, x - (s.ax + dx * t), y - (s.ay + dy * t), z - (s.az + dz * t));
    const d = Math.sqrt(out.x * out.x + out.y * out.y + out.z * out.z);
    if (d > 1e-9) set(out, out.x / d, out.y / d, out.z / d);
    else set(out, 0, 1, 0);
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
    const ax = lx / s.rx, ay = ly / s.ry, az = lz / s.rz;
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    set(n, ax / s.rx, ay / s.ry, az / s.rz);
    const k1 = Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z);
    d = k1 < 1e-9 ? -Math.min(s.rx, s.ry, s.rz) : (k0 * (k0 - 1)) / k1;
    normalize(n);
  } else if (s.corners !== undefined) {
    const flat = triangleDistance(s.corners, lx, lz);
    const deep = Math.abs(ly) - s.hy;
    const over = ly < 0 ? -1 : 1;
    if (flat > 0 && deep > 0) {
      d = Math.sqrt(flat * flat + deep * deep);
      set(n, (n.x * flat) / d, (over * deep) / d, (n.z * flat) / d);
    } else if (flat > deep) {
      d = flat;
      n.y = 0;
    } else {
      d = deep;
      set(n, 0, over, 0);
    }
    d -= s.round;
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

/** A hollow under the ground: a nest. */
export interface Hollowed {
  /** So deep that the ground above it doesn't matter. */
  isDeep(wx: number, height: number, wz: number): boolean;
  /** `hit` holds the nearest ground as if it were whole: cut the hollow out of it. */
  carve(at: WorldPoint, height: number, hit: SurfaceHit): void;
  /** The floor straight down from a height, or null where that is the ground. */
  floorUnder(wx: number, from: number, wz: number, ground: number): number | null;
}

export interface GroundSource {
  heightAt(at: WorldPoint): number;
  kindAt?(at: WorldPoint): SurfaceKind;
  readonly nest?: Hollowed | null;
  /** A second hollow: a worm's tunnel. */
  readonly burrow?: Hollowed | null;
}

/** How far into the soil a point deep under the ground is said to be, cm. */
const BURIED = -50;

/**
 * True when a solid is certainly farther than `best`, from a ball drawn round
 * it. Pebbles are always measured: their distance is an estimate, and this
 * mustn't overrule it.
 */
function beyond(s: Solid, x: number, y: number, z: number, best: number): boolean {
  let dx: number, dy: number, dz: number, r: number;
  if (s.shape === 'slab') {
    dx = x - s.x;
    dy = y - s.y;
    dz = z - s.z;
    r = Math.sqrt(s.hx * s.hx + s.hy * s.hy + s.hz * s.hz) + s.round;
  } else if (s.shape === 'capsule') {
    dx = x - (s.ax + s.bx) * 0.5;
    dy = y - (s.ay + s.by) * 0.5;
    dz = z - (s.az + s.bz) * 0.5;
    const lx = s.bx - s.ax, ly = s.by - s.ay, lz = s.bz - s.az;
    r = Math.sqrt(lx * lx + ly * ly + lz * lz) * 0.5 + (s.ra > s.rb ? s.ra : s.rb);
  } else return false;
  const far = best + r;
  return far > 0 && dx * dx + dy * dy + dz * dz >= far * far;
}

/** The same for one of any shape, and only when it is as far off as `within` whichever way it is turned. */
function isAway(s: Solid, x: number, y: number, z: number, within: number): boolean {
  if (s.shape !== 'ellipsoid') return beyond(s, x, y, z, within);
  return Math.hypot(x - s.x, y - s.y, z - s.z) - Math.max(s.rx, s.ry, s.rz) > within;
}

/** The terrain and the solids together, answering as one. */
export class CombinedSurface implements SurfaceWorld {
  private readonly few: Solid[] = [];
  private spot: CombinedSurface | null = null;
  private readonly probe = v3();
  private readonly beside = { wx: 0, wz: 0 };

  constructor(
    private readonly ground: GroundSource,
    private readonly solids: SolidSource | null,
    private readonly water: (at: WorldPoint) => number | null = () => null,
    /** How far out solids are asked for, cm. */
    private readonly reach = 3,
  ) {}

  groundAt(at: WorldPoint, from?: number): number {
    const height = this.ground.heightAt(at);
    if (from === undefined) return height;
    const { nest, burrow } = this.ground;
    return nest?.floorUnder(at.wx, from, at.wz, height) ?? burrow?.floorUnder(at.wx, from, at.wz, height) ?? height;
  }

  waterAt(at: WorldPoint): number | null {
    return this.water(at);
  }

  about(at: WorldPoint, height: number, within: number): Pick<SurfaceWorld, 'nearest'> {
    const { few, solids, reach } = this;
    few.length = 0;
    if (solids !== null) for (const s of solids.solidsNear(at, height, Math.max(reach, within))) if (!isAway(s, at.wx, height, at.wz, within)) few.push(s);
    return (this.spot ??= new CombinedSurface(this.ground, { solidsNear: () => few }, this.water, reach));
  }

  /** The ground a little way off. One point is reused, so asking makes no garbage. */
  private heightBeside(at: WorldPoint, dx: number, dz: number): number {
    this.beside.wx = at.wx + dx;
    this.beside.wz = at.wz + dz;
    return this.ground.heightAt(this.beside as WorldPoint);
  }

  nearest(at: WorldPoint, height: number, out: SurfaceHit): SurfaceHit {
    const nest = this.ground.nest ?? null;
    if (nest !== null && nest.isDeep(at.wx, height, at.wz)) {
      set(out.normal, 0, 1, 0);
      out.distance = BURIED;
      out.kind = 'soil';
    } else {
      // The ground as a gentle slope: the height gap, shortened by how steep it is.
      const e = 0.1;
      const h = this.ground.heightAt(at);
      const gx = (this.heightBeside(at, e, 0) - this.heightBeside(at, -e, 0)) / (2 * e);
      const gz = (this.heightBeside(at, 0, e) - this.heightBeside(at, 0, -e)) / (2 * e);
      normalize(set(out.normal, -gx, 1, -gz));
      out.distance = (height - h) * out.normal.y;
      out.kind = this.ground.kindAt?.(at) ?? 'soil';
    }
    nest?.carve(at, height, out);
    this.ground.burrow?.carve(at, height, out);
    if (this.solids !== null) {
      const near = this.solids.solidsNear(at, height, this.reach);
      for (let i = 0; i < near.length; i += 1) {
        const s = near[i];
        if (beyond(s, at.wx, height, at.wz, out.distance)) continue;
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
