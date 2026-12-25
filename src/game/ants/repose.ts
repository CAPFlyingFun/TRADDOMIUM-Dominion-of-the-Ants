/**
 * LYING DOWN AND SLEEPING. On her feet she gets her breath back slowly. Down on the ground it comes three times as fast, and
 * asleep five times, and she mends a little quicker too (`data/stats.json`, the numbers of Path of Titans). What it costs
 * is that she isn't going anywhere: she has to wake up first.
 *
 * One button takes her from the one to the next. Anything she needs her feet for gets her up again.
 *
 * Pure. The host and the tests run it too.
 */
import type { AntBody, AntIntent } from './body';
import type { Notes } from './notes';

export type Repose = 'up' | 'rest' | 'sleep';
/** In the order the button goes through them, and as they are sent (`net/pose.ts`). */
export const REPOSES: readonly Repose[] = Object.freeze(['up', 'rest', 'sleep']);

/** Seconds until she is on her feet: out of a rest at once, out of her sleep not quite. */
const GETS_UP = { up: 0, rest: 0, sleep: 0.7 } as const;

/** Up, for something she has to do. */
export function rouse(body: AntBody, notes: Notes): void {
  notes.rising = Math.max(notes.rising, GETS_UP[body.repose]);
  body.repose = 'up';
}

/** Once a step, before she moves. True: she is down, or not quite up yet, and goes nowhere. */
export function lies(body: AntBody, notes: Notes, intent: AntIntent, pushed: boolean, dt: number): boolean {
  if (body.mode !== 'surface') {
    body.repose = 'up';
    notes.rising = 0;
    return false;
  }
  notes.rising = Math.max(0, notes.rising - dt);
  if (pushed || intent.fly || intent.jump === true) rouse(body, notes);
  else if (intent.rest === true && notes.rising === 0) {
    if (body.repose === 'sleep') rouse(body, notes);
    else body.repose = body.repose === 'up' ? 'rest' : 'sleep';
  }
  return body.repose !== 'up' || notes.rising > 0;
}
