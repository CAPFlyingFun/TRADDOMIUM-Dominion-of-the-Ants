/**
 * IN THE AIR: flying, and falling.
 *
 * Flying keeps what worked in the first game. Hands off the lift she holds her
 * height; hands off the stick she slows to a hover instead of stopping dead;
 * speeding up drops her nose and turning leans her. Taking off is a push away
 * from whatever she stood on that builds up, not a kick.
 *
 * She moves as a small ball again, and never farther at once than the nearest
 * surface leaves free, so no speed takes her through anything. In open air that
 * is one or two questions to the surface a frame.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import type { SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import { copy, cross, dot, length as size, normalize, set, tangent, v3, type Vec3 } from '../vec';
import type { AntBody, AntIntent } from './body';
import {
  AIR_EASE, AIR_POSE_EASE, AIR_POSE_RATE, AIR_TURN, BANK, CLIMB_SHARE, COAST_EASE, DIVE_SHARE, FALL_SPEED, FLOAT_RISE, GLIDE_SHARE,
  GLIDE_SINK, GRAVITY, HOP_GAP, HOP_HEIGHT, HOP_SECONDS, LAND_SHARE, LEAVE_SECONDS, LEAVE_SHARE, LIFT_EASE, NOSE, PUSH_OFF, SINK_SHARE, SKID_BRAKE,
} from './feel';
import { bodyLength, sprintSpeedOf } from './kinds';
import { Probe, type Notes } from './notes';
import { steer } from './steer';
import { clamp, easeUp, rotateAbout, square } from './turn';
import { BALL } from './walk';

/** `nearest` is only sure of solids this close, cm (`CombinedSurface` asks for them within 3). */
const TRUST = 2.5;
const MOST_STEPS = 64;
/** Slower than this along the surface, cm/s, she is taken to have come straight in. */
const SETTLED = 2;
const Y: Vec3 = Object.freeze(v3(0, 1, 0));

const probe = new Probe();
const centre = v3();
const before = v3();
const wish = v3();
const pushing = v3();
const level = v3();
const nose = v3();
const back = v3();
const side = v3();

/** Wings on: off a surface, or catching herself in a fall. */
export function takeOff(body: AntBody, notes: Notes): void {
  if (body.mode !== 'air') {
    set(body.velocity, notes.heading.x * notes.pace, notes.heading.y * notes.pace, notes.heading.z * notes.pace);
    notes.leaving = LEAVE_SECONDS;
    copy(notes.leftFrom, notes.normal);
  }
  body.mode = 'air';
  notes.flying = true;
  notes.steering.held = false;
  notes.bank = 0;
}

/** Nothing underfoot any more, or the wings let go. */
export function drop(body: AntBody, notes: Notes): void {
  if (body.mode !== 'air') set(body.velocity, notes.heading.x * notes.pace, notes.heading.y * notes.pace, notes.heading.z * notes.pace);
  body.mode = 'air';
  notes.flying = false;
  notes.leaving = 0;
  notes.steering.held = false;
}

/**
 * A small hop from whatever she stands on: up and along off a floor; off a wall
 * or the underside of a leaf, away from it and then down. `along` is where the
 * stick points, unit, and `speed` how fast that way.
 */
export function hop(body: AntBody, notes: Notes, along: Vec3, speed: number, length: number): void {
  const n = notes.normal;
  // The speed that rises HOP_HEIGHT and is back in HOP_SECONDS.
  const up = (4 * HOP_HEIGHT * length) / HOP_SECONDS;
  const floor = clamp((n.y - 0.2) / 0.5, 0, 1);
  const off = up * (PUSH_OFF + (1 - PUSH_OFF) * floor);
  // Off a slope, more up than out.
  set(back, n.x * off, n.y * off, n.z * off);
  const lifted = floor * 0.5;
  set(body.velocity,
    along.x * speed + back.x * (1 - lifted),
    along.y * speed * (1 - floor) + back.y * (1 - lifted) + off * lifted,
    along.z * speed + back.z * (1 - lifted));
  body.mode = 'air';
  notes.flying = false;
  notes.leaving = 0;
  notes.steering.held = false;
  notes.hop = HOP_SECONDS;
}

