/**
 * WALKING ON ANYTHING.
 *
 * She is a small ball rolling over whatever is there, a third of her length
 * across, and her feet are where the ball touches. The ball is what
 * makes one rule do for everything: it rolls round an outside edge instead of
 * jumping off it, stops against a wall instead of sinking into it, and can't
 * pass through a thin leaf as long as no step is longer than its radius. So a
 * frame's movement is cut into steps of 0.8 of the radius, one question to the
 * surface each, plus one at the end to set the feet down exactly. Open ground is
 * crossed in long steps at two questions each.
 *
 * QUESTIONS PER FRAME for a worker at 60 frames a second: 1 standing, 3 walking
 * and 4 sprinting over open ground or up a stem, 6 to 8 over pebbles. At 20
 * frames a second, 8 to 10 and up to 18.
 *
 * In a gap too narrow for the ball it shrinks, to a quarter at the least, and
 * grows again where there is room.
 *
 * Meeting something steep: nearly head-on she climbs it, glancingly she goes
 * round it. Without the second half every stem she brushed would pull her up it.
 *
 * A drop of water carries her on top and nowhere else. Coming to one she stops
 * with her mouth at it, and from the top of one she doesn't get down its side.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import { slips, type SurfaceWorld } from '../ground/surface';
import { shareAt } from '../life/growth';
import type { WorldSettings } from '../settings';
import { copy, cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import type { AntBody, AntIntent } from './body';
import {
  BEND_FREE, BEND_HOLD, CLIMB_AIM, FLOAT_RISE, FLOAT_SINK, GUIDE_EASE, GUIDES, START_EASE, STEM_FREE, STEM_RATE, STOP_EASE, SWIM_SHARE, TURN_EASE,
  TURN_LEAST, UP_EASE, UP_RATE,
} from './feel';
import { bodyLength, sprintSpeedOf } from './kinds';
import { Probe, type Notes } from './notes';
import { steer } from './steer';
import { angleBetween, carry, clamp, easeUp, rotateAbout, square } from './turn';

/** The ball's radius, in body lengths. */
export const BALL = 0.16;
const STEP = 0.8;
/** The long step over open ground, the room it needs above it, and how far she goes in short ones after meeting something, L. */
const LONG = 0.55;
const ROOM = 0.8;
const ROUGH = 2;
/** Steps in one frame. Past this (settings far beyond the defaults) steps grow longer instead. */
const MOST_STEPS = 64;
/** Farther than this from every surface, in ball radii, she has nothing to hold on to. */
const LOST = 2;
/** The least she can draw herself in to get between two things, as a share of the ball. */
const SLIMMEST = 0.25;
/** Rounder than one corner: having wound this far, rad, she is on a stem and not just going over an edge. */
const ROUND_IT = 1.75;
/** Two surfaces turned less than this from each other (cosine) are one surface, bending. */
const SAME = 0.6;
/** Where her mouth is, body lengths ahead of her middle and over her feet: water there stops her. */
const MOUTH = 0.4, MOUTH_UP = 0.2;

const probe = new Probe();
const centre = v3();
const trial = v3();
const feet = v3();
const want = v3();
const roll = v3();
const flat = v3();
const way = v3();
const met = v3();
const bumped = v3();
const mean = v3();
const old = v3();
const before = v3();
const side = v3();

/** Turn everything that lies along the surface when the surface itself turns from `from` to `to`. */
function onto(notes: Notes, to: Vec3): void {
  copy(old, notes.normal);
  cross(roll, old, notes.heading);
  normalize(roll);
  carry(notes.heading, old, to, roll);
  carry(notes.steering.ahead, old, to, roll);
  carry(notes.bend, old, to, roll);
  copy(notes.normal, to);
  square(notes.heading, notes.normal, old);
}

/** Is the surface she is on still there under `trial`, now that something else is nearer? */
function stillThere(notes: Notes, radius: number): boolean {
  const n = notes.normal;
  set(feet, trial.x - n.x * radius, trial.y - n.y * radius, trial.z - n.z * radius);
  const d = probe.at(feet);
  return d < radius * 0.5 && dot(probe.hit.normal, n) > SAME;
}

