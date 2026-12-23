/**
 * WHICH WAY IS UP FOR THE CAMERA, and which way is ahead.
 *
 * Two unit vectors at right angles. A drag turns `ahead` about `up`. When she
 * climbs, `up` swings over by the shortest way and carries `ahead` with it, the
 * way a hand carries a plate, so there is no pole to flip at and no angle to
 * wrap: walking up a wall and out along a ceiling is one smooth turn.
 *
 * Pure.
 */
import { copy, cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';

const DEG = Math.PI / 180;
/** Slopes gentler than this don't tip the view at all; past the second it tips fully. */
export const IGNORE_TILT = 30 * DEG;
export const FULL_TILT = 70 * DEG;
/** Seconds. How long her own up is averaged over: a pebble's front and back cancel out. */
const AVERAGE = 0.2;
/** Seconds the view takes to close most of the gap, and the fastest it may swing, radians a second. */
const SETTLE = 0.22;
const FASTEST = 3.6;
/** On a wall or ceiling the view lets her rock this much before it follows. */
const ROCKING = 7 * DEG;

const WORLD_UP: Readonly<Vec3> = Object.freeze(v3(0, 1, 0));

const axis = v3();
const spun = v3();
const flat = v3();

/** Turn `v` by `angle` about the unit vector `about`, in place. */
export function spin(v: Vec3, about: Readonly<Vec3>, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  cross(spun, about, v);
  const d = dot(about, v) * (1 - c);
  return set(v, v.x * c + spun.x * s + about.x * d, v.y * c + spun.y * s + about.y * d, v.z * c + spun.z * s + about.z * d);
}

export const angleBetween = (a: Readonly<Vec3>, b: Readonly<Vec3>): number => Math.acos(Math.min(1, Math.max(-1, dot(a, b))));

/** 0 on open ground, 1 on a wall or ceiling: how much of her tilt the view should take on. */
export function tiltShare(tilt: number): number {
  const t = Math.min(1, Math.max(0, (tilt - IGNORE_TILT) / (FULL_TILT - IGNORE_TILT)));
  return t * t * (3 - 2 * t);
}

export class ViewFrame {
  readonly up = v3(0, 1, 0);
  readonly ahead = v3(0, 0, 1);
  /** Her own up, averaged over the last moment. Not unit: it shortens while she rocks about. */
  private readonly mean = v3(0, 1, 0);
  private readonly want = v3(0, 1, 0);
  private share = 0;

  /** Turn the view left (positive) or right about its own up. */
  turn(angle: number): void {
    if (angle === 0) return;
    spin(this.ahead, this.up, angle);
    this.tidy();
  }

  /** Start here: standing with this up, looking this way. */
  face(up: Readonly<Vec3>, ahead: Readonly<Vec3>): void {
    copy(this.mean, up);
    this.aimFor();
    this.swing(Math.PI);
    copy(this.up, this.want);
    normalize(tangent(flat, ahead, this.up), this.ahead);
    copy(this.ahead, flat);
  }

  /** Ease toward her up. Give the world's up while she's in the air or the water. `haste` above 1 is for when she can't be seen from here. */
  settle(up: Readonly<Vec3>, seconds: number, haste = 1): void {
    const dt = seconds * haste;
    const k = 1 - Math.exp(-dt / AVERAGE);
    set(this.mean, this.mean.x + (up.x - this.mean.x) * k, this.mean.y + (up.y - this.mean.y) * k, this.mean.z + (up.z - this.mean.z) * k);
    this.aimFor();
    const gap = angleBetween(this.up, this.want) - ROCKING * this.share;
    if (gap <= 1e-6) return;
    this.swing(Math.min(gap * (1 - Math.exp(-dt / SETTLE)), FASTEST * dt));
  }

  /** The way the camera faces, its right, and the top of the picture, for a tilt down of `pitch` radians. */
  directions(pitch: number, look: Vec3, right: Vec3, top?: Vec3): void {
    const c = Math.cos(pitch);
    const s = Math.sin(pitch);
    const { up, ahead } = this;
    set(look, ahead.x * c - up.x * s, ahead.y * c - up.y * s, ahead.z * c - up.z * s);
    cross(right, ahead, up);
    if (top !== undefined) set(top, ahead.x * s + up.x * c, ahead.y * s + up.y * c, ahead.z * s + up.z * c);
  }

  /** Where the view's up should end: the world's own, or hers, or on a steep bank something between. */
  private aimFor(): void {
    const long = Math.hypot(this.mean.x, this.mean.y, this.mean.z);
    // Half way through a somersault there is no telling. Keep the last answer.
    if (long < 0.25) return;
    set(this.want, this.mean.x / long, this.mean.y / long, this.mean.z / long);
    const tilt = angleBetween(WORLD_UP, this.want);
    this.share = tiltShare(tilt);
    if (this.share >= 1) return;
    cross(axis, WORLD_UP, this.want);
    normalize(axis, this.ahead);
    set(this.want, 0, 1, 0);
    if (this.share > 0) spin(this.want, axis, tilt * this.share);
  }

  /** Swing `up` toward `want` by at most `angle`, carrying `ahead` along. */
  private swing(angle: number): void {
    const gap = angleBetween(this.up, this.want);
    if (gap < 1e-6) return;
    cross(axis, this.up, this.want);
    if (Math.hypot(axis.x, axis.y, axis.z) < 1e-4) {
      // Straight over, as when she drops off a ceiling: pitch, never roll.
      cross(axis, this.ahead, this.up);
    }
    normalize(axis);
    const by = Math.min(angle, gap);
    spin(this.up, axis, by);
    spin(this.ahead, axis, by);
    if (by === gap) copy(this.up, this.want);
    this.tidy();
  }

  /** Rounding would creep in over an hour of play. */
  private tidy(): void {
    normalize(this.up);
    tangent(flat, this.ahead, this.up);
    normalize(flat, this.ahead);
    copy(this.ahead, flat);
  }
}
