/**
 * SEVERAL ANTS ON ONE THING, as real ones bring home what none of them could
 * alone (Joshua, 2026-12-24).
 *
 * Each has her STATION: where on the thing her jaws are, and which way she faces
 * it. The first who took hold steers. The thing lies flat between them, just off
 * the ground, and goes where she goes; everybody else goes where the thing goes,
 * forward, sideways or backward, with her feet on whatever is under her. All of
 * it follows from the stations and from where the first one is, so it is worked
 * out afresh on every phone, and nobody ever trails behind what she carries.
 *
 * Their strengths add up. While that isn't enough the thing stays where it lies,
 * and they stand round it holding on.
 *
 * HER JAWS CLOSE FROM SIDE TO SIDE here too (`hold.ts`): along a twig she stands
 * 45 degrees off it at the most and turns her head the rest of the way, and for
 * something flat she tilts her head.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import type { AntPose } from '../ants/body';
import { square } from '../ants/turn';
import { inward, nearestOn, outward, type Load, type Place } from '../ground/load';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { BALL, STICK } from '../ground/things';
import { copy, cross, dot, normalize, set, v3, type Vec3 } from '../vec';
import { HALF, thinWay } from './hold';

/** Her place at a thing. */
export interface Station {
  /** Where her jaws are, in the thing's own frame, cm. */
  readonly grip: Vec3;
  /** Which way she faces, rad: 0 along the thing's own z, and on toward its x (its x as seen with this side up). */
  readonly facing: number;
  /** 1 with the side up it was made with, −1 upside down. The first one's counts for all. */
  readonly over: 1 | -1;
}

/** An ant's own measures, cm: how high her mouth is, how far her neck is ahead of her middle, and her mouth of her neck. */
export interface Gauge {
  readonly length: number;
  readonly height: number;
  readonly neck: number;
  readonly jaw: number;
}

/** How far a thing is carried clear of the ground, body lengths. */
const CLEAR = 0.1;
/** How far off her feet may find something to stand on, body lengths. Farther, she hangs on. */
const FOOTHOLD = 1.2;

const a = v3(), b = v3(), f = v3(), left = v3(), straight = v3();
const hit = newHit();
const WORLD_UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 });

const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** How her head is turned and tilted at her station, rad. */
export function headAt(load: Load, { facing }: Station): { readonly yaw: number; readonly roll: number } {
  if (load.form === STICK) {
    // Her head comes round until it points along the twig, whichever way that is nearer.
    const off = wrap(facing), yaw = Math.abs(off) <= Math.PI / 2 ? -off : wrap(Math.PI - off);
    return { yaw, roll: -yaw };
  }
  const thin = load.form === BALL ? thinWay(load) : WORLD_UP;
  return { yaw: 0, roll: thin !== null && Math.abs(thin.y) > 0.5 ? HALF : 0 };
}


/** The lowest of it with that side up, below its middle, cm (negative). */
function lowest(load: Load, over: number): number {
  let low = 0;
  for (let i = 1; i < load.points.length; i += 3) low = Math.min(low, load.points[i] * over);
  return low;
}

/** How high its middle is carried over what the first one stands on. */
const carriedAt = (load: Load, { grip, over }: Station, g: Gauge): number => Math.max(g.height - grip.y * over, CLEAR * g.length - lowest(load, over));

/**
 * Her station, for taking hold at `grip` of a thing that is at `place`. `over`: which side the others have up. What lies was laid by
 * its weight, so that says which side is up, and not she: she may be hanging under it.
 */
export function stationFor(load: Load, place: Pick<Place, 'up' | 'forward'>, grip: Vec3, her: Pick<Place, 'up' | 'forward'>, over?: 1 | -1): Station {
  const side = over ?? ((Math.abs(place.up.y) > 0.3 ? place.up.y : dot(place.up, her.up)) >= 0 ? 1 : -1);
  inward(place, her.forward, a);
  let facing = Math.atan2(a.x * side, a.z);
  if (load.form === STICK) {
    const along = Math.abs(facing) <= Math.PI / 2 ? 0 : Math.PI, off = wrap(facing - along);
    facing = wrap(along + Math.max(-HALF, Math.min(HALF, off)));
  }
  return { grip: copy(v3(), grip), facing, over: side };
}

/** From between her feet to her mouth, along what she stands on: into `f` her forward, and into `out` the way there. */
function toMouth(up: Vec3, forward: Vec3, yaw: number, g: Gauge, out: Vec3): Vec3 {
  cross(left, up, forward);
  const ahead = g.neck + g.jaw * Math.cos(yaw), aside = g.jaw * Math.sin(yaw);
  return set(out, forward.x * ahead + left.x * aside, forward.y * ahead + left.y * aside, forward.z * ahead + left.z * aside);
}

/** Where the thing is, by where the first of them is. */
export function carriedBy(load: Load, st: Station, her: Pick<AntPose, 'at' | 'height' | 'up' | 'forward'>, g: Gauge, out: Place): Place {
  const { up, forward } = her, cos = Math.cos(st.facing), sin = Math.sin(st.facing);
  toMouth(up, forward, headAt(load, st).yaw, g, a);
  set(out.up, up.x * st.over, up.y * st.over, up.z * st.over);
  set(out.forward, forward.x * cos - left.x * sin, forward.y * cos - left.y * sin, forward.z * cos - left.z * sin);
  square(out.forward, out.up, forward);
  outward(out, set(b, st.grip.x, 0, st.grip.z), b);
  const h = carriedAt(load, st, g);
  out.wx = her.at.wx + a.x - b.x + up.x * h;
  out.height = her.height + a.y - b.y + up.y * h;
  out.wz = her.at.wz + a.z - b.z + up.z * h;
  return out;
}

