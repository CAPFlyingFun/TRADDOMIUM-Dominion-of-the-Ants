/**
 * WHERE AN ANT CAN WALK IN A NEST: on all of it. Its floors, walls and ceilings are strewn with FOOTINGS, about two steps of hers apart, over the rim of
 * every mouth and out onto the ground round it, each joined to those round it. The way from one place to another is looked for from footing to footing (A*)
 * and then pulled tight like a string along the walls, so every place on it is one where her feet are on the soil.
 *
 * Up to v3.0.89 those who are led went by the middle of the tunnels (`ways.ts`), and over the ground as it would be if nobody had dug: whoever came to a mouth
 * from behind walked across the opening as if there were a pane of glass in it, down to where the floor begins (Joshua, 2026-12-29).
 *
 * A FLOOR IS LIKED A LITTLE BETTER than a wall, and a wall than a ceiling, by some more than by others (`taste`). In a bend the inner wall is shorter, and from
 * the upper side of a mouth the ceiling is right there, so that is where they go.
 *
 * GATES lie on the open ground round each mouth. In a gate the way over the ground begins or ends (`colony/route.ts`), on the side where somebody goes or comes from.
 *
 * It is made once for a nest, from its hollow and the ground over it alone, so it is the same on every phone. It takes some 20 ms, a piece at a time while the nest is dug (`dig.ts`).
 *
 * Centimetres, from the middle of the nest like its plan. Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { SolidList } from '../ground/solidBox';
import { copy, dot, set, v3, type Vec3 } from '../vec';
import type { Nest } from './Nest';

/** A place on a way: where her feet are, and the way up from there. */
export interface Spot {
  readonly at: Vec3;
  readonly up: Vec3;
}

/** Where the way over the open ground begins: somewhere round a mouth, on ground that is whole. */
export interface Gate {
  readonly mouth: number;
  readonly at: Vec3;
}

/** cm: a footing in every little cube of this size that the wall goes through. */
const APART = 0.9;
/** cm from the hollow: so far out over the ground round a mouth there are footings, and there its gates are. Where one is nearer than `RIM` she isn't on open ground yet. */
const OUT = 3, GATE = 1.9, RIM = 1.5;
/** So many gates round a mouth. */
const GATES = 12;
/** cm: under this no ground is near, and the hollow alone says where the wall is. */
const DEEP = -6;
/** The line between two footings that belong together lies along the wall: no more of it than this may go up or down from it. */
const LEANS = 0.75;
/** cm: from one place on a way to the next, and rounds of pulling it tight: with every footing, and then as fine as that. */
const PIECE = 0.5, ROUGHLY = 6, FINELY = 5;
/** Cosine: where the wall bends more than this from one place to the next there is one more in between. */
const BENT = 0.88;
/** cm from where she stands to the footings she begins with, and as near as this to her goal she needs none. */
const STEPS_ON = 1.7, THERE = 1.2;
/** So many times as far she takes a piece of the way for that something stands on, and so near to that it does, cm. */
const COVERED = 5, STANDS = 0.22;
/** cm more that a gate costs which has the mouth between itself and where she goes, and how near to its middle that is, as a share of how wide it is. */
const ACROSS = 6, WIDE = 1.15;
/** So many footings are looked at before a frame may stop. */
const AT_ONCE = 48;

const n = v3(), m = v3(), p = v3();
const KEY = 1024, HALF = 512;
const keyOf = (i: number, j: number, k: number): number => ((i + HALF) * KEY + j + HALF) * KEY + k + HALF;
const cellOf = (v: number): number => Math.floor(v / APART);

/** The least of them comes first. */
class Heap {
  private readonly what: number[] = [];
  private readonly cost: number[] = [];

  get size(): number {
    return this.what.length;
  }

