/**
 * HOW AN ANT MOVES. One function, stepped once a frame on the phone.
 *
 *   walk.ts     on foot and afloat, over anything
 *   air.ts      flying, hopping and falling
 *   steer.ts    which way the thumb points
 *   paces.ts    how fast a push of the thumb is
 *   stamina.ts  what it costs her
 *   repose.ts   lying down and sleeping
 *   flight.ts   how each of those who fly does
 *   feel.ts     every other number
 *
 * Pure. The host and the tests run it too.
 */
import type { SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import { copy, v3 } from '../vec';
import { drop, hop, moveInAir, takeOff } from './air';
import type { AntBody, AntIntent } from './body';
import { HOP_COST, SWIM_SHARE } from './feel';
import { ANT_KINDS, canFly, flightOf } from './kinds';
import { notesOf, sign } from './notes';
import { allowedSpeed, shareOfTop } from './paces';
import { lies } from './repose';
import { spend, tire } from './stamina';
import { steer } from './steer';
import { walk } from './walk';

/** Up on her wings, not falling or hopping. */
export const isFlying = (body: AntBody): boolean => body.mode === 'air' && notesOf(body).flying;

const along = v3();

export function stepAnt(body: AntBody, wish: AntIntent, ground: SurfaceWorld, settings: WorldSettings, dt: number): void {
  if (!(dt > 0)) return;
  const notes = notesOf(body);
  const asked = Math.min(1, Math.hypot(wish.moveX, wish.moveY));
  // Down on the ground, or not quite up yet, nothing she is asked for comes of it.
  const down = lies(body, notes, wish, asked > 0.02, dt), intent = down ? { ...wish, moveX: 0, moveY: 0, fly: false, jump: false } : wish;

  if (intent.fly && canFly(body)) {
    if (body.mode === 'air' && notes.flying) {
      if (flightOf(body).settles) notes.settles = !notes.settles;
      else drop(body, notes);
    }
    else if (!body.spent) takeOff(body, notes);
  }

  if (body.mode !== 'air') {
    // What a full push comes to just now.
    const most = allowedSpeed(body, intent.pace, body.spent, settings);
    notes.hopRest = Math.max(0, notes.hopRest - dt);
    if (intent.jump === true && body.as === undefined && ANT_KINDS[body.kind].hop !== null && !body.spent && notes.hopRest === 0) {
      copy(along, notes.heading);
      const way = steer(notes.steering, intent, notes.normal, dt, along);
      hop(body, notes, along, way * most, shareOfTop(body, way * most, settings, intent.slowed), settings);
      if (way > 0) copy(notes.heading, along);
      spend(body, HOP_COST);
    } else if (walk(body, notes, intent, ground, settings, most, dt)) {
      // By how far her own legs took her: not by what was asked, and nothing for being pushed or taken along.
      tire(body, shareOfTop(body, body.speed, settings, (intent.slowed ?? 1) * (body.mode === 'water' ? SWIM_SHARE : 1)), settings, dt);
      sign(body, notes);
      return;
    } else drop(body, notes);
  }

  moveInAir(body, notes, intent, ground, settings, body.spent, dt);
  // In the air her legs may be still, but it was a run that threw her there. Or hopping along would be the cheapest way to go. Her breath doesn't come back up there, though.
  if (notes.hop.on) tire(body, Math.max(notes.hop.strain, settings.staminaNeutral / 100), settings, dt);
  if (body.mode === 'air' && notes.flying) tire(body, body.spent ? 'none' : intent.lift > 0.1 ? 'climb' : 'fly', settings, dt);
  sign(body, notes);
}
