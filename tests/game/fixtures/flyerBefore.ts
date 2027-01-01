/**
 * HOW THE FLYER ANT FLEW UP TO v3.0.113, word for word: `ants/air.ts` and `stepAnt` as they were before a housefly could be flown by the same code (v3.0.114). Kept only to hold today's flight against it (`flight.test.ts`): she must fly exactly as
 * she did. If her flight is ever changed on purpose, this goes.
 */
import { world } from '../../../src/engine/world/coords';
import { slips, type SurfaceWorld } from '../../../src/game/ground/surface';
import { shareAt } from '../../../src/game/life/growth';
import { ownTimes, SECOND_WIND } from '../../../src/game/life/stats';
import { CARRY, type WorldSettings } from '../../../src/game/settings';
import { copy, cross, dot, length as size, normalize, set, tangent, v3, type Vec3 } from '../../../src/game/vec';
import type { AntBody, AntIntent } from '../../../src/game/ants/body';
import { FLOAT_RISE, HOP_COST, HOP_FLOOR, HOP_GAP, LET_GO, SWIM_SHARE } from '../../../src/game/ants/feel';
import { AIR_STEP, fallingOf, fallStep, spreadAt } from '../../../src/game/ants/aero';
import { beginHop, hopRise } from '../../../src/game/ants/hop';
import { ANT_KINDS, bodyLength, canFly, flightSpeedOf, hopHeightOf, sprintSpeedOf } from '../../../src/game/ants/kinds';
import { notesOf, Probe, sign, type Notes } from '../../../src/game/ants/notes';
import { allowedSpeed, shareOfTop } from '../../../src/game/ants/paces';
import { lies } from '../../../src/game/ants/repose';
import { spend, tire as tired, type Effort } from '../../../src/game/ants/stamina';
import { steer } from '../../../src/game/ants/steer';
import { clamp, easeUp, rotateAbout, square } from '../../../src/game/ants/turn';
import { BALL, walk } from '../../../src/game/ants/walk';

const AIR_EASE = 0.4, AIR_POSE_EASE = 0.12, AIR_POSE_RATE = 9, AIR_TURN = 5, BANK = Math.PI / 6, CLIMB_SHARE = 0.45, COAST_EASE = 0.7, DIVE_SHARE = 1.35, GLIDE_SHARE = 0.55, GLIDE_SINK = 0.25, LAND_SHARE = 0.6, LEAVE_SECONDS = 0.5, LEAVE_SHARE = 0.3, LIFT_EASE = 0.22, NOSE = 0.4, SINK_SHARE = 0.9, SKID_BRAKE = 8, YOKE_EASE = 0.09, FLY_SECONDS = 150, CLIMB_COST = 2.5;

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
function takeOff(body: AntBody, notes: Notes): void {
  if (body.mode !== 'air') {
    set(body.velocity, notes.heading.x * notes.pace, notes.heading.y * notes.pace, notes.heading.z * notes.pace);
    notes.leaving = LEAVE_SECONDS;
    copy(notes.leftFrom, notes.normal);
  }
  body.mode = 'air';
  notes.flying = true;
  notes.hop.on = false;
  notes.steering.held = false;
  notes.bank = 0;
}

/** Nothing underfoot any more, or the wings let go. */
function drop(body: AntBody, notes: Notes): void {
  if (body.mode !== 'air') set(body.velocity, notes.heading.x * notes.pace, notes.heading.y * notes.pace, notes.heading.z * notes.pace);
  body.mode = 'air';
  notes.flying = false;
  notes.leaving = 0;
  notes.steering.held = false;
}

/**
 * Hop pressed. Standing on something, she hops: straight up, and along the way
 * the stick points at the speed she was going. Hanging on a stem, a wall or the
 * underside of a leaf, she lets go instead, with a push away from it, and falls.
 * `along` is where the stick points, unit, and `speed` how fast that way.
 */
