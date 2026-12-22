/**
 * THE GROUND'S GRAIN, as small square pictures that repeat without a seam.
 *
 * Each picture is made once, here, by dropping hundreds of grains, crumbs or
 * flakes onto a square from the largest to the smallest, so that small ones
 * lie on big ones the way real soil does. The phone's graphics chip reads the
 * pictures for colour and relief; `shape.ts` reads the same numbers for the
 * height feet stand on. One source, so what is drawn is what is walked on.
 *
 * Four bytes a texel: slope along u, slope along v, height, and a number that
 * differs from grain to grain (its colour).
 *
 * Pure. Same pictures on every phone.
 */
import { mulberry32, stableHash } from '../../engine/world/random';

/** Texels a side. */
export const TILE_SIDE = 512;
const MASK = TILE_SIDE - 1;
const TAU = Math.PI * 2;

/** Which picture is which. `mid` ones hold crumbs, `fine` ones hold grains. */
export const LAYER = Object.freeze({
  midSoil: 0, midSand: 1, midRock: 2, midLitter: 3,
  fineSoil: 4, fineSand: 5, fineRock: 6, fineLitter: 7,
  lumps: 8, ripples: 9, patch: 10, bark: 11,
});
export const LAYER_COUNT = 12;

export interface Tiles {
  /** LAYER_COUNT pictures of TILE_SIDE × TILE_SIDE × 4 bytes. */
  readonly data: Uint8Array;
  /** Per picture: the slope a full byte stands for, in heights (0..1) per whole tile. */
  readonly steepest: Float32Array;
}

/** A square being filled. Heights are in texels until `finish` scales them to 0..1. */
class Sheet {
  readonly h = new Float32Array(TILE_SIDE * TILE_SIDE);
  readonly id = new Uint8Array(TILE_SIDE * TILE_SIDE).fill(128);

  /** Smooth hills: `waves` across the square, wrapping. */
  hills(waves: number, height: number, salt: number): void {
    addNoise(this.h, waves, height, salt);
  }

  /** A smooth swelling added to what is there, not laid on top of it. */
  swell(cx: number, cy: number, a: number, b: number, turn: number, tall: number): void {
    const { h } = this;
    const c = Math.cos(turn), s = Math.sin(turn);
    const reach = Math.ceil(Math.max(a, b));
    for (let y = Math.floor(cy) - reach; y <= cy + reach; y += 1) {
      const dy = y - cy;
      for (let x = Math.floor(cx) - reach; x <= cx + reach; x += 1) {
        const dx = x - cx;
        const u = (dx * c + dy * s) / a, v = (dy * c - dx * s) / b;
        const q = 1 - u * u - v * v;
        if (q > 0) h[(y & MASK) * TILE_SIDE + (x & MASK)] += tall * q * q;
      }
    }
  }

  /** Thin wandering cracks, along the lines where a smooth noise crosses its middle. */
  cracks(waves: number, deep: number, wide: number, salt: number): void {
    const n = new Float32Array(this.h.length);
    addNoise(n, waves, 1, salt);
    addNoise(n, waves * 3, 0.35, salt + 1);
    for (let i = 0; i < n.length; i += 1) {
      const away = Math.abs(n[i] - 0.675) / wide;
      if (away < 1) this.h[i] -= deep * (1 - away) ** 2;
    }
  }

  /**
   * One grain: a dome `a` by `b` texels, `tall` texels high, its foot at `lift`,
   * with up to two flats knocked off it so it isn't an egg. `flat` 0 is a round
   * dome, 1 a plate.
   */
  grain(cx: number, cy: number, a: number, b: number, turn: number, tall: number, lift: number, flat: number, tint: number, cuts: readonly number[]): void {
    const { h, id } = this;
    const c = Math.cos(turn), s = Math.sin(turn);
    const reach = Math.ceil(Math.max(a, b)) + 1;
    const x0 = Math.floor(cx) - reach, y0 = Math.floor(cy) - reach;
    for (let y = y0; y <= y0 + 2 * reach + 1; y += 1) {
      const dy = y - cy;
      const row = (y & MASK) * TILE_SIDE;
      for (let x = x0; x <= x0 + 2 * reach + 1; x += 1) {
        const dx = x - cx;
        const u = (dx * c + dy * s) / a;
        const v = (dy * c - dx * s) / b;
        const r2 = u * u + v * v;
        if (r2 >= 1) continue;
        let top = 1 - r2;
        if (flat > 0) top = Math.min(1, top * (1 + 7 * flat)) * (1 - 0.12 * flat * (u + 1));
        for (let k = 0; k + 2 < cuts.length; k += 3) {
          const plane = cuts[k + 2] - (u * cuts[k] + v * cuts[k + 1]);
          if (plane < top) top = plane;
        }
        const height = lift + tall * top;
        const i = row + (x & MASK);
        if (top > 0 && height > h[i]) {
          h[i] = height;
          id[i] = tint;
        }
      }
    }
  }

