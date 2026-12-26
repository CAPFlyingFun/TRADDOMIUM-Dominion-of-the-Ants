/**
 * A GRID OF YES AND NO AS A SHORT TEXT, and back: how long each run of the same is, in base64. From TRADDOMIUM v0
 * (`src/game/discovery.ts`), where a mask is mostly long runs too.
 *
 * What is read may have been cut short or meddled with. Then all of it is refused, as in v0: a mask that is half understood is
 * worse than an empty one, for it looks as if it worked.
 *
 * Pure.
 */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALUE = ((): Int8Array => {
  const table = new Int8Array(128).fill(-1);
  for (let i = 0; i < LETTERS.length; i += 1) table[LETTERS.charCodeAt(i)] = i;
  return table;
})();

/** By hand and not by `btoa`: that wants a text of all the bytes first, and a browser's own `atob` is not the same strict everywhere. */
function lettersOf(bytes: ArrayLike<number>): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
    out += LETTERS[a >> 2] + LETTERS[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < bytes.length) out += LETTERS[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < bytes.length) out += LETTERS[c & 63];
  }
  return out;
}

function bytesOf(text: string): Uint8Array | null {
  // One letter left over is part of nothing.
  if (text.length % 4 === 1) return null;
  const bytes = new Uint8Array((text.length * 3) >> 2);
  let at = 0, kept = 0, bits = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i), v = code < 128 ? VALUE[code] : -1;
    if (v < 0) return null;
    kept = ((kept << 6) | v) & 0xffff;
    bits += 6;
    if (bits < 8) continue;
    bits -= 8;
    bytes[at] = (kept >> bits) & 0xff;
    at += 1;
  }
  return bytes.subarray(0, at);
}

/** Runs, the first of them of what isn't known, seven bits to a byte and the eighth for "goes on". */
function runsOf(cells: Uint8Array): number[] {
  const out: number[] = [];
  let value = 0, run = 0;
  const put = (): void => {
    let left = run;
    for (; left >= 0x80; left >>>= 7) out.push((left & 0x7f) | 0x80);
    out.push(left);
  };
  for (let i = 0; i < cells.length; i += 1) {
    if (cells[i] === value) run += 1;
    else {
      put();
      value = cells[i];
      run = 1;
    }
  }
  put();
  return out;
}

function fromRuns(bytes: Uint8Array, many: number): Uint8Array | null {
  const cells = new Uint8Array(many);
  let at = 0, value = 0;
  for (let i = 0; i < bytes.length; value = 1 - value) {
    let run = 0, shift = 0;
    for (;;) {
      if (i >= bytes.length || shift > 28) return null;
      const b = bytes[i];
      i += 1;
      run += (b & 0x7f) * 2 ** shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    if (run > many - at) return null;
    if (value === 1) cells.fill(1, at, at + run);
    at += run;
  }
  // One that stops short is a save that was cut off.
  return at === many ? cells : null;
}

function bitsOf(cells: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil(cells.length / 8));
  for (let i = 0; i < cells.length; i += 1) if (cells[i] === 1) out[i >> 3] |= 1 << (i & 7);
  return out;
}

function fromBits(bytes: Uint8Array, many: number): Uint8Array | null {
  if (bytes.length !== Math.ceil(many / 8)) return null;
  const cells = new Uint8Array(many);
  for (let i = 0; i < many; i += 1) cells[i] = (bytes[i >> 3] >> (i & 7)) & 1;
  return cells;
}

/** `cells`: 0 or 1 each. It is `r` and the runs, or where those would be longer `b` and a bit for each cell, which is the most it can come to. */
export function pack(cells: Uint8Array): string {
  const runs = runsOf(cells);
  return runs.length <= cells.length / 8 ? `r${lettersOf(runs)}` : `b${lettersOf(bitsOf(cells))}`;
}

/** So many cells again, or null: that is not what this was. */
export function unpack(text: unknown, many: number): Uint8Array | null {
  // Looked at before anything is made of it: it could be of any length.
  if (typeof text !== 'string' || text.length > 2 + Math.ceil(many / 6)) return null;
  const bytes = bytesOf(text.slice(1));
  if (bytes === null) return null;
  return text[0] === 'r' ? fromRuns(bytes, many) : text[0] === 'b' ? fromBits(bytes, many) : null;
}
