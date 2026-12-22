/** Turning directions about each other. Pure. */
import { rotateBetween } from '../../engine/creatures/surface';
import { cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';

const c = v3();
const axis = v3();

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export const angleBetween = (a: Vec3, b: Vec3): number => Math.acos(clamp(dot(a, b), -1, 1));

/** Turn `v` in place about a unit axis. */
export function rotateAbout(v: Vec3, about: Vec3, angle: number): Vec3 {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const along = dot(v, about) * (1 - cos);
  cross(c, about, v);
  return set(v, v.x * cos + c.x * sin + about.x * along, v.y * cos + c.y * sin + about.y * along, v.z * cos + c.z * sin + about.z * along);
}

/**
 * Carry `v` round by the shortest turn that takes `from` onto `to`. Opposite
 * directions have no shortest turn, so the caller says which way to roll over.
 */
export function carry(v: Vec3, from: Vec3, to: Vec3, rollAbout: Vec3): Vec3 {
  return dot(from, to) < -0.999 ? rotateAbout(v, rollAbout, Math.PI) : (rotateBetween(from, to, v, v) as Vec3);
}

/** Make `forward` a unit vector at right angles to the unit `up`. `spare` is used when it has nothing left. */
export function square(forward: Vec3, up: Vec3, spare: Vec3): Vec3 {
  tangent(forward, forward, up);
  if (dot(forward, forward) < 1e-6) tangent(forward, spare, up);
  if (dot(forward, forward) < 1e-6) tangent(forward, Math.abs(up.x) < 0.7 ? v3(1, 0, 0) : v3(0, 0, 1), up);
  return normalize(forward);
}

/**
 * Ease the frame (`up`, `forward`) toward a new up by share `k` of the way, at
 * most `most` radians. `forward` is carried along, so she rolls over the edge
 * instead of spinning on it. From exactly upside down she rolls about `rollAbout`.
 */
export function easeUp(up: Vec3, forward: Vec3, to: Vec3, k: number, most: number, rollAbout: Vec3): void {
  const angle = angleBetween(up, to);
  if (angle < 1e-5) return;
  const step = Math.min(angle * k, most);
  cross(axis, up, to);
  if (dot(axis, axis) < 1e-5) set(axis, rollAbout.x, rollAbout.y, rollAbout.z);
  normalize(axis);
  rotateAbout(up, axis, step);
  rotateAbout(forward, axis, step);
  normalize(up);
}
