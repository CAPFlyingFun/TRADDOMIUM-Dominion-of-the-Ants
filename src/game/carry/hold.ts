/**
 * HOW A THING HANGS FROM HER JAWS.
 *
 * She holds it where she took hold of it, never by its middle, and at the angle
 * it lay to her (Joshua, in Thronemound: "it needs to grab onto where on that
 * object you actually connected on"). From there it is turned as little as will
 * do: round to the front if it lay to one side, up until it clears the ground, a
 * twig so that no end goes through her, and a leaf on edge over her head, as
 * leafcutters carry them.
 *
 * It is told in HER MOUTH'S FRAME: from between the tips of her jaws, x to her
 * side, y out of her back, z ahead, cm. The one who picks it up works it out and
 * the host passes it on, so everybody sees her hold it the same way.
 *
 * Pure.
 */
import { copy, normalize, set, v3, type Vec3 } from '../vec';
import { rotateAbout } from '../ants/turn';
import { inward, outward, type Load, type Place } from '../ground/load';
import { SCRAPS } from '../ground/scraps';
import { SCRAP, STICK } from '../ground/things';

export interface Hold {
  /** The thing's middle, from her mouth. */
  readonly at: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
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
/** How far a twig's end may point back past her, as a share of its length: just past square. */
const BACK = 0.17;
/** Her head, from between the tips of her jaws: how far back it begins and how high it is, body lengths. */
const HEAD = Object.freeze({ back: 0.05, top: 0.24 });
/** How far a leaf leans ahead from straight up, radians. */
const LEAN = 0.35;

const Y: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 }), X: Vec3 = Object.freeze({ x: 1, y: 0, z: 0 });
const a = v3(), b = v3(), across = v3();

/** Turn `v` about her up so that its level part comes to point `to` radians off straight ahead. */
function turnTo(v: Vec3, to: number): number {
  return to - Math.atan2(v.x, v.z);
}

/**
 * `grip`: where she has it, in the thing's own frame. `lay`: how it lies now. `mouthHeight`: her mouth over what she stands on, cm.
 */
export function holdOf(load: Load, grip: Vec3, lay: Pick<Place, 'up' | 'forward'>, her: Facing, mouthHeight: number, length: number): Hold {
  if (load.form >= SCRAP) return sail(load, grip, lay, her, mouthHeight, length);
  // As she sees it, before anything is turned.
  const up = inward(her, lay.up, v3()), forward = inward(her, lay.forward, v3());
  const own = { up, forward };
  const swing = (angle: number, about: Vec3): void => {
    rotateAbout(up, about, angle);
    rotateAbout(forward, about, angle);
  };
  if (load.form === STICK) {
    // Its two ends from her jaws. One that is only a stub may point anywhere.
    outward(own, set(a, 0, 0, 1), across);
    const reach = Math.max(...load.points.filter((_, i) => i % 3 === 2)), ahead = reach - grip.z, behind = reach + grip.z;
    const ends = [ahead, behind].map((far, i) => ({ far, x: across.x * (i === 0 ? 1 : -1), z: across.z * (i === 0 ? 1 : -1) })).filter((e) => e.far > length * 0.25);
    const level = Math.hypot(across.x, across.z);
    const worst = ends.sort((e, f) => e.z - f.z)[0];
    if (worst !== undefined && level > 0.1 && worst.z / level < -BACK) {
      const side = worst.x < 0 ? -1 : 1, square = Math.PI / 2 + Math.asin(BACK);
      swing(turnTo({ x: worst.x, y: 0, z: worst.z }, side * square), Y);
    }
  } else {
    // A pebble that lay to one side comes round to the front.
    outward(own, set(a, -grip.x, -grip.y, -grip.z), b);
    if (Math.hypot(b.x, b.z) > 1e-4) swing(turnTo(b, 0), Y);
  }

  // Up until it clears the ground, and no further than it has to.
  const floor = CLEAR * length - mouthHeight, { points } = load;
  const lowest = (): number => {
    let low = Infinity;
    for (let i = 0; i < points.length; i += 3) low = Math.min(low, outward(own, set(a, points[i] - grip.x, points[i + 1] - grip.y, points[i + 2] - grip.z), b).y);
    return low;
  };
  // Nose up is a turn the other way about her side.
  swing(-TIP.least, X);
  for (let tipped = TIP.least; tipped < TIP.most && lowest() < floor; tipped += TIP.step) swing(-TIP.step, X);
  outward(own, grip, b);
  return { at: v3(-b.x, -b.y, -b.z - BITE * length), up: normalize(up), forward: normalize(forward) };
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
  return { at: v3(-b.x, -b.y, -b.z - BITE * length), up, forward };
}
