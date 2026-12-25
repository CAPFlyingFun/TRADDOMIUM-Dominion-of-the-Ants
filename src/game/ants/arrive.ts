/**
 * COMING BACK INTO THE WORLD. She stands again where she stood when she left, on a
 * trunk or under a leaf if that is where it was. If what she stood on isn't there any
 * more, or she was in the air, she is put on the ground below, beside anything that
 * stands there and never inside it.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { copy, type Vec3 } from '../vec';
import type { AntBody } from './body';

/** She may have been this far off what she stood on, cm, and still count as standing on it. */
const STILL_THERE = 0.3;
/** Deeper than this in something, cm, is inside it. */
const INSIDE = 0.05;
/** How far apart the places are that are tried round about, cm, and how many. */
const APART = 0.8, TRIES = 400;

const hit = newHit();

export function arrive(body: AntBody, stood: { readonly at: Vec3; readonly up: Vec3; readonly forward: Vec3 } | null, ground: SurfaceWorld): void {
  if (stood !== null) {
    const at = world(stood.at.x, stood.at.z);
    if (Math.abs(ground.nearest(at, stood.at.y, hit).distance) < STILL_THERE) {
      body.at = at;
      body.height = stood.at.y;
      copy(body.up, stood.up);
      copy(body.forward, stood.forward);
      return;
    }
  }
  // Out from the middle in a sunflower's pattern: the first clear spot is the nearest, near enough.
  // From a little over where she is: in a nest that finds its floor and not the ground above it.
  const { at: { wx, wz } } = body, from = body.height + 0.5;
  for (let i = 0; i < TRIES; i += 1) {
    const out = APART * Math.sqrt(i), at = world(wx + Math.cos(i * 2.399963) * out, wz + Math.sin(i * 2.399963) * out), height = ground.groundAt(at, from);
    if (ground.nearest(at, height, hit).distance < -INSIDE) continue;
    body.at = at;
    body.height = height;
    return;
  }
}
