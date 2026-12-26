/**
 * WHICH QUESTS SHE IS AT, kept on this phone: those that stand on the screen and have a trail, a mark and a badge on the
 * compass. The others wait in the journal.
 *
 * Left alone it is one, the first that is open, and when that is finished the next takes its place. While she learns the
 * game by her first quests it is never more than one, and a tap in the journal changes which (Joshua, 2026-12-26: three at a
 * time were too much). After that she can put more beside it, or take all of them off.
 */
import type { QuestRow } from '../quest/view';

const KEY = 'dominion.quests';
/** The most there is room for. */
export const MOST_PINNED = 3;
/** The most places the compass shows: one for each of them, and what she is after in a fight. */
export const MOST_SHOWN = MOST_PINNED + 1;

interface Kept {
  /** Folded to a small mark. */
  folded: boolean;
  /** The Queen has spoken to her on this phone. */
  greeted: boolean;
  /** She wants none on the screen, and which she picked herself, by id. */
  none: boolean;
  picked: readonly string[];
}

const FRESH: Kept = { folded: false, greeted: false, none: false, picked: [] };
const ids = (v: unknown): readonly string[] => (Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string').slice(-64) : []);

function load(): Kept {
  try {
    const { folded, greeted, none, picked } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    return { folded: folded === true, greeted: greeted === true, none: none === true, picked: ids(picked) };
  } catch {
    // Storage can be off or holding rubbish.
    return { ...FRESH };
  }
}

export class Pins {
  private kept = load();
  /** She is still learning the game by her first quests: one at a time. Written by the screen. */
  learning = false;

  get folded(): boolean {
    return this.kept.folded;
  }

  get greeted(): boolean {
    return this.kept.greeted;
  }

  set(change: Partial<Pick<Kept, 'folded' | 'greeted'>>): void {
    this.write(change);
  }

  /** A new life begins with the first again, whatever she picked in another. */
  startAfresh(): void {
    this.write({ none: false, picked: [] });
  }

  /** Those of them that stand on the screen, in the journal's order. */
  shown(quests: readonly QuestRow[]): readonly QuestRow[] {
    const { none, picked } = this.kept, open = quests.filter((q) => !q.finished), hers = open.filter((q) => picked.includes(q.id));
    if (this.learning) return (hers.length > 0 ? hers : open).slice(0, 1);
    return none ? [] : hers.length > 0 ? hers.slice(0, MOST_PINNED) : open.slice(0, 1);
  }

  /** She taps one in the journal: on the screen, or off it. When there is no room for another, the last one makes way. */
  toggle(id: string, quests: readonly QuestRow[]): void {
    const now = this.shown(quests).map((q) => q.id);
    if (this.learning) this.write({ none: false, picked: [id] });
    else if (now.includes(id)) this.write({ none: now.length === 1, picked: now.filter((o) => o !== id) });
    else this.write({ none: false, picked: [...now.slice(0, MOST_PINNED - 1), id] });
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
