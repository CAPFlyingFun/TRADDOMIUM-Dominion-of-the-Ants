/**
 * WINNING AN ANIMAL OVER IN PEACE, and what is hers from then on (step 8 of the approved direction, `docs/BUILD-PLAN.md`): the words and the records that everybody who builds on it goes by.
 *
 *   SHE COMES NEAR CALMLY   and gives it something it likes, or strokes it with her feelers. Then it wants to be left in peace for a while
 *   IT TRUSTS HER MORE      with every meal that went well (`Trusting`), until it is hers (`life/recruited.ts`)
 *   ONLY MISTAKES COST      a meal has gone wrong when it took fright in it because of her or of somebody who goes with her, when one of them has bitten it, or when somebody else has struck it meanwhile
 *
 * WHAT EACH OF THEM LIKES is in its own prey table and nowhere else (`eats` in `data/habits.json`). How much trust it takes goes by its size, unless its kind says something else for itself (`data/tame.json`).
 *
 * WHO SAYS WHAT
 *
 *   whoever walks it   whether it is calm, and when it last took fright because of her (`Mood`). That is her own phone, by the engine or by its mind
 *   her phone          the meal itself, some seconds of it, and how it went (`ask: 'feeds'`)
 *   the host           is it there, has she got that, does it want any yet; what it comes to (`trust.ts`, `book.ts`, `bonus.ts`); when it is hers, and how it is with all that are hers. All of that it saves. Where an animal is just then it
 *                      doesn't know, so it can't say whether she is near enough
 *
 * In a room every player wins it over for herself: whoever has its trust first has it. One that sleeps several may feed together (`knock/Knocks.ts`).
 *
 * FOR LATER, and there is room for it: knockouts (`Way`), spending what one has earned with her (`points.earned`), what it carries, saddles, and steering one of them (`Recruited.steered`).
 *
 * Pure. The server runs this file.
 */
import type { Vec3 } from '../vec';

/** `feeds`: with something it likes. `strokes`: with her feelers. `knockout`: put to sleep and fed while it sleeps (`knock/`). `never`: nobody ever can. */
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
  /** How much of its hunger it has eaten away by itself since that was said last, 0..1. Left out: nothing. */
  readonly ate?: number;
}

/** Off the wire, or null: it says nothing of anybody. */
export function readReport(raw: unknown): OwnReport | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, at, doing, stamina, ate } = raw as Record<string, unknown>, { x, y, z } = (typeof at === 'object' && at !== null ? at : {}) as Record<string, unknown>, isCm = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) < 1e7;
  const share = (v: unknown): number => (typeof v === 'number' && v > 0 ? Math.min(1, v) : 0);
  if (!isOwnName(id) || !isCm(x) || !isCm(y) || !isCm(z) || !(OWN_DOINGS as readonly unknown[]).includes(doing)) return null;
  return { id, at: { x, y, z }, doing: doing as OwnDoing, stamina: share(stamina), ...(share(ate) > 0 ? { ate: share(ate) } : {}) };
}

/** One of somebody's own, as everybody near is told of it in a room who isn't its player: what there is to see of it, and to fight. */
export interface OwnSeen {
  readonly id: string;
  readonly species: string;
  readonly size: number;
  readonly name: string;
  readonly level: number;
  /** Whose it is, by the id everybody may know. */
  readonly by: string;
  /** The seat it came from: it has the skin it had there. */
  readonly seat?: string;
  /** Points of health, of breath and of its bite, and how much of its health is left, 0..1. 0: it lies there. */
  readonly stats: readonly [number, number, number];
  readonly left: number;
  /** It waits there far from its player, and whoever is near may walk it (`own/Waiting.ts`): x = wx, height, z = wz, cm, which way it faces, radians, and 1 if it keeps out of every fight. Left out: it doesn't. */
  readonly waits?: readonly [x: number, y: number, z: number, faces: number, meek: number];
}

/** Off the wire, or null. */
export function readOwnSeen(raw: unknown): OwnSeen | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, species, size, name, level, by, seat, stats, left, waits } = raw as Record<string, unknown>, isMuch = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (!isOwnName(id) || typeof species !== 'string' || !isMuch(size) || typeof name !== 'string' || !isMuch(level) || typeof by !== 'string' || !Array.isArray(stats) || stats.length !== 3 || !stats.every(isMuch) || !isMuch(left)) return null;
  return { id, species, size, name: name.slice(0, 40), level, by, ...(typeof seat === 'string' ? { seat } : {}), stats: stats as unknown as OwnSeen['stats'], left: Math.min(1, left), ...(Array.isArray(waits) && waits.length === 5 && waits.every((v) => typeof v === 'number' && Number.isFinite(v)) ? { waits: waits as unknown as OwnSeen['waits'] } : {}) };
}

const NAME = /^o:[1-9]\d{0,11}$/;
/** What one of somebody's own goes by, in the world and in every save: `o:3`, the third that was ever won over in this world. */
export const ownName = (n: number): string => `o:${n}`;
export const isOwnName = (name: unknown): name is string => typeof name === 'string' && NAME.test(name);

/** Ways to spread the points of one that is hers (`spread.ts`): by what its species is good at, and those that are for later. */
export const WAYS_TO_SPREAD = ['natural', 'balanced', 'combat', 'tank', 'scout', 'transport'] as const;
export type Spread = (typeof WAYS_TO_SPREAD)[number];
export const isSpread = (v: unknown): v is Spread => WAYS_TO_SPREAD.includes(v as Spread);
