/**
 * ALL WHO HAVE PARTS TO HOLD ON TO, by name: those that are moved here (`kinds.ts`), and the housefly, which the engine draws (`insects/fly/parts.ts`). Whoever climbs about on one (`perches.ts`, `climbs.ts`, `control/`) asks here, and doesn't care which of the two it is.
 *
 * Pure. The server runs this file.
 */
import { FLY } from '../insects/fly/parts';
import type { Vec3 } from '../vec';
import type { Act, PartsKey } from './contract';
import type { Frame } from './feet';
import { KINDS, SCALES } from './kinds';
import type { Egg, Kind } from './moves';
import { standing, type JointPlan, type LegPlan, type Rig } from './rig';

/** A wing as something to stand on: a flat egg told in the three ways of its own joint, which is its hinge: across, out of it, and along to its tip. cm of the plan. */
export interface Pad {
  readonly joint: number;
  readonly at: readonly [number, number, number];
  readonly r: readonly [number, number, number];
}
/** What of a kind there is to hold on to. */
export interface Built {
  readonly key: PartsKey;
  readonly long: number;
  readonly joints: readonly JointPlan[];
  readonly legs: readonly LegPlan[];
  /** Its trunk from the front: the last is its abdomen, the one before it bears its legs. */
  readonly eggs: readonly Egg[];
  readonly pads: readonly Pad[];
  /** Its joints while it stands still. */
  readonly rest: () => Rig;
}
/** One of them as it is just now. */
export interface Jointed {
  readonly name: string;
  readonly kind: { readonly key: PartsKey; readonly eggs: readonly Egg[]; readonly legs: readonly LegPlan[] };
  readonly rig: Rig;
  readonly frame: Frame;
  /** cm of the plan from its middle: nothing of it is farther out. */
  readonly reach: number;
  /** What it is at, if that is known. */
  readonly act: Act | null;
  /** Its wings beat. Left out: it has none. */
  readonly isUp?: boolean;
  world(p: ArrayLike<number>, o: number, out: Vec3): Vec3;
  way(r: ArrayLike<number>, o: number, out: Vec3): Vec3;
}

const builtOf = ({ key, long, joints, legs, eggs, gait }: Kind): Built => ({ key, long, joints, legs, eggs, pads: [], rest: () => standing(joints, legs, gait.sole) });
export const BODIES: Readonly<Record<PartsKey, Built>> = Object.freeze({ ...(Object.fromEntries(Object.values(KINDS).map((kind) => [kind.key, builtOf(kind)])) as Record<Exclude<PartsKey, 'housefly'>, Built>), housefly: FLY });
/** So many times as big as its plan the mean one is. */
export const sizeOf = (key: PartsKey): number => (key === 'housefly' ? 1 : SCALES[key]);
/** Has one of these parts to hold on to? */
export const hasParts = (species: string): species is PartsKey => Object.hasOwn(BODIES, species);
