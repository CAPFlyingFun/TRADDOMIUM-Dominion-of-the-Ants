/**
 * THE SETTINGS OF HER OWN WORLDS, kept on this phone between visits. A room's settings
 * are the room's own and live on the server; they are never written here, and what
 * is written here is never taken into a room.
 */
import { changedSettings, readSettings, type WorldSettings } from '../settings';
import { FIRST_WORLD, keyOf } from './savedGame';

const KEY = 'dominion.world';

export function loadWorldSettings(world: string = FIRST_WORLD): WorldSettings {
  try {
    return readSettings(JSON.parse(localStorage.getItem(keyOf(KEY, world)) ?? 'null'));
  } catch {
    // Storage can be off or holding rubbish.
    return readSettings(null);
  }
}

export function keepWorldSettings(now: WorldSettings, world: string = FIRST_WORLD): void {
  try {
    localStorage.setItem(keyOf(KEY, world), JSON.stringify(changedSettings(now)));
  } catch {
    // They hold until the game is closed.
  }
}

export function forgetWorldSettings(world: string): void {
  try {
    localStorage.removeItem(keyOf(KEY, world));
  } catch {
    // See above.
  }
}
