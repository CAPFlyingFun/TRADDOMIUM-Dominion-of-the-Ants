/**
 * A ROOM'S SAVE, CUT IN PIECES for the server's storage, which takes no more than 2 MB in one entry. All pieces are written
 * together or not at all. Those who are away don't change, so their pieces are only written when one of them has come or gone.
 *
 *   room        who made it, its settings, what was said in it lately, and those who are here
 *   things      what was moved, what was eaten from, and what has happened to wild animals and to spiders' webs
 *   own.0..3    animals that are somebody's own, by their numbers
 *   away.0..15  everybody else, by the number in her name
 *
 * WHAT IT WEIGHS, in letters: somebody new 700, somebody who has played for some hours 1,600, one who has found and finished
 * all there is 7,000; a thing 88, so 4,000 of them 350,000; a wild animal that anything has happened to 50 to 110, so 2,000 of them
 * 215,000 at the most; a web with a hole in it 300, and 150 of them torn to pieces 390,000; one that is somebody's own 700, and 100 of them a player's at the most, so 20 players who all have as many as they may 350,000 to a piece, and 1,250,000 if all of that is shared and lent as far as it goes (1,800 more each); a line that was said 200, and 50 of the longest 27,000. The heaviest piece there can be is about
 * 1,000,000, and one with 1,000 players who have all done everything 450,000. A full room is 2 MB, or 7.5 of such players.
 *
 * Pure. The server runs this file.
 */
import type { RoomSave } from './Host';

const AWAY = 16, OWN = 4;
const partOf = (id: string): string => `away.${(Number(id.slice(1)) || 0) % AWAY}`;

/** Every entry there may be. */
export const PIECES: readonly string[] = ['room', 'things', ...Array.from({ length: OWN }, (_, i) => `own.${i}`), ...Array.from({ length: AWAY }, (_, i) => `away.${i}`)];

/** `isHere`: is the one of this id here? `away`: those who are away as well. */
export function toPieces({ things, sources, wild, webs, recruited = [], people, ...room }: RoomSave, isHere: (id: string) => boolean, away: boolean): Record<string, string> {
  const out: Record<string, string> = { room: JSON.stringify({ ...room, people: people.filter((p) => isHere(p.id)) }), things: JSON.stringify({ things, sources, wild, webs }) };
  for (let i = 0; i < OWN; i += 1) out[`own.${i}`] = JSON.stringify(recruited.filter(({ id }) => Number(id.slice(2)) % OWN === i));
  if (!away) return out;
  const parts = new Map<string, RoomSave['people'][number][]>(PIECES.slice(2 + OWN).map((name) => [name, []]));
  for (const p of people) if (!isHere(p.id)) parts.get(partOf(p.id))?.push(p);
  for (const [name, list] of parts) out[name] = JSON.stringify(list);
  return out;
}

const read = (raw: unknown): unknown => {
  try {
    return typeof raw === 'string' ? JSON.parse(raw) as unknown : undefined;
  } catch {
    return undefined;
  }
};

/** The save again, for the host to make of it what it can. A room from before it was cut is in one piece. A broken piece costs only what was in it. */
export function fromPieces(pieces: ReadonlyMap<string, unknown>): unknown {
  const whole = pieces.get('room');
  if (typeof whole !== 'string') return whole;
  const room = read(whole) as Partial<RoomSave> | null | undefined;
  if (typeof room !== 'object' || room === null) return undefined;
  const recruited = PIECES.slice(2, 2 + OWN).flatMap((name) => {
    const list = read(pieces.get(name));
    return Array.isArray(list) ? list as NonNullable<RoomSave['recruited']> : [];
  });
  const people = PIECES.slice(2 + OWN).flatMap((name) => {
    const list = read(pieces.get(name));
    return Array.isArray(list) ? list as RoomSave['people'] : [];
  });
  return { ...room, ...(read(pieces.get('things')) as Partial<RoomSave> | undefined), ...(recruited.length === 0 ? {} : { recruited }), people: [...people, ...(room.people ?? [])] };
}
