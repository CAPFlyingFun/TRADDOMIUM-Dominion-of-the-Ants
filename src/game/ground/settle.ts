/**
 * WHERE A THING COMES TO REST when it is let go of.
 *
 * It falls straight down, turns the flat of itself to what is under it, and lies
 * on the highest of that: the ground's bumps, a pebble, a leaf, a twig. Bark and
 * whatever else is steep doesn't hold it: it slides down along that. It doesn't
 * roll. Every phone works it out for itself from where it was let go of,
 * so when a finer piece of the survey arrives, or what it lay on is carried off,
 * it comes to rest anew.
 *
 * Pure.
 */
import { copy, cross, dot, normalize, set, v3, type Vec3 } from '../vec';
import { rotateAbout } from '../ants/turn';
import { newPlace, outward, type Load, type Place } from './load';
import { solidDistance, type Solid } from './surface';

/** Steeper than this, rise over run, nothing is laid. */
const STEEPEST = 1.2;
/** A thing beds in by this share of its size, but no deeper than so many cm. */
const BEDS = 0.05, DEEPEST = 0.02;
/** cm: near enough to call it touching. */
const TOUCH = 0.002;
const LOOKS = 48;

const n = v3(), p = v3(), q = v3(), axis = v3();

/** The highest thing under a point, going straight down from `from`, cm. A solid it starts out inside of doesn't count. */
export function supportUnder(wx: number, from: number, wz: number, ground: number, solids: readonly Solid[]): number {
  let y = from;
  if (y <= ground || solids.length === 0) return ground;
  const inside = solids.map((s) => solidDistance(s, wx, y, wz, n) <= 0);
  for (let k = 0; k < LOOKS; k += 1) {
    let clear = Infinity;
    for (let i = 0; i < solids.length; i += 1) if (!inside[i]) clear = Math.min(clear, solidDistance(solids[i], wx, y, wz, n));
    if (clear < TOUCH) return Math.max(ground, y);
    // No solid within a ball that reaches the ground: that is where it comes down.
    if (y - clear <= ground) return ground;
    // A pebble's distance is only close to true.
    y -= Math.max(TOUCH, clear * 0.8);
  }
  return Math.max(ground, y);
}

/** Turn a place's own up onto a direction by the shortest way, or its underside if that is nearer. */
export function turnOnto(place: Pick<Place, 'up' | 'forward'>, to: Vec3): void {
  const way = dot(place.up, to) < 0 ? -1 : 1, cos = Math.min(1, dot(place.up, to) * way);
  cross(axis, place.up, to);
  const sin = Math.hypot(axis.x, axis.y, axis.z);
  if (sin < 1e-6) return;
  set(axis, (axis.x * way) / sin, (axis.y * way) / sin, (axis.z * way) / sin);
  const angle = Math.atan2(sin, cos);
  rotateAbout(place.up, axis, angle);
  rotateAbout(place.forward, axis, angle);
}

/** What leans more than this, by the up of its normal, holds nothing. */
const HOLDS = 0.5;
/** cm a thing slides at a time, least and most, and how much of the way still to go that is. */
const SLIDE = Object.freeze({ least: 0.1, most: 0.6, share: 0.03, steps: 260, beside: 0.08 });
/** How far to the side a thing may come down from where it was let go of, cm. Solids are wanted that far round it. */
export const ASIDE = 12;

/** Half as thick as it is where it is thinnest. */
function thinOf({ points }: Load): number {
  const most = [0, 0, 0];
  for (let i = 0; i < points.length; i += 1) most[i % 3] = Math.max(most[i % 3], Math.abs(points[i]));
  return Math.max(0.01, Math.min(...most));
}

/** Down through the air, and along whatever is too steep to lie on, to the first thing that isn't. */
function comeDown(from: Place, thin: number, heightAt: (wx: number, wz: number) => number, solids: readonly Solid[]): { wx: number; height: number; wz: number } {
  let { wx, height, wz } = from;
  for (let k = 0; k < SLIDE.steps; k += 1) {
    const over = height - thin - heightAt(wx, wz);
    if (over <= TOUCH || Math.hypot(wx - from.wx, wz - from.wz) > ASIDE) break;
    let near = Infinity;
    for (let i = 0; i < solids.length; i += 1) {
      const d = solidDistance(solids[i], wx, height, wz, n);
      if (d < near) {
        near = d;
        copy(q, n);
      }
    }
    const gap = near - thin, holds = q.y >= HOLDS;
    // Close beside something steep it is as good as sliding along it: by the gap alone it would creep.
    if (gap > (holds ? TOUCH : SLIDE.beside)) {
      height -= Math.min(over, Math.max(TOUCH * 2, gap * 0.8));
      continue;
    }
    if (holds) break;
    const step = Math.min(over, SLIDE.most, Math.max(SLIDE.least, over * SLIDE.share)), out = Math.max(-0.02, Math.min(0.4, 0.02 - gap));
    wx += q.x * (q.y * step + out);
    height += (q.y * q.y - 1) * step + Math.min(0, q.y) * out;
    wz += q.z * (q.y * step + out);
  }
  return { wx, height: Math.max(height, heightAt(wx, wz) + thin), wz };
}

