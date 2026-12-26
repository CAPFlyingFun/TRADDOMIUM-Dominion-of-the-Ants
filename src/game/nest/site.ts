/**
 * WHERE A NEST IS and what is where in it, for whoever only knows its name. The first home is on open ground a few steps
 * from where the raft comes ashore (`world/start.ts`), its mouth toward the sea; the others are in `catalog.ts`.
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { isSchool, SCHOOL } from '../school/contract';
import { FIRST_HOME, nestAround, siteOf, type NestSite } from './catalog';
import { birthPlace, MOUND, moundOver, planNest, wakePlace, type FloorPlace, type NestPlan } from './plan';

const first = siteOf(FIRST_HOME) as NestSite;

/** The nest of this name, or the first home when there is none: an ant always has somewhere to go. The tutorial anthill is nobody's home. */
export const homeOf = (name: string | null): NestSite => (name === null || isSchool(name) ? null : siteOf(name)) ?? first;

/** The tutorial anthill: where she begins, for as long as she is in it. */
export const SCHOOL_SITE = siteOf(SCHOOL) as NestSite;

export const HOME: WorldPoint = first.at;
/** What its shape is thrown from, and which way its mouth looks: down the slope, to the sea. */
export const HOME_SEED = first.seed, HOME_FACES = first.faces;

/** Nothing grows nearer to the middle of a nest than this, cm: they have cleared it. */
export const CLEARED = 41;

/** Is this in the way of a nest? */
export const cleared = (wx: number, wz: number): boolean => nestAround(wx, wz, CLEARED) !== null;

/**
 * How much higher the ground is here because of a nest, cm. It goes by the place alone, whether that nest has been dug on this
 * phone or not: a twig that was laid across its foot while she was far off lies on it when she comes.
 */
export function moundAt(wx: number, wz: number): number {
  const site = nestAround(wx, wz, MOUND.radius);
  return site === null ? 0 : moundOver(MOUND, wx - site.at.wx, wz - site.at.wz);
}

const plans = new Map<string, NestPlan>();

/** Which design it is dug to. `design`: what the world's settings say, which only the first home goes by. */
export const designOf = (site: NestSite, design: number): number => site.design ?? design;

/** How it is laid out. */
export function planOf(site: NestSite, design: number): NestPlan {
  const kind = designOf(site, design), key = `${site.name} ${kind}`;
  let plan = plans.get(key);
  if (plan === undefined) plans.set(key, plan = planNest(kind, site.seed, site.faces));
  return plan;
}

const within = ({ at }: NestSite, { x, z }: FloorPlace): WorldPoint => world(at.wx + x, at.wz + z);

/** Where a life begins: in her nest, before the queen, nobody on top of anybody. How high the floor is each phone finds for itself. */
export const birthSpot = (index: number, design: number, site = first): WorldPoint => within(site, birthPlace(planOf(site, design), index));

/** Where she wakes after she has died: in its nursery. */
export const wakeSpot = (index: number, design: number, site = first): WorldPoint => within(site, wakePlace(planOf(site, design), index));