  push(what: number, cost: number): void {
    const { what: w, cost: c } = this;
    let i = w.length;
    w.push(what);
    c.push(cost);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (c[up] <= cost) break;
      w[i] = w[up];
      c[i] = c[up];
      i = up;
    }
    w[i] = what;
    c[i] = cost;
  }

  pop(): number {
    const { what: w, cost: c } = this, first = w[0], last = w.pop() as number, dear = c.pop() as number, size = w.length;
    if (size > 0) {
      let i = 0;
      for (;;) {
        let next = i * 2 + 1;
        if (next >= size) break;
        if (next + 1 < size && c[next + 1] < c[next]) next += 1;
        if (c[next] >= dear) break;
        w[i] = w[next];
        c[i] = c[next];
        i = next;
      }
      w[i] = last;
      c[i] = dear;
    }
    return first;
  }
}

export class Footways {
  /** By footing: where it is, and the way up there. */
  private readonly at: number[] = [];
  private readonly up: number[] = [];
  /** By footing: where the footings it is joined to begin in `next`, and how far off each of them is, cm. */
  private readonly first: number[] = [];
  private readonly next: number[] = [];
  private readonly far: number[] = [];
  private readonly cells = new Map<number, number>();
  /** By footing: the cube it was found in. */
  private readonly cubes: number[] = [];
  /** By footing: something stands or lies there. */
  private covered = new Uint8Array(0);
  readonly gates: Gate[] = [];
  /** The ground its height was worked out from: the nest's own, when this was made. */
  readonly base: number;
  private readonly spot = { wx: 0, wz: 0 } as { wx: number; wz: number };

  constructor(private readonly nest: Nest, private readonly heightAt: (at: WorldPoint) => number) {
    this.base = nest.base;
  }

  get size(): number {
    return this.at.length / 3;
  }

  /** How high the ground is over a point, mound and bumps and all, as if nobody had dug. */
  private ground(x: number, z: number): number {
    const { spot, nest } = this;
    spot.wx = nest.at.wx + x;
    spot.wz = nest.at.wz + z;
    return this.heightAt(spot as WorldPoint) - this.base;
  }

  /** How far a point is from what she walks on, positive in the air, and the way out of it in `m`: the same as the ground says it (`Nest.carve`), but for what stands about. */
  private air(x: number, y: number, z: number): number {
    const { nest: { hollow, lip } } = this, wall = -hollow.distance(x, y, z, n), over = y < DEEP ? -Infinity : y - this.ground(x, z);
    // So far under the ground only the hollow counts.
    if (over * 0.7 < wall - lip - 0.05) {
      set(m, -n.x, -n.y, -n.z);
      return wall;
    }
    const e = 0.1, gx = (this.ground(x + e, z) - this.ground(x - e, z)) / (2 * e), gz = (this.ground(x, z + e) - this.ground(x, z - e)) / (2 * e);
    const steep = 1 / Math.sqrt(1 + gx * gx + gz * gz), d = over * steep, s = Math.min(1, Math.max(0, 0.5 + (0.5 * (wall - d)) / lip));
    const nx = -gx * steep * (1 - s) - n.x * s, ny = steep * (1 - s) - n.y * s, nz = -gz * steep * (1 - s) - n.z * s, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    set(m, nx / l, ny / l, nz / l);
    return d * (1 - s) + wall * s + lip * s * (1 - s);
  }

  /** How far a place on the ground is from the hollow, cm: at a mouth it begins to fall away where that is less than the rim is wide. */
  private outside(x: number, y: number, z: number): number {
    return this.nest.hollow.distance(x, y, z, n);
  }

  /** Is this place on the rim of a mouth? From there and to there one goes by the footings, as in the nest itself. Where a tunnel runs close under the ground there are none of them on top. */
  reaches(wx: number, height: number, wz: number): boolean {
    const { nest, nest: { hollow: { low, high } } } = this, q = v3(wx - nest.at.wx, height - this.base, wz - nest.at.wz);
    if (q.x < low.x || q.x > high.x || q.z < low.z || q.z > high.z || q.y > high.y || this.outside(q.x, q.y, q.z) >= RIM) return false;
    this.air(q.x, q.y, q.z);
    return this.round(q, copy(v3(), m), () => undefined);
  }

  // ---- Making it ----------------------------------------------------------------------------