function land(body: AntBody, notes: Notes, settings: WorldSettings): void {
  const n = notes.normal;
  copy(n, probe.hit.normal);
  const d = probe.hit.distance;
  set(centre, centre.x - n.x * d, centre.y - n.y * d, centre.z - n.z * d);
  tangent(notes.heading, body.velocity, n);
  const run = size(notes.heading);
  // Coming in square to a wall she ends head up.
  if (run < SETTLED) copy(notes.heading, Math.abs(dot(body.forward, n)) < 0.8 ? body.forward : body.up);
  square(notes.heading, n, body.up);
  notes.pace = Math.min(run, sprintSpeedOf(body.kind, settings));
  notes.owed = 0;
  notes.hopRest = HOP_GAP;
  notes.hop = 0;
  notes.bendRate = notes.wound = 0;
  notes.bendHeld = false;
  notes.slim = 1;
  notes.flying = false;
  notes.leaving = 0;
  notes.steering.held = false;
  body.mode = probe.wet ? 'water' : 'surface';
  body.speed = notes.pace;
  set(body.velocity, 0, 0, 0);
}

/** One frame off the ground. `empty`: the stamina bar ran dry, so she can only glide down. */
export function moveInAir(body: AntBody, notes: Notes, intent: AntIntent, ground: SurfaceWorld, settings: WorldSettings, empty: boolean, dt: number): void {
  const length = bodyLength(body.kind, settings);
  const radius = BALL * length;
  const v = body.velocity;
  const fly = settings.flightSpeed;
  const n = notes.normal;
  probe.begin(ground, body, length, FLOAT_RISE * dt);
  set(centre, body.at.wx + n.x * radius, body.height + n.y * radius, body.at.wz + n.z * radius);

  // Where the player wants to go.
  copy(level, notes.heading);
  notes.steering.held = false;
  const push = notes.flying ? steer(notes.steering, intent, Y, dt, level) : 0;
  const lift = notes.flying ? clamp(intent.lift, -1, 1) : 0;
  const pace = intent.sprint && !empty ? 1 : clamp(intent.pace, 0, 1);
  const cruise = fly * push * (empty ? Math.min(pace, GLIDE_SHARE) : pace);
  set(pushing, level.x * push, empty ? -1 : lift, level.z * push);

  if (notes.flying) {
    let rise = lift * fly * (lift > 0 ? CLIMB_SHARE : SINK_SHARE);
    if (empty) rise = Math.min(rise, -GLIDE_SINK * fly);
    set(wish, level.x * cruise, rise, level.z * cruise);
    if (notes.leaving > 0) {
      notes.leaving -= dt;
      const away = LEAVE_SHARE * fly;
      const from = notes.leftFrom;
      // Never back into what she is leaving.
      const into = Math.min(0, dot(wish, from));
      set(wish, wish.x + from.x * (away - into), wish.y + from.y * (away - into), wish.z + from.z * (away - into));
    }
    // Climbing shares the wings with going forward; only a dive goes past flying speed.
    const most = fly * (wish.y < 0 ? DIVE_SHARE : 1);
    const asked = size(wish);
    if (asked > most) set(wish, (wish.x * most) / asked, (wish.y * most) / asked, (wish.z * most) / asked);
    const flat = 1 - Math.exp(-dt / (push > 0 || notes.leaving > 0 ? AIR_EASE : COAST_EASE));
    const tall = 1 - Math.exp(-dt / LIFT_EASE);
    set(v, v.x + (wish.x - v.x) * flat, v.y + (wish.y - v.y) * tall, v.z + (wish.z - v.z) * flat);
    const now = size(v), limit = fly * DIVE_SHARE;
    if (now > limit) set(v, (v.x * limit) / now, (v.y * limit) / now, (v.z * limit) / now);
  } else {
    // Weight against air drag, in halves so a slow frame can't overshoot.
    for (let i = 0; i < 2; i++) {
      const h = dt / 2;
      const weight = notes.hop > 0 ? (8 * HOP_HEIGHT * length) / (HOP_SECONDS * HOP_SECONDS) : GRAVITY;
      notes.hop = Math.max(0, notes.hop - h);
      const drag = (GRAVITY * size(v)) / (FALL_SPEED * FALL_SPEED);
      // A hop is too short for the air to matter.
      const keep = notes.hop > 0 ? 1 : 1 / (1 + drag * h);
      set(v, v.x * keep, (v.y - weight * h) * keep, v.z * keep);
    }
  }

  let time = dt;
  let landed = false;
  for (let i = 0; i < MOST_STEPS; i++) {
    const d = probe.at(centre);
    const m = probe.hit.normal;
    if (d < radius * 1.02) {
      const into = dot(v, m);
      if (!notes.flying) {
        if (into <= 0 || d < radius * 0.5) landed = true;
      } else if (notes.leaving <= 0 && dot(pushing, m) < 0.25) {
        if (size(v) - Math.max(0, -into) <= fly * LAND_SHARE) landed = into < fly * 0.05;
        else if (push === 0 || dot(pushing, m) < -0.3) {
          const keep = Math.exp(-SKID_BRAKE * dt);
          set(v, v.x * keep, v.y * keep, v.z * keep);
        }
      }
      if (landed) {
        land(body, notes, settings);
        break;
      }
      if (into < 0) set(v, v.x - m.x * into, v.y - m.y * into, v.z - m.z * into);
      if (d < radius) set(centre, centre.x + m.x * (radius - d), centre.y + m.y * (radius - d), centre.z + m.z * (radius - d));
    }
    if (time <= 1e-9) break;
    const speed = size(v);
    if (speed < 1e-6) break;
    const free = Math.max(0.8 * radius, Math.min(d, TRUST) - radius);
    const t = Math.min(time, free / speed);
    copy(before, centre);
    set(centre, centre.x + v.x * t, centre.y + v.y * t, centre.z + v.z * t);
    time -= t;
    // Out of questions: stay at the last place known to be clear.
    if (i === MOST_STEPS - 1) copy(centre, before);
  }

  if (landed) {
    body.at = world(centre.x, centre.z);
    body.height = centre.y;
    return;
  }

  // Her feet swing in under her after leaving a wall or a ceiling.
  easeUp(n, side, Y, 1 - Math.exp(-dt / AIR_POSE_EASE), AIR_POSE_RATE * dt, body.forward);
  body.at = world(centre.x - n.x * radius, centre.z - n.z * radius);
  body.height = centre.y - n.y * radius;
  body.speed = size(v);

  // How she holds herself.
  square(notes.heading, Y, body.forward.y > 0 ? body.up : body.forward);
  let off = 0;
  if (push > 0) {
    cross(side, notes.heading, level);
    off = Math.atan2(side.y, dot(notes.heading, level));
    rotateAbout(notes.heading, Y, off * (1 - Math.exp(-AIR_TURN * dt)));
  }
  let tip = 0;
  if (notes.flying) {
    const along = v.x * notes.heading.x + v.z * notes.heading.z;
    tip = Math.atan2(v.y, Math.max(0.3 * fly, along)) * 0.7 - NOSE * clamp((cruise * Math.cos(off) - along) / fly, -0.6, 1);
    tip = clamp(tip, -0.9, 0.7);
  }
  notes.bank += (BANK * clamp(off / 0.6, -1, 1) - notes.bank) * (1 - Math.exp(-dt / AIR_POSE_EASE));
  cross(side, Y, notes.heading);
  set(nose, notes.heading.x * Math.cos(tip), Math.sin(tip), notes.heading.z * Math.cos(tip));
  cross(back, nose, side);
  // Left is up × forward; leaning into a left turn drops the left side.
  rotateAbout(back, nose, -notes.bank);
  normalize(back);
  if (dot(body.up, back) < -0.2) {
    // Off a ceiling she rolls over sideways and keeps her nose where it was.
    cross(side, body.up, back);
    rotateAbout(body.up, body.forward, (dot(side, body.forward) < 0 ? -1 : 1) * AIR_POSE_RATE * dt);
  } else easeUp(body.up, body.forward, back, 1 - Math.exp(-dt / AIR_POSE_EASE), AIR_POSE_RATE * dt, copy(side, body.forward));
  const k = 1 - Math.exp(-dt / AIR_POSE_EASE);
  square(body.forward, body.up, nose);
  square(nose, body.up, body.forward);
  cross(side, body.forward, nose);
  rotateAbout(body.forward, body.up, clamp(Math.atan2(dot(side, body.up), dot(body.forward, nose)) * k, -AIR_POSE_RATE * dt, AIR_POSE_RATE * dt));
  square(body.forward, body.up, nose);
}
