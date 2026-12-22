/**
 * HOW AN ANT MOVES. One function, stepped once a frame on the phone.
 *
 *   walk.ts     on foot and afloat, over anything
 *   air.ts      flying and falling
 *   steer.ts    which way the thumb points
 *   stamina.ts  what it costs her
 *   feel.ts     every number
 *
 * Pure. The host and the tests run it too.
 */
import type { SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import { drop, moveInAir, takeOff } from './air';
import type { AntBody, AntIntent } from './body';
import { ANT_KINDS } from './kinds';
import { notesOf, sign } from './notes';
import { tire } from './stamina';
import { walk } from './walk';

export function stepAnt(body: AntBody, intent: AntIntent, ground: SurfaceWorld, settings: WorldSettings, dt: number): void {
  if (!(dt > 0)) return;
  const notes = notesOf(body);
  const pushed = Math.hypot(intent.moveX, intent.moveY) > 0.02;

  if (intent.fly && ANT_KINDS[body.kind].flies) {
    if (body.mode === 'air' && notes.flying) drop(body, notes);
    else if (!body.spent) takeOff(body, notes);
  }

  if (body.mode !== 'air') {
    const sprint = intent.sprint && pushed && !body.spent;
    if (walk(body, notes, intent, ground, settings, sprint, dt)) {
      tire(body, sprint ? 'sprint' : pushed ? 'walk' : 'rest', dt);
      sign(body, notes);
      return;
    }
    drop(body, notes);
  }

  moveInAir(body, notes, intent, ground, settings, body.spent, dt);
  if (body.mode === 'air' && notes.flying) tire(body, body.spent ? 'none' : intent.lift > 0.1 ? 'climb' : 'fly', dt);
  sign(body, notes);
}
