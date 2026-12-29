/**
 * THE WALLS OF A NEST AS TRIANGLES. The hollow only says how far a wall is; this
 * finds where that is nothing and lays a skin there ("surface nets": one corner in
 * every little cube that a wall goes through, moved onto the wall, and a square
 * between every four of them).
 *
 * Only cubes near a wall are looked at. It comes in lumps a hand's breadth
 * across, so that what is behind her needn't be drawn.
 *
 * Pure.
 */
import { v3, type Vec3 } from '../vec';
import type { Hollow } from './hollow';
import { LIP } from './Nest';

/** How far apart the corners are, cm: about a worker's length. */
export const STEP = 0.5;
/** Cells along a block, blocks along a lump. */
const CELLS = 8, LUMP = 3;
/** After so many blocks that nothing was in it is time for a pause too. */
const LOOKED = 150;
/** How far it is looked for what is over against a wall, cm: twice, near and farther. Openings that are closed up there are dark. */
const LOOKS = [0.6, 1.7] as const;
/** The skin goes on this far along the ground round a mouth, cm past where that is whole again: it lies in it, not under it, or the sky would show through between them. */
const UNDER = 0.45;
/** Lower than this no ground is near. */
const DEEP = -6;

export interface Skin {
  /** Corners, from the middle of the nest, cm. */
  readonly position: Float32Array;
  /** Out of the wall, into the hollow. */
  readonly normal: Float32Array;
  /** 0..1: how open it is there. Corners and folds are darker. */
  readonly open: Float32Array;
  readonly lumps: readonly { readonly index: Uint32Array; readonly middle: Vec3; readonly radius: number }[];
}

/** One stretch of a long tunnel by itself: the box it lies in, whether a cube so far across round this point has anything of it, and whether this very point belongs to it and to no other stretch. */
export interface Stretch {
  readonly low: Vec3;
  readonly high: Vec3;
  readonly near: (x: number, y: number, z: number, across: number) => boolean;
  readonly has: (x: number, y: number, z: number) => boolean;
}

/** `ground`: the ground's height over a point, mound and bumps and all, from the nest's own zero. */
export function skinOf(hollow: Hollow, ground: (x: number, z: number) => number): Skin {
  const work = skinning(hollow, ground);
  for (;;) {
    const { done, value } = work.next();
    if (done === true) return value;
  }
}

/**
 * The same bit by bit, a block or a part of one to a step: all of it at once would hold up a phone for a third of a second.
 * `step`: how far apart the corners are, cm. Less for a hollow that is narrower than a nest. `only`: this stretch of it. All of them together are the whole
 * skin, corner for corner: they are cut out of the same grid.
 */
