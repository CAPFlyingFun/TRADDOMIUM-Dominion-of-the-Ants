/**
 * STRAIGHT ACROSS WHAT LIES ABOUT: up onto a leaf, over a stick, down the far side of a stone, always on top of it.
 *
 * Her own feet (`ants/motion.ts`) take her round every edge there is, and so round a leaf's rim to its underside, where "on" is the way back.
 * That is right for somebody who is steered. Whoever only wants to get across it looks for what is uppermost a little farther on, as high up as she
 * can reach, and goes there: up in front of an edge, and from one down to what is under it. She never gets farther in a tick than she can walk in it.
 *
 * What hangs higher than she can reach she goes under. What stands higher than `HIGH`, a stem or a trunk or a rock, she goes round, and a drop of water too.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { cross, dot, normalize, set, v3, type Vec3 } from '../vec';

/** cm over the ground: as high as this a thing only lies there, and is climbed over. */
export const HIGH = 3;
/** Body lengths: how high up she reaches from where she stands, how much of that she needs under something, and how far ahead she looks for what is in her way. */
const REACH = 1.2, STOOPS = 0.4, LOOKS = 0.6;
/** And how much farther on, each so many times that, she looks whether it only begins low: a big stone's side leans back. */
const BEHIND = [1, 3, 5, 8] as const;
/** cm: no more than this and it is only the ground, which is never quite even. */
const LIES = 0.06;
/** cm: as near as this she is on it, and as far below the ground there is a hole. */
const TOUCHES = 0.008, HOLE = 0.12;
/** 1/s: how fast her body comes round to the way she goes. */
const TURNS = 14;
/** How straight up a surface looks, for her to lie as it does. Steeper than that she is going up it or down it. */
const FLAT = 0.35;

const hit = newHit(), on = v3(), stands = v3(), goes = v3();

/** How high the uppermost is there, for one who looks from so high up. `Infinity`: something goes up higher than that. `NaN`: there is a hole. What it is is in `hit`. */
function top(surface: SurfaceWorld, at: WorldPoint, from: number): number {
  const ground = surface.groundAt(at);
  let y = Math.max(from, ground + LIES);
  for (let i = 0; i < 16; i += 1) {
    const { distance: d } = surface.nearest(at, y, hit);
    if (d < TOUCHES) return i === 0 && from > ground + LIES ? Infinity : y - d;
    if (y < ground - HOLE) return NaN;
    y -= d;
  }
  return y;
}

/** Is there something to climb over, where she is or a little farther on? `way`: over the ground, one long. */
export function isLittered(surface: SurfaceWorld, { at, height, up }: AntBody, way: Vec3, length: number): boolean {
  if (up.y < 0.7 || height - surface.groundAt(at) > LIES) return true;
  const there = world(at.wx + way.x * length * LOOKS, at.wz + way.z * length * LOOKS);
  return top(surface, there, height + length * REACH) - surface.groundAt(there) > LIES;
}

/** Is there no ground there, but the mouth of a nest or of a worm's tunnel? */
export function isHole(surface: SurfaceWorld, at: WorldPoint): boolean {
  return Number.isNaN(top(surface, at, surface.groundAt(at) + LIES));
}

/** Does something higher than she climbs over stand there? */
export const isBlocked = (surface: SurfaceWorld, at: WorldPoint, room: number): boolean => surface.nearest(at, surface.groundAt(at) + HIGH, hit).distance < room;

/** Is what is before her more than she climbs over, there or behind its edge? */
function isTall(surface: SurfaceWorld, { x: wx, y: height, z: wz }: Vec3, from: number, length: number): boolean {
  const ahead = (k: number): WorldPoint => world(wx + goes.x * length * LOOKS * k, wz + goes.z * length * LOOKS * k), at = ahead(1);
  const y = top(surface, at, from), ground = surface.groundAt(at);
  if (hit.kind === 'drop' && !(y <= ground + LIES)) return true;
  if (y !== Infinity) return y - ground > HIGH && y > height;
  const { x, z } = hit.normal, tall = BEHIND.some((k) => isBlocked(surface, ahead(k), length * 0.2));
  // Round it by the side she looks at.
  set(hit.normal, x, 0, z);
  return tall;
}

/** She goes so far that way, cm. `to`, `up` and `forward` hold where she is and how she lies, and then where she is and how she lies after it. */
export function clamber(surface: SurfaceWorld, way: Vec3, far: number, length: number, dt: number, to: Vec3, up: Vec3, forward: Vec3): void {
  const { x: x0, y: y0, z: z0 } = to, here = world(x0, z0), from = to.y + length * REACH, look = length * LOOKS;
  set(goes, way.x, 0, way.z);
  if (isTall(surface, to, from, length)) {
    normalize(set(on, hit.normal.x, 0, hit.normal.z), { x: -goes.x, y: 0, z: -goes.z });
    const into = Math.min(0, dot(goes, on));
    set(goes, goes.x - on.x * into, 0, goes.z - on.z * into);
    // Right at it: to her right.
    if (Math.hypot(goes.x, goes.z) < 0.35) set(goes, on.z, 0, -on.x);
    normalize(set(goes, goes.x + on.x * 0.25, 0, goes.z + on.z * 0.25), way);
  }
  const next = world(to.x + goes.x * far, to.z + goes.z * far);
  let y = NaN;
  // Under something already: on under it, where there is room for more than this one step.
  const under = to.y + length * STOOPS;
  if (top(surface, here, from) > under && [1, 2.5].every((k) => Number.isFinite(top(surface, world(to.x + goes.x * look * k, to.z + goes.z * look * k), under)))) {
    y = top(surface, next, under);
    // Right under a side that leans out over her, out from under it is down, and not up over all of it.
    if (y === Infinity) y = top(surface, next, to.y);
  }
  if (!Number.isFinite(y)) y = top(surface, next, from);
  if (y === Infinity) y = from;
  else if (Number.isNaN(y)) y = to.y;
  // Up and down take their time as well as on.
  const rise = y - to.y, k = Math.min(1, far / Math.max(1e-6, Math.hypot(far, rise)));
  normalize(set(on, goes.x * far, rise, goes.z * far), goes);
  set(to, to.x + goes.x * far * k, to.y + rise * k, to.z + goes.z * far * k);
  const { distance: d, normal: n } = surface.nearest(world(to.x, to.z), to.y, hit), flat = Math.hypot(n.x, n.z);
  // Never into it.
  if (d < 0 && n.y > FLAT) set(to, to.x - n.x * d, to.y - n.y * d, to.z - n.z * d);
  else if (d < 0 && flat > FLAT) {
    const out = Math.min(far * 0.8, -d / flat) / flat;
    set(to, to.x + n.x * out, to.y, to.z + n.z * out);
  }
  // And no farther than she can walk, or she would seem to leap out of it.
  const went = Math.hypot(to.x - x0, to.y - y0, to.z - z0), most = far * 1.15;
  if (went > most) set(to, x0 + ((to.x - x0) * most) / went, y0 + ((to.y - y0) * most) / went, z0 + ((to.z - z0) * most) / went);
  if (Math.abs(d) < length * 0.2 && n.y > FLAT) set(stands, n.x, n.y, n.z);
  else normalize(cross(stands, set(stands, -goes.z, 0, goes.x), on));
  const turn = 1 - Math.exp(-dt * TURNS);
  set(up, up.x + (stands.x - up.x) * turn, up.y + (stands.y - up.y) * turn, up.z + (stands.z - up.z) * turn);
  set(forward, forward.x + (on.x - forward.x) * turn, forward.y + (on.y - forward.y) * turn, forward.z + (on.z - forward.z) * turn);
}
