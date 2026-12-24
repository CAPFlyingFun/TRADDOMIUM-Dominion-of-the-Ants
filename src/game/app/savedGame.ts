/**
 * HER OWN WORLD BETWEEN VISITS, kept on this phone: where she was, what she moved, and
 * how old the world is. What is in it is the host's business (`Host.save`); here it is
 * only written down and read again. The world's settings are kept apart
 * (`savedWorld.ts`), and a room is kept by its server.
 *
 * What is new in a save is added beside what was there, and is allowed to be missing, so
 * that an older world goes on. `format` goes up only when that can't be done.
 */
import type { RoomSave } from '../net/Host';

const KEY = 'dominion.game';
const FORMAT = 1;

/** What was last written, so that a world where nothing happens is not written again and again. */
let last = '';

export function loadGame(): RoomSave | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { readonly format?: unknown; readonly world?: RoomSave } | null;
    return raw?.format === FORMAT && Array.isArray(raw.world?.people) ? raw.world : null;
  } catch {
    // Storage can be off or holding rubbish.
    return null;
  }
}

export function keepGame(world: RoomSave): void {
  const text = JSON.stringify({ format: FORMAT, world });
  if (text === last) return;
  try {
    localStorage.setItem(KEY, text);
    last = text;
  } catch {
    // It holds until the game is closed.
  }
}

/** Start over. */
export function forgetGame(): void {
  last = '';
  try {
    localStorage.removeItem(KEY);
  } catch {
    // See `keepGame`.
  }
}