export function* skinning(hollow: Hollow, ground: (x: number, z: number) => number, step = STEP, only: Stretch | null = null): Generator<undefined, Skin> {
  const { low, high } = only ?? hollow, { plan: { lip = LIP } } = hollow, n = v3(), m = v3(), block = CELLS * step, finer = step / STEP, under = UNDER * finer, close = LOOKS[0] * finer, far = LOOKS[1] * finer;
  // Round a small hole the ground's own triangles are as wide as the rim: there it goes under them where they are whole again. A nest's doesn't: tried on 2026-12-29 to be rid
  // of the patches with straight edges in which it shows through the ground's finer bumps beside a mouth, and from low down the sky then showed between the two (see `UNDER`).
  const sinks = hollow.plan.lip === undefined ? 0 : 0.5;
  // The ground's height over every point of the grid, asked for once.
  const iLow = Math.floor(low.x / step) - 20, kLow = Math.floor(low.z / step) - 20, across = Math.ceil(high.x / step) + 20 - iLow, heights = new Float32Array(across * (Math.ceil(high.z / step) + 20 - kLow)).fill(NaN);
  const over = (i: number, k: number): number => {
    const o = (k - kLow) * across + i - iLow;
    if (Number.isNaN(heights[o])) heights[o] = ground(i * step, k * step);
    return heights[o];
  };
  /** How far the air goes at a point: over nothing in the open and in the hollow, under it in the soil. The way into the air goes in `m`. As `Nest.carve`. */
  const air = (x: number, y: number, z: number, h: number, gx: number, gz: number, rough = false): number => {
    const wall = -(rough ? hollow.roughly(x, y, z, n) : hollow.distance(x, y, z, n));
    if (h === -Infinity) {
      m.x = -n.x;
      m.y = -n.y;
      m.z = -n.z;
      return wall;
    }
    const up = 1 / Math.sqrt(1 + gx * gx + gz * gz), d = (y - h) * up, s = Math.min(1, Math.max(0, 0.5 + (0.5 * (wall - d)) / lip));
    const nx = -gx * up * (1 - s) - n.x * s, ny = up * (1 - s) - n.y * s, nz = -gz * up * (1 - s) - n.z * s, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    m.x = nx / l;
    m.y = ny / l;
    m.z = nz / l;
    return d * (1 - s) + wall * s + lip * s * (1 - s);
  };
  const exact = (x: number, y: number, z: number): number => {
    // Well under the ground its exact height says nothing.
    if (y < DEEP || y < over(Math.round(x / step), Math.round(z / step)) - 3) return air(x, y, z, -Infinity, 0, 0);
    const e = 0.1;
    return air(x, y, z, ground(x, z), (ground(x + e, z) - ground(x - e, z)) / (2 * e), (ground(x, z + e) - ground(x, z - e)) / (2 * e));
  };

  const position: number[] = [], normal: number[] = [], open: number[] = [], beside: number[] = [];
  /** By cell: its corner's number. */
  const corners = new Map<number, number>();
  const keyOf = (i: number, j: number, k: number): number => ((i + 1024) * 2048 + j + 1024) * 2048 + k + 1024;
  const side = CELLS + 1, values: { readonly bx: number; readonly by: number; readonly bz: number; readonly at: Float32Array }[] = [];
  let looked = 0;
  const from = (v: number): number => Math.floor(v / block) - 1, to = (v: number): number => Math.floor(v / block) + 1;
  for (let bx = from(low.x); bx <= to(high.x); bx += 1) {
    for (let by = from(low.y); by <= to(high.y); by += 1) {
      for (let bz = from(low.z); bz <= to(high.z); bz += 1) {
        if ((looked += 1) % LOOKED === 0) yield;
        const middle = hollow.distance((bx + 0.5) * block, (by + 0.5) * block, (bz + 0.5) * block, n), reach = block * 0.87 + lip + under;
        if (Math.abs(middle) > reach + 0.4 || only?.near((bx + 0.5) * block, (by + 0.5) * block, (bz + 0.5) * block, block) === false) continue;
        const at = new Float32Array(side * side * side), i0 = bx * CELLS, j0 = by * CELLS, k0 = bz * CELLS;
        let less = false, more = false;
        for (let k = 0; k < side; k += 1) {
          for (let i = 0; i < side; i += 1) {
            const buried = (j0 + CELLS) * step < DEEP, a = i0 + i, c = k0 + k, h = buried ? Infinity : over(a, c);
            const near = !buried && j0 * step < h + 2 && (j0 + CELLS) * step > h - 3, gx = near ? over(a + 1, c) - over(a - 1, c) : 0, gz = near ? over(a, c + 1) - over(a, c - 1) : 0;
            for (let j = 0; j < side; j += 1) {
              const y = (j0 + j) * step, d = air(a * step, y, c * step, y < h - 3 ? -Infinity : h, gx, gz, true);
              at[(k * side + i) * side + j] = d;
              if (d > 0) more = true;
              else less = true;
            }
          }
        }
        yield;
        if (!less || !more) continue;
        values.push({ bx, by, bz, at });
        for (let k = 0; k < CELLS; k += 1) for (let i = 0; i < CELLS; i += 1) for (let j = 0; j < CELLS; j += 1) {
          if (i === 0 && j === 0 && k > 0) yield;
          // Where the wall crosses the cell's twelve edges, on average.
          let x = 0, y = 0, z = 0, crossed = 0;
          const o = (k * side + i) * side + j;
          for (let e = 0; e < 12; e += 1) {
            const [ai, aj, ak, bi, bj, bk] = EDGES[e], a = at[o + (ak * side + ai) * side + aj], b = at[o + (bk * side + bi) * side + bj];
            if (a > 0 === b > 0) continue;
            const t = a / (a - b);
            x += ai + (bi - ai) * t;
            y += aj + (bj - aj) * t;
            z += ak + (bk - ak) * t;
            crossed += 1;
          }
          if (crossed === 0) continue;
          let px = (i0 + i + x / crossed) * step, py = (j0 + j + y / crossed) * step, pz = (k0 + k + z / crossed) * step;
          // The open ground round a mouth is drawn already.
          if (hollow.distance(px, py, pz, n) > lip + under + step) continue;
          for (let r = 0; r < 2; r += 1) {
            const d = exact(px, py, pz);
            px -= m.x * d;
            py -= m.y * d;
            pz -= m.z * d;
          }
          exact(px, py, pz);
          const nx = m.x, ny = m.y, nz = m.z, off = hollow.distance(px, py, pz, n);
          const near = exact(px + nx * close, py + ny * close, pz + nz * close) / close, wide = exact(px + nx * far, py + ny * far, pz + nz * far) / far;
          corners.set(keyOf(i0 + i, j0 + j, k0 + k), position.length / 3);
          position.push(px, py - Math.max(0, off - lip) * sinks, pz);
          normal.push(nx, ny, nz);
          beside.push(off);
          open.push(Math.min(1, Math.max(0.25, 0.5 * near + 0.5 * wide)));
        }
      }
    }
  }

  const lumps = new Map<number, number[]>();
  for (const { bx, by, bz, at } of values) {
    yield;
    const i0 = bx * CELLS, j0 = by * CELLS, k0 = bz * CELLS, key = keyOf(Math.floor(bx / LUMP), Math.floor(by / LUMP), Math.floor(bz / LUMP));
    const index = lumps.get(key) ?? [];
    lumps.set(key, index);
    for (let k = 0; k < CELLS; k += 1) for (let i = 0; i < CELLS; i += 1) for (let j = 0; j < CELLS; j += 1) {
      const o = (k * side + i) * side + j, here = at[o] > 0;
      // Every edge that leaves this point has four cells round it, and where the wall crosses it, a square between them.
      for (let way = 0; way < 3; way += 1) {
        const there = at[o + (way === 0 ? side : way === 1 ? 1 : side * side)] > 0;
        if (here === there || only?.has((i0 + i) * step, (j0 + j) * step, (k0 + k) * step) === false) continue;
        const [u, v] = AROUND[way], a = corners.get(keyOf(i0 + i, j0 + j, k0 + k)), b = corners.get(keyOf(i0 + i - u[0], j0 + j - u[1], k0 + k - u[2]));
        const c = corners.get(keyOf(i0 + i - u[0] - v[0], j0 + j - u[1] - v[1], k0 + k - u[2] - v[2])), d = corners.get(keyOf(i0 + i - v[0], j0 + j - v[1], k0 + k - v[2]));
        if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
        // Farther from the mouth than this it is the open ground, which is drawn already.
        if (Math.min(beside[a], beside[b], beside[c], beside[d]) > lip + under) continue;
        if (here) index.push(a, c, b, a, d, c);
        else index.push(a, b, c, a, c, d);
      }
    }
  }

  // Beside one stretch corners were worked out that only the next one needs.
  if (only !== null) {
    const now = new Map<number, number>(), had = { position: position.splice(0), normal: normal.splice(0), open: open.splice(0) };
    for (const l of lumps.values()) for (let q = 0; q < l.length; q += 1) {
      const c = l[q];
      let to = now.get(c);
      if (to === undefined) {
        now.set(c, to = now.size);
        for (let w = 0; w < 3; w += 1) {
          position.push(had.position[c * 3 + w]);
          normal.push(had.normal[c * 3 + w]);
        }
        open.push(had.open[c]);
      }
      l[q] = to;
    }
    yield;
  }

  return {
    position: new Float32Array(position), normal: new Float32Array(normal), open: new Float32Array(open),
    lumps: [...lumps.values()].filter((l) => l.length > 0).map((l) => {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const c of l) {
        for (let q = 0; q < 3; q += 1) {
          lo[q] = Math.min(lo[q], position[c * 3 + q]);
          hi[q] = Math.max(hi[q], position[c * 3 + q]);
        }
      }
      return { index: new Uint32Array(l), middle: v3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), radius: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 };
    }),
  };
}

/** The edges of a cube: from a corner to a corner. */
const EDGES: readonly (readonly number[])[] = [
  [0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1],
  [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1],
  [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1],
];
/** For an edge along x, y and z: the two ways to the cells round it, so that they are gone round the same way each time. */
const AROUND: readonly (readonly [readonly number[], readonly number[]])[] = [[[0, 1, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0]], [[1, 0, 0], [0, 1, 0]]];