/**
 * She has just climbed onto something: is it a stem? One question a little to
 * the side tells. If so she goes straight up it, however crooked she came.
 */
function feelRound(notes: Notes, radius: number, length: number): void {
  const n = notes.normal;
  cross(side, n, before);
  if (dot(side, side) < 0.05) return;
  normalize(side);
  // And a little ahead, clear of the ground she has just left.
  const h = cross(old, side, n);
  if (dot(h, notes.heading) < 0) set(h, -h.x, -h.y, -h.z);
  set(trial, centre.x + (side.x + h.x) * radius, centre.y + (side.y + h.y) * radius, centre.z + (side.z + h.z) * radius);
  probe.at(trial);
  const m = probe.hit.normal;
  const across = dot(m, side);
  const rate = Math.atan2(across, dot(m, n)) / radius;
  // Round this way but not the other: a stem. Round both ways is only a pebble.
  if (rate * length < GUIDES || Math.abs(dot(m, h)) > 0.5 * across) return;
  // The way the surface really turns, which is square to the stem even when the ground wasn't.
  tangent(side, m, n);
  copy(notes.bend, normalize(side));
  notes.bendRate = rate;
  notes.wound = Math.PI;
  for (const v of [notes.heading, notes.steering.ahead]) {
    const off = dot(v, side);
    if (Math.abs(off) < 0.9) normalize(set(v, v.x - side.x * off, v.y - side.y * off, v.z - side.z * off));
  }
}

