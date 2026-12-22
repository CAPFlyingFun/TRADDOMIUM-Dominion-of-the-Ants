/**
 * THE SHAPES OF LEAF SCRAPS: a few bent, torn sheets a dozen triangles wide.
 * Both the picture and the thing an ant climbs are built from these corners, so
 * they can't disagree.
 *
 * A sheet lies in x and z, one unit long along z, and bends up in y.
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';

const ROWS = 4;
const COLS = 3;
/** How thick a sheet is, for a length of 1. */
export const SCRAP_THICK = 0.014;

export interface Scrap {
  /** x, y, z of every corner of the middle of the sheet, row by row. */
  readonly corners: Float32Array;
  /** Three corner numbers a triangle, wound so the upper side faces up. */
  readonly triangles: Uint16Array;
  /** Corner numbers once round the rim. */
  readonly rim: readonly number[];
  readonly columns: number;
}

type Bend = (across: number, along: number) => number;

function scrap(seed: number, halfWidth: (along: number) => number, torn: number, bend: Bend): Scrap {
  const corners: number[] = [];
  for (let r = 0; r <= ROWS; r += 1) {
    const along = r / ROWS;
    const half = halfWidth(along);
    const slip = (stableHash(r, seed, 1) - 0.5) * torn;
    for (let c = 0; c <= COLS; c += 1) {
      const across = [-1, -0.33, 0.33, 1][c];
      const edge = Math.abs(across) === 1 ? 1 - torn * stableHash(r, c, seed) : 1;
      const end = r === 0 || r === ROWS ? torn * 0.4 * (stableHash(c, r, seed + 7) - 0.5) : 0;
      const x = across * half * edge + slip * 0.2;
      const z = along - 0.5 + end;
      corners.push(x, bend(x, z), z);
    }
  }
  const triangles: number[] = [];
  const side = COLS + 1;
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const a = r * side + c, b = a + 1, d = a + side, e = d + 1;
      // Split along alternate diagonals, so folds don't all run one way.
      if ((r + c) & 1) triangles.push(a, d, b, b, d, e);
      else triangles.push(a, d, e, a, e, b);
    }
  }
  const rim: number[] = [];
  for (let c = 0; c < COLS; c += 1) rim.push(c);
  for (let r = 0; r < ROWS; r += 1) rim.push(r * side + COLS);
  for (let c = COLS; c > 0; c -= 1) rim.push(ROWS * side + c);
  for (let r = ROWS; r > 0; r -= 1) rim.push(r * side);
  return { corners: new Float32Array(corners), triangles: new Uint16Array(triangles), rim, columns: side };
}

export const SCRAPS: readonly Scrap[] = Object.freeze([
  // A small whole leaf: folded at the rib, tip curling up.
  scrap(3, (t) => 0.03 + 0.27 * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.03)) ** 0.8, 0.06, (x, z) => 0.3 * Math.abs(x) + 0.55 * Math.max(0, z) ** 2 + 0.1 * z * z),
  // Half a leaf, torn across, one side lifted.
  scrap(11, (t) => 0.34 - 0.16 * t * t, 0.3, (x, z) => 0.35 * x * x + 0.22 * x * z + 0.12 * Math.sin(z * 6)),
  // A crumpled scrap.
  scrap(19, (t) => 0.36 + 0.08 * Math.sin(t * 7), 0.4, (x, z) => 0.1 * Math.sin(x * 8 + 1) + 0.1 * Math.sin(z * 7) + 0.25 * x * z),
  // A curl of bark or husk: a gutter, lying on its back.
  scrap(29, (t) => 0.24 + 0.05 * Math.sin(t * 9 + 1), 0.22, (x, z) => 2.1 * x * x + 0.1 * z * z),
]);