  /** A round pit. */
  pit(cx: number, cy: number, r: number, deep: number): void {
    const { h } = this;
    const reach = Math.ceil(r);
    for (let y = Math.floor(cy) - reach; y <= cy + reach; y += 1) {
      for (let x = Math.floor(cx) - reach; x <= cx + reach; x += 1) {
        const q = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
        if (q > 0) h[(y & MASK) * TILE_SIDE + (x & MASK)] -= deep * Math.sqrt(q);
      }
    }
  }

  at(x: number, y: number): number {
    return this.h[(Math.floor(y) & MASK) * TILE_SIDE + (Math.floor(x) & MASK)];
  }

  /** Take the sharpest texel-to-texel steps off. */
  soften(times: number): void {
    const { h } = this;
    const from = new Float32Array(h.length);
    for (let t = 0; t < times; t += 1) {
      from.set(h);
      for (let y = 0; y < TILE_SIDE; y += 1) {
        const n = ((y - 1) & MASK) * TILE_SIDE, m = y * TILE_SIDE, s = ((y + 1) & MASK) * TILE_SIDE;
        for (let x = 0; x < TILE_SIDE; x += 1) {
          const w = (x - 1) & MASK, e = (x + 1) & MASK;
          h[m + x] = 0.4 * from[m + x] + 0.15 * (from[n + x] + from[s + x] + from[m + w] + from[m + e]);
        }
      }
    }
  }

  /**
   * Take out everything wider than `reach` texels, in height and in tint. A
   * dark corner or a slow rise in a small picture shows up as a pattern when the
   * picture repeats; even grain doesn't.
   */
  even(reach: number): void {
    const tint = Float32Array.from(this.id);
    const slowH = blurred(this.h, reach), slowId = blurred(tint, reach);
    for (let i = 0; i < tint.length; i += 1) {
      this.h[i] -= slowH[i];
      this.id[i] = Math.min(255, Math.max(0, Math.round(tint[i] - slowId[i] + 128)));
    }
  }

  /**
   * Write slopes, height and tint into the shared block. Returns the slope a
   * full byte stands for. The height is softened `ease` times first: feet and
   * the mesh can't follow an edge sharper than the mesh's own step, but the
   * light still falls on the sharp one.
   */
  finish(out: Uint8Array, layer: number, ease: number): number {
    const { h, id } = this;
    const n = TILE_SIDE * TILE_SIDE;
    // A few stray peaks must not squash everything else: scale to the 0.2% and 99.8% heights.
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i += 1) {
      if (h[i] < lo) lo = h[i];
      if (h[i] > hi) hi = h[i];
    }
    const bins = new Uint32Array(1024);
    const per = 1023 / Math.max(1e-9, hi - lo);
    for (let i = 0; i < n; i += 1) bins[((h[i] - lo) * per) | 0] += 1;
    const spare = n * 0.002;
    let a = 0, b = 1023;
    for (let seen = 0; a < 1023 && (seen += bins[a]) < spare; a += 1);
    for (let seen = 0; b > 0 && (seen += bins[b]) < spare; b -= 1);
    const floor = lo + a / per;
    const scale = 1 / Math.max(1e-9, (b + 1 - a) / per);
    for (let i = 0; i < n; i += 1) h[i] = Math.min(1, Math.max(0, (h[i] - floor) * scale));
    let steepest = 1e-6;
    const slope = (i: number, j: number): number => (h[i] - h[j]) * 0.5 * TILE_SIDE;
    for (let y = 0; y < TILE_SIDE; y += 1) {
      const up = ((y - 1) & MASK) * TILE_SIDE, m = y * TILE_SIDE, dn = ((y + 1) & MASK) * TILE_SIDE;
      for (let x = 0; x < TILE_SIDE; x += 1) {
        const su = Math.abs(slope(m + ((x + 1) & MASK), m + ((x - 1) & MASK)));
        const sv = Math.abs(slope(dn + x, up + x));
        if (su > steepest) steepest = su;
        if (sv > steepest) steepest = sv;
      }
    }
    steepest *= 0.75;
    const base = layer * n * 4;
    for (let y = 0; y < TILE_SIDE; y += 1) {
      const up = ((y - 1) & MASK) * TILE_SIDE, m = y * TILE_SIDE, dn = ((y + 1) & MASK) * TILE_SIDE;
      for (let x = 0; x < TILE_SIDE; x += 1) {
        const o = base + (m + x) * 4;
        out[o] = byte(0.5 + (0.5 * slope(m + ((x + 1) & MASK), m + ((x - 1) & MASK))) / steepest);
        out[o + 1] = byte(0.5 + (0.5 * slope(dn + x, up + x)) / steepest);
        out[o + 3] = id[m + x];
      }
    }
    this.soften(ease);
    for (let i = 0; i < n; i += 1) out[base + i * 4 + 2] = byte(h[i]);
    return steepest;
  }
}

