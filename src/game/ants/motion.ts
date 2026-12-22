/**
 * HOW AN ANT MOVES. One function, stepped once a frame on the phone.
 *
 * FOUNDATION VERSION: walks on open ground and nothing else. The Ants agent
 * owns this file and adds climbing, flight, stamina and swimming behind the
 * same signature.
 *
 * Pure. The host and the tests run it too.
 */
import { world } from '../../engine/world/coords';
import type { SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import { normalize, set, tangent, v3 } from '../vec';
import type { AntBody, AntIntent } from './body';
import { sprintSpeedOf } from './kinds';

const want = v3();
const flat = v3();
const side = v3();

export function stepAnt(body: AntBody, intent: AntIntent, ground: SurfaceWorld, settings: WorldSettings, dt: number): void {
  set(body.up, 0, 1, 0);
  normalize(tangent(flat, intent.look, body.up), body.forward);
  normalize(tangent(side, intent.right, body.up), { x: -flat.z, y: 0, z: flat.x });
  set(want, flat.x * intent.moveY + side.x * intent.moveX, 0, flat.z * intent.moveY + side.z * intent.moveX);
  const push = Math.min(1, Math.hypot(want.x, want.z));
  body.speed = push * sprintSpeedOf(body.kind, settings) * (intent.sprint ? 1 : intent.pace);
  if (push > 0.01) {
    normalize(want);
    set(body.forward, want.x, 0, want.z);
    body.at = world(body.at.wx + want.x * body.speed * dt, body.at.wz + want.z * body.speed * dt);
    body.travelled += body.speed * dt;
  }
  body.height = ground.groundAt(body.at);
}
