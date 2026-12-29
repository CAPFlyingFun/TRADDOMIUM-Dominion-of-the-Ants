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
 *
 * AN OLDER GAME MAY OPEN A NEWER WORLD: a phone can have one lying about, and both read the same storage. It writes down only
 * what it knows, and the rest is gone. Animals that were won over (`tame/`) nobody could ever get back, so there is a copy of
 * them under a name of its own, which no older game touches. If the world was written without them since, they come from there.
 */
import type { RoomSave } from '../net/Host';

/** The world there was before there could be several. */
export const FIRST_WORLD = 'first';
const KEY = 'dominion.game', APART = 'dominion.hers', FORMAT = 1;
export const keyOf = (start: string, world: string): string => (world === FIRST_WORLD ? start : `${start}.${world}`);

/** What was last written of each, so that a world where nothing happens is not written again and again. */
const last = new Map<string, string>();

/** The copy, and how old its world was then, ms. */
type Apart = Pick<RoomSave, 'recruited' | 'won' | 'trusting'> & { readonly age: number };
const ageOf = ({ at = Infinity, bornAt }: Pick<RoomSave, 'at' | 'bornAt'>): number => at - bornAt;

function keepApart(save: RoomSave, world: string): void {
  const { recruited, won, trusting } = save, key = keyOf(APART, world);
  try {
    if (won === undefined && trusting === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ age: ageOf(save), recruited, won, trusting }));
  } catch {
    // The world itself is written, and has them.
  }
}

/** Null: there is none, or it is rubbish. That must never cost anybody the world itself. */
function apartOf(world: string): Apart | null {
  try {
    const copy = JSON.parse(localStorage.getItem(keyOf(APART, world)) ?? 'null') as Apart | null;
    return typeof copy?.age === 'number' ? copy : null;
  } catch {
    return null;
  }
}

function withApart(save: RoomSave, world: string): RoomSave {
  // Whoever knows of them says how many there ever were.
  const copy = save.won === undefined ? apartOf(world) : null;
  // Younger than the copy it is another world, which was begun in the place of that one.
  if (copy === null || ageOf(save) < copy.age) return save;
  const { age: _, ...them } = copy;
  return { ...save, ...them };
}

export function loadGame(world: string = FIRST_WORLD): RoomSave | null {
  try {
    const raw = JSON.parse(localStorage.getItem(keyOf(KEY, world)) ?? 'null') as { readonly format?: unknown; readonly world?: RoomSave } | null;
    return raw?.format === FORMAT && Array.isArray(raw.world?.people) ? withApart(raw.world, world) : null;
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
    keepApart(save, world);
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
    localStorage.removeItem(keyOf(APART, world));
  } catch {
    // See `keepGame`.
  }
}

/** One of those who live in it is let go of, and with her the animals that were hers, for nobody else could ever see to them. The world and the others stay as they are. */
export function forgetPerson(player: string, world: string = FIRST_WORLD): void {
  const save = loadGame(world);
  if (save?.people.some((p) => p.player === player) !== true) return;
  const { recruited, trusting } = save;
  keepGame({
    ...save, people: save.people.filter((p) => p.player !== player),
    ...(Array.isArray(recruited) ? { recruited: recruited.filter((r) => r?.owner !== player) } : {}), ...(Array.isArray(trusting) ? { trusting: trusting.filter((t) => t?.by !== player) } : {}),
  }, world);
}
