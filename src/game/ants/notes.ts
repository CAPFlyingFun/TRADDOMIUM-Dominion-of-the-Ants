/**
 * WHAT THE MOVEMENT CODE REMEMBERS about a body between steps, beyond what the
 * body itself says. It is kept beside the body, not in it: nobody else needs
 * it, it isn't sent or saved, and losing it costs nothing but a frame of
 * smoothing. When something else moves the body (the host's correction, a
 * waystone) the notes no longer match and are made afresh from the body.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import type { SurfaceHit, SurfaceWorld } from '../ground/surface';
import { newHit } from '../ground/surface';
import { copy, set, v3, type Vec3 } from '../vec';
import type { AntBody, MoveMode } from './body';
import { SINK_REACH, WADE } from './feel';
import { newHop, type Hop } from './hop';
import { canFly } from './kinds';
import { newSteering, type Steering } from './steer';
import { square } from './turn';

export interface Notes {
  /** The outward normal of the surface under her feet; in the air, from her feet to her middle. */
  readonly normal: Vec3;
  /** The way she is going, unit and along the surface. Her drawn `forward` trails it a little round edges. */
  readonly heading: Vec3;
  readonly steering: Steering;
  /** Eased speed on foot, cm/s. */
  pace: number;
  /** Distance already covered that belongs to the next step (a corner took it in one stride), cm. */
  owed: number;
  /** The bend she is on: the way it falls off, and how sharply, rad per cm. */
  readonly bend: Vec3;
  bendRate: number;
  /** How far round it she has gone, rad. */
  wound: number;
  bendHeld: boolean;
  /** How much farther she keeps to short steps, having met something, cm. */
  rough: number;
  /** 1, or less while she squeezes through a gap. */
  slim: number;
  /** Wings working. False in the air is a fall. */
  flying: boolean;
  /** Told to land, it is on its way down on its wings (`Flight.settles`). */
  settles: boolean;
  /** Seconds left of pushing away after take-off, and what she pushes away from. */
  leaving: number;
  readonly leftFrom: Vec3;
  /** The hop she is in the middle of, and seconds of rest before the next one may start. */
  readonly hop: Hop;
  /** A fall in progress: seconds so far, the velocity at the last step of the sum and at the next, m/s, and how far between the two she is, s. */
  readonly fall: { on: boolean; t: number; readonly from: Vec3; readonly to: Vec3; into: number };
  hopRest: number;
  /** Seconds until she is on her feet, having slept. */
  rising: number;
  /** Eased lean into a turn in the air, rad. */
  bank: number;
  wx: number;
  wz: number;
  height: number;
  mode: MoveMode;
}

const kept = new WeakMap<AntBody, Notes>();

function begin(body: AntBody, n: Notes): Notes {
  copy(n.normal, body.up);
  square(copy(n.heading, body.forward), n.normal, body.forward);
  n.steering.held = false;
  n.pace = body.mode === 'air' ? 0 : body.speed;
  n.owed = 0;
  n.bendRate = n.wound = 0;
  n.bendHeld = false;
  n.rough = 0;
  n.slim = 1;
  n.flying = body.mode === 'air' && canFly(body);
  n.leaving = 0;
  n.hop.on = n.fall.on = n.settles = false;
  n.hopRest = 0;
  n.rising = 0;
  n.bank = 0;
  return n;
}

export function notesOf(body: AntBody): Notes {
  let n = kept.get(body);
  if (n === undefined) {
    n = begin(body, {
      normal: v3(), heading: v3(), steering: newSteering(), pace: 0, owed: 0, bend: v3(), bendRate: 0, wound: 0, bendHeld: false, rough: 0, slim: 1,
      flying: false, settles: false, leaving: 0, hop: newHop(), fall: { on: false, t: 0, from: v3(), to: v3(), into: 0 }, hopRest: 0, rising: 0, leftFrom: v3(0, 1, 0), bank: 0, wx: 0, wz: 0, height: 0, mode: body.mode,
    });
    kept.set(body, n);
  } else if (n.wx !== body.at.wx || n.wz !== body.at.wz || n.height !== body.height || n.mode !== body.mode) begin(body, n);
  return n;
}

export function sign(body: AntBody, n: Notes): void {
  n.wx = body.at.wx;
  n.wz = body.at.wz;
  n.height = body.height;
  n.mode = body.mode;
}

/** She is in the air, and somebody else put her there: thrown, or hanging in its jaws. Her wings are still, whatever kind she is, until she opens them herself. */
export function tossed(body: AntBody): void {
  body.mode = 'air';
  const notes = notesOf(body);
  notes.flying = false;
  // Without this they would be made afresh with her next step, and somebody with wings is taken to be using them.
  sign(body, notes);
}

/**
 * The surface question with the water in it: a pond is one more floor. Each
 * question asks for several ground heights and every solid near, so the movement
 * code is written to ask few.
 */
export class Probe {
  readonly hit: SurfaceHit = newHit();
  /** The nearest thing was the water. */
  wet = false;
  /** Where feet rest on the water here, cm above sea level; −Infinity where it's dry. */
  private level = -Infinity;
  private ground!: SurfaceWorld;

  /** Once per step. The water is taken as flat over the distance of one step. */
  begin(ground: SurfaceWorld, body: AntBody, length: number, mostRise: number, mostSink = Infinity): void {
    this.ground = ground;
    const water = ground.waterAt(body.at);
    this.level = water === null ? -Infinity : Math.min(water - WADE * length, body.height + mostRise);
    // Floating, she goes down with a wave that draws back and is set on the sand. She doesn't drop.
    const sunk = body.height - mostSink;
    if (body.mode === 'water' && this.level < sunk && ground.groundAt(body.at) > body.height - SINK_REACH) this.level = sunk;
  }

  /** Signed distance at a point; the way out is in `hit.normal`. */
  at(p: Vec3): number {
    // A new point each time: whoever answers may keep it.
    this.ground.nearest(world(p.x, p.z), p.y, this.hit);
    const above = p.y - this.level;
    this.wet = above < this.hit.distance;
    if (this.wet) {
      this.hit.distance = above;
      set(this.hit.normal, 0, 1, 0);
    }
    return this.hit.distance;
  }
}
