/**
 * HER SETTINGS AS TEXT, to copy, send or keep. Everything she set for herself
 * but her pace, which is picked on the stick. The world's own numbers stay with
 * the world.
 *
 * What comes back in may be anything: `readMine` lets nothing through but known
 * settings with values they can have. Pure.
 */
import { readMine, type MySettings } from './mine';

/** Longer than this is no settings file. */
export const LONGEST = 8000;
export const SETTINGS_FILE = 'dominion-settings.json';

export function settingsText(now: MySettings, version: string): string {
  const { pace: _, ...rest } = now;
  return JSON.stringify({ dominionSettings: 1, game: version, ...rest }, null, 1);
}

/** The settings in a text, on top of the ones she has, or `null` where it holds none. */
export function parseSettings(text: string, now: MySettings): MySettings | null {
  if (text.length > LONGEST) return null;
  try {
    // A phone may have put curly quotes in on the way.
    const raw = JSON.parse(text.trim().replace(/[\u201c\u201d]/g, '"')) as Record<string, unknown> | null;
    if (typeof raw !== 'object' || raw === null || raw.dominionSettings !== 1) return null;
    return readMine({ ...raw, pace: now.pace }, now);
  } catch {
    return null;
  }
}
