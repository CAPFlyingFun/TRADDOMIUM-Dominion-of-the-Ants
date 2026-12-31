/**
 * WHICH OF HER FIRST QUESTS HAS COME FORWARD, in her own nest and out in the world: the one whose thing she has come near to (Joshua, 2026-12-29: “it should be dynamic and know, go ahead and play it now”). They are all open there, and one
 * stands on her screen; this says which. In the tutorial anthill the host decides that (`quest/QuestKeeper.ts`), by the same numbers (`NEAR` in `quest/quests.ts`).
 *
 * What she has picked herself in the journal stays (`controls/pins.ts`). One that has come forward stays until it is done or she has been well away from it for a while.
 *
 * A LESSON FOR THE FIRST TIME SHE MEETS SOMETHING (`QuestRow.first`) is about nothing that lies in one place: whoever is asked `where` says where she stands for as long as she is with it, and nothing once she isn't. It needn't be
 * in sight, and it comes forward with her jaws full too: something too heavy for her is what one of them is about, and something that is after her another.
 *
 * Pure.
 */
import { NEAR, type Meets } from '../quest/quests';
import type { QuestRow } from '../quest/view';
import { farTo, type Standing } from './aims';

/** What is met in passing: it goes before a quest that has come forward already. Who listens to her, a point to spend and a place to travel from are there all day, and wait their turn. */
const PASSES: ReadonlySet<Meets> = new Set<Meets>(['hunter', 'web', 'sleeper', 'tameable', 'heavy', 'hurt']);
/** And this she may be at for many minutes: once she has begun with it, nobody takes it from her for taking her time. */
const LONG: Meets = 'sleeper';
/** Seconds between two looks. */
const LOOKS = 0.5;

export class Near {
  /** Its id, or null. */
  now: string | null = null;
  private wait = 0;
  private away = 0;
  /** Seconds the one that has come forward has been so, and the lessons about what she meets that she has let be for too long, by id. */
  private since = 0;
  private readonly rests = new Set<string>();

  /** `where`: the nearest of what a quest is about, on her side of the ground, or null; for a lesson about what she meets, where she is while she is with it. `sees`: nothing is in between. */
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
    const isAt = (q: QuestRow): number => {
      const one = farOf(q);
      if (q.first !== undefined) return one === null || this.rests.has(q.id) ? Infinity : 0;
      return !busy && one !== null && one.far <= near && this.sees(one.at) ? one.far : Infinity;
    };
    // A hunter goes before everything else. What she meets for a moment doesn't wait until she is through with what lies there all day.
    const row = early.find((q) => q.id === this.now), hunted = row?.first === 'hunter' ? undefined : early.find((q) => q.first === 'hunter' && isAt(q) === 0), met = hunted ?? (row?.first === undefined || !PASSES.has(row.first) ? early.find((q) => q.first !== undefined && PASSES.has(q.first) && isAt(q) === 0) : undefined);
    if (met !== undefined) {
      this.away = this.since = 0;
      return (this.now = met.id);
    }
    if (row !== undefined) {
      const one = farOf(row);
      this.away = one === null || one.far > near * NEAR.leaves ? this.away + passed : 0;
      this.since += passed;
      // One she doesn't care for just now makes way for the others, and isn't brought up again until the game is begun anew.
      if (row.first !== undefined && this.since >= NEAR.patience && !(row.first === LONG && row.had?.includes('knocked') === true)) this.rests.add(row.id);
      else if (this.away < NEAR.after) return this.now;
      this.now = null;
    }
    // She is where she is to be.
    if (shown.length === 1 && isAt(shown[0]) < Infinity) return null;
    let least = Infinity;
    for (const q of early) {
      const far = isAt(q);
      if (far >= least) continue;
      least = far;
      this.now = q.id;
    }
    this.away = this.since = 0;
    return this.now;
  }
}