/** One frame on foot or afloat. `most`: what a full push of the stick comes to, cm/s. False when there was nothing to stand on: the caller lets her fall. */
export function walk(body: AntBody, notes: Notes, intent: AntIntent, ground: SurfaceWorld, settings: WorldSettings, most: number, dt: number): boolean {
  const length = bodyLength(body, settings);
  const n = notes.normal;
  probe.begin(ground, body, length, FLOAT_RISE * dt, Math.min(FLOAT_SINK * dt, 0.8 * notes.slim * BALL * length));
  if (notes.slim < 1) {
    // She drew herself in for a tight place. Is there room again?
    const wide = 2 * notes.slim * BALL * length;
    set(trial, body.at.wx + n.x * wide, body.height + n.y * wide, body.at.wz + n.z * wide);
    if (probe.at(trial) > 0.97 * wide) notes.slim = Math.min(1, notes.slim * 2);
  }
  let radius = notes.slim * BALL * length;

  // Going up a stem more or less along it, the stem guides her: she isn't wound round it by a slightly crooked start.
  const across = dot(notes.steering.ahead, notes.bend);
  const stem = notes.bendRate * length > GUIDES && notes.wound > ROUND_IT;
  if (stem && Math.abs(across) < 0.9) {
    const k = across * (1 - Math.exp(-GUIDE_EASE * dt)), a = notes.steering.ahead, b = notes.bend;
    normalize(set(a, a.x - b.x * k, a.y - b.y * k, a.z - b.z * k));
  }

  // Where to, and how fast.
  const push = steer(notes.steering, intent, n, dt, want, stem ? cross(roll, n, notes.bend) : null);
  let facing = 1;
  if (push > 0) {
    cross(roll, notes.heading, want);
    const off = Math.atan2(dot(roll, n), dot(notes.heading, want));
    const nimble = shareAt(body.growth, 'turn');
    const turned = Math.sign(off) * Math.min(Math.abs(off), Math.max(Math.abs(off) * (1 - Math.exp(-TURN_EASE * nimble * dt)), TURN_LEAST * nimble * dt), (intent.turn ?? Infinity) * dt);
    rotateAbout(notes.heading, n, turned);
    square(notes.heading, n, want);
    // Turning round comes before setting off.
    facing = clamp(Math.cos(off - turned) * 1.15, 0, 1);
  }
  const swum = body.mode === 'water' ? SWIM_SHARE : 1;
  const top = sprintSpeedOf(body, settings) * swum;
  const aim = push * facing * most * swum;
  const ease = aim > notes.pace ? START_EASE : STOP_EASE;
  const eased = 1 - Math.exp(-dt / ease);
  let left = Math.min(top * dt, aim * dt + (notes.pace - aim) * ease * eased) - notes.owed;
  notes.pace += (aim - notes.pace) * eased;
  if (aim === 0 && notes.pace < 0.02) notes.pace = left = 0;
  notes.owed = 0;

  set(centre, body.at.wx + n.x * radius, body.height + n.y * radius, body.at.wz + n.z * radius);
  set(mean, 0, 0, 0);
  let stride = Math.max(STEP * radius, left / MOST_STEPS);
  let moved = 0;
  let bumps = 0;
  let wet = body.mode === 'water';

  // How far round a bend she may still go this frame before her body has to catch up, rad.
  const lag = angleBetween(body.up, n);
  if (lag > BEND_HOLD) notes.bendHeld = true;
  else if (lag < (stem ? STEM_FREE : BEND_FREE)) notes.bendHeld = false;
  let bendLeft = (stem ? STEM_RATE : UP_RATE) * dt + (notes.bendHeld ? 0 : BEND_HOLD - lag);

  // Where the long steps find nothing in the way there is no water either.
  if (left > 1e-7 && (notes.rough > 0 || left <= stride * 1.5)) {
    const h = notes.heading, ahead = MOUTH * length, up = MOUTH_UP * length;
    set(trial, body.at.wx + h.x * ahead + n.x * up, body.height + h.y * ahead + n.y * up, body.at.wz + h.z * ahead + n.z * up);
    if (probe.at(trial) < 0 && slips(probe.hit) && dot(h, probe.hit.normal) < 0) left = notes.pace = 0;
  }

  while (left > 1e-7) {
    let step = Math.min(left, stride);
    if (left > stride * 1.5 && notes.rough <= 0 && notes.slim === 1 && !notes.bendHeld) {
      // On open ground, one question about a big round space ahead stands in for
      // several small steps. Nothing taller than a tenth of her can hide under it.
      const far = Math.min(left, LONG * length), over = (ROOM - BALL) * length;
      set(trial,
        centre.x + n.x * over + notes.heading.x * far * 0.5,
        centre.y + n.y * over + notes.heading.y * far * 0.5,
        centre.z + n.z * over + notes.heading.z * far * 0.5);
      if (probe.at(trial) > (ROOM - 0.04) * length) step = far;
      else notes.rough = ROUGH * length;
    }
    const round = Math.max(0, dot(notes.heading, notes.bend)) * step;
    const cut = notes.bendRate > 0 ? Math.max(0, round - Math.max(0, bendLeft) / notes.bendRate) : 0;
    set(way, notes.heading.x * step - notes.bend.x * cut, notes.heading.y * step - notes.bend.y * cut, notes.heading.z * step - notes.bend.z * cut);
    set(trial, centre.x + way.x, centre.y + way.y, centre.z + way.z);
    const d = probe.at(trial);
    copy(met, probe.hit.normal);
    const metWater = probe.wet;
    const same = clamp(dot(met, n), -1, 1);
    if (step > stride && (d > radius * 1.35 || same < 0.9)) {
      // The ground bent away under the long step. Take it again in short ones.
      notes.rough = ROUGH * length;
      continue;
    }
    if (d > radius * LOST) return false;
    const lean = dot(met, notes.heading);
    const steep = Math.sqrt(1 - same * same);
    // The part of the new surface's normal that lies along the old one.
    if (steep > 1e-4) set(flat, (met.x - n.x * same) / steep, (met.y - n.y * same) / steep, (met.z - n.z * same) / steep);
    else set(flat, -notes.heading.x, -notes.heading.y, -notes.heading.z);

    let covered = Math.hypot(way.x, way.y, way.z);
    // Climb what she walks into. Slide along what she brushes, unless the ground
    // she is on has ended.
    const headOn = -dot(flat, notes.heading);
    const slick = slips(probe.hit);
    // On top of a drop this is where it gets too steep. From the ground it is a wall with nothing to hold on to.
    if (slick && (same > SAME || headOn > CLIMB_AIM)) break;
    const caught = !slick && same <= SAME && headOn <= CLIMB_AIM && bumps > 0 && dot(met, bumped) < 0.5;
    if (caught && notes.slim > SLIMMEST) {
      // Between two things too close together for her: draw in, and take the step again.
      notes.slim /= 2;
      set(centre, centre.x - n.x * radius * 0.5, centre.y - n.y * radius * 0.5, centre.z - n.z * radius * 0.5);
      radius /= 2;
      stride = Math.max(STEP * radius, left / MOST_STEPS);
      bumps = 0;
      continue;
    }
    // Still too tight. She doesn't get through.
    if (caught && same < 0) break;
    if (!slick && (same > SAME || headOn > CLIMB_AIM || caught || !stillThere(notes, radius))) {
      const turned = Math.acos(same);
      const climbing = same <= SAME && lean < 0;
      if (turned > 0.02 && lean > 0) {
        // An outside bend: note which way it falls off, and how fast.
        copy(notes.bend, flat);
        bendLeft -= turned;
        notes.wound += turned;
        // The odd short step reads too low, so a reading only wears off gradually. And one of next to no length reads far too high: round the sharpest edge there is she
        // turns a radian in a ball's radius, and no more. Up to v3.0.89 such a reading held her back on the flattest ground, for as long as she wanted to go that way.
        notes.bendRate = Math.max(0.8 * notes.bendRate, Math.min(1 / radius, turned / Math.max(0.05 * step, dot(way, flat))));
      } else if (round - cut > step * 0.3) {
        notes.bendRate = notes.wound = 0;
      }
      if (climbing) copy(before, n);
      onto(notes, met);
      wet = metWater;
      set(centre, trial.x + n.x * (radius - d), trial.y + n.y * (radius - d), trial.z + n.z * (radius - d));
      // In an inside corner her feet go from one surface to the other in a stride. It counts as distance.
      if (lean < 0) covered = Math.max(covered, turned * radius);
      if (climbing) feelRound(notes, radius, length);
    } else {
      bumps++;
      copy(bumped, met);
      const out = Math.min(2 * radius, Math.max(0, radius - d) / Math.max(steep, 1e-3));
      set(centre, trial.x + flat.x * out, trial.y + flat.y * out, trial.z + flat.z * out);
      if (headOn > 0) {
        // Go along it, not into it.
        set(notes.heading, notes.heading.x + flat.x * headOn, notes.heading.y + flat.y * headOn, notes.heading.z + flat.z * headOn);
        square(notes.heading, n, want);
      }
    }
    set(mean, mean.x + n.x, mean.y + n.y, mean.z + n.z);
    moved += covered;
    notes.rough -= covered;
    left -= Math.max(step, covered);
  }
  if (left < 0) notes.owed = -left;

  // Set the feet down. The ball's distance is only as good as the surface's own
  // estimate a ball's width away; at the feet it is exact.
  set(feet, centre.x - n.x * radius, centre.y - n.y * radius, centre.z - n.z * radius);
  for (let i = 0; i < 5; i++) {
    const d = probe.at(feet);
    if (d > radius * LOST) return false;
    const m = probe.hit.normal;
    const same = dot(m, n) > SAME;
    // Hanging on water she comes off it. Beside it, it is not what she stands on.
    if (slips(probe.hit)) {
      if (same) return false;
      break;
    }
    if (i === 0 && same) wet = probe.wet;
    // Standing still, or put down where her surface has ended: she takes the one that is there.
    if (moved === 0 ? same : !same && d > 0.01 * length) onto(notes, copy(met, m));
    set(feet, feet.x - m.x * d, feet.y - m.y * d, feet.z - m.z * d);
    if (Math.abs(d) < 0.01 * length) break;
  }

  body.at = world(feet.x, feet.z);
  body.height = feet.y;
  body.mode = wet ? 'water' : 'surface';
  body.speed = moved === 0 ? 0 : Math.min(top, moved / dt);
  body.travelled += moved;
  if (moved === 0 || dot(mean, mean) < 0.05) copy(mean, n);
  normalize(mean, n);

  // Her body comes round to the surface; her nose keeps to the way she is going.
  cross(roll, body.up, body.forward);
  easeUp(body.up, body.forward, mean, 1 - Math.exp(-dt / UP_EASE), UP_RATE * dt, roll);
  cross(roll, n, notes.heading);
  carry(copy(body.forward, notes.heading), n, body.up, roll);
  square(body.forward, body.up, notes.heading);
  return true;
}
