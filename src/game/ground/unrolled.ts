/**
 * A CURVED LEAF LAID OUT FLAT, so a picture can be put on it without a seam
 * wherever it bends. The engine builds fronds and broad leaves as strips: pairs
 * of corners one either side of the rib, foot to tip. Laid flat, how far along
 * is the length of rib behind it, and how far across is half the pair's width.
 *
 * It only reads the leaf. Its corners stay where they are.
 *
 * Pure.
 */

/**
 * For every corner: across, along, and 1 where it is part of such a strip, or
 * 0 0 0 where it isn't (a stem, a petal, a bush's blob). In the leaf's own
 * units. `leaf` is the engine's `aLeaf`: across from −1 to 1 and along from 0 to 1.
 */
export function unrolled(positions: ArrayLike<number>, leaf: ArrayLike<number>): Float32Array {
  const corners = positions.length / 3;
  const out = new Float32Array(corners * 3);
  let along = 0;
  // A strip's piece is two triangles: left, right, next right; left, next right, next left.
  const ACROSS = [-1, 1, 1, -1, 1, -1];
  for (let i = 0; i + 5 < corners;) {
    const foot = leaf[i * 2 + 1], tip = leaf[(i + 2) * 2 + 1];
    const strip = tip > foot && ACROSS.every((side, k) => leaf[(i + k) * 2] === side && leaf[(i + k) * 2 + 1] === (k === 2 || k > 3 ? tip : foot));
    if (!strip) {
      i += 3;
      continue;
    }
    if (foot === 0) along = 0;
    const at = (k: number): readonly [number, number, number] => [positions[(i + k) * 3], positions[(i + k) * 3 + 1], positions[(i + k) * 3 + 2]];
    const [l0, r0, r1, l1] = [at(0), at(1), at(2), at(5)];
    const wide = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const mid = (a: readonly number[], b: readonly number[]): number[] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const next = along + wide(mid(l0, r0), mid(l1, r1));
    const half0 = wide(l0, r0) / 2, half1 = wide(l1, r1) / 2;
    ACROSS.forEach((side, k) => {
      const far = k === 2 || k > 3;
      out.set([side * (far ? half1 : half0), far ? next : along, 1], (i + k) * 3);
    });
    along = next;
    i += 6;
  }
  return out;
}
