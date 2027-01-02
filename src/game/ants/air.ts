/**
 * IN THE AIR: flying, hopping and falling, three different things. A hop follows its
 * own curve (`hop.ts`) and turns into a fall once she is below where it began.
 *
 * Flying keeps what worked in the first game. Hands off the lift she holds her
 * height; hands off the stick she slows to a hover instead of stopping dead;
 * a full push is her flying speed, whatever she has chosen for her feet;
 * speeding up drops her nose and turning leans her. Taking off is a push away
 * from whatever she stood on that builds up, not a kick.
 *
 * EVERYBODY WHO FLIES FLIES HERE: the Flyer ant, and an animal the player goes
 * about as (`AntBody.as`). What is different about one of them is a number in
 * `data/flight.json` (`flight.ts`), and nothing here asks who it is.
 *
 * She moves as a small ball again, and never farther at once than the nearest
 * surface leaves free, so no speed takes her through anything. In open air that
 * is one or two questions to the surface a frame.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import { slips, type SurfaceWorld } from '../ground/surface';
import { shareAt } from '../life/growth';
import type { WorldSettings } from '../settings';
import { copy, cross, dot, length as size, normalize, set, tangent, v3, type Vec3 } from '../vec';
import type { AntBody, AntIntent } from './body';
import { FLOAT_RISE, HOP_FLOOR, HOP_GAP, LET_GO } from './feel';
import { AIR_STEP, fallingOf, fallStep, spreadAt } from './aero';
import { beginHop, hopRise } from './hop';
import { bodyLength, flightOf, flightSpeedOf, hopHeightOf, sprintSpeedOf } from './kinds';
import { Probe, type Notes } from './notes';
import { steer } from './steer';
import { clamp, easeUp, rotateAbout, square } from './turn';
import { BALL } from './walk';

/** `nearest` is only sure of solids this close, cm (`CombinedSurface` asks for them within 3). */
const TRUST = 2.5;
const MOST_STEPS = 64;
/** Slower than this along the surface, cm/s, she is taken to have come straight in. */
const SETTLED = 2;
/** rad: sent farther round than this it is sent back. */
const BEHIND = 2.2;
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
    notes.leaving = flightOf(body).leaves;
    copy(notes.leftFrom, notes.normal);
  }
  body.mode = 'air';
  notes.flying = true;
  notes.hop.on = notes.settles = false;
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
 * Hop pressed. Standing on something, she hops: straight up, and along the way
 * the stick points at the speed she was going. Hanging on a stem, a wall or the
 * underside of a leaf, she lets go instead, with a push away from it, and falls.
 * `along` is where the stick points, unit, and `speed` how fast that way.
 */
