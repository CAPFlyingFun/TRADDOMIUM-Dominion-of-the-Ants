/**
 * HOW MUCH OF A JOLT COMES TO THE SPIDER, who sits at the heart of her web and knows of everything by that alone. It runs along whole threads, and what is torn leads nowhere: so whoever hangs on the far side of a web full of holes is hardly
 * felt, and one by her tent at once.
 *
 * Pure. The server runs this file.
 */
import { v3 } from '../vec';
import type { Web } from './contract';
import { SNARE, type Shake, type Snare } from './snare';
import { waysOf } from './ways';

/** cm: a jolt is felt along the thread that is nearest to it, no farther off than this. Whoever has been pulled up hangs at the end of one. */
const NEAR = 4;

/** For one web: how far every knot is from her along whole threads, until something of it tears or is mended. */
export class Feeling {
  private far: Float32Array | null = null;
  private by = NaN;
  private readonly at = v3();

  constructor(private readonly web: Web, private readonly snare: Pick<Snare, 'changes' | 'isTorn'>) {}

  /** 0..1 */
  of({ at, hard }: Pick<Shake, 'at' | 'hard'>): number {
    const way = this.wayTo(at);
    return way === Infinity ? 0 : hard / (1 + way / SNARE.felt);
  }

  /** cm from there to her, along whole threads, or Infinity: nothing leads there. */
  wayTo({ x, y, z }: Shake['at']): number {
    const { web, snare } = this, ways = waysOf(web);
    if (this.far === null || this.by !== snare.changes) {
      this.far = ways.farFrom(web.heart, snare.isTorn);
      this.by = snare.changes;
    }
    const { far, at } = this;
    at.x = x - web.at.x;
    at.y = y - web.at.y;
    at.z = z - web.at.z;
    const on = ways.nearest(at, NEAR, (thread) => !snare.isTorn(thread) && (far[web.from[thread]] < Infinity || far[web.to[thread]] < Infinity));
    if (on === null) return Infinity;
    const long = ways.long[on.thread];
    return on.off + Math.min(far[web.from[on.thread]] + on.t * long, far[web.to[on.thread]] + (1 - on.t) * long);
  }
}
