/**
 * A SQUARE RING OF GROUND, DRAWN ONLY WHERE SHE LOOKS. The rings of
 * `terrain/TerrainView.ts` and of the game's fine ground lie all round her.
 * Each is cut in twelve blocks that go round its rim, and its list of triangles
 * goes round twice, so whatever stretch of the rim is in the picture is one run
 * of that list and one draw.
 */
import * as THREE from 'three';
import type { View } from './View';

/** The blocks round the rim of a 4 × 4 square, in order: column, row. */
const RIM: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1]];
export const RIM_BLOCKS = RIM.length;

/**
 * The block a cell of a ring belongs to. Where the hole is a step to one side a
 * strip of the middle is left, one cell wide: it goes with the blocks it lies
 * against, not with those at its ends.
 */
export function blockOf(col: number, row: number, quads: number): number {
  let c = Math.floor((col * 4) / quads), r = Math.floor((row * 4) / quads);
  if (c > 0 && c < 3 && r > 0 && r < 3) {
    const from = quads / 4, to = (quads * 3) / 4 - 1;
    const least = Math.min(col - from, to - col, row - from, to - row);
    if (row - from === least) r = 0;
    else if (to - row === least) r = 3;
    else if (col - from === least) c = 0;
    else c = 3;
  }
  return RIM.findIndex(([x, y]) => x === c && y === r);
}

const STARTS = new WeakMap<THREE.BufferAttribute, readonly number[]>();

/** A ring's triangles from those of each block, twice round. */
export function roundTwice(blocks: readonly (readonly number[])[], wide: boolean): THREE.BufferAttribute {
  const once = blocks.flat();
  const all = [...once, ...once];
  const index = wide ? new THREE.Uint32BufferAttribute(all, 1) : new THREE.Uint16BufferAttribute(all, 1);
  const starts: number[] = [];
  let at = 0;
  for (let i = 0; i <= blocks.length * 2; i += 1) {
    starts.push(at);
    at += blocks[i % blocks.length].length;
  }
  STARTS.set(index, starts);
  return index;
}

/** Give a geometry one of those lists, all of it once round. */
export function wearRound(geometry: THREE.BufferGeometry, index: THREE.BufferAttribute): void {
  geometry.setIndex(index);
  const starts = STARTS.get(index);
  geometry.setDrawRange(0, starts === undefined ? Infinity : starts[RIM_BLOCKS]);
}

/** How low and how high each block of a ring lies. */
export class RimHeights {
  private readonly low = new Float64Array(RIM_BLOCKS);
  private readonly high = new Float64Array(RIM_BLOCKS);

  /** Read the heights of a square of `quads` + 1 corners a side: each block's, and `spill` cells more all round for what may go with it. */
  measure(quads: number, heightAt: (corner: number) => number, spill = 1): void {
    const { low, high } = this, side = quads + 1;
    low.fill(Infinity);
    high.fill(-Infinity);
    RIM.forEach(([c, r], b) => {
      const c0 = Math.max(0, Math.floor((c * quads) / 4) - spill), c1 = Math.min(quads, Math.ceil(((c + 1) * quads) / 4) + spill);
      const r0 = Math.max(0, Math.floor((r * quads) / 4) - spill), r1 = Math.min(quads, Math.ceil(((r + 1) * quads) / 4) + spill);
      for (let row = r0; row <= r1; row += 1) {
        for (let i = row * side + c0; i <= row * side + c1; i += 1) {
          const y = heightAt(i);
          if (y < low[b]) low[b] = y;
          if (y > high[b]) high[b] = y;
        }
      }
    });
  }

  /**
   * Draw the stretch of the rim that is in the picture. `x`, `y`, `z`: the
   * square's middle from the eye, `y` that of height nought; `half`: half its
   * width, `cell` how far a block spills over its own quarter; `spare`: how far anything on it may reach
   * past its own corners.
   * False when none of it is.
   */
  draw(geometry: THREE.BufferGeometry, view: View, x: number, y: number, z: number, half: number, cell: number, spare: number): boolean {
    const starts = STARTS.get(geometry.getIndex() as THREE.BufferAttribute);
    if (starts === undefined) return true;
    const { low, high } = this, wide = half / 4, across = (wide + cell) * Math.SQRT2;
    let seen = 0;
    for (let b = 0; b < RIM_BLOCKS; b += 1) {
      const [c, r] = RIM[b];
      const tall = (high[b] - low[b]) / 2;
      if (view.sees(x + (c * 2 - 3) * wide, y + low[b] + tall, z + (r * 2 - 3) * wide, Math.hypot(across, tall) + spare)) seen |= 1 << b;
    }
    if (seen === 0) return false;
    // The shortest way round that has them all: everything but the longest stretch unseen.
    let from = 0, length = RIM_BLOCKS;
    for (let b = 0; b < RIM_BLOCKS; b += 1) {
      if ((seen & (1 << b)) === 0) continue;
      let gap = 0;
      while (gap < RIM_BLOCKS && (seen & (1 << ((b + RIM_BLOCKS - 1 - gap) % RIM_BLOCKS))) === 0) gap += 1;
      if (RIM_BLOCKS - gap < length) {
        length = RIM_BLOCKS - gap;
        from = b;
      }
    }
    geometry.setDrawRange(starts[from], starts[from + length] - starts[from]);
    return true;
  }
}
