/**
 * THE GAME'S OWN CLOCK. A day lasts `dayMinutes` of real time, so an evening
 * player isn't always in the dark. The host's clock decides the hour, which
 * keeps everyone in a room under the same sun. Pure.
 */
import type { WorldSettings } from '../settings';

/** A new world starts mid-morning. */
export const FIRST_HOUR = 9;

/** 0..24, from milliseconds since the world began. */
export function gameHour(worldMs: number, settings: Pick<WorldSettings, 'dayMinutes'>): number {
  const days = worldMs / (settings.dayMinutes * 60_000);
  const hour = (FIRST_HOUR + days * 24) % 24;
  return hour < 0 ? hour + 24 : hour;
}

export function clockText(hour: number): string {
  const total = Math.floor(hour * 60) % 1440;
  const h = Math.floor(total / 60);
  const m = String(total % 60).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}
