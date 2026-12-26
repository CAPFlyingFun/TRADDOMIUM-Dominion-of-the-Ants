/**
 * WHICH QUESTS STAND ON THE SCREEN, kept on this phone. Left alone it is the first few that are open. She can put another
 * there or take one off, and when one is finished the next open one takes its place.
 */
import type { QuestRow } from '../quest/view';

const KEY = 'dominion.quests';
/** The most there is room for. */
export const MOST_PINNED = 3;

interface Kept {
  /** Folded to a small mark. */
  folded: boolean;
  /** The Queen has spoken to her on this phone. */
  greeted: boolean;
  /** How many she wants, which she picked herself, and which she took off, by id. */
  room: number;
  picked: readonly string[];
  off: readonly string[];
}

const FRESH: Kept = { folded: false, greeted: false, room: MOST_PINNED, picked: [], off: [] };
const ids = (v: unknown): readonly string[] => (Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string').slice(-64) : []);

function load(): Kept {
  try {
    const { folded, greeted, room, picked, off } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    return {
      folded: folded === true, greeted: greeted === true, picked: ids(picked), off: ids(off),
      room: Number.isInteger(room) ? Math.min(MOST_PINNED, Math.max(0, room as number)) : MOST_PINNED,
    };
  } catch {
    // Storage can be off or holding rubbish.
    return { ...FRESH };
  }
}

export class Pins {
  private kept = load();

  get folded(): boolean {
    return this.kept.folded;
  }

  get greeted(): boolean {
    return this.kept.greeted;
  }

  set(change: Partial<Pick<Kept, 'folded' | 'greeted'>>): void {
    this.write(change);
  }

  /** A new life begins with the first few again, whatever she took off in another. */
  startAfresh(): void {
    this.write({ room: MOST_PINNED, picked: [], off: [] });
  }

  /** Those of them that stand on the screen, in the journal's order. */
  shown(quests: readonly QuestRow[]): readonly QuestRow[] {
    const { room, picked, off } = this.kept, open = quests.filter((q) => !q.finished);
    const chosen = new Set([...open.filter((q) => picked.includes(q.id)), ...open.filter((q) => !off.includes(q.id))].map((q) => q.id));
    const first = [...chosen].slice(0, room);
    return open.filter((q) => first.includes(q.id));
  }

  /** On the screen, or off it. When there is no room for another, the last one makes way. */
  toggle(id: string, quests: readonly QuestRow[]): void {
    const now = this.shown(quests).map((q) => q.id), { off, room } = this.kept;
    if (now.includes(id)) {
      // What she takes off isn't filled up with one she didn't ask for.
      const more = quests.some((q) => !q.finished && !now.includes(q.id) && !off.includes(q.id));
      this.write({ room: more ? now.length - 1 : room, picked: now.filter((o) => o !== id), off: [...off.filter((o) => o !== id), id] });
    } else {
      const stay = now.slice(0, MOST_PINNED - 1);
      this.write({ room: Math.max(room, stay.length + 1), picked: [...stay, id], off: off.filter((o) => o !== id) });
    }
  }

  private write(change: Partial<Kept>): void {
    this.kept = { ...this.kept, ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.kept));
    } catch {
      // It holds until the game is closed.
    }
  }
}
