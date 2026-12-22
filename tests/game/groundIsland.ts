/** The real island, read from `public/`, for tests that need true ground under them. */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { decodeCoarse, decodeHdTile, hdTileAt, hdTileName, HD_TILE_SPAN } from '../../src/engine/world/dem';
import { repairGrid } from '../../src/engine/world/demRepair';
import { HabitatMap, type Habitat } from '../../src/engine/world/habitat';
import { Heightfield } from '../../src/engine/world/heightfield';
import { decodeVeg } from '../../src/engine/world/landcover';
import { islandChannels } from '../../src/engine/world/water/islandChannels';
import { START } from '../../src/game/world/start';

function read(path: string): ArrayBuffer {
  const b = readFileSync(resolve('public', path));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

export interface TestIsland {
  readonly field: Heightfield;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  readonly baseHeight: (at: WorldPoint) => number;
}

let shared: TestIsland | null = null;

/** Places worth standing in, found on the survey: gentle ground of each sort. */
export const PLACES: Readonly<Record<string, WorldPoint>> = Object.freeze({
  start: START,
  beach: world(-2_509_000, -130_000),
  forest: world(-135_000, -1_836_000),
  rocky: world(-2_175_000, -424_000),
  grass: world(918_000, -1_863_000),
});

export function testIsland(): TestIsland {
  if (shared !== null) return shared;
  const coarse = repairGrid(decodeCoarse(read('kauai-1025.bin'))).grid;
  const map = new HabitatMap({ landcover: decodeVeg(read('kauai-veg.bin')), coarse, isChannel: islandChannels(coarse).isChannel });
  const field = new Heightfield(coarse);
  for (const p of Object.values(PLACES)) {
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const id = hdTileAt(world(p.wx + dx * HD_TILE_SPAN * 0.4, p.wz + dz * HD_TILE_SPAN * 0.4));
      const path = `kauai-hd/${hdTileName(id)}.bin`;
      if (!field.hasTile(id) && existsSync(resolve('public', path))) field.addTile(id, repairGrid(decodeHdTile(read(path))).grid);
    }
  }
  shared = { field, habitatAt: (at) => map.at(at), baseHeight: (at) => field.heightAt(at) };
  return shared;
}