/** Where somebody stands. */
export interface Stand {
  wx: number;
  height: number;
  wz: number;
  readonly up: Vec3;
  readonly forward: Vec3;
}
export const newStand = (): Stand => ({ wx: 0, height: 0, wz: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1) });

/** The spot at her station that is on the ground as it is, or false where there is nothing for her feet. Turns `out.up` out of it. */
function setDown(out: Stand, up: Vec3, ground: SurfaceWorld, most: number): boolean {
  const { wx, height, wz } = out;
  // The second question sets her feet exactly.
  for (let i = 0; i < 2; i += 1) {
    ground.nearest(world(out.wx, out.wz), out.height, hit);
    const { distance, normal } = hit;
    if (Math.abs(distance) > most || dot(normal, up) < 0.2) {
      Object.assign(out, { wx, height, wz });
      return false;
    }
    out.wx -= normal.x * distance;
    out.height -= normal.y * distance;
    out.wz -= normal.z * distance;
    if (i === 1) copy(out.up, normal);
  }
  return true;
}

/**
 * Where one of the others stands, by where the thing is: with her jaws at her grip, and her feet on what is under her.
 * `ground`: what there is to stand on, or null where there is nothing (in the air, afloat).
 */
export function standAt(load: Load, st: Station, place: Place, over: 1 | -1, g: Gauge, ground: SurfaceWorld | null, out: Stand): Stand {
  const up = set(out.up, place.up.x * over, place.up.y * over, place.up.z * over);
  const cos = Math.cos(st.facing), sin = Math.sin(st.facing), ahead = place.forward;
  cross(left, up, ahead);
  set(f, ahead.x * cos + left.x * sin, ahead.y * cos + left.y * sin, ahead.z * cos + left.z * sin);
  copy(out.forward, f);
  toMouth(up, out.forward, headAt(load, st).yaw, g, a);
  outward(place, st.grip, b);
  out.wx = place.wx + b.x - a.x - up.x * g.height;
  out.height = place.height + b.y - a.y - up.y * g.height;
  out.wz = place.wz + b.z - a.z - up.z * g.height;
  if (ground === null) return out;
  copy(straight, up);
  if (!setDown(out, straight, ground, FOOTHOLD * g.length) && straight.y > 0.5) {
    // Something else is nearer than the ground, or she is under it: then the ground itself.
    out.height = ground.groundAt(world(out.wx, out.wz), out.height);
    if (!setDown(out, straight, ground, g.length)) copy(out.up, WORLD_UP);
  }
  normalize(out.up);
  square(out.forward, out.up, f);
  return out;
}

/** Ants side by side at a thing keep this far apart, from the middle of one to the middle of the next, body lengths; and this when there is no more room than that. */
export const ELBOW = 0.46, SQUEEZED = 0.27;
/** This many ways round a pebble are tried. */
const ROUND = 24;

/** Where the middle of an ant at a station is, seen from above with that side up, cm from the thing's own middle. */
export function middleOf(load: Load, st: Station, g: Gauge, out: Vec3): Vec3 {
  const { yaw } = headAt(load, st), ahead = g.neck + g.jaw * Math.cos(yaw), aside = g.jaw * Math.sin(yaw), cos = Math.cos(st.facing), sin = Math.sin(st.facing);
  return set(out, st.grip.x * st.over - sin * ahead - cos * aside, 0, st.grip.z - cos * ahead + sin * aside);
}

/** All the places round a thing that an ant could take, for something that looks for one by itself. */
export function stationsRound(load: Load, over: 1 | -1, g: Gauge): Station[] {
  const out: Station[] = [], low = lowest(load, over), y = Math.min(0, low + g.height) * over;
  const add = (x: number, z: number, facing: number): void => {
    const grip = v3();
    nearestOn(load, set(a, x * over, y, z), grip);
    out.push({ grip, facing: wrap(facing), over });
  };
  if (load.form === STICK) {
    const end = load.size, step = Math.max(ELBOW * g.length, end / 6);
    add(0, -end * 2, 0);
    add(0, end * 2, Math.PI);
    // Along either side, some headed one way and some the other.
    for (let z = 0; z < end * 0.9; z += step) for (const s of z === 0 ? [1] : [1, -1]) for (const side of [1, -1]) add(side * end * 0.2, z * s, -side * (s > 0 ? Math.PI - HALF : HALF));
  } else for (let i = 0; i < ROUND; i += 1) {
    const way = (i / ROUND) * 2 * Math.PI;
    add(Math.sin(way) * load.size * 2, Math.cos(way) * load.size * 2, way + Math.PI);
  }
  return out;
}

/** How much room there is at a station, from her middle to that of the nearest of `taken`, cm, or 0 when somebody is nearer than `elbow`. */
export function roomAt(load: Load, st: Station, g: Gauge, taken: readonly { readonly station: Station; readonly gauge: Gauge }[], elbow = ELBOW): number {
  let room = Infinity;
  middleOf(load, st, g, a);
  for (const t of taken) {
    middleOf(load, t.station, t.gauge, b);
    const apart = Math.hypot(a.x - b.x, a.z - b.z);
    if (apart < elbow * Math.max(g.length, t.gauge.length) || Math.hypot(st.grip.x - t.station.grip.x, st.grip.y - t.station.grip.y, st.grip.z - t.station.grip.z) < 0.08 * g.length) return 0;
    room = Math.min(room, apart);
  }
  return room;
}
