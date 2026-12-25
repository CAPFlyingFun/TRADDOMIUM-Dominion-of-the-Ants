/**
 * WHERE THE HOME NEST IS: on open ground a few steps from where the raft comes
 * ashore (`world/start.ts`), its mouth toward the sea. The next tree is a metre
 * off, and so is the next bush.
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { START } from '../world/start';
import { birthPlace, planNest, wakePlace, type FloorPlace, type NestPlan } from './plan';

export const HOME: WorldPoint = world(START.wx + 62, START.wz - 40);

/** What a nest's shape is thrown from. One that is founded later gets its own, from where it lies. */
export const HOME_SEED = 1;

/** Which way the mouth looks, radians round from +x toward +z: down the slope, to the sea. */
export const HOME_FACES = -0.35;

/** Nothing grows nearer to the middle than this, cm: they have cleared it. */
export const CLEARED = 41;

/** Is this in the way of the nest? */
export const cleared = (wx: number, wz: number): boolean => (wx - HOME.wx) ** 2 + (wz - HOME.wz) ** 2 < CLEARED * CLEARED;

const plans = new Map<number, NestPlan>();

/** The home nest in one of its designs. */
export function homePlan(design: number): NestPlan {
  let plan = plans.get(design);
  if (plan === undefined) plans.set(design, plan = planNest(design, HOME_SEED, HOME_FACES));
  return plan;
}

const inHome = ({ x, z }: FloorPlace): WorldPoint => world(HOME.wx + x, HOME.wz + z);

/** Where a life begins: in the home nest, before the queen, nobody on top of anybody. How high the floor is each phone finds for itself. */
export const birthSpot = (index: number, design: number): WorldPoint => inHome(birthPlace(homePlan(design), index));

/** Where she wakes after she has died: in its nursery. */
export const wakeSpot = (index: number, design: number): WorldPoint => inHome(wakePlace(homePlan(design), index));