function hop(body: AntBody, notes: Notes, along: Vec3, speed: number, strain: number, settings: WorldSettings): void {
  const n = notes.normal;
  const length = bodyLength(body, settings);
  if (n.y > HOP_FLOOR) {
    set(body.velocity, along.x * speed, 0, along.z * speed);
    beginHop(notes.hop, hopHeightOf(body, settings), settings.hopUp, settings.hopDown, Math.hypot(body.velocity.x, body.velocity.z), settings.hopReach * length, strain);
  } else {
    const off = LET_GO * length;
    set(body.velocity, along.x * speed + n.x * off, along.y * speed + n.y * off, along.z * speed + n.z * off);
    notes.hop.on = false;
  }
  body.mode = 'air';
  notes.flying = false;
  notes.leaving = 0;
  notes.steering.held = false;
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
  notes.pace = Math.min(run, sprintSpeedOf(body, settings));
  notes.owed = 0;
  notes.hopRest = HOP_GAP;
  notes.hop.on = notes.fall.on = false;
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

/**
 * Weight and air (`aero.ts`), in steps of a fixed length whatever the picture
 * rate. A frame that ends between two steps takes the part of the way between
 * them, so she falls the same at 20 pictures a second as at 120. Leaves in
 * `body.velocity` what carries her exactly as far as she falls in this frame.
 */
function fall(body: AntBody, notes: Notes, settings: WorldSettings, dt: number): void {
  const { fall: f } = notes, v = body.velocity;
  const ant = fallingOf(body, settings, body.height / 100);
  if (!f.on) {
    f.on = true;
    f.t = f.into = 0;
    set(f.from, v.x / 100, v.y / 100, v.z / 100);
    fallStep(copy(f.to, f.from), ant, body.up, body.forward, 0);
  }
  set(wish, 0, 0, 0);
  for (let left = dt; left > 1e-9;) {
    const take = Math.min(left, AIR_STEP - f.into);
    const half = (f.into + take / 2) / AIR_STEP;
    set(wish,
      wish.x + (f.from.x + (f.to.x - f.from.x) * half) * take,
      wish.y + (f.from.y + (f.to.y - f.from.y) * half) * take,
      wish.z + (f.from.z + (f.to.z - f.from.z) * half) * take);
    f.into += take;
    left -= take;
    if (f.into > AIR_STEP - 1e-9) {
      f.into = 0;
      f.t += AIR_STEP;
      copy(f.from, f.to);
      fallStep(f.to, ant, body.up, body.forward, spreadAt(f.t));
    }
  }
  const back = 100 / dt;
  set(v, wish.x * back, wish.y * back, wish.z * back);
}

/** One frame off the ground. `empty`: the stamina bar ran dry, so she can only glide down. */
function moveInAir(body: AntBody, notes: Notes, intent: AntIntent, ground: SurfaceWorld, settings: WorldSettings, empty: boolean, dt: number): void {
  const length = bodyLength(body, settings);
  const radius = BALL * length;
  const v = body.velocity;
  const fly = flightSpeedOf(body, settings);
  const n = notes.normal;
  const hopping = notes.hop.on;
  if (notes.flying || hopping) notes.fall.on = false;
  probe.begin(ground, body, length, FLOAT_RISE * dt);
  set(centre, body.at.wx + n.x * radius, body.height + n.y * radius, body.at.wz + n.z * radius);

  // Where the player wants to go.
  copy(level, notes.heading);
  notes.steering.held = false;
  const push = notes.flying ? steer(notes.steering, intent, Y, dt, level) : 0;
  const lift = notes.flying ? clamp(intent.lift, -1, 1) : 0;
  const cruise = fly * push * (empty ? GLIDE_SHARE : 1);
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
    const tall = 1 - Math.exp(-dt / (intent.yoke === true ? YOKE_EASE : LIFT_EASE));
    set(v, v.x + (wish.x - v.x) * flat, v.y + (wish.y - v.y) * tall, v.z + (wish.z - v.z) * flat);
    const now = size(v), limit = fly * DIVE_SHARE;
    if (now > limit) set(v, (v.x * limit) / now, (v.y * limit) / now, (v.z * limit) / now);
  } else if (hopping) {
    // Exactly as far up or down as the curve goes in this frame, however long the frame.
    const { hop: h } = notes;
    const was = hopRise(h, h.t);
    h.t += dt;
    const keep = Math.exp((-h.slow * dt) / 2);
    set(v, v.x * keep, (hopRise(h, h.t) - was) / dt, v.z * keep);
  } else {
    fall(body, notes, settings, dt);
  }

  // Going up, brushing over a pebble isn't landing on it.
  const rising = hopping && notes.hop.t < notes.hop.up;
  let time = dt;
  let landed = false;
  for (let i = 0; i < MOST_STEPS; i++) {
    const d = probe.at(centre);
    const m = probe.hit.normal;
    if (d < radius * 1.02) {
      const into = dot(v, m);
      if (slips(probe.hit)) {
        // Off the side of a drop she glances. There is no landing on that.
      } else if (!notes.flying) {
        if (!(rising && m.y > 0.3) && (into <= 0 || d < radius * 0.5)) landed = true;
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
  if (hopping) {
    const { hop: h } = notes;
    const keep = Math.exp((-h.slow * dt) / 2);
    set(v, v.x * keep, v.y, v.z * keep);
    if (h.t >= h.up + h.down) {
      // Back where she left and nothing there: from here on she falls, no faster to begin with than she was coming down.
      h.on = false;
      v.y = (-2 * h.height) / h.down;
    }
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
    rotateAbout(notes.heading, Y, off * (1 - Math.exp(-AIR_TURN * shareAt(body.growth, 'turn') * dt)));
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

/** What flying took of her breath. All else is as it is today. */
function tire(body: AntBody, effort: Effort, settings: WorldSettings, dt: number): void {
  if (effort !== 'fly' && effort !== 'climb') return tired(body, effort, settings, dt);
  const now = body.stamina + (-(1 + CARRY.tires * (body.burden ?? 0)) * (effort === 'climb' ? CLIMB_COST : 1) * settings.staminaDrain) / (FLY_SECONDS * ownTimes(body, 'stamina')) * dt;
  if (now <= 0) body.spent = true;
  else if (now >= SECOND_WIND) body.spent = false;
  body.stamina = Math.min(1, Math.max(0, now));
}

const along = v3();

/** Her whole step, as it was. */
export function stepBefore(body: AntBody, wish: AntIntent, ground: SurfaceWorld, settings: WorldSettings, dt: number): void {
  if (!(dt > 0)) return;
  const notes = notesOf(body);
  const asked = Math.min(1, Math.hypot(wish.moveX, wish.moveY));
  // Down on the ground, or not quite up yet, nothing she is asked for comes of it.
  const down = lies(body, notes, wish, asked > 0.02, dt), intent = down ? { ...wish, moveX: 0, moveY: 0, fly: false, jump: false } : wish;

  if (intent.fly && canFly(body)) {
    if (body.mode === 'air' && notes.flying) drop(body, notes);
    else if (!body.spent) takeOff(body, notes);
  }

  if (body.mode !== 'air') {
    // What a full push comes to just now.
    const most = allowedSpeed(body, intent.pace, body.spent, settings);
    notes.hopRest = Math.max(0, notes.hopRest - dt);
    if (intent.jump === true && ANT_KINDS[body.kind].hop !== null && !body.spent && notes.hopRest === 0) {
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
