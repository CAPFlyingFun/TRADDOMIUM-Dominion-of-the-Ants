/**
 * WHO TELLS WHOM. A phone ASKS, the host decides, and what came of it HAPPENED: everybody it concerns is told in the
 * same words. Quests, levels, the screen and the sounds listen to what happened. None of them calls another, so each
 * can be built and tested without the rest, and it is the same alone and in a room.
 *
 * A new thing to do is a line in each of the two lists, a check in the host, and whoever cares for it listening.
 *
 * Pure. The server runs this file.
 */
import type { StatId } from './life';

/** What a phone may ask for. The host checks that she can reach it, that there is any, and that it is hers. */
export type Ask =
  | { readonly ask: 'eat' | 'drink'; readonly from: string }
  | { readonly ask: 'deliver'; readonly thing: string; readonly to: string }
  | { readonly ask: 'take'; readonly quest: string }
  | { readonly ask: 'spend'; readonly on: StatId };

/** What the host says came of it, or of the world going its way. `who` is always the name of a living thing. */
export type Happened =
  | { readonly what: 'hatched' | 'died' | 'woke'; readonly who: string; readonly at: string }
  | { readonly what: 'ate' | 'drank'; readonly who: string; readonly from: string; readonly amount: number }
  | { readonly what: 'delivered'; readonly who: string; readonly thing: string; readonly to: string }
  | { readonly what: 'reached'; readonly who: string; readonly place: string }
  | { readonly what: 'finished'; readonly who: string; readonly quest: string; readonly xp: number }
  | { readonly what: 'grew'; readonly who: string; readonly stage: string }
  | { readonly what: 'levelled'; readonly who: string; readonly level: number };

type What = Happened['what'];
type Of<W extends What> = Happened & { readonly what: W };

export class Happenings {
  private readonly ears = new Map<What, Set<(h: Happened) => void>>();
  private readonly waiting: Happened[] = [];
  private telling = false;

  /** Hear of one sort of thing. Returns how to stop. */
  on<W extends What>(what: W, hear: (h: Of<W>) => void): () => void {
    const ears = this.ears.get(what) ?? new Set();
    this.ears.set(what, ears);
    ears.add(hear as (h: Happened) => void);
    return () => {
      ears.delete(hear as (h: Happened) => void);
    };
  }

  /** What a listener sets off in turn waits until everybody has heard of what set it off, so all hear all of it in the same order. */
  tell(h: Happened): void {
    this.waiting.push(h);
    if (this.telling) return;
    this.telling = true;
    try {
      for (let next = this.waiting.shift(); next !== undefined; next = this.waiting.shift()) {
        for (const hear of [...(this.ears.get(next.what) ?? [])]) hear(next);
      }
    } finally {
      this.telling = false;
      this.waiting.length = 0;
    }
  }
}