/** Where it rests, let go of at `letGo`. `solids` are those anywhere below it, `ASIDE` round about. */
export function settle(load: Load, letGo: Place, heightAt: (wx: number, wz: number) => number, solids: readonly Solid[]): Place {
  const rest = newPlace(), { points } = load, from = { ...letGo, ...comeDown(letGo, thinOf(load), heightAt, solids) };
  rest.wx = from.wx;
  rest.wz = from.wz;
  copy(rest.up, from.up);
  copy(rest.forward, from.forward);
  turnOnto(rest, { x: 0, y: 1, z: 0 });
  const top = (y: number): number => from.height + Math.max(0, y) + TOUCH;
  const under = (v: Vec3): number => supportUnder(from.wx + v.x, top(v.y), from.wz + v.z, heightAt(from.wx + v.x, from.wz + v.z), solids);

  // The lie of what is under it: the plane that fits best below its outline.
  let sx = 0, sz = 0, sh = 0, xx = 0, xz = 0, zz = 0, xh = 0, zh = 0;
  const count = points.length / 3;
  for (let i = 0; i < points.length; i += 3) {
    outward(rest, set(p, points[i], points[i + 1], points[i + 2]), q);
    const h = under(q);
    sx += q.x;
    sz += q.z;
    sh += h;
    xx += q.x * q.x;
    xz += q.x * q.z;
    zz += q.z * q.z;
    xh += q.x * h;
    zh += q.z * h;
  }
  xx -= (sx * sx) / count;
  xz -= (sx * sz) / count;
  zz -= (sz * sz) / count;
  xh -= (sx * sh) / count;
  zh -= (sz * sh) / count;
  // A little stiffness, or a twig's sideways lean would be made of nothing.
  const stiff = 1e-3 * (xx + zz) + 1e-9, a = xx + stiff, d = zz + stiff, det = a * d - xz * xz;
  let gx = (xh * d - zh * xz) / det, gz = (zh * a - xh * xz) / det;
  const steep = Math.hypot(gx, gz);
  if (steep > STEEPEST) {
    gx *= STEEPEST / steep;
    gz *= STEEPEST / steep;
  }
  turnOnto(rest, normalize({ x: -gx, y: 1, z: -gz }));

  // Then down until the first of it touches.
  let high = -Infinity, low = Infinity;
  for (let i = 0; i < points.length; i += 3) {
    outward(rest, set(p, points[i], points[i + 1], points[i + 2]), q);
    high = Math.max(high, under(q) - q.y);
    low = Math.min(low, q.y);
  }
  rest.height = high - Math.max(0, Math.min(DEEPEST, -low * BEDS));
  return rest;
}

/** How long a thing takes to fall so far, s, and how far it has come after `t`: weight against drag, as for an ant (`aero.ts`), straight down. */
const GRAVITY = 981;

/** The fastest it falls, cm/s: a leaf about a metre a second, a pebble several. */
export function fallSpeed(load: Load, airDensity: number): number {
  let wide = 0, long = 0;
  for (let i = 0; i < load.points.length; i += 3) {
    wide = Math.max(wide, Math.abs(load.points[i]));
    long = Math.max(long, Math.abs(load.points[i + 2]));
  }
  // mg and cm in, kg and m in the sum. It falls flat, as flat things do.
  const outline = Math.max(1e-8, Math.PI * wide * long * 1e-4 * 0.8);
  return Math.min(900, 100 * Math.sqrt((2 * load.mg * 1e-6 * 9.81) / (airDensity * outline)));
}

export const fallTime = (drop: number, fastest: number): number => {
  const x = (GRAVITY * Math.max(0, drop)) / (fastest * fastest);
  // acosh(e^x), which for a long fall is nearly x + ln 2.
  return (fastest / GRAVITY) * (x > 20 ? x + Math.LN2 : Math.acosh(Math.exp(x)));
};

export const fallen = (t: number, fastest: number): number => {
  const x = (GRAVITY * Math.max(0, t)) / fastest;
  return ((fastest * fastest) / GRAVITY) * (x > 20 ? x - Math.LN2 : Math.log(Math.cosh(x)));
};
