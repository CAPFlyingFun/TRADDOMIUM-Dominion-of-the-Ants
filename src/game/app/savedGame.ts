/**
 * HER OWN WORLDS BETWEEN VISITS, kept on this phone: where everybody was, what was moved, and how old the world is. What is
 * in one is the host's business (`Host.save`); here it is only written down and read again. A world's settings are kept
 * apart (`savedWorld.ts`), and a room is kept by its server.
 *
 * THE FIRST WORLD KEEPS THE NAME IT ALWAYS HAD in the phone's storage, so a game from before there were several goes on as it
 * is, with nothing copied and nothing to go wrong. The others have their own name behind it.
 *
 * What is new in a save is added beside what was there, and is allowed to be missing, so that an older world goes on.
 * `format` goes up only when that can't be done.
 */
import type { RoomSave } from '../net/Host';

/** The world there was before there could be several. */
export const FIRST_WORLD = 'first';
const KEY = 'dominion.game', FORMAT = 1;
export const keyOf = (start: string, world: string): string => (world === FIRST_WORLD ? start : `${start}.${world}`);

/** What was last written of each, so that a world where nothing happens is not written again and again. */
const last = new Map<string, string>();

export function loadGame(world: string = FIRST_WORLD): RoomSave | null {
  try {
    const raw = JSON.parse(localStorage.getItem(keyOf(KEY, world)) ?? 'null') as { readonly format?: unknown; readonly world?: RoomSave } | null;
    return raw?.format === FORMAT && Array.isArray(raw.world?.people) ? raw.world : null;
  } catch {
    // Storage can be off or holding rubbish.
    return null;
  }
}

/** What was last read of each, and out of which words. */
const seen = new Map<string, { readonly raw: string | null; readonly save: RoomSave | null }>();

/** The same to look at only. With fifty ants in a world that is a long text, and a list of them asks for it again and again. */
export function peekGame(world: string = FIRST_WORLD): RoomSave | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(keyOf(KEY, world));
  } catch {
    // See `loadGame`.
  }
  let kept = seen.get(world);
  if (kept === undefined || kept.raw !== raw) seen.set(world, kept = { raw, save: loadGame(world) });
  return kept.save;
}

/** False: there is no room for it on this phone. What was written before is still there. */
export function keepGame(save: RoomSave, world: string = FIRST_WORLD): boolean {
  const text = JSON.stringify({ format: FORMAT, world: save });
  if (text === last.get(world)) return true;
  try {
    localStorage.setItem(keyOf(KEY, world), text);
    last.set(world, text);
    return true;
  } catch {
    // It holds until the game is closed.
    return false;
  }
}

/** It is let go of for good. */
export function forgetGame(world: string = FIRST_WORLD): void {
  last.delete(world);
  try {
    localStorage.removeItem(keyOf(KEY, world));
  } catch {
    // See `keepGame`.
  }
}

/** One of those who live in it is let go of. The world and the others stay as they are. */
export function forgetPerson(player: string, world: string = FIRST_WORLD): void {
  const save = loadGame(world);
  if (save?.people.some((p) => p.player === player) === true) keepGame({ ...save, people: save.people.filter((p) => p.player !== player) }, world);
}
