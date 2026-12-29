/**
 * WINNING AN ANIMAL OVER IN PEACE, and what is hers from then on (step 8 of the approved direction, `docs/BUILD-PLAN.md`): the words and the records that everybody who builds on it goes by.
 *
 *   SHE COMES NEAR CALMLY   and gives it something it likes, or strokes it with her feelers. Then it wants to be left in peace for a while
 *   IT TRUSTS HER MORE      with every meal that went well (`Trusting`), until it is hers (`life/recruited.ts`)
 *   ONLY MISTAKES COST      a meal has gone wrong when it took fright because of her, when she or somebody who goes with her has bitten it, or when somebody else has struck it meanwhile
 *
 * WHAT EACH OF THEM LIKES is in its own prey table and nowhere else (`eats` in `data/habits.json`). How much trust it takes goes by its size, unless its kind says something else for itself (`data/tame.json`).
 *
 * WHO SAYS WHAT
 *
 *   whoever walks it   whether it is calm, and when it last took fright because of her (`Mood`). That is her own phone, by the engine or by its mind
 *   her phone          the meal itself, some seconds of it, and how it went (`ask: 'feeds'`)
 *   the host           is she near enough, has she got it, does it want any yet; what it comes to (`trust.ts`, `book.ts`, `bonus.ts`); when it is hers, and how it is with all that are hers. All of that it saves
 *
 * So far only in a world of one's own, for there are no wild animals in any other yet.
 *
 * FOR LATER, and there is room for it: knockouts (`Way`), spending what one has earned with her (`points.earned`), what it carries, saddles, and steering one of them (`Recruited.steered`).
 *
 * Pure. The server runs this file.
 */
import type { Vec3 } from '../vec';

/** `feeds`: with something it likes. `strokes`: with her feelers. `knockout`: step 9, and until then nobody can. `never`: nobody ever can. */
export const WAYS = ['feeds', 'strokes', 'knockout', 'never'] as const;
export type Way = (typeof WAYS)[number];

/**
 * What she gives it: a `drop` out of her crop, `stroke` with her feelers, or what she has in her jaws, by its name (`m:12` a piece of meat, `1.2999.-1066.17` a leaf that lay about).
 */
export type Gift = string;
export const DROP: Gift = 'drop', STROKE: Gift = 'stroke';

/** How far one of them is with somebody, as it was after the last meal. What it has forgotten since follows from the time (`trustBy` in `trust.ts`), so nobody has to run anything for it. */
export interface Trusting {
  /** Which animal, by its seat, and which of those who ever sat there. When somebody else sits there it is over. */
  readonly name: string;
  readonly generation: number;
  /** Whom it trusts: a player's own id, the one that never changes. A phone is told only of its own, and there it is left out. */
  readonly by?: string;
  /** Points. So many of them make it hers: `needOf` in `trust.ts`. */
  readonly trust: number;
  /** Meals so far, and how many of them went well. */
  readonly meals: number;
  readonly well: number;
  /** When the last one was, ms of the world. */
  readonly at: number;
  /** When she or somebody who goes with her bit it last. Left out: nobody has. */
  readonly bitten?: number;
}

/** How it is with a wild one just now, for whoever comes near it. */
export interface Mood {
  /** It isn't fleeing, fighting, stalking anybody, catching anything or out of breath. */
  readonly calm: boolean;
  /** s since it took fright because of her or of somebody who goes with her. Infinity: it hasn't, as far as anybody knows. */
  readonly fright: number;
  /** What her mouth or her feelers are to be at: its mouth, and of one that is stroked its back. x = wx, y = height, z = wz. */
  readonly at: Vec3;
}

/** Whoever walks the wild ones near her. Null: it isn't awake, or it is dead. */
export interface Moods {
  moodOf(name: string): Mood | null;
}

// ---- Hers ------------------------------------------------------------------------------------------

/** What one of hers is at. `lies`: it has no health left, and is on its way home. */
export const OWN_DOINGS = ['follows', 'stays', 'goes', 'fights', 'eats', 'rests', 'carried', 'lies'] as const;
export type OwnDoing = (typeof OWN_DOINGS)[number];

/** What her phone, which walks them, says of one of hers now and then. How much health it has, how hungry it is and whether it is still hers the host knows for itself. */
export interface OwnReport {
  /** `o:3` */
  readonly id: string;
  /** Where its feet are: x = wx, y = height, z = wz, cm. */
  readonly at: Vec3;
  readonly doing: OwnDoing;
  /** What is left of its breath, 0..1. */
  readonly stamina: number;
}

const NAME = /^o:[1-9]\d{0,11}$/;
/** What one of somebody's own goes by, in the world and in every save: `o:3`, the third that was ever won over in this world. */
export const ownName = (n: number): string => `o:${n}`;
export const isOwnName = (name: unknown): name is string => typeof name === 'string' && NAME.test(name);
