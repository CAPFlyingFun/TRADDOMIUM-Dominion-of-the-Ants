/**
 * WHICH QUESTS SHE IS AT, kept on this phone: those that stand on the screen and have a trail, a mark and a badge on the
 * compass. The others wait in the journal.
 *
 * Left alone it is one, the first that is open, and when that is finished the next takes its place: first those that are asked once, then those that come again. While she learns the
 * game by her first quests it is never more than one, and a tap in the journal changes which (Joshua, 2026-12-26: three at a
 * time were too much). After that she can put more beside it, or take all of them off.
 */
import { phoneShelf, type Shelf } from '../app/shelf';
import type { QuestRow } from '../quest/view';

const KEPT_AS = 'quests';
/** The most there is room for. */
export const MOST_PINNED = 3;
/** The most places the compass shows: one for each of them, what she is after in a fight, and a place she has marked herself. */
export const MOST_SHOWN = MOST_PINNED + 2;

interface Kept {
  /** Folded to a small mark. */
  folded: boolean;
  /** The Queen has spoken to her on this phone, and has told her that there is always work (`quest/rounds.ts`). */
  greeted: boolean;
  works: boolean;
  /** She wants none on the screen, and which she picked herself, by id. */
  none: boolean;
  picked: readonly string[];
}

const FRESH: Kept = { folded: false, greeted: false, works: false, none: false, picked: [] };
const ids = (v: unknown): readonly string[] => (Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string').slice(-64) : []);

function load(shelf: Shelf): Kept {
  // It may hold rubbish.
  const { folded, greeted, works, none, picked } = (shelf.read(KEPT_AS) ?? FRESH) as Record<string, unknown>;
  return { folded: folded === true, greeted: greeted === true, works: works === true, none: none === true, picked: ids(picked) };
}

export class Pins {
  private kept: Kept;
  /** She is in the tutorial anthill, and it is one at a time. Written by the screen. */
  learning = false;
  /** One of her first quests that has come forward, for she is near what it is about (`guide/Near.ts`), by its id. Written by the world. */
  near: string | null = null;

  constructor(private readonly shelf: Shelf = phoneShelf) {
    this.kept = load(shelf);
  }

  get folded(): boolean {
    return this.kept.folded;
  }

  get greeted(): boolean {
    return this.kept.greeted;
  }

  get works(): boolean {
    return this.kept.works;
  }

  set(change: Partial<Pick<Kept, 'folded' | 'greeted' | 'works'>>): void {
    this.write(change);
  }

  /** A new life begins with the first again, whatever she picked in another. */
  startAfresh(): void {
    this.write({ works: false, none: false, picked: [] });
  }

  /** Those of them that stand on the screen, in the journal's order. */
  shown(quests: readonly QuestRow[]): readonly QuestRow[] {
    const { none, picked } = this.kept, open = quests.filter((q) => !q.finished), hers = open.filter((q) => picked.includes(q.id));
    // A lesson for the first time she meets something waits in the journal until she does.
    const first = (is: (q: QuestRow) => boolean): readonly QuestRow[] => { const one = open.find(is) ?? open.find((q) => q.first === undefined); return one === undefined ? [] : [one]; };
    if (this.learning) return hers.length > 0 ? hers.slice(0, 1) : first((q) => q.now === true);
    return none ? [] : hers.length > 0 ? hers.slice(0, MOST_PINNED) : first((q) => q.id === this.near);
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
    this.shelf.write(KEPT_AS, this.kept);
  }
}
