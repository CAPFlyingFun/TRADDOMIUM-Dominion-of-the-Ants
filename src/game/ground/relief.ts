/**
 * HOW THE LIGHT FEELS A PICTURE'S SHAPE. Beside every colour picture lies a grey one
 * of how high each point is. Out of that this works out how steeply every point
 * leans, once, when the pictures are loaded; the shaders then only read it. Leaning
 * worked out in the shader, from one pixel to the next, comes out in blocks.
 *
 * A point is four bytes: how much it leans along the picture and down it, how high it
 * is, and one spare. All twelve pictures lie in one stack, so they cost one reader.
 *
 * Pure.
 */

/** The steepest lean kept, cm up per cm along. A leaf's edge is a cliff, and a cliff is only as steep as this. */
export const REACH = 2.5;

/**
 * One layer of the stack. `grey` is the decoded picture, four bytes a point, `side`
 * points a side, and it wraps. `tall` is from its lowest to its highest and `wide` how
 * wide it is laid, both cm.
 */
export function leaning(grey: ArrayLike<number>, side: number, tall: number, wide: number, out: Uint8Array, offset = 0): void {
  // Eight weights either side, the picture's 255 steps, two points apart.
  const steep = (tall / 255 / 8) * (side / wide) * (127 / REACH);
  for (let y = 0; y < side; y += 1) {
    const above = ((y + side - 1) % side) * side, here = y * side, below = ((y + 1) % side) * side;
    for (let x = 0; x < side; x += 1) {
      const l = (x + side - 1) % side, r = (x + 1) % side;
      const al = grey[(above + l) * 4], a = grey[(above + x) * 4], ar = grey[(above + r) * 4];
      const hl = grey[(here + l) * 4], hr = grey[(here + r) * 4];
      const bl = grey[(below + l) * 4], b = grey[(below + x) * 4], br = grey[(below + r) * 4];
      const i = offset + (here + x) * 4;
      out[i] = Math.min(255, Math.max(1, Math.round(128 + (ar + 2 * hr + br - al - 2 * hl - bl) * steep)));
      out[i + 1] = Math.min(255, Math.max(1, Math.round(128 + (bl + 2 * b + br - al - 2 * a - ar) * steep)));
      out[i + 2] = grey[(here + x) * 4];
      out[i + 3] = 255;
    }
  }
}
