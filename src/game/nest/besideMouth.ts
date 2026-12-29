/**
 * NOTHING LIES OVER A MOUTH. How high the ground is, everybody is told as if nobody had dug (`moundAt`), and so whatever nature strews or somebody lets go of round a mouth would come to lie on ground that isn't there, and hang
 * in the opening as if there were a pane of glass in it (Joshua, 2026-12-29: "some rocks were floating").
 *
 * WHAT NATURE LAYS there is left out as soon as any part of it reaches over the rim (`reachesOver`). WHAT SOMEBODY LETS GO OF falls in where its middle is over the hole and it fits, and comes to lie on the floor a little way in; anything else is moved
 * back from the rim until all of it lies on whole ground (`comesDownAt`). It follows from where it was let go of and from the nest alone, so on every phone it is the same.
 *
 * Centimetres. Pure.
 */
import { turnOnto } from '../ground/settle';
import { newPlace, outward, type Load, type Place } from '../ground/load';
import { copy, normalize, set, v3 } from '../vec';
import type { Nest } from './Nest';
import type { Mouth } from './plan';

/** So much room there is between the rim and whatever lies beside it, and more for what is long, a share of how far it goes from its middle: a bent twig comes to lie a little otherwise than one would think. */
const FREE = 0.15, LONG = 0.12;
/** What is no longer than this from its middle to its end falls into a mouth. Anything bigger stays outside. */
const FITS = 1.2;
/** So far in from the middle of the mouth, and its own length, it comes to lie. */
const IN = 1.6;
/** It is let go of so high over what is under it there. */
const OVER = 0.1;
/** cm to either side: so the slope is felt. */
const LEVEL = 0.8;
/** Moved back so often, and no farther than that in one go. */
const TRIES = 24, STEP = 1;
/** So many of the points on its outside are asked, and places between those and its middle: a twig may lie across with both its ends on the ground. */
const ASKED = 24, BETWEEN = [1, 0.62, 0.3] as const;

type HeightAt = (wx: number, wz: number) => number;

/** Does something at this place that goes so far round it reach over the rim of a mouth? */
export const reachesOver = (nest: Nest, wx: number, wz: number, ground: number, reach: number): boolean => nest.whole(wx, wz, ground) < reach + FREE;

const lies = newPlace(), q = v3(), n = v3();

const nearestOf = (mouths: readonly Mouth[], x: number, z: number): Mouth => mouths.reduce((a, b) => (Math.hypot(x - b.at.x, z - b.at.z) < Math.hypot(x - a.at.x, z - a.at.z) ? b : a));

/** Where a thing comes down that is let go of at a mouth, or null: it isn't near enough to any for that to matter. The way it lies stays as it is. */
export function comesDownAt(nest: Nest, { points, size }: Pick<Load, 'points' | 'size'>, from: Place, heightAt: HeightAt): Pick<Place, 'wx' | 'height' | 'wz'> | null {
  const { plan: { mouths }, at: middle, base, hollow } = nest;
  if (!mouths.some(({ at, radius }) => Math.hypot(from.wx - middle.wx - at.x, from.wz - middle.wz - at.z) < radius + size + 6)) return null;
  const ground = heightAt(from.wx, from.wz), whole = nest.whole(from.wx, from.wz, ground);
  // Down in there it lies on the floor, wherever that is.
  const inside = nest.holds(from.wx, from.height, from.wz, ground - nest.lip);
  if (whole >= size * (1 + LONG) + FREE || (inside && whole > nest.lip)) return null;
  if ((inside || whole < -nest.lip * 0.5) && size <= FITS) {
    // In along the floor, as far to the side as it was, if there is room for that.
    const m = nearestOf(mouths, from.wx - middle.wx, from.wz - middle.wz), long = Math.hypot(m.out.x, m.out.z) || 1, x = m.out.x / long, z = m.out.z / long;
    const dx = from.wx - middle.wx - m.at.x, dz = from.wz - middle.wz - m.at.z, on = Math.max(IN + size, -(dx * x + dz * z)), room = Math.max(0, m.radius - 0.5 - size), side = Math.min(room, Math.max(-room, dx * -z + dz * x));
    const wx = middle.wx + m.at.x - x * on - z * side, wz = middle.wz + m.at.z - z * on + x * side, deep = base + m.at.y - (m.out.y / long) * on, floor = nest.floorUnder(wx, deep, wz, heightAt(wx, wz));
    // From as high as the tunnel's middle: from low down its round floor would be a wall to either side.
    if (floor !== null) return { wx, height: Math.max(floor + OVER, deep), wz };
  }
  let { wx, wz } = from;
  const needs = FREE + size * LONG, step = Math.max(1, Math.floor(points.length / 3 / ASKED)) * 3;
  for (let i = 0; i < TRIES; i += 1) {
    // As it will lie, on the slope of the mound: what of it reaches farthest over, and which way is back from there?
    copy(lies.up, from.up);
    copy(lies.forward, from.forward);
    turnOnto(lies, normalize(set(n, (heightAt(wx - LEVEL, wz) - heightAt(wx + LEVEL, wz)) / (2 * LEVEL), 1, (heightAt(wx, wz - LEVEL) - heightAt(wx, wz + LEVEL)) / (2 * LEVEL))));
    let least = nest.whole(wx, wz, heightAt(wx, wz)), px = wx, pz = wz;
    for (let k = 0; k < points.length; k += step) {
      outward(lies, set(q, points[k], points[k + 1], points[k + 2]), q);
      for (const t of BETWEEN) {
        const x = wx + q.x * t, z = wz + q.z * t, w = nest.whole(x, z, heightAt(x, z));
        if (w >= least) continue;
        least = w;
        px = x;
        pz = z;
      }
    }
    if (least >= needs) break;
    hollow.distance(px - middle.wx, heightAt(px, pz) - base, pz - middle.wz, n);
    // Right over the hole that is no way in particular, and with its ends to either side of it one as good as the other: then the way its middle is off from the mouth's.
    const m = nearestOf(mouths, wx - middle.wx, wz - middle.wz), dx = wx - middle.wx - m.at.x, dz = wz - middle.wz - m.at.z, off = Math.hypot(dx, dz);
    if (off < 0.05) set(n, m.out.z, 0, -m.out.x);
    else if (Math.hypot(n.x, n.z) < 0.3 || n.x * dx + n.z * dz < 0.3 * off) set(n, dx, 0, dz);
    const l = Math.hypot(n.x, n.z) || 1;
    const goes = Math.min(STEP, needs - least + 0.03);
    wx += (n.x / l) * goes;
    wz += (n.z / l) * goes;
  }
  if (wx === from.wx && wz === from.wz) return null;
  return { wx, height: heightAt(wx, wz) + Math.max(OVER, from.height - ground), wz };
}
