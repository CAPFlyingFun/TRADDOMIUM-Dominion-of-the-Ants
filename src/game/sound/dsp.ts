/**
 * THE LITTLE ARITHMETIC OF SOUND THAT THE GAME DOES ITSELF: numbers by lot that are the same on every phone, noise, and a filter. The nest's echo is made of them
 * (`echo.ts`), and by lot it is decided which take of a sound is played and when a crumb falls. The sounds themselves are files (`sfx.ts`).
 *
 * Pure.
 */

/** Samples a second of what is made here. */
export const RATE = 44100;

export type Rng = () => number;

/** The same numbers from the same seed, on every phone (mulberry32). */
export function rngOf(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function noise(n: number, r: Rng): Float32Array {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i += 1) x[i] = r() * 2 - 1;
  return x;
}

export type Pass = 'low' | 'high' | 'band';

/**
 * One filter of two poles (the Audio EQ Cookbook's), in place. `wraps`: the sound is a loop, so it is gone through twice and the second time kept: what comes
 * round the end is then what the beginning was made with, and there is no seam.
 */
export function filter(x: Float32Array, pass: Pass, f: number, q: number, rate = RATE, wraps = false): Float32Array {
  const w = (2 * Math.PI * Math.min(f, rate * 0.45)) / rate, cos = Math.cos(w), alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha;
  const b0 = (pass === 'low' ? (1 - cos) / 2 : pass === 'high' ? (1 + cos) / 2 : alpha) / a0, b1 = (pass === 'low' ? 1 - cos : pass === 'high' ? -(1 + cos) : 0) / a0, b2 = (pass === 'band' ? -alpha : pass === 'low' ? (1 - cos) / 2 : (1 + cos) / 2) / a0;
  const a1 = (-2 * cos) / a0, a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let round = wraps ? 0 : 1; round < 2; round += 1) {
    for (let i = 0; i < x.length; i += 1) {
      const s = x[i], y = b0 * s + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = s;
      y2 = y1;
      y1 = y;
      if (round === 1) x[i] = y;
    }
  }
  return x;
}
