/**
 * CUT THE ISLAND'S HEIGHT SURVEY INTO GRID SQUARES.
 *
 *   node scripts/cut-tiles.mjs <folder with Micro Battle's 8 x 8 kauai-hd tiles>
 *
 * Reads 64 files of 513 x 513 samples (7 km each) and writes public/kauai-hd/
 * A1.bin .. BL64.bin, 65 x 65 samples (875 m) each: one file per grid square, so
 * the squares on the map are the squares that stream. No surveyed sample changes.
 *
 * THE SONAR'S GAPS ARE FILLED FIRST, over the whole survey at once. There are
 * 773 samples with no value, nearly all in the sea off the Napali coast. Filled
 * one file at a time, two neighbours guess differently along the edge they share
 * (by up to 1.7 km), and the whole-island grid guesses differently again (33
 * islets that aren't there). So public/kauai-1025.bin is written here too: every
 * fourth sample of the same filled survey.
 *
 * Squares that are deep sea floor all over are not written. The whole-island
 * grid already covers them, and nobody sees them. Which squares exist goes into
 * src/engine/world/hdSquares.ts, so the game never asks for a missing file.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const from = process.argv[2];
if (!from) throw new Error('say where the 8 x 8 tiles are');
const OLD = 512;
const NEW = 64;
const SIDE = 8 * OLD + 1;
/** Decimetres. A square whose highest point is 30 m down is skipped. */
const DEEP = -300;

const all = new Int16Array(SIDE * SIDE);
for (let row = 0; row < 8; row++) {
  for (let col = 0; col < 8; col++) {
    const bytes = readFileSync(`${from}/${'ABCDEFGH'[col]}${row + 1}.bin`);
    if (bytes.length !== 513 * 513 * 2) throw new Error(`tile ${col},${row} is the wrong size`);
    for (let z = 0; z <= OLD; z++) {
      for (let x = 0; x <= OLD; x++) all[(row * OLD + z) * SIDE + col * OLD + x] = bytes.readInt16LE((z * 513 + x) * 2);
    }
  }
}

// Fill each gap with the mean of its neighbours that have a value, again and
// again until none is left. The same rule as src/engine/world/demRepair.ts.
const NONE = -32768;
let gaps = [];
for (let i = 0; i < all.length; i++) if (all[i] === NONE) gaps.push(i);
const found = gaps.length;
while (gaps.length > 0) {
  const fills = [];
  for (const i of gaps) {
    let sum = 0;
    let n = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = (i % SIDE) + dx;
        const z = Math.floor(i / SIDE) + dz;
        if (x < 0 || z < 0 || x >= SIDE || z >= SIDE || all[z * SIDE + x] === NONE) continue;
        sum += all[z * SIDE + x];
        n++;
      }
    }
    if (n > 0) fills.push([i, Math.round(sum / n)]);
  }
  if (fills.length === 0) throw new Error(`${gaps.length} gaps have nothing around them`);
  for (const [i, v] of fills) all[i] = v;
  gaps = gaps.filter((i) => all[i] === NONE);
}

const coarse = Buffer.alloc(1025 * 1025 * 2);
for (let z = 0; z < 1025; z++) for (let x = 0; x < 1025; x++) coarse.writeInt16LE(all[z * 4 * SIDE + x * 4], (z * 1025 + x) * 2);
writeFileSync('public/kauai-1025.bin', coarse);

const letters = (i) => (i < 26 ? '' : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26));
const out = 'public/kauai-hd';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const mask = Buffer.alloc((NEW * NEW) / 8);
let written = 0;
for (let row = 0; row < NEW; row++) {
  for (let col = 0; col < NEW; col++) {
    const tile = Buffer.alloc(65 * 65 * 2);
    let highest = -32768;
    for (let z = 0; z <= 64; z++) {
      for (let x = 0; x <= 64; x++) {
        const v = all[(row * 64 + z) * SIDE + col * 64 + x];
        highest = Math.max(highest, v);
        tile.writeInt16LE(v, (z * 65 + x) * 2);
      }
    }
    if (highest < DEEP) continue;
    writeFileSync(`${out}/${letters(col)}${row + 1}.bin`, tile);
    const i = row * NEW + col;
    mask[i >> 3] |= 1 << (i & 7);
    written++;
  }
}
writeFileSync('src/engine/world/hdSquares.ts', `/**
 * WHICH GRID SQUARES HAVE A HEIGHT FILE. Written by scripts/cut-tiles.mjs; do not edit.
 * ${written} of ${NEW * NEW}. The rest are deep sea floor and use the whole-island grid.
 * One bit per square, row by row from the north-west, lowest bit first.
 */
const MASK = '${mask.toString('base64')}';

const bits = Uint8Array.from(atob(MASK), (c) => c.charCodeAt(0));

export const HD_SQUARES = ${written};

export function hasHdSquare(col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= ${NEW} || row >= ${NEW}) return false;
  const i = row * ${NEW} + col;
  return ((bits[i >> 3] >> (i & 7)) & 1) === 1;
}
`);
console.log(`${written} squares written, ${found} gaps filled`);
