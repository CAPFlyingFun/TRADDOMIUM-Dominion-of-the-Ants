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
  /** Where she stood when she came back in for a visit (`net/things.ts`, WireSpot): that is where she goes out to. Left out: to her own nest. */
  readonly back?: readonly [number, number, number, number];
}
export const NEW_SCHOOLING: Schooling = Object.freeze({ state: 'in', how: null, paid: false });
/** Whoever is new to a world that asks nobody to go through it (`WorldSettings.requireTutorial`). */
export const LEFT_OUT: Schooling = Object.freeze({ state: 'out', how: 'skipped', paid: false });
/** Whoever is in a save from before there was one has nothing to learn there, and gets nothing for it. */
export const BEFORE: Schooling = Object.freeze({ state: 'out', how: 'before', paid: true });

/** Is she in there, and has she been through it before? Then she is a visitor, and all she does in there is for nothing. */
export const isIn = ({ school }: { readonly school: Schooling }): boolean => school.state === 'in';
export const isVisiting = ({ school }: { readonly school: Schooling }): boolean => school.state === 'in' && school.how !== null;

/** What she can ask the host for: to go out when she has learned all of it, to go out before that (only a visitor may, or where the world allows it: `WorldSettings.allowSkipping`), or to come back in. */
export const SCHOOL_WAYS = ['done', 'skip', 'visit'] as const;
export type SchoolWay = (typeof SCHOOL_WAYS)[number];

const isStep = (v: unknown): v is number => Number.isSafeInteger(v);
/** Out of a save or off the wire. Null: there is nothing in it that makes sense. */
export function readSchooling(raw: unknown): Schooling | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { state, how, paid, back } = raw as Record<string, unknown>;
  if ((state !== 'in' && state !== 'out') || !(how === null || how === 'done' || how === 'skipped' || how === 'before') || typeof paid !== 'boolean' || (state === 'out' && how === null)) return null;
  const spot = Array.isArray(back) && back.length === 4 && back.every(isStep) ? (back as unknown as NonNullable<Schooling['back']>) : null;
  return { state, how, paid, ...(state === 'in' && spot !== null ? { back: spot } : {}) };
}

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
/** Null: anything about it is not as it should be. */
export function readRested(raw: unknown): Rested | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { burrow, since, quests } = raw as Record<string, unknown>;
  return isBurrow(burrow) && typeof since === 'number' && Number.isFinite(since) && since >= 0 && Number.isSafeInteger(quests) && (quests as number) >= 0 && (quests as number) <= 100 ? { burrow, since, quests: quests as number } : null;
}
