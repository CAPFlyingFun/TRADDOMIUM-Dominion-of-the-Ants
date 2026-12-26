/**
 * THE GROUND SHE HAS SEEN CLOSE TO, in small cells, for the map round her. The island has 78 billion of them, so they are kept
 * in squares of 32 by 32, and only those she has touched. When there are too many, the one she was last near the longest
 * ago is forgotten.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { pack, unpack } from './packed';

const SIDE = 32;
/** Squares are counted from the middle of the island, to either side. */
const HALF = 1 << 20;

interface Square {
  readonly cells: Uint8Array;
  /** As it is written, until something in it changes. */
  text: string | null;
}

const keyOf = (x: number, z: number): number => (x + HALF) * 2 * HALF + z + HALF;

export class GroundFog {
  /** The one she was near last comes last. */
  private readonly squares = new Map<number, Square>();
  private lastKey = NaN;
  private last: Square | undefined;
  /** For each row of cells, from the middle one outward: how far the circle goes to either side. */
  private readonly rows: readonly number[];

  /** `cell`: how wide one is, cm. `most`: so many squares are kept. */
  constructor(readonly cell: number, radius: number, private readonly most: number) {
    const r = radius / cell;
    this.rows = Array.from({ length: Math.floor(r) + 1 }, (_, z) => Math.floor(Math.sqrt(r * r - z * z)));
  }

  get many(): number {
    return this.squares.size;
  }

  /** The cell a place is in, counted from the middle of the island. */
  cellOf(w: number): number {
    return Math.floor(w / this.cell);
  }

  /** All of the circle round this cell. Is any of it new? */
  reveal(cx: number, cz: number): boolean {
    const { rows } = this, reach = rows.length - 1;
    let fresh = false;
    for (let sz = (cz - reach) >> 5; sz <= (cz + reach) >> 5; sz += 1) {
      for (let sx = (cx - reach) >> 5; sx <= (cx + reach) >> 5; sx += 1) fresh = this.within(sx, sz, cx, cz) || fresh;
    }
    if (fresh) for (const key of this.squares.keys()) {
      if (this.squares.size <= this.most) break;
      this.squares.delete(key);
      this.lastKey = NaN;
    }
    return fresh;
  }

  /** What of that circle is in this square. */
  private within(sx: number, sz: number, cx: number, cz: number): boolean {
    const { rows, squares } = this, key = keyOf(sx, sz), old = squares.get(key), square = old ?? { cells: new Uint8Array(SIDE * SIDE), text: null };
    let touched = false, fresh = false;
    for (let z = Math.max(0, cz - rows.length + 1 - sz * SIDE); z < Math.min(SIDE, cz + rows.length - sz * SIDE); z += 1) {
      const wide = rows[Math.abs(sz * SIDE + z - cz)], from = Math.max(0, cx - wide - sx * SIDE), to = Math.min(SIDE - 1, cx + wide - sx * SIDE);
      for (let i = z * SIDE + from; i <= z * SIDE + to; i += 1) {
        touched = true;
        if (square.cells[i] === 1) continue;
        square.cells[i] = 1;
        fresh = true;
      }
    }
    if (!touched) return false;
    if (fresh) square.text = null;
    // Taken out and put in again it is the last.
    squares.delete(key);
    squares.set(key, square);
    this.lastKey = NaN;
    return fresh;
  }

  has({ wx, wz }: WorldPoint): boolean {
    const x = this.cellOf(wx), z = this.cellOf(wz), key = keyOf(x >> 5, z >> 5);
    // A map asks for one cell after another, and mostly in the same square.
    if (key !== this.lastKey) {
      this.last = this.squares.get(key);
      this.lastKey = key;
    }
    return this.last !== undefined && this.last.cells[(z & 31) * SIDE + (x & 31)] === 1;
  }

  /** `[x, z, cells]` for each, the longest ago first. */
  write(): unknown {
    return [...this.squares].map(([key, square]) => [Math.floor(key / (2 * HALF)) - HALF, (key % (2 * HALF)) - HALF, (square.text ??= pack(square.cells))]);
  }

  read(raw: unknown): void {
    if (!Array.isArray(raw)) return;
    for (const one of raw.slice(-this.most) as unknown[]) {
      if (!Array.isArray(one)) continue;
      const [x, z, text] = one as unknown[], cells = unpack(text, SIDE * SIDE);
      if (cells === null || !isSquare(x) || !isSquare(z)) continue;
      this.squares.set(keyOf(x, z), { cells, text: text as string });
    }
  }
}

const isSquare = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) < HALF;
