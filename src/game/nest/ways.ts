/**
 * THE WAY THROUGH A NEST: from anywhere in it to anywhere else, along the middle of its tunnels, the shortest there is.
 * That is what a trail of scent is laid along (`trail/`), and how far it says it still is.
 *
 * Centimetres, from the middle of the nest like the plan it is made from.
 *
 * Pure.
 */
import { v3, type Vec3 } from '../vec';
import type { Hollow } from './hollow';
import type { NestPlan } from './plan';

/** Two tunnels meet where the end of one is no farther than this from the other, cm. */
const MEETS = 3;
/** She sees along here: nothing in the way this wide, cm, looked at so often, and no farther than that. */
const CLEAR = 0.45, LOOKS = 0.6, SIGHT = 14;

const n = v3();
const far = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class NestWays {
  private readonly at: Vec3[] = [];
  private readonly next: { readonly to: number; readonly far: number }[][] = [];

  constructor(plan: NestPlan, private readonly hollow: Hollow) {
    const ends: number[] = [], tunnelOf: number[] = [];
    plan.tunnels.forEach(({ points }, tunnel) => {
      // What lies out in the air beyond a mouth is no part of the way.
      const from = plan.mouths.some((m) => points.length > 1 && far(m.at, points[1]) < 1e-6) ? 1 : 0;
      points.slice(from).forEach((p, i, all) => {
        const k = this.at.push(p) - 1;
        this.next.push([]);
        tunnelOf.push(tunnel);
        if (i > 0) this.join(k - 1, k);
        if (i === 0 || i === all.length - 1) ends.push(k);
      });
    });
    for (const e of ends) this.at.forEach((p, k) => {
      if (k !== e && Math.abs(k - e) > 1 && (tunnelOf[k] !== tunnelOf[e] || ends.includes(k)) && far(p, this.at[e]) <= MEETS) this.join(e, k);
    });
  }

  private join(a: number, b: number): void {
    const d = far(this.at[a], this.at[b]);
    this.next[a].push({ to: b, far: d });
    this.next[b].push({ to: a, far: d });
  }

  /** Is there nothing but air between these two? */
  sees(a: Vec3, b: Vec3): boolean {
    const long = far(a, b), steps = Math.ceil(long / LOOKS);
    if (long > SIGHT) return false;
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (this.hollow.distance(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, n) > -CLEAR) return false;
    }
    return true;
  }

  /** The nearest place on a tunnel's middle that can be seen from here. */
  private nearest(p: Vec3): number {
    const order = this.at.map((q, k) => ({ k, d: far(p, q) })).sort((a, b) => a.d - b.d).slice(0, 8);
    return (order.find(({ k }) => this.sees(p, this.at[k])) ?? order[0]).k;
  }

  /** From the one to the other, both of them included. */
  between(from: Vec3, to: Vec3): Vec3[] {
    const start = this.nearest(from), goal = this.nearest(to), cost = this.at.map(() => Infinity), before = this.at.map(() => -1), done = this.at.map(() => false);
    cost[start] = 0;
    for (;;) {
      let k = -1;
      for (let i = 0; i < cost.length; i += 1) if (!done[i] && cost[i] < (k < 0 ? Infinity : cost[k])) k = i;
      if (k < 0 || k === goal) break;
      done[k] = true;
      for (const { to: j, far: d } of this.next[k]) {
        if (cost[k] + d >= cost[j]) continue;
        cost[j] = cost[k] + d;
        before[j] = k;
      }
    }
    const middle: Vec3[] = [];
    if (cost[goal] < Infinity) for (let k = goal; k >= 0; k = before[k]) middle.unshift(this.at[k]);
    // Straight on from where she stands, and straight to the end, as soon as that can be seen.
    let a = 0, b = middle.length - 1;
    while (a < b && this.sees(from, middle[a + 1])) a += 1;
    while (b > a && this.sees(to, middle[b - 1])) b -= 1;
    return [from, ...middle.slice(a, b + 1), to];
  }
}
