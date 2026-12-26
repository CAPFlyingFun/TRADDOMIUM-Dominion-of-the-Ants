/**
 * NUMBERS AS A PLAYER LIKES THEM: `1,204`, `1.2 m`, `3 h 20 min`. Always rounded down, so nothing is said to be reached
 * before it is.
 *
 * Pure.
 */

export type Unit = 'number' | 'cm' | 'seconds';

const MINUTE = 60, HOUR = 60 * MINUTE, DAY = 24 * HOUR, YEAR = 365 * DAY;

export const numberWords = (n: number): string => String(Math.floor(n)).replace(/\B(?=(\d{3})+$)/g, ',');

/** cm in. */
export function lengthWords(cm: number): string {
  if (cm < 100) return `${Math.floor(cm)} cm`;
  // Tenths, as long as they say something.
  const metres = cm < 100_000, tenths = Math.floor(cm / (metres ? 10 : 10_000)), whole = Math.floor(tenths / 10);
  return `${whole < 100 && tenths % 10 > 0 ? tenths / 10 : numberWords(whole)} ${metres ? 'm' : 'km'}`;
}

/** Seconds in. In its two biggest parts, and hours up to two days. */
export function timeWords(seconds: number): string {
  const s = Math.floor(seconds), two = (big: string, small: number, unit: string): string => (small > 0 ? `${big} ${small} ${unit}` : big);
  if (s < MINUTE) return `${s} s`;
  if (s < HOUR) return `${Math.floor(s / MINUTE)} min`;
  if (s < 2 * DAY) return two(`${Math.floor(s / HOUR)} h`, Math.floor((s % HOUR) / MINUTE), 'min');
  if (s < YEAR) return two(`${Math.floor(s / DAY)} days`, Math.floor((s % DAY) / HOUR), 'h');
  const years = Math.floor(s / YEAR), days = Math.floor((s % YEAR) / DAY);
  return two(`${years} year${years === 1 ? '' : 's'}`, days, days === 1 ? 'day' : 'days');
}

const WORDS: Readonly<Record<Unit, (n: number) => string>> = { number: numberWords, cm: lengthWords, seconds: timeWords };

export const inWords = (unit: Unit, amount: number): string => WORDS[unit](amount);
