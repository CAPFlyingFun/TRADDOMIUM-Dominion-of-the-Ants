/**
 * WHICH OF HER FIRST QUESTS HAS COME FORWARD, in her own nest and out in the world: the one whose thing she has come near to (Joshua, 2026-12-29: “it should be dynamic and know, go ahead and play it now”). They are all open there, and one
 * stands on her screen; this says which. In the tutorial anthill the host decides that (`quest/QuestKeeper.ts`), by the same numbers (`NEAR` in `quest/quests.ts`).
 *
 * What she has picked herself in the journal stays (`controls/pins.ts`). One that has come forward stays until it is done or she has been well away from it for a while.
 *
 * Pure.
 */
import { NEAR } from '../quest/quests';
import type { QuestRow } from '../quest/view';
import { farTo, type Standing } from './aims';

/** Seconds between two looks. */
const LOOKS = 0.5;

export class Near {
  /** Its id, or null. */
  now: string | null = null;
  private wait = 0;
  private away = 0;

  /** `where`: the nearest of what a quest is about, on her side of the ground, or null. `sees`: nothing is in between. `within`: she is in a nest. */
  constructor(private readonly where: (quest: QuestRow) => Standing | null, private readonly sees: (at: Standing) => boolean) {}

  /** Once a frame. `shown`: those that stand on her screen. `busy`: she has something in her jaws, is in a fight or nowhere on the ground. */
  update(her: Standing, quests: readonly QuestRow[], shown: readonly QuestRow[], within: boolean, busy: boolean, dt: number): string | null {
    const early = quests.filter((q) => q.early === true && !q.finished);
    if (this.now !== null && !early.some((q) => q.id === this.now)) this.now = null;
    if (early.length === 0) return this.now;
    this.wait += dt;
    if (this.wait < LOOKS) return this.now;
    const passed = this.wait, near = within ? NEAR.home : NEAR.outside, farOf = (q: QuestRow): { readonly at: Standing; readonly far: number } | null => {
      const at = this.where(q);
      return at === null ? null : { at, far: farTo(her, at) };
    };
    this.wait = 0;
    if (this.now !== null) {
      const one = farOf(early.find((q) => q.id === this.now) as QuestRow);
      this.away = one === null || one.far > near * NEAR.leaves ? this.away + passed : 0;
      if (this.away < NEAR.after) return this.now;
      this.now = null;
    }
    if (busy) return null;
    const isAt = (q: QuestRow): number => {
      const one = farOf(q);
      return one !== null && one.far <= near && this.sees(one.at) ? one.far : Infinity;
    };
    // She is where she is to be.
    if (shown.length === 1 && isAt(shown[0]) < Infinity) return null;
    let least = Infinity;
    for (const q of early) {
      const far = isAt(q);
      if (far >= least) continue;
      least = far;
      this.now = q.id;
    }
    this.away = 0;
    return this.now;
  }
}
