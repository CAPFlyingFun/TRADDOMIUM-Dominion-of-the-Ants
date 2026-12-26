/**
 * WHAT IS LEFT OF A DEAD WORM: how each of its joints lies, how thick it still is there, and where it ends. It lies as it came to
 * lie (`harvest/carcass.ts`) and gets thinner where something is taken off it (`harvest/parts.ts`). Where a part is gone the
 * body ends on both sides of the gap, in the round. What is drawn of it, stood on and bitten are these same joints.
 *
 * Pure.
 */
import { keepAt } from '../../harvest/parts';
import type { Bite } from '../../harvest/contract';
import { WORM } from '../../settings';
import { v3, type Vec3 } from '../../vec';
import { radiusAt } from './body';
import { GIVES } from './crawl';

/** One end of a stretch that is left: its middle, the way out of it, and how thick it is there, cm. */
export interface End {
  readonly at: Vec3;
  readonly out: Vec3;
  readonly r: number;
}

/** A place on it, and its middle there with how far round that goes, cm. */
export interface Spot extends Bite {
  readonly middle: Vec3;
  readonly round: number;
}

/** From one place where jaws can get at it to the next, joints, and thinner than this, cm, there is nothing to get at. */
const EVERY = 2, THIN = 0.02;

export class Remnant {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly z: Float64Array;
  readonly r = new Float64Array(WORM.joints);
  readonly swell = new Float64Array(WORM.joints).fill(1);
  readonly roll = new Float64Array(WORM.joints);
  ends: readonly End[] = [];
  spots: readonly Spot[] = [];

  /** `lies`: the middle of every joint, x = wx, y = height, z = wz. */
  constructor(private readonly lies: readonly Vec3[], readonly size: number) {
    this.x = Float64Array.from(lies, (p) => p.x);
    this.y = Float64Array.from(lies, (p) => p.y);
    this.z = Float64Array.from(lies, (p) => p.z);
    this.wear([]);
  }

  get length(): number {
    return WORM.long * this.size;
  }

  /** So much is left of every part, 0..1. None: it is whole. */
  wear(shares: readonly number[]): void {
    const { lies, x, y, z, r, swell, size } = this, n = WORM.joints, ends: End[] = [], spots: Spot[] = [], is = (i: number): boolean => swell[i] > 0;
    for (let i = 0; i < n; i += 1) {
      const s = i / (n - 1), whole = radiusAt(s) * size;
      swell[i] = shares.length === 0 ? 1 : keepAt(shares, s);
      r[i] = whole * swell[i];
      x[i] = lies[i].x;
      // It lies on the ground still, however thin it is.
      y[i] = lies[i].y - (whole - r[i]) * (1 - GIVES);
      z[i] = lies[i].z;
    }
    for (let i = 0; i < n; i += 1) {
      if (is(i)) {
        if (i % EVERY === 1 && r[i] > THIN) spots.push({ at: v3(x[i], y[i] + r[i], z[i]), out: v3(0, 1, 0), along: i / (n - 1), middle: v3(x[i], y[i], z[i]), round: r[i] });
        for (const way of [-1, 1]) if (i + way >= 0 && i + way < n && !is(i + way)) ends.push({ at: v3(x[i], y[i], z[i]), out: this.outAt(i, way), r: r[i] });
        continue;
      }
      // What is gone is gathered in the nearest end, and nothing is seen of it.
      for (let d = 1; d < n; d += 1) {
        const near = is(i - d) ? i - d : is(i + d) ? i + d : -1;
        if (near < 0) continue;
        const out = this.outAt(near, Math.sign(i - near)), high = lies[near].y - (radiusAt(near / (n - 1)) * size - r[near]) * (1 - GIVES);
        x[i] = lies[near].x + out.x * d * 1e-3;
        y[i] = high + out.y * d * 1e-3;
        z[i] = lies[near].z + out.z * d * 1e-3;
        break;
      }
    }
    this.ends = ends;
    this.spots = spots;
  }

  /** From one joint to the next. */
  private outAt(i: number, way: number): Vec3 {
    const { lies } = this, a = lies[i], b = lies[i + way], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = Math.hypot(x, y, z) || 1;
    return v3(x / l, y / l, z / l);
  }
}
