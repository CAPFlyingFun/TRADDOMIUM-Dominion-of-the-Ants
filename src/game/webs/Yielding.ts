/**
 * HOW A WEB GIVES WHILE SOMEBODY IS IN IT, frame by frame. The same sums as in `tight.ts`, but never begun anew: from where all its knots are just now they go on toward where they hold one another again, a few rounds in every frame. So a web
 * follows whoever pulls at it, and springs back within some frames when a thread tears.
 *
 * WHERE SOMEBODY IS isn't worked out here. That says `snare.ts`, and the web has to give to it: a thread that has hold of her goes from its one knot to her and from her to its other.
 *
 * Only for the eye. Nobody asks this where a thread is, and no two phones need to agree on it.
 *
 * Pure.
 */
import type { Vec3 } from '../vec';
import type { Web } from './contract';

/** A thread somebody holds: where on it, 0 at `from` .. 1 at `to`, and where that spot is now, cm from the middle of the web. `loose`: its lower end is off the ground and at her: a black widow's foot. */
export interface Hold {
  readonly thread: number;
  readonly along: number;
  readonly at: Vec3;
  readonly loose: boolean;
}

/** No nearer to a knot than this, a share of the thread, does anybody hold on: a thread of no length would pull without end. */
const END = 0.08;
/** It has come to rest when no knot goes farther than so many cm in a round, on the whole. */
const REST = 2e-4;

export class Yielding {
  /** Where all knots are now, as `Web.knots`. */
  readonly knots: Float32Array;
  /** There is nothing more to do. */
  isStill = true;
  /** How far each knot is from where it was built, what still draws at it, and the way it goes on: three numbers to a knot. */
  private readonly gone: Float64Array;
  private readonly rest: Float64Array;
  private readonly way: Float64Array;
  private readonly pushed: Float64Array;
  private readonly draws: Float64Array;
  /** How hard each thread draws just now, 0 for one that is torn or that somebody holds, and what holds each knot all in all. */
  private readonly taut: Float64Array;
  private readonly sum: Float64Array;
  private readonly extra: Float64Array;
  private left = 0;

  constructor(private readonly web: Web) {
    const many = web.held.length;
    this.knots = Float32Array.from(web.knots);
    [this.gone, this.rest, this.way, this.pushed, this.draws] = Array.from({ length: 5 }, () => new Float64Array(many * 3));
    this.taut = Float64Array.from(web.taut);
    this.sum = new Float64Array(many);
    this.extra = new Float64Array(many);
  }

  /** What is torn, and who holds which thread where. From now on it gives to that. */
  sets(isTorn: (thread: number) => boolean, holds: readonly Hold[]): void {
    const { web: { from, to, taut: was, knots, stays, held }, taut, pushed, sum, extra } = this;
    pushed.fill(0);
    extra.fill(0);
    for (let i = 0; i < was.length; i += 1) taut[i] = isTorn(i) ? 0 : was[i];
    for (const { thread, along, at: { x, y, z }, loose } of holds) {
      const w = was[thread];
      taut[thread] = 0;
      // From either end of it to her, as hard as it draws, the shorter that is the harder.
      for (const [knot, share] of loose ? [[from[thread], 1] as const] : [[from[thread], along] as const, [to[thread], 1 - along] as const]) {
        const by = w / Math.max(END, share), o = knot * 3;
        pushed[o] += by * (x - knots[o]);
        pushed[o + 1] += by * (y - knots[o + 1]);
        pushed[o + 2] += by * (z - knots[o + 2]);
        extra[knot] += by;
      }
    }
    for (let i = 0; i < was.length; i += 1) {
      if (taut[i] !== 0) continue;
      // What it held is held by nobody now, or by her.
      const a = from[i] * 3, b = to[i] * 3;
      for (let c = 0; c < 3; c += 1) {
        const d = was[i] * (knots[b + c] - knots[a + c]);
        pushed[a + c] -= d;
        pushed[b + c] += d;
      }
    }
    for (let k = 0; k < held.length; k += 1) sum[k] = stays[k] + extra[k];
    for (let i = 0; i < taut.length; i += 1) {
      sum[from[i]] += taut[i];
      sum[to[i]] += taut[i];
    }
    this.begins();
  }

  /** So many rounds of it, and `knots` is where they are then. */
  goes(rounds: number): void {
    if (this.isStill) return;
    const { web: { held, knots: built }, gone, rest, way, draws, sum, knots } = this;
    let far = 0;
    for (let round = 0; round < rounds && this.left > 1e-14; round += 1) {
      this.drawn(way);
      let all = 0;
      for (let o = 0; o < way.length; o += 1) all += way[o] * draws[o];
      if (all <= 0) break;
      const step = this.left / all;
      let next = 0;
      far = 0;
      for (let k = 0, o = 0; k < held.length; k += 1) for (let c = 0; c < 3; c += 1, o += 1) {
        if (held[k] >= 0 || sum[k] <= 0) continue;
        gone[o] += step * way[o];
        rest[o] -= step * draws[o];
        far = Math.max(far, Math.abs(step * way[o]));
        next += (rest[o] * rest[o]) / sum[k];
      }
      const on = next / this.left;
      for (let k = 0, o = 0; k < held.length; k += 1) for (let c = 0; c < 3; c += 1, o += 1) way[o] = held[k] >= 0 || sum[k] <= 0 ? 0 : rest[o] / sum[k] + on * way[o];
      this.left = next;
    }
    if (far < REST) this.isStill = true;
    for (let o = 0; o < gone.length; o += 1) knots[o] = built[o] + gone[o];
  }

  /** What draws at each knot where it is now, less what holds it: from there it goes on. */
  private begins(): void {
    const { web: { held }, gone, rest, way, pushed, draws, sum } = this;
    // A knot that nothing holds any more goes back to where it was built, or it would lie wherever the last thread left it. What is left there hangs down (`WebView.ts`).
    for (let k = 0; k < held.length; k += 1) if (sum[k] <= 0) gone.fill(0, k * 3, k * 3 + 3);
    this.drawn(gone);
    this.left = 0;
    for (let k = 0, o = 0; k < held.length; k += 1) for (let c = 0; c < 3; c += 1, o += 1) {
      const isFast = held[k] >= 0 || sum[k] <= 0;
      rest[o] = isFast ? 0 : pushed[o] - draws[o];
      way[o] = isFast ? 0 : rest[o] / sum[k];
      this.left += rest[o] * way[o];
    }
    this.isStill = this.left <= 1e-14;
  }

  /** What all threads and what each knot keeps to by itself draw at them when they are gone so far. Into `draws`. */
  private drawn(far: Float64Array): void {
    const { web: { from, to, stays }, taut, extra, draws } = this;
    draws.fill(0);
    for (let i = 0; i < taut.length; i += 1) {
      const w = taut[i];
      if (w === 0) continue;
      const a = from[i] * 3, b = to[i] * 3, d0 = w * (far[a] - far[b]), d1 = w * (far[a + 1] - far[b + 1]), d2 = w * (far[a + 2] - far[b + 2]);
      draws[a] += d0;
      draws[a + 1] += d1;
      draws[a + 2] += d2;
      draws[b] -= d0;
      draws[b + 1] -= d1;
      draws[b + 2] -= d2;
    }
    for (let k = 0, o = 0; k < stays.length; k += 1) {
      const w = stays[k] + extra[k];
      for (let c = 0; c < 3; c += 1, o += 1) draws[o] += w * far[o];
    }
  }
}
