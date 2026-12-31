/**
 * HOW FAST SHE GOES ON FOOT: five paces, slowest first, and everything between.
 *
 * A pace is a number: 0 standing, 1 Creep, 2 Forage, 3 Scout, 4 March, 5 Rush,
 * and 3.5 is half way from a Scout's speed to a March's. The stick works that
 * number out (`controls/pacing.ts`); here it becomes centimetres a second.
 *
 * The four slower speeds are written down once, for the worker (`settings.ts`).
 * Every other ant goes as much slower than the worker at each of them as she
 * does flat out, and a young one as much slower again. Rush is her top speed.
 *
 * WHAT IT COSTS goes by the share of her top speed she really goes at, not by the
 * pace that was picked (`stamina.ts`). Out of breath she can go no faster than
 * the easy pace (`easyPace`), at which it still comes back: Scout, as the numbers
 * are. The movement code sees to both (`motion.ts`), so no button and no lock
 * gets round it.
 *
 * All of this is for her feet. The air has a speed of its own.
 *
 * Pure.
 */
import type { SettingId, WorldSettings } from '../settings';
import { EASY } from './feel';
import { sprintSpeedOf, type Ant } from './kinds';

export type PaceId = 'creep' | 'forage' | 'scout' | 'march' | 'rush';

export interface Pace {
  readonly id: PaceId;
  readonly name: string;
  /** The setting that is the worker's speed at it. */
  readonly speed: SettingId;
}

export const PACES: readonly Pace[] = Object.freeze([
  { id: 'creep', name: 'Creep', speed: 'creepSpeed' },
  { id: 'forage', name: 'Forage', speed: 'forageSpeed' },
  { id: 'scout', name: 'Scout', speed: 'scoutSpeed' },
  { id: 'march', name: 'March', speed: 'marchSpeed' },
  { id: 'rush', name: 'Rush', speed: 'sprintSpeed' },
]);

export function isPaceId(value: unknown): value is PaceId {
  return PACES.some((p) => p.id === value);
}

/** The number of a pace: Creep is 1. */
export const levelOf = (pace: PaceId): number => PACES.findIndex((p) => p.id === pace) + 1;
/** What she goes at if nobody says otherwise. */
export const MARCH = levelOf('march');
export const RUSH = levelOf('rush');

/** One pace's own speed, cm/s. Never above her top speed, whatever the sliders say. */
function own(ant: Ant, level: number, settings: WorldSettings): number {
  const top = sprintSpeedOf(ant, settings);
  return Math.min(top, (settings[PACES[level - 1].speed] * top) / settings.sprintSpeed);
}

/** cm/s at this pace, or between two. */
export function speedAt(ant: Ant, level: number, settings: WorldSettings): number {
  if (!(level > 0)) return 0;
  if (level <= 1) return own(ant, 1, settings) * level;
  const low = Math.min(PACES.length, Math.floor(level)), high = Math.min(PACES.length, low + 1);
  const from = own(ant, low, settings);
  return from + (own(ant, high, settings) - from) * (level - Math.floor(level));
}

/** The pace that goes with a speed: the other way round. */
export function levelAt(ant: Ant, speed: number, settings: WorldSettings): number {
  let below = 0;
  for (let level = 1; level <= PACES.length; level++) {
    const now = own(ant, level, settings);
    if (speed < now) return level - 1 + (speed - below) / (now - below);
    below = now;
  }
  return PACES.length;
}

/** The fastest of the five at which a good part of her breath still comes back. */
export function easyPace(ant: Ant, settings: WorldSettings): number {
  const most = (sprintSpeedOf(ant, settings) * EASY * settings.staminaNeutral) / 100;
  let level = 1;
  while (level < PACES.length && own(ant, level + 1, settings) <= most) level += 1;
  return level;
}

/** What she may do of what is asked, cm/s: out of breath, no more than the easy pace. */
export function allowedSpeed(ant: Ant, level: number, spent: boolean, settings: WorldSettings): number {
  return speedAt(ant, spent ? Math.min(level, easyPace(ant, settings)) : level, settings);
}

/** The share of her top speed that this is, 0 .. 1. `slowed`: the share of it that is left to her, swimming or with something heavy in her jaws. */
export const shareOfTop = (ant: Ant, speed: number, settings: WorldSettings, slowed = 1): number => {
  const top = sprintSpeedOf(ant, settings) * slowed;
  // Where she can't go at all, she stands: a black widow's foot thread trips a Soldier for a moment, and 0 of 0 was no number at all, from which her breath never came back.
  return top > 0 ? Math.min(1, Math.max(0, speed / top)) : 0;
};
