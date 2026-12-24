/**
 * HOW A THING HANGS FROM HER JAWS.
 *
 * She holds it where she took hold of it, never by its middle (Joshua, in
 * Thronemound: "it needs to grab onto where on that object you actually connected
 * on"), and turned as little as will do.
 *
 * HER JAWS CLOSE FROM SIDE TO SIDE and no other way, so the thin way through a
 * thing must lie between them. A twig lying straight across her can't be had like
 * that: she turns and tilts her head, half way, and swings the twig the other
 * half, to about 45 degrees (Joshua, 2026-12-24). A flat pebble is had by its
 * edges the same way, and a leaf goes on edge over her head, as leafcutters carry
 * them. And all of it is tipped up until it clears the ground.
 *
 * It is told in HER MOUTH'S FRAME, which turns with her head: from between the
 * tips of her jaws, x to her side, y out of her back, z ahead, cm. The one who
 * picks it up works it out and the host passes it on, so everybody sees her hold
 * it the same way.
 *
 * Pure.
 */
import { copy, normalize, set, v3, type Vec3 } from '../vec';
import { carry, rotateAbout, square } from '../ants/turn';
import { inward, outward, type Load, type Place } from '../ground/load';
import { SCRAPS } from '../ground/scraps';
import { SCRAP, STICK } from '../ground/things';

export interface Hold {
  /** The thing's middle, from her mouth. */
  readonly at: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
  /** How her head is turned, to her left, and tilted, left side up, rad. */
  readonly yaw: number;
  readonly roll: number;
}

/** Her own directions, unit, in the world. */
export interface Facing {
  readonly up: Vec3;
  readonly forward: Vec3;
}

/** How far a thing is held clear of the ground, and how deep her jaws bite on it, body lengths. */
const CLEAR = 0.07, BITE = 0.02;
/** The least and the most it is tipped up, radians. */
const TIP = Object.freeze({ least: 0.12, most: 1.3, step: 0.05 });
/** Joshua's 45 degrees: how far her head tilts, how far off straight ahead a twig is held at the most, and the most it is tipped up, rad. */
export const HALF = Math.PI / 4;
const STICK_UP = Object.freeze({ least: 0.03, most: 0.42 });
/** What of a twig sticks out behind her jaws counts, a body length of it, against turning it a radian more. */
const BEHIND = 0.35;
/** With more of it than this behind her jaws, body lengths, it can't lie straight ahead: it would go through her. Then it is always the full 45 degrees. */
const STUB = 0.12;
/** A pebble whose thinnest way is less than this of its next is flat. */
const FLAT = 0.8;
/** Her head, from between the tips of her jaws: how far back it begins and how high it is, body lengths. */
const HEAD = Object.freeze({ back: 0.05, top: 0.24 });
/** How far a leaf leans ahead from straight up, radians. */
const LEAN = 0.35;

const Y: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 }), X: Vec3 = Object.freeze({ x: 1, y: 0, z: 0 }), Z: Vec3 = Object.freeze({ x: 0, y: 0, z: 1 });
const a = v3(), b = v3(), across = v3();

/**
 * `grip`: where she has it, in the thing's own frame. `lay`: how it lies now. `mouthHeight`: her mouth over what she stands on, cm.
 */
export function holdOf(load: Load, grip: Vec3, lay: Pick<Place, 'up' | 'forward'>, her: Facing, mouthHeight: number, length: number): Hold {
  if (load.form >= SCRAP) return sail(load, grip, lay, her, mouthHeight, length);
  if (load.form === STICK) return pole(load, grip, lay, her, mouthHeight, length);
  // As she sees it, before anything is turned.
  const up = inward(her, lay.up, v3()), forward = inward(her, lay.forward, v3()), own = { up, forward };
  const swing = (angle: number, about: Vec3): void => {
    rotateAbout(up, about, angle);
    rotateAbout(forward, about, angle);
  };
  // A pebble that lay to one side comes round to the front.
  outward(own, set(a, -grip.x, -grip.y, -grip.z), b);
  if (Math.hypot(b.x, b.z) > 1e-4) swing(-Math.atan2(b.x, b.z), Y);

  // A flat one leans half way over, and her head the other half, so that its thin way is between her jaws.
  let roll = 0;
  const thin = thinWay(load);
  if (thin !== null) {
    outward(own, thin, across);
    // On edge already, it is had as it is.
    if (Math.abs(across.x) < Math.cos(HALF)) {
      const lean = across.x * across.y > 0 ? -1 : 1;
      swing(lean * HALF, Z);
      outward(own, thin, across);
      roll = across.x * across.y > 0 ? HALF : -HALF;
    }
  }

  // Up until it clears the ground, and no further than it has to. Nose up is a turn the other way about her side.
  const floor = CLEAR * length - mouthHeight, { points } = load;
  const lowest = (): number => {
    let low = Infinity;
    for (let i = 0; i < points.length; i += 3) low = Math.min(low, outward(own, set(a, points[i] - grip.x, points[i + 1] - grip.y, points[i + 2] - grip.z), b).y);
    return low;
  };
  swing(-TIP.least, X);
  for (let tipped = TIP.least; tipped < TIP.most && lowest() < floor; tipped += TIP.step) swing(-TIP.step, X);
  return inMouth(own, grip, 0, roll, length);
}

/** From her body's frame to the one that turns with her head. */
function inMouth({ up, forward }: Pick<Place, 'up' | 'forward'>, grip: Vec3, yaw: number, roll: number, length: number): Hold {
  for (const v of [up, forward]) {
    rotateAbout(v, Y, -yaw);
    rotateAbout(v, Z, -roll);
  }
  normalize(up);
  normalize(forward);
  outward({ up, forward }, grip, b);
  return { at: v3(-b.x, -b.y, -b.z - BITE * length), up, forward, yaw, roll };
}

