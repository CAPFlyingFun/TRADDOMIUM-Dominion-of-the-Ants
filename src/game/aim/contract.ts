/**
 * WHAT SHE LOOKS AT, AND WHAT THERE IS FOR HER: one answer for everybody who asks (Joshua, 2026-12-28).
 *
 *   ON     what the crosshair is on: somebody, something, or the spot on the ground where its line ends
 *   NEAR   the one thing close to her that she could use and that is worth being shown: what the crosshair is on, if that is close enough, and else whatever is nearest to it
 *
 * It is worked out in one place, a few times a second (`scene/Pointer.ts`, by the rules in `Sight.ts`), and lies in the cockpit (`cockpit.sees`). Nobody else casts a line of his own. Who goes by it:
 *
 *   the crosshair and its colour (`controls/Crosshair.ts`), the light round a thing and the words beside it (`Highlight.ts`)
 *   the wheel, which holds on to it from when it opens (`orders/Signals.ts`)
 *   her jaws, where several things are in reach of them (`carry/reach.ts`, `forage/Forage.ts`), and her bite, where several animals are (`fight/Fight.ts`)
 *   and later whoever looks at a creature, feels for one, wins one over, rides or builds
 *
 * A new sort of thing to point at is a `Target` more in the Pointer's lists, and all of these know it.
 *
 * Pure.
 */
import type { Load, Place } from '../ground/load';
import type { AimAt, AimSort } from '../orders/contract';
import type { Vec3 } from '../vec';

/**
 * How it is toward her, and with that what colour the crosshair may take. `use`: something to eat, to carry or to do something with. `asleep`: knocked out (step 9 of the approved direction). Nothing is that yet.
 */
export const STANCES = ['friend', 'neutral', 'foe', 'use', 'water', 'asleep'] as const;
export type Stance = (typeof STANCES)[number];

/** Something that can be pointed at, and what this phone knows of it. A spider's web is nothing an order can be about: for those it is the spot it hangs at (`forOrders`). */
export interface Target extends Omit<AimAt, 'sort'> {
  readonly sort: AimSort | 'web';
  /** How far round its middle it goes, cm. */
  readonly round: number;
  /** Where somebody alive stands, and how the ground lies there: for the ring under it. */
  readonly foot?: Vec3;
  readonly up?: Vec3;
  /** How far its legs stand apart, from its middle, cm, where that is far more than `round`. */
  readonly legs?: number;
  /** Why nobody can attack it, or bring it home, in words, or ''. */
  readonly foe: string;
  readonly food: string;
  /** Left out: there is nothing to say of it, as of the bare ground. */
  readonly stance?: Stance;
  /** What it weighs, mg, if it can be carried. And how many ants like her that takes: left out, she can by herself. */
  readonly mg?: number;
  readonly needs?: number;
  /** The thing itself and how it lies, if it is one that lies about. */
  readonly thing?: { readonly load: Load; readonly place: Place };
}

/** From the eye through the crosshair. `from`: x = wx, y = height, z = wz. `way`: unit. */
export interface Line {
  readonly from: Vec3;
  readonly way: Vec3;
}

export interface Seen {
  /** She can do something with what she points at: she is awake, here, and nothing is being measured. */
  isOn: boolean;
  on: Target | null;
  /** How far that is from her, cm. */
  far: number;
  /** What more there is to say of it than its name, or '' (`scene/Feeding.ts`): how much an animal trusts her, or what it likes. */
  says: string;
  near: Target | null;
  line: Line | null;
}

export const seesNothing = (): Seen => ({ isOn: false, on: null, far: 0, says: '', near: null, line: null });

/** How far a point is off the line, cm, and how far along it it is. */
export function offLine({ from, way }: Line, at: Vec3): { readonly off: number; readonly along: number } {
  const x = at.x - from.x, y = at.y - from.y, z = at.z - from.z, along = x * way.x + y * way.y + z * way.z;
  return { off: Math.hypot(x - way.x * along, y - way.y * along, z - way.z * along), along };
}
