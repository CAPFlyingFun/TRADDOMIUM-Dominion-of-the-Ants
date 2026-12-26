/**
 * HOW FAST IT RUNS, IN WORDS, for the performance display: one short line, which is also the first of the long one. The last
 * two seconds are `scene/frameWindow.ts`; the count of the last half second and the slowest moment lately are
 * `scene/frameCount.ts`. Pure.
 */
/** The last two seconds, frames a second. Both 0 while nothing is known of them. */
export interface Lately {
  readonly average: number;
  readonly lowest: number;
}

export const UNKNOWN: Lately = Object.freeze({ average: 0, lowest: 0 });

const rate = (fps: number): string => (fps > 0 ? fps.toFixed(0) : '–');
const took = (fps: number): string => (fps > 0 ? (1000 / fps).toFixed(1) : '–');

/** `52 FPS · avg 49 · low 31`. */
export const compactWords = (now: number, { average, lowest }: Lately): string => `${rate(now)} FPS · avg ${rate(average)} · low ${rate(lowest)}`;

/** A line longer than there is room for beside her, in two. */
const ROOM = 26;
export const folded = (line: string): string => (line.length > ROOM ? line.replace(/^(.*), /, '$1,\n') : line);

/** The same, the slowest moment of the last few seconds, and how long a frame takes. */
export const framesWords = (now: number, slowest: number, lately: Lately): string =>
  `${compactWords(now, lately)}\nSlowest moment ${rate(slowest)}\nFrame ${took(lately.average)} ms, worst ${took(lately.lowest)}`;