/** The way a flat pebble is thinnest, in its own frame, or null for a round one. */
export function thinWay({ pieces: d }: Load): Vec3 | null {
  const sizes = [0, 3, 6].map((o) => Math.hypot(d[o], d[o + 1], d[o + 2])), sorted = [...sizes].sort((p, q) => p - q);
  if (sorted[0] > sorted[1] * FLAT) return null;
  const k = sizes.indexOf(sorted[0]);
  return v3(+(k === 0), +(k === 1), +(k === 2));
}

/**
 * A twig points ahead, and to the side it lay on by 45 degrees at the most, or by just that when she has it by the middle. It goes up as far as its other end, behind her jaws,
 * leaves room for. How far her head turns follows from the two: it tilts, and then turns until her jaws close square across it.
 */
function pole(load: Load, grip: Vec3, lay: Pick<Place, 'up' | 'forward'>, her: Facing, mouthHeight: number, length: number): Hold {
  const up = inward(her, lay.up, v3()), forward = inward(her, lay.forward, v3());
  let reach = 0, thick = 0;
  for (let i = 0; i < load.points.length; i += 3) reach = Math.max(reach, load.points[i + 2]);
  for (let i = 0; i < load.points.length; i += 3) if (Math.abs(load.points[i + 2] - grip.z) < reach) thick = Math.max(thick, Math.abs(load.points[i + 1]));
  // Which end goes ahead: the one that needn't be swung far, and rather the long one.
  let best = Infinity, way = 1, angle = 0;
  for (const end of [1, -1]) {
    const lies = Math.atan2(forward.x * end, forward.z * end), back = reach + end * grip.z;
    const held = back > STUB * length ? (lies < 0 ? -HALF : HALF) : Math.min(HALF, Math.max(-HALF, lies));
    const cost = Math.abs(lies - held) + (BEHIND * back) / length;
    if (cost >= best) continue;
    best = cost;
    way = end;
    angle = held;
  }
  const behind = Math.max(1e-3, reach + way * grip.z), room = Math.max(0, mouthHeight - thick);
  const rise = Math.min(STICK_UP.most, Math.max(STICK_UP.least, Math.asin(Math.min(1, room / behind))));
  // Straight ahead her jaws have it as they are.
  const roll = -angle, yaw = angle + Math.asin(Math.max(-1, Math.min(1, Math.tan(roll) * Math.tan(rise))));
  // There by the shortest way from how it lies.
  set(across, forward.x * way, forward.y * way, forward.z * way);
  set(b, Math.sin(angle) * Math.cos(rise), Math.sin(rise), Math.cos(angle) * Math.cos(rise));
  const to = v3(b.x, b.y, b.z), from = v3(across.x, across.y, across.z);
  carry(up, from, to, Y);
  set(forward, to.x * way, to.y * way, to.z * way);
  square(up, forward, Y);
  return inMouth({ up, forward }, grip, yaw, roll, length);
}

/** A turn in the leaf's own plane is tried this finely, rad, and to this far either way. */
const SPIN = Object.freeze({ step: 0.1, most: 1.4 });
/** What a centimetre along the rim from where she took it counts, against a centimetre into her head or the ground. */
const REGRIP = 0.03;

/**
 * A leaf goes on edge, right over her middle. There it must neither drag a corner on the ground nor cut into her head, and by
 * the middle of a long straight side it would do one or the other. So she may shift her hold along the rim, as little as will do.
 */
function sail(load: Load, grip: Vec3, lay: Pick<Place, 'up' | 'forward'>, her: Facing, mouthHeight: number, length: number): Hold {
  const { points } = load, { rim } = SCRAPS[load.form - SCRAP], face = inward(her, lay.up, a).x < 0 ? -1 : 1;
  const floor = CLEAR * length - mouthHeight, back = HEAD.back * length, top = HEAD.top * length;
  let least = Infinity, tilt = 0;
  const by = copy(v3(), grip);
  // Its flat goes to her side, so that the rest is a flat sum, seen from that side.
  for (let r = -1; r < rim.length; r += 1) {
    const gx = r < 0 ? grip.x : points[rim[r] * 3], gz = r < 0 ? grip.z : points[rim[r] * 3 + 2], gy = r < 0 ? grip.y : points[rim[r] * 3 + 1];
    // From the rim to its middle: that way goes up, leaning a little ahead.
    const rise = Math.atan2(-gx * face, -gz) - LEAN, moved = Math.hypot(gx - grip.x, gy - grip.y, gz - grip.z) * REGRIP;
    for (let k = 0; k * SPIN.step <= SPIN.most && moved < least; k = k > 0 ? -k : 1 - k) {
      const angle = rise + k * SPIN.step, sin = Math.sin(angle), cos = Math.cos(angle);
      // A turn is no worse than what it is meant to spare, but of two that will do the smaller is taken.
      let worst = 0;
      for (let i = 0; i < points.length && worst + moved < least; i += 3) {
        const u = (points[i] - gx) * face, w = points[i + 2] - gz, y = w * cos + u * sin, z = -w * sin + u * cos;
        worst = Math.max(worst, floor - y, Math.min(-back - z, top - y));
      }
      const cost = worst + moved + Math.abs(k) * 1e-4;
      if (cost >= least) continue;
      least = cost;
      tilt = angle;
      set(by, gx, gy, gz);
    }
  }
  // The thing's own y to her side, its z up at the turn found.
  const up = v3(face, 0, 0), forward = v3(0, Math.cos(tilt), -Math.sin(tilt));
  outward({ up, forward }, by, b);
  return { at: v3(-b.x, -b.y, -b.z - BITE * length), up, forward, yaw: 0, roll: 0 };
}
