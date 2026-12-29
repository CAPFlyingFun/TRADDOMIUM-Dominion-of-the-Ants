/**
 * THE ECHO OF A NEST. The one sound that is no file: a made-up answer of packed soil to a click, which everything heard underground goes through a little (`Fx.ts`). It is worked out here from
 * noise, once, and is the same on every phone.
 *
 * Pure.
 */
import { filter, noise, RATE, rngOf, type Rng } from './dsp';
import type { Made } from './sfx';

/** Seconds of echo, and how fast it dies away. */
const ECHO = 0.17, DIES = 0.026;

/**
 * THE ECHO OF PACKED SOIL, made up: what a sharp click would leave behind in a hollow a few centimetres wide whose walls swallow most of it. A few answers from the
 * near walls within a hundredth of a second, then a dull, thick, quickly dying rest.
 */
export function echoOf(r: Rng = rngOf(92)): Made {
  const side = (late: number): Float32Array => {
    const n = Math.round(RATE * ECHO), x = noise(n, r), first = Math.round(RATE * 0.0016);
    for (let i = 0; i < n; i += 1) x[i] *= i < first ? 0 : 0.5 * Math.exp(-(i - first) / (RATE * DIES));
    for (const [ms, gain] of [[2.1, 0.9], [3.7, -0.7], [5.9, 0.55], [8.3, -0.4], [11.6, 0.3]] as const) x[Math.round((RATE * (ms + late)) / 1000)] += gain * 6;
    filter(x, 'low', 2700, 0.7);
    filter(x, 'low', 4500, 0.7);
    filter(x, 'high', 260, 0.7);
    let sum = 0;
    for (let i = 0; i < n; i += 1) sum += x[i] * x[i];
    const gain = 1 / Math.sqrt(sum);
    for (let i = 0; i < n; i += 1) x[i] *= gain * Math.min(1, (n - i) / (RATE * 0.01));
    return x;
  };
  return { rate: RATE, left: side(0), right: side(0.45) };
}
