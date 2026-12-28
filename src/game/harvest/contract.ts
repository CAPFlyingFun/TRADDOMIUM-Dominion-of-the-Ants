/**
 * WHAT IS LEFT OF A DEAD ANIMAL, and what can be had of it: eaten on the spot, or cut off in pieces and carried home (Joshua,
 * 2026-12-26: "a reusable carcass harvesting system for future insects, not something exclusive to worms").
 *
 * ONE NUMBER IS THE TRUTH: how much food is left in it, points, kept by the host as that of any other source (`forage/Stock.ts`)
 * under the animal's name. A mouthful takes from it and so does a piece, and what is drawn of it goes by it. A piece carries
 * what was taken off, and brings just that into the store, once.
 *
 * Pure. The server runs this file.
 */
import type { AntBody } from '../ants/body';
import type { Living } from '../ants/kinds';
import type { Gauge } from '../carry/team';
import type { Vec3 } from '../vec';
import type { CarcassState } from './carcass';

/** A place on it that jaws can get at. */
export interface Bite {
  /** On its skin, and out of it. x = wx, y = height, z = wz. */
  readonly at: Vec3;
  readonly out: Vec3;
  /** Which part of the body that is, 0 the head .. 1 the end. */
  readonly along: number;
}

export interface Remains {
  /** The animal's name (`i:<species>:…`): that of its source, too. */
  readonly name: string;
  readonly species: string;
  /** Points of food that are left, and that there were. */
  readonly left: number;
  readonly most: number;
  /** Where something can still be had of it. Fewer as it gets less. */
  readonly bites: readonly Bite[];
}

/** The name of a piece: `m:<number>`, given by the host when it is cut. Its weight and what it is worth are in its state (`net/things.ts`). */
export const pieceName = (n: number): string => `m:${n}`;
const NAME = /^m:([1-9]\d{0,14})$/;
export const isPiece = (name: unknown): name is string => typeof name === 'string' && NAME.test(name);

/** Whoever draws a sort of animal, for those of them that lie dead: a worm's is `insects/worm/WormView.ts`. */
export interface BodyView {
  /** One lies here from now on. `was`: the living one it was until now, by its id among the insects. */
  lay(carcass: CarcassState, was?: string): void;
  /** So much is left of each part of it, from head to end, 0..1 (`parts.ts`). */
  wear(name: string, shares: readonly number[]): void;
  /** Where jaws can get at what is left, with the middle of its body there and how far round that goes, cm. */
  spots(name: string): readonly (Bite & { readonly middle: Vec3; readonly round: number })[];
  /** It is no more. */
  leave(name: string): void;
}

/** Where she stands who cuts, and her measures: of one whom nobody sees there is no picture to take that from. */
export interface Cutter {
  readonly body: Living & Pick<AntBody, 'at' | 'height' | 'up' | 'forward'>;
  readonly gauge: Gauge | null;
}

/** What everybody who carries, a player or a nestmate, may count on. */
export interface Harvest {
  /** What lies about near her. */
  readonly remains: readonly Remains[];
  /** Cut a piece off here, as big as this ant can carry, and have it in her jaws. The answer comes as with anything else that is grabbed. */
  cut(who: string, name: string, at: Bite, as?: Cutter): void;
}
