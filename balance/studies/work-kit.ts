/**
 * WHO BRINGS MORE HOME: a Worker or a Soldier, and what would make the Worker the better one at it. `work.ts` plays it out.
 *
 * Joshua and ChatGPT, 2026-12-28: the Soldier keeps the 60 mg she can lift for single heavy things "but should be less efficient at everyday colony chores", and we try
 * Workers who are better at gathering, harvesting, carrying and handing in.
 *
 * ONE SHIFT: from the store to a dead worm, a piece cut off, home with it, laid down, and again. Speed, breath and what she can lift come out of the game's OWN functions,
 * what a load costs and how big a piece is out of its settings, so this can't drift from it (`tests/balance/work.test.ts` holds the two together). What is guessed is only how
 * long her jaws take at each end (`HANDS`).
 *
 * WHAT COULD BE BETTER ABOUT HER (`Craft`), each a multiplier, 1 as it was up to v3.0.77. What was chosen is in `data/ants.json` (`hauls`, `harvests`):
 *   cuts    how big her pieces are                       bears   how heavy a load is to her legs, for how much it slows her. What she can lift stays
 *   hands   how long cutting and laying down take        stores  how much food there is in what she cuts off
 *
 * Pure.
 */
import { world } from '../../src/engine/world/coords';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { ANT_KINDS, type AntKindId } from '../../src/game/ants/kinds';
import { allowedSpeed, levelOf, shareOfTop, type PaceId } from '../../src/game/ants/paces';
import { tire } from '../../src/game/ants/stamina';
import { mostFor } from '../../src/game/carry/weight';
import { startOf, type StageId } from '../../src/game/life/growth';
import { CARRY, DEFAULT_SETTINGS, HARVEST } from '../../src/game/settings';

export interface Craft {
  readonly cuts: number;
  readonly bears: number;
  readonly hands: number;
  readonly stores: number;
}
export const PLAIN: Craft = Object.freeze({ cuts: 1, bears: 1, hands: 1, stores: 1 });
/** As the game has her now. */
export const inGameNow = (kind: AntKindId): Craft => ({ ...PLAIN, bears: ANT_KINDS[kind].hauls, stores: ANT_KINDS[kind].harvests });
/** The share of her speed that a load leaves her. */
const slowedBy = (mg: number, most: number, craft: Craft): number => 1 - (1 - CARRY.slowest) * Math.min(1, mg / most) * craft.bears;

/** GUESS: seconds at each end, to find the spot, close her jaws and turn round, by somebody who knows how. */
export const HANDS = 2.5;
const STEP = 0.1;

export interface Shift {
  /** Points of food brought home in a minute, over all the trips that were finished. */
  readonly aMinute: number;
  /** One way there and one way back, s. */
  readonly out: number;
  readonly back: number;
  /** cm/s with a piece in her jaws. */
  readonly loaded: number;
  /** Whole bars of breath that a hundred points of food cost her, and the least she had, 0..1. */
  readonly breath: number;
  readonly least: number;
}

/** So many minutes of it. `far`: from the store to the worm, cm. */
export function shift(kind: AntKindId, stage: StageId, far: number, minutes: number, craft: Craft = PLAIN, pace: PaceId = 'march'): Shift {
  const settings = DEFAULT_SETTINGS, body: AntBody = { ...newBody(kind, world(0, 0), 0), growth: startOf(stage) }, most = mostFor(body, settings), level = levelOf(pace);
  // She can't lift more than she can lift, however well she cuts.
  const mg = Math.min(most, most * HARVEST.share * craft.cuts), worth = mg * HARVEST.perMg * craft.stores, slowed = slowedBy(mg, most, craft);
  let trips = 0, least = 1, loaded = 0, out = 0, back = 0, used = 0, done = { at: 0, trips: 0, out: 0, back: 0, used: 0 };
  let leg: 'out' | 'cuts' | 'back' | 'lays' = 'out', left = far;
  for (let t = STEP; t <= minutes * 60; t += STEP) {
    if (leg === 'cuts' || leg === 'lays') {
      tire(body, 0, settings, STEP);
      if ((left -= STEP) > 0) continue;
      if (leg === 'lays') done = { at: t, trips: trips += 1, out, back, used };
      leg = leg === 'cuts' ? 'back' : 'out';
      left = far;
      continue;
    }
    const by = leg === 'back' ? slowed : 1, speed = allowedSpeed(body, level, body.spent, settings) * by, had = body.stamina;
    tire(body, shareOfTop(body, speed, settings, by), settings, STEP);
    used += Math.max(0, had - body.stamina);
    least = Math.min(least, body.stamina);
    if (leg === 'back') { loaded = Math.max(loaded, speed); back += STEP; } else out += STEP;
    if ((left -= speed * STEP) > 0) continue;
    leg = leg === 'out' ? 'cuts' : 'lays';
    left = HANDS * craft.hands;
  }
  if (done.trips === 0) throw new Error(`nobody gets there and back in ${minutes} minutes`);
  return { aMinute: (done.trips * worth) / (done.at / 60), out: done.out / done.trips, back: done.back / done.trips, loaded, breath: (done.used / (done.trips * worth)) * 100, least };
}

/** What each of the two is made better or worse at. */
export type Crafts = Readonly<Record<'worker' | 'soldier', Craft>>;
const w = (craft: Partial<Craft>, soldier: Partial<Craft> = {}): Crafts => ({ worker: { ...PLAIN, ...craft }, soldier: { ...PLAIN, ...soldier } });
/** A Soldier who cuts no bigger pieces than a Worker does. */
const SMALL = { cuts: 40 / 60 };
export const TRIED: Readonly<Record<string, Crafts>> = Object.freeze({
  'as it was': w({}),
  'Worker: hands twice as quick': w({ hands: 0.5 }),
  'Worker: pieces a quarter bigger': w({ cuts: 1.25 }),
  'Worker: a load weighs half on her legs': w({ bears: 0.5 }),
  'Worker: a quarter more food in what she cuts': w({ stores: 1.25 }),
  'Soldier: pieces no bigger than a Worker’s': w({}, SMALL),
  'A. Worker: half the load, a quarter more food': w({ bears: 0.5, stores: 1.25 }),
  'B. A, and the Soldier’s pieces like a Worker’s': w({ bears: 0.5, stores: 1.25 }, SMALL),
  'C. Worker: 0.4 of the load, half as much again': w({ bears: 0.4, stores: 1.5 }),
});

/** Minutes until a dead animal with so much food in it is all in the store, everybody going back and forth by herself. What a better cut brings more doesn't make it last longer. */
export function clears(team: readonly ('worker' | 'soldier')[], crafts: Crafts, food: number, far: number): number {
  return food / team.reduce((sum, kind) => sum + shift(kind, 'adult', far, 240, crafts[kind]).aMinute / crafts[kind].stores, 0);
}

/** cm/s at March with so much in her jaws, or null: she can't lift it. */
export function hauls(kind: AntKindId, mg: number, craft: Craft = PLAIN): number | null {
  const body = { ...newBody(kind, world(0, 0), 0), growth: 1 }, most = mostFor(body, DEFAULT_SETTINGS);
  return mg > most ? null : allowedSpeed(body, levelOf('march'), false, DEFAULT_SETTINGS) * slowedBy(mg, most, craft);
}