/** The average of a square of 2 × reach + 1 texels round each one, wrapping, twice over. */
function blurred(from: Float32Array, reach: number): Float32Array {
  let a = from;
  const wide = 2 * reach + 1;
  for (let pass = 0; pass < 4; pass += 1) {
    const b = new Float32Array(a.length);
    const step = pass % 2 === 0 ? 1 : TILE_SIDE, line = pass % 2 === 0 ? TILE_SIDE : 1;
    for (let l = 0; l < TILE_SIDE; l += 1) {
      const start = l * line;
      let sum = 0;
      for (let k = -reach; k <= reach; k += 1) sum += a[start + (k & MASK) * step];
      for (let k = 0; k < TILE_SIDE; k += 1) {
        b[start + k * step] = sum / wide;
        sum += a[start + ((k + reach + 1) & MASK) * step] - a[start + ((k - reach) & MASK) * step];
      }
    }
    a = b;
  }
  return a;
}

const byte = (v: number): number => Math.min(255, Math.max(0, Math.round(v * 255)));

/** Add smooth noise, 0..`height`, with `waves` steps across the square. It wraps. */
function addNoise(into: Float32Array, waves: number, height: number, salt: number): void {
  const lattice = new Float32Array(waves * waves);
  for (let y = 0; y < waves; y += 1) for (let x = 0; x < waves; x += 1) lattice[y * waves + x] = height * stableHash(x, y, salt);
  const cell = new Uint16Array(TILE_SIDE);
  const ease = new Float32Array(TILE_SIDE);
  for (let i = 0; i < TILE_SIDE; i += 1) {
    const at = (i / TILE_SIDE) * waves;
    cell[i] = Math.floor(at);
    const f = at - cell[i];
    ease[i] = f * f * f * (f * (f * 6 - 15) + 10);
  }
  for (let y = 0; y < TILE_SIDE; y += 1) {
    const ya = cell[y] * waves, yb = ((cell[y] + 1) % waves) * waves, ty = ease[y];
    for (let x = 0; x < TILE_SIDE; x += 1) {
      const xa = cell[x], xb = (xa + 1) % waves, tx = ease[x];
      const top = lattice[ya + xa] + (lattice[ya + xb] - lattice[ya + xa]) * tx;
      const low = lattice[yb + xa] + (lattice[yb + xb] - lattice[yb + xa]) * tx;
      into[y * TILE_SIDE + x] += top + (low - top) * ty;
    }
  }
}

interface Pour {
  readonly count: number;
  /** Texels, smallest and largest half-width. Small ones are far commoner. */
  readonly from: number;
  readonly to: number;
  /** Height as a share of half-width. */
  readonly tall: number;
  /** How deep each sits in what is under it, as a share of its height. */
  readonly sink: number;
  /** Longest half-width over shortest. */
  readonly long: number;
  readonly flat: number;
  /** Flats knocked off each grain. */
  readonly cuts: number;
}

function pour(sheet: Sheet, rand: () => number, p: Pour): void {
  const cuts: number[] = [];
  for (let i = 0; i < p.count; i += 1) {
    // Largest first.
    const t = i / p.count;
    const r = p.from + (p.to - p.from) * (1 - t) ** 2.4;
    const x = rand() * TILE_SIDE, y = rand() * TILE_SIDE;
    const long = 1 + (p.long - 1) * rand();
    const tall = r * p.tall * (0.7 + 0.6 * rand());
    cuts.length = 0;
    for (let k = 0; k < p.cuts; k += 1) {
      const turn = rand() * TAU;
      const steep = 0.5 + rand();
      cuts.push(Math.cos(turn) * steep, Math.sin(turn) * steep, 0.45 + 0.5 * rand());
    }
    sheet.grain(x, y, r * long, r, rand() * TAU, tall, sheet.at(x, y) - tall * p.sink, p.flat, Math.floor(rand() * 256), cuts);
  }
}