  /** From the tunnels along the walls, cube by cube, for as far as they go. */
  *make(): Generator<undefined, this> {
    const { nest: { plan }, at, up, cells } = this, air = new Map<number, number>(), known = new Set<number>(), queue: number[] = [];
    let looked = 0;
    const corner = (i: number, j: number, k: number): number => {
      const key = keyOf(i, j, k);
      let d = air.get(key);
      if (d === undefined) air.set(key, d = this.air(i * APART, j * APART, k * APART));
      return d;
    };
    const visit = (i: number, j: number, k: number): void => {
      const key = keyOf(i, j, k);
      if (known.has(key)) return;
      known.add(key);
      queue.push(i, j, k);
    };
    for (const { points } of plan.tunnels) for (const q of [points[points.length >> 1], points[points.length - 1]]) {
      const d = this.air(q.x, q.y, q.z), i = cellOf(q.x - m.x * d), j = cellOf(q.y - m.y * d), k = cellOf(q.z - m.z * d);
      for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) for (let c = -1; c <= 1; c += 1) visit(i + a, j + b, k + c);
    }
    const c = new Float64Array(8);
    for (let q = 0; q < queue.length; q += 3) {
      if ((looked += 1) % 24 === 0) yield;
      const i = queue[q], j = queue[q + 1], k = queue[q + 2];
      let more = 0;
      for (let e = 0; e < 8; e += 1) if ((c[e] = corner(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2))) > 0) more += 1;
      if (more === 0 || more === 8) continue;
      // Where the wall crosses the edges of the cube, on average, and from there onto it.
      let x = 0, y = 0, z = 0, crossed = 0;
      for (let e = 0; e < 8; e += 1) for (let way = 1; way < 8; way <<= 1) {
        const o = e | way;
        if (o === e || c[e] > 0 === c[o] > 0) continue;
        const t = c[e] / (c[e] - c[o]);
        x += (e & 1) + (way === 1 ? t : 0);
        y += ((e >> 1) & 1) + (way === 2 ? t : 0);
        z += (e >> 2) + (way === 4 ? t : 0);
        crossed += 1;
      }
      set(p, (i + x / crossed) * APART, (j + y / crossed) * APART, (k + z / crossed) * APART);
      this.onto(p);
      this.onto(p);
      // Far enough out over the ground there is no need for any.
      if (this.outside(p.x, p.y, p.z) > OUT) continue;
      this.air(p.x, p.y, p.z);
      cells.set(keyOf(i, j, k), at.length / 3);
      this.cubes.push(i, j, k);
      at.push(p.x, p.y, p.z);
      up.push(m.x, m.y, m.z);
      visit(i - 1, j, k);
      visit(i + 1, j, k);
      visit(i, j - 1, k);
      visit(i, j + 1, k);
      visit(i, j, k - 1);
      visit(i, j, k + 1);
    }
    yield;
    yield* this.join();
    this.covered = new Uint8Array(this.size);
    yield* this.open();
    return this;
  }

  /** Onto the wall, or the ground. */
  private onto(q: Vec3): void {
    const d = this.air(q.x, q.y, q.z);
    set(q, q.x - m.x * d, q.y - m.y * d, q.z - m.z * d);
  }

  /** Each to those round it that lie along the same wall. */
  private *join(): Generator<undefined, void> {
    const { at, up, first, next, far, cells, cubes } = this;
    let k = 0;
    for (let a = 0; a < at.length; a += 3, k += 1) {
      if (k % 100 === 99) yield;
      first.push(next.length);
      const i = cubes[a], j = cubes[a + 1], l = cubes[a + 2];
      for (let x = i - 1; x <= i + 1; x += 1) for (let y = j - 1; y <= j + 1; y += 1) for (let z = l - 1; z <= l + 1; z += 1) {
        const o = cells.get(keyOf(x, y, z));
        if (o === undefined || o === k) continue;
        const b = o * 3, dx = at[b] - at[a], dy = at[b + 1] - at[a + 1], dz = at[b + 2] - at[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > APART * 1.9 || Math.abs(dx * up[a] + dy * up[a + 1] + dz * up[a + 2]) > d * LEANS || Math.abs(dx * up[b] + dy * up[b + 1] + dz * up[b + 2]) > d * LEANS) continue;
        next.push(o);
        far.push(d);
      }
    }
    first.push(next.length);
  }

  /** The gates: all round each mouth, where the ground is whole. */
  private *open(): Generator<undefined, void> {
    for (const [mouth, { at: o }] of this.nest.plan.mouths.entries()) for (let g = 0; g < GATES; g += 1) {
      yield;
      const a = (g / GATES) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      let out = 0, y = this.ground(o.x, o.z);
      while (out < 14 && this.outside(o.x + c * out, y, o.z + s * out) < GATE) y = this.ground(o.x + c * (out += 0.3), o.z + s * out);
      const at = v3(o.x + c * out, y, o.z + s * out);
      this.onto(at);
      if (this.nearest(at) >= 0) this.gates.push({ mouth, at });
    }
  }

  /** What stands and lies about in there for good: nobody goes over that who can go round it. */
  covers(solids: readonly Pick<SolidList, 'boxes'>[]): void {
    const { at, up, covered, nest, nest: { plan: { pool } } } = this, b = solids.flatMap(({ boxes }) => boxes);
    for (let k = 0, a = 0; k < covered.length; k += 1, a += 3) {
      const x = nest.at.wx + at[a] + up[a] * STANDS, y = this.base + at[a + 1] + up[a + 1] * STANDS, z = nest.at.wz + at[a + 2] + up[a + 2] * STANDS;
      let is = pool !== undefined && Math.hypot(at[a] - pool.at.x, at[a + 2] - pool.at.z) < pool.wide + STANDS && Math.abs(at[a + 1] - pool.at.y) < 1;
      for (let o = 0; o < b.length && !is; o += 6) is = x > b[o] - STANDS && x < b[o + 3] + STANDS && z > b[o + 2] - STANDS && z < b[o + 5] + STANDS && y > b[o + 1] - STANDS && y < b[o + 4] + STANDS;
      covered[k] = is ? 1 : 0;
    }
  }

  // ---- Finding a way ----------------------------------------------------------------------------

  /** The footing nearest to a place, on the same side of the soil as that if `up` says which way it looks. Less than nothing: there is none. */
  private nearest(q: Vec3, upThere: Vec3 | null = null): number {
    const { at, up, cells } = this, i = cellOf(q.x), j = cellOf(q.y), k = cellOf(q.z);
    let best = -1, least = Infinity;
    const look = (o: number): void => {
      const a = o * 3, d = Math.hypot(at[a] - q.x, at[a + 1] - q.y, at[a + 2] - q.z) + (upThere === null ? 0 : 1 - (up[a] * upThere.x + up[a + 1] * upThere.y + up[a + 2] * upThere.z));
      if (d < least) [least, best] = [d, o];
    };
    for (let x = i - 2; x <= i + 2; x += 1) for (let y = j - 2; y <= j + 2; y += 1) for (let z = k - 2; z <= k + 2; z += 1) {
      const o = cells.get(keyOf(x, y, z));
      if (o !== undefined) look(o);
    }
    // She isn't on any wall: from the air, or out of the soil.
    if (best < 0) for (let o = 0; o < this.size; o += 1) look(o);
    return best;
  }

  /** The footings she can step onto from a place, and how far off they are. False: there are none, and the nearest of all has to do. */
  private round(q: Vec3, upThere: Vec3, each: (footing: number, cm: number) => void): boolean {
    const { at, up, cells } = this, i = cellOf(q.x), j = cellOf(q.y), k = cellOf(q.z);
    let any = false;
    for (let x = i - 2; x <= i + 2; x += 1) for (let y = j - 2; y <= j + 2; y += 1) for (let z = k - 2; z <= k + 2; z += 1) {
      const o = cells.get(keyOf(x, y, z));
      if (o === undefined) continue;
      const a = o * 3, dx = at[a] - q.x, dy = at[a + 1] - q.y, dz = at[a + 2] - q.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > STEPS_ON || Math.abs(dx * upThere.x + dy * upThere.y + dz * upThere.z) > Math.max(0.2, d * LEANS) || up[a] * upThere.x + up[a + 1] * upThere.y + up[a + 2] * upThere.z < -0.2) continue;
      any = true;
      each(o, d);
    }
    if (any) return true;
    const o = this.nearest(q, upThere), a = o * 3;
    if (o >= 0) each(o, Math.hypot(at[a] - q.x, at[a + 1] - q.y, at[a + 2] - q.z));
    return false;
  }

  /** Where it is put on the wall, and the way up there. On a sharp rim the first try only comes near it. */
  private stand(q: Vec3): Spot {
    const at = copy(v3(), q);
    for (let i = 0; i < 5; i += 1) {
      const d = this.air(at.x, at.y, at.z);
      if (Math.abs(d) < 0.006) break;
      set(at, at.x - m.x * d, at.y - m.y * d, at.z - m.z * d);
    }
    return { at, up: copy(v3(), m) };
  }

  /**
   * From one place in the nest or on its rim to another, as places no farther apart than half a centimetre. `taste`: how much farther she takes a ceiling for than a floor, a share of it. Null: no way leads there.
   * A little work at a time: a `yield` is where a frame may stop.
   */
  *between(from: Vec3, to: Vec3, taste: number): Generator<undefined, Spot[] | null> {
    const start = this.stand(from), end = this.stand(to);
    if (Math.hypot(end.at.x - start.at.x, end.at.y - start.at.y, end.at.z - start.at.z) < THERE && dot(start.up, end.up) > 0.5) return [start, end];
    const costs = new Map<number, number>();
    this.round(end.at, end.up, (o, cm) => costs.set(o, cm));
    const line = yield* this.search(start, end.at, costs, taste);
    return line === null ? null : yield* this.tight([start.at, ...line, end.at]);
  }

  /** From a place in the nest or on its rim out into the open by the gate that makes the shortest way to `to`, which is somewhere on the ground out there. Null: nothing leads out. */
  *out(from: Vec3, to: Vec3, taste: number): Generator<undefined, { readonly spots: Spot[]; readonly gate: Gate } | null> {
    const { gates, nest: { plan: { mouths } } } = this, start = this.stand(from), costs = new Map<number, number>(), by = new Map<number, Gate>();
    for (const gate of gates) {
      const { at: g, mouth } = gate, { at: o, radius } = mouths[mouth], dx = to.x - g.x, dz = to.z - g.z, flat = dx * dx + dz * dz, long = Math.hypot(dx, to.y - g.y, dz);
      // Does the mouth lie between?
      const t = flat > 0 ? Math.min(1, Math.max(0, ((o.x - g.x) * dx + (o.z - g.z) * dz) / flat)) : 0, across = Math.hypot(g.x + dx * t - o.x, g.z + dz * t - o.z) < radius * WIDE;
      this.air(g.x, g.y, g.z);
      this.round(g, copy(v3(), m), (footing, cm) => {
        const cost = cm + long + (across ? ACROSS : 0);
        if (cost >= (costs.get(footing) ?? Infinity)) return;
        costs.set(footing, cost);
        by.set(footing, gate);
      });
    }
    if (costs.size === 0) return null;
    const line = yield* this.search(start, to, costs, taste);
    if (line === null) return null;
    const gate = by.get(this.last) as Gate;
    return { spots: yield* this.tight([start.at, ...line, copy(v3(), gate.at)]), gate };
  }

  /** The footing the last search ended at. */
  private last = -1;

  /** A*. `costs`: the footings the goal can be reached from, and how much farther it is from each. `goal` is no farther off than that anywhere. */
  private *search(start: Spot, goal: Vec3, costs: ReadonlyMap<number, number>, taste: number): Generator<undefined, Vec3[] | null> {
    const { at, up, first, next, far, covered, size } = this, cost = new Float64Array(size).fill(Infinity), before = new Int32Array(size).fill(-1), done = new Uint8Array(size), heap = new Heap();
    const toGo = (o: number): number => Math.hypot(at[o * 3] - goal.x, at[o * 3 + 1] - goal.y, at[o * 3 + 2] - goal.z);
    this.round(start.at, start.up, (o, cm) => {
      cost[o] = cm;
      heap.push(o, cm + toGo(o));
    });
    let best = Infinity, end = -1, looked = 0;
    while (heap.size > 0) {
      const o = heap.pop();
      if (done[o] === 1) continue;
      done[o] = 1;
      // Nobody who comes later can be nearer.
      if (cost[o] + toGo(o) * 0.999 >= best) break;
      const there = costs.get(o);
      if (there !== undefined && cost[o] + there < best) [best, end] = [cost[o] + there, o];
      if ((looked += 1) % AT_ONCE === 0) yield;
      for (let l = first[o]; l < first[o + 1]; l += 1) {
        const b = next[l];
        if (done[b] === 1) continue;
        const goes = cost[o] + far[l] * (1 + taste * (1 - 0.5 * (up[o * 3 + 1] + up[b * 3 + 1])) * 0.5) * (covered[b] === 1 ? COVERED : 1);
        if (goes >= cost[b]) continue;
        cost[b] = goes;
        before[b] = o;
        heap.push(b, goes + toGo(b));
      }
    }
    if (end < 0) return null;
    const line: Vec3[] = [];
    for (let o = end; o >= 0; o = before[o]) line.push(v3(at[o * 3], at[o * 3 + 1], at[o * 3 + 2]));
    this.last = end;
    return line.reverse();
  }

  /** Is that right by something that stands there? */
  private isCovered({ x, y, z }: Vec3): boolean {
    const o = this.cells.get(keyOf(cellOf(x), cellOf(y), cellOf(z)));
    return o !== undefined && this.covered[o] === 1;
  }

  /** Pulled tight along the walls: each place on it to the middle between the two beside it, and back onto the wall. Then the same with more of them. */
  private *tight(line: Vec3[]): Generator<undefined, Spot[]> {
    const rounds = function* (this: Footways, all: Vec3[], many: number): Generator<undefined, void> {
      for (let r = 0; r < many; r += 1) for (let i = 1; i < all.length - 1; i += 1) {
        if (i % 24 === 0) yield;
        const a = all[i - 1], q = all[i], b = all[i + 1];
        set(p, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        this.onto(p);
        // But not into what it goes round.
        if (this.isCovered(p) && !this.isCovered(q)) continue;
        copy(q, p);
      }
    }.bind(this);
    yield* rounds(line, ROUGHLY);
    const fine: Vec3[] = [line[0]];
    for (let i = 1; i < line.length; i += 1) {
      const a = line[i - 1], b = line[i], pieces = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / PIECE));
      for (let k = 1; k < pieces; k += 1) fine.push(v3(a.x + ((b.x - a.x) * k) / pieces, a.y + ((b.y - a.y) * k) / pieces, a.z + ((b.z - a.z) * k) / pieces));
      fine.push(b);
    }
    yield* rounds(fine, FINELY);
    // Over a rim they have slid apart: as many more there as it takes.
    const spots: Spot[] = [], between = (a: Spot, b: Spot, deep: number): void => {
      const long = Math.hypot(b.at.x - a.at.x, b.at.y - a.at.y, b.at.z - a.at.z);
      if (deep === 0 || long < PIECE * 0.5 || (long <= PIECE && dot(a.up, b.up) > BENT)) return;
      const mid = this.stand(set(p, (a.at.x + b.at.x) / 2, (a.at.y + b.at.y) / 2, (a.at.z + b.at.z) / 2));
      between(a, mid, deep - 1);
      spots.push(mid);
      between(mid, b, deep - 1);
    };
    for (let i = 0; i < fine.length; i += 1) {
      if (i % 24 === 23) yield;
      const spot = this.stand(fine[i]);
      if (i > 0) between(spots[spots.length - 1], spot, 4);
      spots.push(spot);
    }
    return spots;
  }

  /** The same place in the world. */
  toWorld({ x, z }: Vec3): WorldPoint {
    return world(this.nest.at.wx + x, this.nest.at.wz + z);
  }
}

/** Those of a nest: made while it was dug, or now, all at once, if nobody has asked for them yet. Anew when a finer piece of the survey has come for the ground it is dug in. */
export function footwaysOf(nest: Nest, heightAt: (at: WorldPoint) => number): Footways {
  if (nest.footways !== null && nest.footways.base === nest.base) return nest.footways;
  const work = new Footways(nest, heightAt).make();
  for (;;) {
    const { done, value } = work.next();
    if (done === true) return (nest.footways = value);
  }
}
