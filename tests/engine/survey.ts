/** The shipped height files, read from disk, for tests that need the real island. */
import { readFileSync } from 'node:fs';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { decodeCoarse, decodeHdTile, hdTileName, hdTilesNear, type DemGrid, type HdTileId } from '../../src/engine/world/dem';
import { repairGrid } from '../../src/engine/world/demRepair';
import { hasHdSquare } from '../../src/engine/world/hdSquares';
import type { Heightfield } from '../../src/engine/world/heightfield';

export const fileBytes = (path: string): ArrayBuffer => {
  const b = readFileSync(path);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

let coarse: DemGrid | null = null;
export const coarseGrid = (): DemGrid => (coarse ??= repairGrid(decodeCoarse(fileBytes('public/kauai-1025.bin'))).grid);

export const squareBytes = (id: HdTileId): ArrayBuffer => fileBytes(`public/kauai-hd/${hdTileName(id)}.bin`);
export const squareGrid = (id: HdTileId): DemGrid => repairGrid(decodeHdTile(squareBytes(id))).grid;
export const squaresNear = (at: WorldPoint, reach: number): HdTileId[] => hdTilesNear(at, reach).filter((id) => hasHdSquare(id.col, id.row));

/** Everything within `reach`, there at once. */
export function fillAround(field: Heightfield, at: WorldPoint, reach: number): void {
  for (const id of squaresNear(at, reach)) if (!field.hasTile(id)) field.addTile(id, squareGrid(id));
}

/** Inland, on all four sides: every one of its 121 squares has a file. */
export const INLAND: WorldPoint = world(1_200_000, 300_000);
/** Waimea's canyon wall, 40 degrees. */
export const CANYON_WALL: WorldPoint = world(-1_215_200, -143_200);
/** The steepest ground within 900 m of where the game starts, 32 degrees. */
export const STEEP_NEAR_START: WorldPoint = world(2_533_515, -861_492);

/**
 * The same ground, saying that every arrival touched everything. A cache that
 * reads this one refills in full each time, which is what the real one's
 * answers are held against.
 */
export function blunt(field: Heightfield): Heightfield {
  const view = Object.create(field) as Heightfield;
  view.revisionNear = () => field.revision();
  return view;
}
