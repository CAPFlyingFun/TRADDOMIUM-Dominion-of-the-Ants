/**
 * THE TUTORIAL ANTHILL: where everybody hatches and learns, apart from the island, until she goes out into the world as a
 * Juvenile (Joshua, 2026-12-26: "a separate, temporary, protected learning environment rather than the player's permanent
 * home"). What everybody who builds on it agrees on.
 *
 * IT IS A NEST LIKE ANY OTHER to the code that digs, lights and walks in it, with a name of its own, but it has no way out, no
 * mound and is in no list: nobody finds it on a map, in a region or from above. It is closed ground under the island.
 *
 * HER HOME IS THE NEST SHE PICKED when she was made (`Life.home`). That doesn't change in here; it is where she comes out.
 *
 * THREE SORTS OF PLACES, never mixed up, by their names:
 *   n:1           the tutorial anthill. The numbers 2 to 10 are kept for others like it.
 *   n:0, n:11…    the nests on the island (`nest/catalog.ts`), and n:1000… those that players will found.
 *   r:<number>    resting burrows. Only the name is settled so far: nothing is built yet.
 *
 * Pure. The server runs this file.
 */

export const SCHOOL = 'n:1';
export const isSchool = (nest: string | null | undefined): boolean => nest === SCHOOL;

/** `in`: she is in the tutorial anthill. `out`: she has gone out into the world. */
export interface Schooling {
  readonly state: 'in' | 'out';
  /** How she got out: she did it all, she left it out, or she was here before there was any. Null while she is in it for the first time. */
  readonly how: 'done' | 'skipped' | 'before' | null;
  /** What it gives was given. It never is a second time, however often she comes back to it. */
  readonly paid: boolean;
}
export const NEW_SCHOOLING: Schooling = Object.freeze({ state: 'in', how: null, paid: false });
/** Whoever is in a save from before there was one has nothing to learn there, and gets nothing for it. */
export const BEFORE: Schooling = Object.freeze({ state: 'out', how: 'before', paid: true });

const BURROW = /^r:([1-9]\d{0,8})$/;
export const isBurrow = (name: unknown): name is string => typeof name === 'string' && BURROW.test(name);

/**
 * WELL RESTED, for later: what a resting burrow will give, and what has to be kept for it. Left out of a save it is nothing.
 * `since`: when she lay down in one and left the game, the day's time in ms. `quests`: so many more pay extra growth.
 */
export interface Rested {
  readonly burrow: string;
  readonly since: number;
  readonly quests: number;
}