export function hop(body: AntBody, notes: Notes, along: Vec3, speed: number, strain: number, settings: WorldSettings): void {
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

/** She has just hopped, or let go, off something that goes so fast, cm/s: that is hers as well. */
export function goesOn(body: AntBody, notes: Notes, as: Vec3): void {
  const v = body.velocity;
  set(v, v.x + as.x, v.y + as.y, v.z + as.z);
  if (notes.hop.on) copy(notes.hop.taken, as);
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
  notes.flying = notes.settles = false;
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
export function moveInAir(body: AntBody, notes: Notes, intent: AntIntent, ground: SurfaceWorld, settings: WorldSettings, empty: boolean, dt: number): void {
  const length = bodyLength(body, settings);
  const radius = BALL * length;
  const v = body.velocity;
  const fly = flightSpeedOf(body, settings);
  const f = flightOf(body);
  const n = notes.normal;
  const hopping = notes.hop.on;
  if (notes.flying || hopping) notes.fall.on = false;
  probe.begin(ground, body, length, FLOAT_RISE * dt);
  set(centre, body.at.wx + n.x * radius, body.height + n.y * radius, body.at.wz + n.z * radius);

  // Where the player wants to go.
  copy(level, notes.heading);
  notes.steering.held = false;
  const push = notes.flying ? steer(notes.steering, intent, Y, dt, level) : 0;
  // On its way down to land it goes on down by itself, until it is sent up again.
  if (intent.lift > 0) notes.settles = false;
  const lift = !notes.flying ? 0 : notes.settles ? -1 : clamp(intent.lift, -1, 1);
  const cruise = fly * (push > 0 || f.hovers ? push : f.drifts) * (empty ? f.glides : 1);
  set(pushing, level.x * push, empty ? -1 : lift, level.z * push);

  if (notes.flying) {
    let rise = lift * fly * (lift > 0 ? f.climbs : f.sinks);
    if (empty) rise = Math.min(rise, -f.glideSinks * fly);
    set(wish, level.x * cruise, rise, level.z * cruise);
    if (notes.leaving > 0) {
      notes.leaving -= dt;
      const away = f.leavesBy * fly;
      const from = notes.leftFrom;
      // Never back into what she is leaving.
      const into = Math.min(0, dot(wish, from));
      set(wish, wish.x + from.x * (away - into), wish.y + from.y * (away - into), wish.z + from.z * (away - into));
    }
    // Climbing shares the wings with going forward; only a dive goes past flying speed.
    const most = fly * (wish.y < 0 ? f.dives : 1);
    const asked = size(wish);
    if (asked > most) set(wish, (wish.x * most) / asked, (wish.y * most) / asked, (wish.z * most) / asked);
    const flat = 1 - Math.exp(-dt / (push > 0 || notes.leaving > 0 ? f.quickens : f.coasts));
    const tall = 1 - Math.exp(-dt / (intent.yoke === true ? f.yokes : f.lifts));
    set(v, v.x + (wish.x - v.x) * flat, v.y + (wish.y - v.y) * tall, v.z + (wish.z - v.z) * flat);
    const now = size(v), limit = fly * f.dives;
    if (now > limit) set(v, (v.x * limit) / now, (v.y * limit) / now, (v.z * limit) / now);
  } else if (hopping) {
    // Exactly as far up or down as the curve goes in this frame, however long the frame.
    const { hop: h } = notes;
    const was = hopRise(h, h.t);
    h.t += dt;
    const keep = Math.exp((-h.slow * dt) / 2), { x, y, z } = h.taken;
    set(v, x + (v.x - x) * keep, y + (hopRise(h, h.t) - was) / dt, z + (v.z - z) * keep);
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
        if (size(v) - Math.max(0, -into) <= fly * f.lands) landed = into < fly * 0.05;
        else if (push === 0 || dot(pushing, m) < -0.3) {
          const keep = Math.exp(-f.brakes * dt);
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
    const keep = Math.exp((-h.slow * dt) / 2), { x, y, z } = h.taken;
    set(v, x + (v.x - x) * keep, v.y, z + (v.z - z) * keep);
    if (h.t >= h.up + h.down) {
      // Back where she left and nothing there: from here on she falls, no faster to begin with than she was coming down.
      h.on = false;
      v.y = y + (-2 * h.height) / h.down;
    }
  }

  // Her feet swing in under her after leaving a wall or a ceiling.
  easeUp(n, side, Y, 1 - Math.exp(-dt / f.follows), f.whirls * dt, body.forward);
  body.at = world(centre.x - n.x * radius, centre.z - n.z * radius);
  body.height = centre.y - n.y * radius;
  body.speed = size(v);

  // How she holds herself.
  square(notes.heading, Y, body.forward.y > 0 ? body.up : body.forward);
  let off = 0;
  if (push > 0) {
    cross(side, notes.heading, level);
    off = Math.atan2(side.y, dot(notes.heading, level));
    if (!f.backs || Math.abs(off) < BEHIND) rotateAbout(notes.heading, Y, off * (1 - Math.exp(-f.turns * shareAt(body.growth, 'turn') * dt)));
  }
  let tip = 0;
  if (notes.flying) {
    const along = v.x * notes.heading.x + v.z * notes.heading.z;
    tip = Math.atan2(v.y, Math.max(0.3 * fly, along)) * 0.7 - f.noses * clamp((cruise * Math.cos(off) - along) / fly, -0.6, 1);
    tip = clamp(tip, -0.9, 0.7);
  }
  notes.bank += (f.banks * clamp(off / 0.6, -1, 1) - notes.bank) * (1 - Math.exp(-dt / f.follows));
  cross(side, Y, notes.heading);
  set(nose, notes.heading.x * Math.cos(tip), Math.sin(tip), notes.heading.z * Math.cos(tip));
  cross(back, nose, side);
  // Left is up × forward; leaning into a left turn drops the left side.
  rotateAbout(back, nose, -notes.bank);
  normalize(back);
  if (dot(body.up, back) < -0.2) {
    // Off a ceiling she rolls over sideways and keeps her nose where it was.
    cross(side, body.up, back);
    rotateAbout(body.up, body.forward, (dot(side, body.forward) < 0 ? -1 : 1) * f.whirls * dt);
  } else easeUp(body.up, body.forward, back, 1 - Math.exp(-dt / f.follows), f.whirls * dt, copy(side, body.forward));
  const k = 1 - Math.exp(-dt / f.follows);
  square(body.forward, body.up, nose);
  square(nose, body.up, body.forward);
  cross(side, body.forward, nose);
  rotateAbout(body.forward, body.up, clamp(Math.atan2(dot(side, body.up), dot(body.forward, nose)) * k, -f.whirls * dt, f.whirls * dt));
  square(body.forward, body.up, nose);
}
