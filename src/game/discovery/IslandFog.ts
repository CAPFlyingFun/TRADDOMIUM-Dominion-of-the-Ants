/**
 * WHICH PARTS OF THE ISLAND SHE HAS BEEN NEAR: one answer for each territory (`world/grid.ts`), 109 m across, and all of them
 * within a circle round her become known at once. It is v0's discovery mask, on this game's own grid.
 *
 * Pure.
 */
import { ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';
import { TERRITORIES_ACROSS as ACROSS, TERRITORY_SPAN as SPAN } from '../world/grid';
import { pack, unpack } from './packed';

const HALF = ISLAND_SPAN / 2;

export class IslandFog {
  private cells: Uint8Array = new Uint8Array(ACROSS * ACROSS);
  /** As it is written, until something in it changes: it is a quarter of a million cells to look through. */
  private text: string | null = null;

  /** Everything whose middle is within so many cm of here. Is any of it new? A circle, and not the square round it, or the fog would go in diamonds. */
  reveal({ wx, wz }: WorldPoint, radius: number): boolean {
    const x0 = Math.max(0, Math.floor((wx - radius + HALF) / SPAN)), x1 = Math.min(ACROSS - 1, Math.floor((wx + radius + HALF) / SPAN));
    const z0 = Math.max(0, Math.floor((wz - radius + HALF) / SPAN)), z1 = Math.min(ACROSS - 1, Math.floor((wz + radius + HALF) / SPAN));
    let fresh = false;
    for (let z = z0; z <= z1; z += 1) {
      const dz = (z + 0.5) * SPAN - HALF - wz;
      for (let x = x0; x <= x1; x += 1) {
        const dx = (x + 0.5) * SPAN - HALF - wx, i = z * ACROSS + x;
        if (this.cells[i] === 1 || dx * dx + dz * dz > radius * radius) continue;
        this.cells[i] = 1;
        fresh = true;
      }
    }
    if (fresh) this.text = null;
    return fresh;
  }

  has({ wx, wz }: WorldPoint): boolean {
    const x = Math.floor((wx + HALF) / SPAN), z = Math.floor((wz + HALF) / SPAN);
    return x >= 0 && z >= 0 && x < ACROSS && z < ACROSS && this.cells[z * ACROSS + x] === 1;
  }

  /** Which of them she is in: another number, another one. */
  static cellOf({ wx, wz }: WorldPoint): number {
    return Math.floor((wz + HALF) / SPAN) * ACROSS + Math.floor((wx + HALF) / SPAN);
  }

  /** The middle of the one a place is in. */
  static middleOf({ wx, wz }: WorldPoint): WorldPoint {
    return world((Math.floor(wx / SPAN) + 0.5) * SPAN, (Math.floor(wz / SPAN) + 0.5) * SPAN);
  }

  write(): string {
    return (this.text ??= pack(this.cells));
  }

  read(text: unknown): void {
    this.cells = unpack(text, this.cells.length) ?? this.cells;
  }
}
