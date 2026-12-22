/**
 * HOW FAST SHE GOES ON FOOT: five paces, slowest first, and everything between.
 *
 * A pace is a number: 0 standing, 1 Creep, 2 Forage, 3 Scout, 4 March, 5 Rush,
 * and 3.5 is half way from a Scout's speed to a March's. The stick works that
 * number out (`controls/pacing.ts`); here it becomes centimetres a second.
 *
 * The four slower speeds are written down once, for the worker (`settings.ts`).
 * Every other ant goes as much slower than the worker at each of them as she
 * does flat out. Rush is her top speed.
 *
 * WHAT IT COSTS. Up to March she gets her breath back while she goes. Faster
 * than that costs, by how much faster it is, and out of breath she can go no
 * faster than March. The movement code works that out from the speed she is
 * asked for (`motion.ts`), so no button and no lock gets round it.
 *
 * All of this is for her feet. The air has a speed of its own.
 *
 * Pure.
 */
import type { SettingId, WorldSettings } from '../settings';
import { sprintSpeedOf, type AntKindId } from './kinds';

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
/** The fastest she can go for as long as she likes, and all she has when she is out of breath. */
export const MARCH = levelOf('march');
export const RUSH = levelOf('rush');

/** One pace's own speed, cm/s. Never above her top speed, whatever the sliders say. */
function own(kind: AntKindId, level: number, settings: WorldSettings): number {
  const top = sprintSpeedOf(kind, settings);
  return Math.min(top, (settings[PACES[level - 1].speed] * top) / settings.sprintSpeed);
}

/** cm/s at this pace, or between two. */
export function speedAt(kind: AntKindId, level: number, settings: WorldSettings): number {
  if (!(level > 0)) return 0;
  if (level <= 1) return own(kind, 1, settings) * level;
  const low = Math.min(PACES.length, Math.floor(level)), high = Math.min(PACES.length, low + 1);
  const from = own(kind, low, settings);
  return from + (own(kind, high, settings) - from) * (level - Math.floor(level));
}

/** The pace that goes with a speed: the other way round. */
export function levelAt(kind: AntKindId, speed: number, settings: WorldSettings): number {
  let below = 0;
  for (let level = 1; level <= PACES.length; level++) {
    const now = own(kind, level, settings);
    if (speed < now) return level - 1 + (speed - below) / (now - below);
    below = now;
  }
  return PACES.length;
}

/** What she may do of what is asked, cm/s: out of breath, no more than March. */
export function allowedSpeed(kind: AntKindId, level: number, spent: boolean, settings: WorldSettings): number {
  const asked = speedAt(kind, level, settings);
  return spent ? Math.min(asked, own(kind, MARCH, settings)) : asked;
}

/** How hard going this fast is: 0 up to March, 1 flat out. */
export function strainOf(kind: AntKindId, speed: number, settings: WorldSettings): number {
  const easy = own(kind, MARCH, settings), top = sprintSpeedOf(kind, settings);
  return speed <= easy + 1e-6 || top <= easy ? 0 : Math.min(1, (speed - easy) / (top - easy));
}
