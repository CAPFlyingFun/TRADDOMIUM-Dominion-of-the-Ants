/**
 * WHAT KEEPS HER GOING: food and water run out, and with enough of both she mends and grows.
 *
 * The rule from Thronemound that all of this keeps to: a bar may only go down if there is a way to bring it back up. So
 * an empty one never ends her at once, there is always time to find something, and dying costs her little.
 *
 * How much she can have and how long it lasts goes by her kind and her stage (`stats.ts`), and the rest is in
 * `data/needs.json`. GAME TUNING: a real worker lives for days on what she has inside her, and no real ant grows
 * (`growth.ts`). What is real is the shape of it: she runs on sugar, and carries it home inside her.
 *
 * Pure. The server runs this file.
 */
import type { Repose } from '../ants/repose';
import { timesOf } from '../ants/species';
import needs from '../data/needs.json';
import { BAR_OF, putIn, takeOut, type CropKind } from './crop';
import { stageOf } from './growth';
import { learn, MOST_FIRSTS, type Life } from './life';
import { mostOf, numberOf, quicker, STARVING, trained } from './stats';

const MINUTE = 60;

/** Below this share of either, 0..1, she neither mends nor grows. */
export const ENOUGH = needs.enough;
/** Seconds she lies still before she wakes at home. */
export const SLEEP_SECONDS = needs.death.sleepSeconds;

export const isDead = (life: Pick<Life, 'health'>): boolean => life.health <= 0;
export const isWellFed = (life: Pick<Life, 'food' | 'water'>): boolean => life.food > ENOUGH && life.water > ENOUGH;

/** So many seconds a full stomach lasts her: what her points have added to it lasts her that much longer. */
export const lastsFull = (life: Pick<Life, 'caste' | 'speciesId' | 'growth' | 'points'>, bar: 'food' | 'water'): number =>
  (numberOf(life.caste, 'lasts', life.growth) * MINUTE * trained(life, bar)) / timesOf(life.speciesId, bar === 'food' ? 'foodUse' : 'waterUse');

/** So many seconds of her life go by, on her feet, lying down or asleep. `growing`: how many times as fast she grows, for trying it out. */
export function live(life: Life, seconds: number, growing = 1, repose: Repose = 'up'): void {
  if (isDead(life) || !(seconds > 0)) return;
  life.lived += seconds;
  const { caste, growth } = life;
  for (const bar of ['food', 'water'] as const) life[bar] = Math.max(0, life[bar] - seconds / lastsFull(life, bar));
  if (life.food === 0 || life.water === 0) life.health = Math.max(0, life.health - seconds * STARVING);
  else if (isWellFed(life)) {
    life.health = Math.min(1, life.health + (seconds * numberOf(caste, 'heals', growth) * quicker(repose, 'heals')) / mostOf(life, 'health'));
    life.growth = Math.min(1, life.growth + (growing * seconds) / (needs.growMinutes * MINUTE));
  }
}

/** She takes in so many points, and no more than she has room for herself. Returns how many. */
function fill(life: Life, bar: 'food' | 'water', amount: number): number {
  const most = mostOf(life, bar), goes = Math.min((1 - life[bar]) * most, Math.max(0, amount));
  life[bar] = Math.min(1, life[bar] + goes / most);
  return goes;
}

/**
 * She takes something in, points of it: her own stomach first, and what is over goes into her crop, if it is something that
 * keeps there. Returns how much of `amount` she took.
 */
export function takeIn(life: Life, bar: 'food' | 'water', amount: number, keeps: CropKind | null): number {
  const own = fill(life, bar, amount);
  return own + (keeps === null ? 0 : putIn(life, keeps, amount - own));
}

/** And out of her crop into her own stomach, when she asks for it. Returns how much. */
export function fromCrop(life: Life, kind: CropKind, amount: number): number {
  const bar = BAR_OF[kind];
  return fill(life, bar, takeOut(life, kind, Math.min(amount, (1 - life[bar]) * mostOf(life, bar))));
}

/** What dying costs: a tenth of what she has gathered toward her next level, and what she had in her crop. Never a level, and never any of her growth. */
export function die(life: Life): void {
  life.health = 0;
  life.xp *= 1 - needs.death.costs;
  life.crop.length = 0;
  life.lived = 0;
}

/** She wakes at home. */
export function wake(life: Life): void {
  const { health, food, water } = needs.death;
  Object.assign(life, { health, food, water });
}

// ---- Learning --------------------------------------------------------------------

/** The first time she does something it teaches her something. Returns how many levels that came to, or null when it was not the first time. */
export function firstTime(life: Life, what: string, xp: number): number | null {
  if (life.firsts.includes(what) || life.firsts.length >= MOST_FIRSTS) return null;
  life.firsts.push(what);
  return learn(life, xp);
}

/** What coming to the stage she is in teaches her. */
export const xpOfStage = (growth: number): number => (needs.xp.stages as Record<string, number>)[stageOf(growth).id] ?? 0;
export const XP_NEW = Object.freeze({ eat: needs.xp.newFood, drink: needs.xp.newDrink });
