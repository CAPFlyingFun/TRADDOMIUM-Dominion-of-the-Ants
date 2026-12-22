/**
 * HOW AN ANT MOVES. One function, stepped once a frame on the phone.
 *
 *   walk.ts     on foot and afloat, over anything
 *   air.ts      flying, hopping and falling
 *   steer.ts    which way the thumb points
 *   stamina.ts  what it costs her
 *   feel.ts     every number
 *
 * Pure. The host and the tests run it too.
 */
import type { SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import { copy, v3 } from '../vec';
import { drop, hop, moveInAir, takeOff } from './air';
import type { AntBody, AntIntent } from './body';
import { HOP_COST } from './feel';
import { ANT_KINDS, sprintSpeedOf } from './kinds';
import { notesOf, sign } from './notes';
import { spend, tire, type Effort } from './stamina';
import { steer } from './steer';
import { walk } from './walk';

/** The same world with every speed turned down, kept so a frame makes no new one. */
let geared: { from: WorldSettings; gear: number; settings: WorldSettings } | null = null;
function inGear(settings: WorldSettings, gear: number): WorldSettings {
  if (gear === 1) return settings;
  if (geared === null || geared.from !== settings || geared.gear !== gear) {
    geared = { from: settings, gear, settings: {
      ...settings, sprintSpeed: settings.sprintSpeed * gear, soldierSpeed: settings.soldierSpeed * gear, flyerSpeed: settings.flyerSpeed * gear, flightSpeed: settings.flightSpeed * gear,
    } };
  }
  return geared.settings;
}

/** Up on her wings, not falling or hopping. */
export const isFlying = (body: AntBody): boolean => body.mode === 'air' && notesOf(body).flying;

const along = v3();

export function stepAnt(body: AntBody, intent: AntIntent, ground: SurfaceWorld, world: WorldSettings, dt: number): void {
  if (!(dt > 0)) return;
  const notes = notesOf(body);
  const pushed = Math.hypot(intent.moveX, intent.moveY) > 0.02;
  const gear = Math.min(1, Math.max(0.05, intent.gear ?? 1));
  const settings = inGear(world, gear);
  // Going half as fast costs half as much, so a full bar takes her just as far.
  const tired = (effort: Effort): void => tire(body, effort, effort === 'sprint' || effort === 'fly' || effort === 'climb' ? dt * gear : dt);

  if (intent.fly && ANT_KINDS[body.kind].flies) {
    if (body.mode === 'air' && notes.flying) drop(body, notes);
    else if (!body.spent) takeOff(body, notes);
  }

  if (body.mode !== 'air') {
    const sprint = intent.sprint && pushed && !body.spent;
    notes.hopRest = Math.max(0, notes.hopRest - dt);
    if (intent.jump === true && ANT_KINDS[body.kind].hop !== null && !body.spent && notes.hopRest === 0) {
      copy(along, notes.heading);
      const push = steer(notes.steering, intent, notes.normal, dt, along);
      const top = sprintSpeedOf(body.kind, settings);
      hop(body, notes, along, push > 0 ? push * top * (sprint ? 1 : intent.pace) : 0, sprint, settings);
      if (push > 0) copy(notes.heading, along);
      spend(body, HOP_COST);
    } else if (walk(body, notes, intent, ground, settings, sprint, dt)) {
      tired(sprint ? 'sprint' : pushed ? 'walk' : 'rest');
      sign(body, notes);
      return;
    } else drop(body, notes);
  }

  moveInAir(body, notes, intent, ground, settings, body.spent, dt);
  // In the air her legs may be still, but it was a sprint that threw her there. Or hopping along would be the cheapest way to run.
  if (notes.hop.on && notes.hop.sprint) tired('sprint');
  if (body.mode === 'air' && notes.flying) tired(body.spent ? 'none' : intent.lift > 0.1 ? 'climb' : 'fly');
  sign(body, notes);
}