/** Make every picture. A tenth of a second or two, once, behind the loading screen. */
export function bakeTiles(): Tiles {
  const data = new Uint8Array(LAYER_COUNT * TILE_SIDE * TILE_SIDE * 4);
  const steepest = new Float32Array(LAYER_COUNT);
  const make = (layer: number, fill: (sheet: Sheet, rand: () => number) => void): void => {
    const sheet = new Sheet();
    fill(sheet, mulberry32(0x50_1100 + layer));
    if (layer <= LAYER.fineLitter || layer === LAYER.bark) sheet.even(layer <= LAYER.midLitter || layer === LAYER.bark ? 90 : 26);
    steepest[layer] = sheet.finish(data, layer, layer <= LAYER.midLitter ? 7 : 0);
  };

  // Soil: clods, then crumbs on the clods.
  make(LAYER.midSoil, (s, r) => {
    s.hills(6, 8, 1);
    pour(s, r, { count: 420, from: 7, to: 17, tall: 0.6, sink: 0.4, long: 1.5, flat: 0, cuts: 2 });
    pour(s, r, { count: 5200, from: 1.9, to: 7.5, tall: 0.7, sink: 0.35, long: 1.5, flat: 0, cuts: 1 });
    s.soften(1);
  });
  // Sand from a hand's breadth: nearly level, with dimples and a few coarse grains.
  make(LAYER.midSand, (s, r) => {
    for (let i = 0; i < 1100; i += 1) {
      const size = 5 + 28 * r() ** 1.7;
      s.swell(r() * TILE_SIDE, r() * TILE_SIDE, size, size * (1 + r()), r() * TAU, (r() - 0.55) * size * 0.35);
    }
    pour(s, r, { count: 9000, from: 1.1, to: 3.4, tall: 0.6, sink: 0.45, long: 1.5, flat: 0, cuts: 1 });
    s.soften(1);
  });
  // Lava rock: worn plates, cracks where they meet, and the holes gas left.
  make(LAYER.midRock, (s, r) => {
    s.hills(5, 8, 4);
    s.hills(13, 7, 5);
    pour(s, r, { count: 200, from: 14, to: 52, tall: 0.1, sink: 0.6, long: 1.7, flat: 0.25, cuts: 1 });
    s.cracks(7, 7, 0.035, 21);
    s.cracks(17, 2.5, 0.05, 24);
    for (let i = 0; i < 620; i += 1) {
      const size = 1.2 + 4.2 * r() ** 4;
      s.pit(r() * TILE_SIDE, r() * TILE_SIDE, size, size * 0.6);
    }
    s.hills(60, 2.4, 6);
    s.hills(128, 1.8, 27);
    s.soften(2);
  });
  // Forest floor: rotting leaf scraps lying over each other, and threads.
  make(LAYER.midLitter, (s, r) => {
    s.hills(7, 7, 7);
    pour(s, r, { count: 900, from: 7, to: 26, tall: 0.13, sink: 0.35, long: 2.4, flat: 1, cuts: 1 });
    pour(s, r, { count: 700, from: 1.2, to: 2.2, tall: 1, sink: 0.35, long: 14, flat: 0, cuts: 0 });
    pour(s, r, { count: 1600, from: 1.8, to: 5, tall: 0.5, sink: 0.4, long: 1.8, flat: 0.3, cuts: 1 });
    s.soften(1);
  });

  make(LAYER.fineSoil, (s, r) => {
    s.hills(8, 12, 8);
    pour(s, r, { count: 700, from: 8, to: 22, tall: 0.6, sink: 0.4, long: 1.5, flat: 0, cuts: 2 });
    pour(s, r, { count: 6500, from: 1.8, to: 7, tall: 0.9, sink: 0.4, long: 1.5, flat: 0, cuts: 2 });
    s.soften(1);
  });
  make(LAYER.fineSand, (s, r) => {
    s.hills(6, 10, 9);
    pour(s, r, { count: 6800, from: 4.2, to: 9.5, tall: 0.95, sink: 0.55, long: 1.35, flat: 0, cuts: 1 });
    s.soften(1);
  });
  make(LAYER.fineRock, (s, r) => {
    s.hills(5, 10, 10);
    s.hills(24, 7, 11);
    s.hills(70, 4, 12);
    pour(s, r, { count: 3600, from: 2.5, to: 10, tall: 0.34, sink: 0.5, long: 1.8, flat: 0.6, cuts: 3 });
    s.cracks(9, 6, 0.04, 28);
    for (let i = 0; i < 110; i += 1) s.pit(r() * TILE_SIDE, r() * TILE_SIDE, 2 + 8 * r() ** 3, 5);
    s.soften(1);
  });
  make(LAYER.fineLitter, (s, r) => {
    s.hills(6, 12, 13);
    pour(s, r, { count: 260, from: 16, to: 44, tall: 0.1, sink: 0.4, long: 2, flat: 1, cuts: 1 });
    pour(s, r, { count: 900, from: 1.6, to: 3.6, tall: 1, sink: 0.4, long: 16, flat: 0, cuts: 0 });
    pour(s, r, { count: 1800, from: 2, to: 7, tall: 0.6, sink: 0.4, long: 1.7, flat: 0.2, cuts: 2 });
    s.soften(1);
  });

  // The lie of the land between a finger's width and an arm's length.
  make(LAYER.lumps, (s, r) => {
    // Scattered swellings only: a smooth noise would show its grid from above.
    for (let i = 0; i < 60; i += 1) {
      const size = 45 + 50 * r();
      s.swell(r() * TILE_SIDE, r() * TILE_SIDE, size * (1 + r()), size, r() * TAU, (r() - 0.45) * 14);
    }
    for (let i = 0; i < 1500; i += 1) {
      const size = 7 + 24 * r() ** 2.2;
      s.swell(r() * TILE_SIDE, r() * TILE_SIDE, size * (1 + r() * 0.9), size, r() * TAU, (r() - 0.35) * size * 0.75);
    }
    s.soften(2);
  });
  // Wind ripples, about six centimetres apart, wandering and joining.
  make(LAYER.ripples, (s) => {
    const bend = new Float32Array(s.h.length), strong = new Float32Array(s.h.length);
    addNoise(bend, 4, 2.6, 16);
    addNoise(bend, 9, 0.9, 17);
    addNoise(strong, 5, 0.75, 18);
    s.hills(3, 14, 19);
    for (let i = 0; i < s.h.length; i += 1) {
      const phase = ((i >> 9) / TILE_SIDE * 18 + bend[i]) * TAU;
      // Steeper on the lee side.
      s.h[i] += 20 * (0.5 + 0.5 * Math.sin(phase + 0.45 * Math.sin(phase))) * (0.25 + strong[i]);
    }
  });

  // Bark, with the grain running along v: long plates, the furrows between them, and threads.
  make(LAYER.bark, (s, r) => {
    const along = (): number => Math.PI / 2 + (r() - 0.5) * 0.28;
    const strip = (from: number, to: number, long: number, tall: number, sink: number, flat: number): void => {
      const x = r() * TILE_SIDE, y = r() * TILE_SIDE;
      const wide = from + (to - from) * r();
      s.grain(x, y, Math.min(78, wide * long * (0.7 + 0.6 * r())), wide, along(), wide * tall, s.at(x, y) - wide * tall * sink, flat, Math.floor(r() * 256), []);
    };
    s.hills(6, 5, 30);
    for (let i = 0; i < 330; i += 1) strip(7, 19, 5, 0.75, 0.35, 0.45);
    for (let i = 0; i < 900; i += 1) strip(2, 5, 9, 0.7, 0.4, 0.2);
    for (let i = 0; i < 1500; i += 1) strip(0.9, 1.6, 22, 0.9, 0.4, 0);
    for (let i = 0; i < 120; i += 1) s.pit(r() * TILE_SIDE, r() * TILE_SIDE, 2 + 4 * r() ** 2, 4);
    s.soften(1);
  });

  // Four plain noises, for what lies where: not slopes and heights like the rest.
  const base = LAYER.patch * TILE_SIDE * TILE_SIDE * 4;
  steepest[LAYER.patch] = 1;
  const waves = [[9, 23, 61, 130], [7, 19, 47, 110], [13, 29, 71, 140], [21, 43, 90]];
  for (let c = 0; c < 4; c += 1) {
    const values = new Float32Array(TILE_SIDE * TILE_SIDE);
    waves[c].forEach((w, k) => addNoise(values, w, 0.55 ** k, 100 + c * 10 + k));
    let lo = Infinity, hi = -Infinity;
    for (const v of values) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    // Stretched so that about an equal share of the ground gets each value.
    const mid = (lo + hi) / 2, half = (hi - lo) / 2;
    for (let i = 0; i < values.length; i += 1) {
      const t = (values[i] - mid) / half;
      data[base + i * 4 + c] = byte(0.5 + 0.5 * Math.sin(Math.min(1, Math.max(-1, t * 1.35)) * (Math.PI / 2)));
    }
  }
  return { data, steepest };
}

let shared: Tiles | null = null;

/** The pictures, made the first time anyone asks. */
export function tiles(): Tiles {
  shared ??= bakeTiles();
  return shared;
}
