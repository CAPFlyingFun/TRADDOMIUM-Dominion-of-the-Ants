/**
 * WHAT HOLDS IN THE TUTORIAL ANTHILL (Joshua, 2026-12-26: "a separate, temporary, protected learning environment"). The host
 * goes by it, and by nothing else: all of it is in here.
 *
 *   NOBODY COMES TO HARM. Food and water run down as everywhere, but not so far that she goes hungry, and she can't die.
 *   There are no wild insects, and whatever will ever let one ant hurt another has to ask `mayHurt` first.
 *   NOTHING RUNS OUT. The store and the spring are always full (`forage/Stock.ts`), the seeds come back (`seeds.ts`), and the
 *   husks belong to each ant by herself.
 *   IT IS NO PLACE TO GROW UP IN: she grows in there until she is a Juvenile, and no further.
 *   WHAT IT GIVES IT GIVES ONCE: growth enough to be a Juvenile.
 *
 * Pure. The server runs this file.
 */
import school from '../data/school.json';
import { inCrop } from '../life/crop';
import { startOf, type StageId } from '../life/growth';
import type { Life } from '../life/life';
import { isIn, type Schooling } from './contract';

/** How grown she is who has learned it all, 0..1. */
export const GROWN = startOf(school.until as StageId);
/** Seconds between two bites at a husk, at the least. */
export const BITES_APART = school.bitesApartSeconds;

/** Whoever will let one ant hurt another asks here, in the host. `by`: null for a wild animal, or whatever else can hurt. Players can't hurt each other anywhere yet. */
export const mayHurt = (by: { readonly school: Schooling } | null, whom: { readonly school: Schooling }): boolean => !isIn(whom) && (by === null || !isIn(by));

/** She hatches a little hungry and thirsty, or there would be nothing to teach her about either. */
export function beginHungry(life: Life): void {
  Object.assign(life, school.begins);
}
/** And as long as she is to have some of what she has saved she could do with it, and with food before water: that is what Eat then stands for. */
export function hungry(life: Life): void {
  if (inCrop(life, 'honeydew') > 0) life.food = Math.min(life.food, school.hungry, Math.max(school.least.food, life.water));
}

/** She who is to see her breath come back has to be short of it first: so much of her stamina she has left then, 0..1. */
export const TIRED = school.tired;

/** Whatever has happened to her in there, she is well. */
export function protect(life: Life): void {
  life.health = life.health > 0 ? life.health : 1;
  life.food = Math.max(life.food, school.least.food);
  life.water = Math.max(life.water, school.least.water);
}

/** How many times as fast as elsewhere she grows in there. */
export const growsIn = (life: Pick<Life, 'growth'>): number => (life.growth < GROWN ? 1 : 0);

/** What is still missing until she is as grown as it makes her. */
export const growthDue = (life: Pick<Life, 'growth'>): number => Math.max(0, GROWN - life.growth);
