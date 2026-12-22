import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { decodeCoarse, decodeHdTile, hdTileAt, hdTileFromName, hdTileName, HD_TILE_BYTES } from '../../src/engine/world/dem';
import { hasHdSquare, HD_SQUARES } from '../../src/engine/world/hdSquares';
import { territoryAt, territoryName } from '../../src/game/world/grid';
import { START } from '../../src/game/world/start';

const bytes = (path: string): ArrayBuffer => {
  const b = readFileSync(path);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const square = (col: number, row: number) => decodeHdTile(bytes(`public/kauai-hd/${hdTileName({ col, row })}.bin`));

describe('the height files', () => {
  it('are exactly the squares the game thinks they are', () => {
    const files = readdirSync('public/kauai-hd');
    expect(files).toHaveLength(HD_SQUARES);
    for (const f of files) {
      const id = hdTileFromName(f.replace('.bin', ''));
      expect(id && hasHdSquare(id.col, id.row)).toBe(true);
    }
    expect(readFileSync('public/kauai-hd/BJ22.bin')).toHaveLength(HD_TILE_BYTES);
  });

  it('use the same names as the map', () => {
    for (const at of [START, world(0, 0), world(-2_700_000, 2_500_000)]) {
      expect(territoryName(territoryAt(at)).split('-')[0]).toBe(hdTileName(hdTileAt(at)));
    }
  });

  it('meet their neighbours exactly and agree with the whole-island grid', () => {
    const coarse = decodeCoarse(bytes('public/kauai-1025.bin'));
    let checked = 0;
    for (let row = 0; row < 63; row += 3) {
      for (let col = 0; col < 63; col += 3) {
        if (!hasHdSquare(col, row) || !hasHdSquare(col + 1, row)) continue;
        const a = square(col, row).samples;
        const b = square(col + 1, row).samples;
        for (let z = 0; z < 65; z++) expect(a[z * 65 + 64]).toBe(b[z * 65]);
        expect(a[0]).toBe(coarse.samples[row * 16 * 1025 + col * 16]);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(existsSync('public/kauai-hd/A1.bin')).toBe(hasHdSquare(0, 0));
  });
});
