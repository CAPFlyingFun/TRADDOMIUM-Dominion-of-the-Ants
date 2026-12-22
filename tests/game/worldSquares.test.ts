/** NO CRACKS BETWEEN SQUARES: every file, against every neighbour and the whole-island grid. */
import { describe, expect, it } from 'vitest';
import { hasHdSquare, HD_SQUARES } from '../../src/engine/world/hdSquares';
import { decodeCoarse, decodeHdTile, NODATA } from '../../src/engine/world/dem';
import { fileBytes, squareBytes } from '../engine/survey';

describe('the height files, all of them', () => {
  const squares = new Map<number, Int16Array>();
  for (let row = 0; row < 64; row += 1) {
    for (let col = 0; col < 64; col += 1) if (hasHdSquare(col, row)) squares.set(row * 64 + col, decodeHdTile(squareBytes({ col, row })).samples);
  }
  const coarse = decodeCoarse(fileBytes('public/kauai-1025.bin')).samples;

  it('have no sample without a height', () => {
    expect(squares.size).toBe(HD_SQUARES);
    for (const samples of squares.values()) expect(samples.includes(NODATA)).toBe(false);
    expect(coarse.includes(NODATA)).toBe(false);
  });

  it('have no shafts in the shore: nowhere does the sea floor drop a hundred metres in one step', () => {
    let shafts = 0;
    for (const s of squares.values()) {
      for (let i = 0; i < s.length; i += 1) {
        if (s[i] >= -500) continue;
        if ((i % 65 < 64 && s[i + 1] - s[i] > 1000) || (i % 65 > 0 && s[i - 1] - s[i] > 1000) || (s[i + 65] ?? s[i]) - s[i] > 1000 || (s[i - 65] ?? s[i]) - s[i] > 1000) shafts += 1;
      }
    }
    expect(shafts).toBe(0);
  });

  it('agree with each other along every shared edge, and with the whole-island grid at every point they share', () => {
    let wrong = 0;
    for (const [key, s] of squares) {
      const col = key % 64;
      const row = Math.floor(key / 64);
      const east = col < 63 ? squares.get(key + 1) : undefined;
      const south = squares.get(key + 64);
      for (let i = 0; i < 65; i += 1) {
        if (east && s[i * 65 + 64] !== east[i * 65]) wrong += 1;
        if (south && s[64 * 65 + i] !== south[i]) wrong += 1;
      }
      for (let z = 0; z <= 64; z += 4) {
        for (let x = 0; x <= 64; x += 4) if (s[z * 65 + x] !== coarse[(row * 16 + z / 4) * 1025 + col * 16 + x / 4]) wrong += 1;
      }
    }
    expect(wrong).toBe(0);
  });
});
