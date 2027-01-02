/**
 * WHERE ITS FEET ARE. A foot that bears weight is a place in the WORLD and stays there, whatever the body over it does, so it can't slide. When its turn comes it is lifted, carried over and set down where it will be needed
 * next: half a step ahead of its place under the body, by how fast that is going and turning just then, and on whatever really is there: soil, a pebble, the edge of a leaf (`Floor`).
 *
 * WHOSE TURN IT IS goes by the way it has made and not by the clock: two sets of legs take turns, four and four for the spider and three and three for the beetle, those of one set a little one after another. Faster it takes
 * longer steps, and more of them. No leg goes to and fro more often than `quickest` times a second, or it would be a blur: past that its feet touch the ground for a shorter time, as a running animal's do, and still don't slide.
 *
 * Besides its turn, a leg steps when it is stretched too far, and when the animal has come to rest and stands awkwardly. A leg that is wanted in the air, to threaten or to leap, is `FREE`: then where it is goes with the body.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { set, type Vec3 } from '../vec';
import { hipOf, type LegPlan, type Rig } from './rig';

/** Where an animal is in the world, x = wx, y = height, z = wz, its own three ways, and how many times as big as in the plan it is. */
export interface Frame {
  readonly at: Vec3;
  readonly x: Vec3;
  readonly y: Vec3;
  readonly z: Vec3;
  size: number;
}

/** Where a spot of its plan is in the world. */
export function placed({ at, x, y, z, size }: Frame, p: ArrayLike<number>, o: number, out: Vec3): Vec3 {
  const a = p[o] * size, b = p[o + 1] * size, c = p[o + 2] * size;
  return set(out, at.x + x.x * a + y.x * b + z.x * c, at.y + x.y * a + y.y * b + z.y * c, at.z + x.z * a + y.z * b + z.z * c);
}
/** The same for a way: no place in it, only a direction. */
export function facing({ x, y, z }: Frame, r: ArrayLike<number>, o: number, out: Vec3): Vec3 {
  const a = r[o], b = r[o + 1], c = r[o + 2];
  return set(out, x.x * a + y.x * b + z.x * c, x.y * a + y.y * b + z.y * c, x.z * a + y.z * b + z.z * c);
}

export interface GaitPlan {
  /** How far a foot gets ahead of its place under the body or behind it: slowly, and at full pace, cm. */
  readonly reach: readonly [number, number];
  /** At this pace the steps are as long as they get, cm/s. */
  readonly full: number;
  /** For what share of a stride a foot stands: slowly, and at full pace. */
  readonly stands: readonly [number, number];
  /** Strides a second at the most. */
  readonly quickest: number;
  /** How high a foot is lifted: slowly, and at full pace, cm. */
  readonly lifts: readonly [number, number];
  /** Seconds a step takes at the least and at the most. */
  readonly takes: readonly [number, number];
  /** Turning on the spot by a radian is like so much of the way, cm. */
  readonly arm: number;
  /** From the skin of its sole to the end of the bone in it, cm. */
  readonly sole: number;
  /** No foot that comes down from high up, or has to go elsewhere, goes faster than this, cm/s at its size. Left out: `QUICK`. */
  readonly quick?: number;
}

/**
 * What is wanted of each leg, nine numbers: how free it is (over a half: in the air), where its foot is then (x, y, z in its own frame), how far its place on the ground is moved (to the left, ahead), how much steeper its
 * last piece stands, rad, how many seconds its next step takes, 0 being as long as usual, and how much farther the plane it bends in is turned over toward behind (`LegPlan.bows`), rad.
 */
export const WISH = 9;
export const W = Object.freeze({ free: 0, x: 1, y: 2, z: 3, left: 4, ahead: 5, steep: 6, takes: 7, bows: 8 });

/** What a foot is at. */
export const STANDS = 0, STEPS = 1, FREE = 2;

/** How it goes about it, for all its feet. */
export interface Manner {
  readonly calm: boolean;
  readonly holds: boolean;
  readonly stops: boolean;
}

/** So deep in something, cm, the way out is looked for from above, and from so high. */
const DEEP = 0.06, OVER = 0.4;
/** Good enough: so near to the skin of it, cm. */
const NEAR = 0.002;

/** Whatever there is to stand on, asked for one foot at a time. */
export class Floor {
  /** What was found last, and the way out of it. */
  x = 0;
  y = 0;
  z = 0;
  nx = 0;
  ny = 1;
  nz = 0;
  /** How often it was asked, for whoever counts. */
  asked = 0;
  private readonly hit = newHit();
  private readonly spot = { wx: 0, wz: 0 };

  /** `sparse`: there is something to stand on only here and there, as in a web. */
  constructor(private readonly surface: Pick<SurfaceWorld, 'nearest'>, readonly sparse = false) {}

  /** How far the nearest surface is from there, cm. Less than 0: inside it. */
  gap(x: number, y: number, z: number): number {
    const { spot, hit } = this;
    spot.wx = x;
    spot.wz = z;
    this.asked += 1;
    this.surface.nearest(spot as unknown as WorldPoint, y, hit);
    this.nx = hit.normal.x;
    this.ny = hit.normal.y;
    this.nz = hit.normal.z;
    return hit.distance;
  }

  /** Put a point onto what is there, no farther off than `most`, cm. `up`: the side to come from where it is deep in something. False: there is nothing. */
  find(x: number, y: number, z: number, up: Vec3, most: number): boolean {
    let d = this.gap(x, y, z);
    if (d < -DEEP) {
      const rise = OVER - d, all = rise + most;
      x += up.x * rise;
      y += up.y * rise;
      z += up.z * rise;
      for (let i = 0, far = 0; i < 9; i += 1) {
        d = this.gap(x, y, z);
        if (d < NEAR * 2) break;
        if (far + d > all) return false;
        far += d;
        x -= up.x * d;
        y -= up.y * d;
        z -= up.z * d;
      }
    } else if (d > most) return false;
    for (let i = 0; i < 3; i += 1) {
      x -= this.nx * d;
      y -= this.ny * d;
      z -= this.nz * d;
      if (Math.abs(d) < NEAR || i === 2) break;
      d = this.gap(x, y, z);
    }
    this.x = x;
    this.y = y;
    this.z = z;
    return true;
  }
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Farther than this in one frame, its own lengths, it was put there. */
const JUMPS = 2.2;
/** How quickly it takes notice of a change of pace, s. */
const NOTICES = 0.045;
/** Slower than this, cm/s, it stands. After so many seconds it sets its feet right, one at a time and with a moment between. */
const STILL = 0.25, SETTLES = 0.16, BETWEEN = 0.07;
/** Farther from its place than this share of a slow step's reach a foot is set right. Standing about, it moves one a little every so many seconds, from and to. And no two steps are quite alike: by so much of that reach. */
const AWRY = 0.55, SHIFTS = [2.2, 6.5] as const, ODD = 0.3;
/** Pulled longer than this share of it a leg lets go of the ground, but not with half of them in the air already; and at the second there is no more holding on. No foot is dragged farther from its place than so many times a quick step's reach. */
const TAUT = 0.94, AT_ITS_END = 0.985, DRAGS = 1.7;
/** So many times as long as a step takes a foot waits for its leg to reach where it is to stand. */
const TOO_LATE = 1.8;
/** A foot looks this far for something to stand on, as a share of its leg. */
const LOOKS = 0.75;
/** Where there is something only here and there no foot goes nearer to the middle of the body for it than this, cm, and none stretches farther for it than this share of its leg: it is to stay there. */
const OWN_SIDE = 0.08, EASY = 0.9;
/** And one that has found something there is content with being so many times as far from its place. */
const CONTENT = 3;
/** How quickly a leg in the air goes where it is wanted, s. */
const GETS_THERE = 0.055;
/** From this share of the way on a foot in the air goes for the very spot it was meant for. When that has turned out to be farther off than so many times a slow step's reach, it sets out anew from where it is, and goes no faster than this, cm/s at its size, if `GaitPlan` doesn't say. */
const SURE = 0.55, ELSEWHERE = 0.6, QUICK = 14;

export class Feet {
  /** Where the end of every foot is, x, y, z in the world. */
  readonly at: Float64Array;
  /** What each is at. */
  readonly mode: Uint8Array;
  /** The way out of what each stands on, or is about to. */
  readonly out: Float64Array;
  /** Strides made so far. */
  cycle: number;
  /** How fast it goes, cm/s at its own size, ahead and to its left, and how fast it turns to its left, rad/s. */
  ahead = 0;
  aside = 0;
  spin = 0;
  /** 0 standing .. 1 going. */
  going = 0;
  private readonly from: Float64Array;
  private readonly to: Float64Array;
  /** How far each has come on its step, 0..1, how many seconds that takes, and whether it knows for good where it is going. */
  private readonly s: Float64Array;
  private readonly lasts: Float64Array;
  private readonly sure: Uint8Array;
  /** Where one in the air is, in the animal's own frame. And where its hips are just now, in the same. */
  private readonly own: Float64Array;
  private readonly hips: Float64Array;
  private readonly seen: Vec3 = { x: 0, y: 0, z: 0 };
  /** How far beside its place each stands. */
  private readonly odd: Float64Array;
  /** How far beside where it was wanted there was something for it, to the left and ahead, where there isn't something everywhere (`Floor.sparse`). There it is content to stand. */
  private readonly miss: Float64Array;
  private readonly wasAt: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly wasZ: Vec3 = { x: 0, y: 0, z: 1 };
  private known = false;
  /** Seconds it has stood, until the next foot may be set right, and until it shifts one for no reason. */
  private still = 0;
  private wait = 0;
  private shift: number;
  /** Steps taken, for the small differences between them. */
  private count = 0;
  /** As they are at its pace now: how far a foot gets from its place, half the time it stands, s, and how high it is lifted. */
  private reach = 0;
  private stance = 0;
  private lift = 0;

  /** `seed`: a whole number that says whose feet they are. `long`: its body's length, cm. */
  constructor(readonly legs: readonly LegPlan[], private readonly gait: GaitPlan, private readonly long: number, private readonly seed: number) {
    const n = legs.length;
    this.at = new Float64Array(n * 3);
    this.out = new Float64Array(n * 3);
    this.from = new Float64Array(n * 3);
    this.to = new Float64Array(n * 3);
    this.own = new Float64Array(n * 3);
    this.hips = new Float64Array(n * 3);
    this.odd = new Float64Array(n * 2);
    this.miss = new Float64Array(n * 2);
    this.s = new Float64Array(n);
    this.lasts = new Float64Array(n).fill(0.1);
    this.sure = new Uint8Array(n);
    this.mode = new Uint8Array(n);
    this.cycle = stableHash(seed, 0, 3);
    this.shift = mix(SHIFTS[0], SHIFTS[1], stableHash(seed, 0, 4));
  }

  /** It has been out of sight for a while: every foot goes to its place at once, next time. */
  forget(): void {
    this.known = false;
  }

  /**
   * Once a frame, when its body is in its place (`rig`) and before its legs bend. `wish`: what is wanted of each leg (`WISH`). `calm`: it stands about with nothing to do. `holds`: no foot leaves the ground but one that is
   * wanted free, as when all of them push it off. `stops`: it is where it wanted to be, however fast it came there, and its feet are set down round it and not farther on.
   */
  step(f: Frame, rig: Rig, floor: Floor, wish: Float64Array, dt: number, { calm, holds, stops }: Manner): void {
    const { legs, mode, gait, at, to, own } = this, jumped = this.watch(f, dt);
    if (stops) this.ahead = this.aside = this.spin = 0;
    for (let i = 0; i < legs.length; i += 1) hipOf(rig, legs[i], this.hips, i * 3);
    // How long its steps are and how often it takes one, by how fast it is.
    const pace = Math.sqrt(this.ahead * this.ahead + this.aside * this.aside) + Math.abs(this.spin) * gait.arm, fast = Math.min(1, pace / gait.full);
    this.reach = mix(gait.reach[0], gait.reach[1], fast);
    this.lift = mix(gait.lifts[0], gait.lifts[1], fast);
    let stands = mix(gait.stands[0], gait.stands[1], fast), rate = (pace * stands) / (2 * this.reach);
    if (rate > gait.quickest) {
      rate = gait.quickest;
      stands = (2 * this.reach * rate) / pace;
    }
    const moves = pace > STILL && !holds, was = this.cycle, takes = moves ? Math.min(gait.takes[1], Math.max(gait.takes[0], (1 - stands) / rate)) : gait.takes[1];
    if (moves) this.cycle += rate * dt;
    this.stance = moves ? (0.5 * stands) / rate : 0;
    this.still = moves ? 0 : this.still + dt;
    this.going += ((moves ? 1 : 0) - this.going) * (1 - Math.exp(-dt / 0.08));

    let up = 0;
    for (let i = 0; i < legs.length; i += 1) if (mode[i] === STEPS) up += 1;
    for (let i = 0; i < legs.length; i += 1) {
      const leg = legs[i], o = i * 3, w = i * WISH;
      if (jumped) {
        this.place(i, f, floor, wish, 0);
        for (let c = 0; c < 3; c += 1) at[o + c] = to[o + c];
        mode[i] = STANDS;
      }
      if (wish[w + W.free] > 0.5) {
        if (mode[i] !== FREE) {
          mode[i] = FREE;
          this.toOwn(i, f);
          if (jumped) for (let c = 0; c < 3; c += 1) own[o + c] = wish[w + W.x + c];
        }
        const k = 1 - Math.exp(-dt / GETS_THERE);
        for (let c = 0; c < 3; c += 1) own[o + c] += (wish[w + W.x + c] - own[o + c]) * k;
        this.toWorld(i, f);
        continue;
      }
      const own4 = wish[w + W.takes];
      if (mode[i] === FREE) this.begin(i, f, floor, wish, own4 > 0 ? own4 : gait.takes[1] * 0.75);
      else if (mode[i] === STANDS) {
        const phase = leg.set * 0.5 + leg.late;
        // However firmly it holds on, a leg at its end has to let go.
        if ((moves && Math.floor(this.cycle + phase) > Math.floor(was + phase)) || this.isTaut(i, f, wish, holds ? legs.length : up)) {
          this.begin(i, f, floor, wish, own4 > 0 ? own4 : takes);
          up += 1;
        }
      }
      if (mode[i] === STEPS) this.carry(i, f, floor, wish, dt);
    }
    this.wait = Math.max(0, this.wait - dt);
    if (!moves && !holds && this.still > SETTLES && up === 0) this.settle(f, floor, wish, dt, calm);
  }

  /** How fast it goes and turns, by where it has got to. True: it hasn't walked there, it was put there. */
  private watch({ at: a, x, z, size }: Frame, dt: number): boolean {
    const { wasAt, wasZ } = this, dx = a.x - wasAt.x, dy = a.y - wasAt.y, dz = a.z - wasAt.z, jumped = !this.known || Math.sqrt(dx * dx + dy * dy + dz * dz) > JUMPS * this.long * size;
    if (jumped) {
      this.ahead = this.aside = this.spin = this.going = 0;
      this.still = SETTLES;
    } else if (dt > 0) {
      const k = 1 - Math.exp(-dt / NOTICES), per = 1 / (dt * size), s = wasZ.x * x.x + wasZ.y * x.y + wasZ.z * x.z, c = wasZ.x * z.x + wasZ.y * z.y + wasZ.z * z.z;
      this.ahead += ((dx * z.x + dy * z.y + dz * z.z) * per - this.ahead) * k;
      this.aside += ((dx * x.x + dy * x.y + dz * x.z) * per - this.aside) * k;
      this.spin += (Math.atan2(-s, c) / dt - this.spin) * k;
    }
    this.known = true;
    wasAt.x = a.x;
    wasAt.y = a.y;
    wasAt.z = a.z;
    wasZ.x = z.x;
    wasZ.y = z.y;
    wasZ.z = z.z;
    return jumped;
  }

  /** How far a leg is stretched to its foot, a share of its length, with where that is in the animal's own frame left in `seen`. */
  private stretch(i: number, { at: a, x, y, z, size }: Frame): number {
    const { hips, legs, at, seen } = this, { long: [la, lb, lc] } = legs[i], o = i * 3, dx = at[o] - a.x, dy = at[o + 1] - a.y, dz = at[o + 2] - a.z;
    seen.x = (dx * x.x + dy * x.y + dz * x.z) / size;
    seen.y = (dx * y.x + dy * y.y + dz * y.z) / size;
    seen.z = (dx * z.x + dy * z.y + dz * z.z) / size;
    return Math.hypot(seen.x - hips[o], seen.y - hips[o + 1], seen.z - hips[o + 2]) / (la + lb + lc);
  }

  /** Is that leg pulled so far that it has to let go? */
  private isTaut(i: number, f: Frame, wish: Float64Array, up: number): boolean {
    const { legs, gait, seen, miss } = this, { foot, side } = legs[i], w = i * WISH, far = this.stretch(i, f);
    if (far > AT_ITS_END) return true;
    return up * 2 < legs.length && (far > TAUT || Math.hypot(seen.x - foot[0] - wish[w + W.left] - miss[i * 2], seen.z - foot[1] - wish[w + W.ahead] - miss[i * 2 + 1]) > gait.reach[1] * DRAGS || seen.x * side < 0.02);
  }

  /** Off the ground, and on its way to where it is needed next. */
  private begin(i: number, f: Frame, floor: Floor, wish: Float64Array, takes: number): void {
    const { from, to, at, odd, seed, gait } = this, o = i * 3, most = ODD * gait.reach[0], hung = this.mode[i] === FREE;
    for (let c = 0; c < 3; c += 1) from[o + c] = at[o + c];
    this.count += 1;
    odd[i * 2] = (stableHash(seed, this.count, 11) - 0.5) * most;
    odd[i * 2 + 1] = (stableHash(seed, this.count, 12) - 0.5) * most;
    this.mode[i] = STEPS;
    this.s[i] = 0;
    this.sure[i] = 0;
    this.place(i, f, floor, wish, takes);
    this.lasts[i] = takes;
    // One that comes down from high up takes its time.
    if (hung) this.lasts[i] = Math.max(takes, Math.hypot(to[o] - from[o], to[o + 1] - from[o + 1], to[o + 2] - from[o + 2]) / ((gait.quick ?? QUICK) * f.size));
  }

  /** Where foot `i` is to stand in so many seconds, into `to`. */
  private place(i: number, { at: a, x, y, z, size }: Frame, floor: Floor, wish: Float64Array, seconds: number): void {
    const { to, out, odd, miss, stance, ahead, aside, hips } = this, { long: [la, lb, lc], foot, side } = this.legs[i], { sole } = this.gait, o = i * 3, w = i * WISH, long = la + lb + lc, hipX = hips[o], hipY = hips[o + 1], hipZ = hips[o + 2];
    // By then the body has come so far and turned so much; and while the foot stands there as much again, half of it before the foot is right under its place.
    const later = seconds + stance, turn = Math.max(-0.7, Math.min(0.7, this.spin * later)), c = Math.cos(turn), s = Math.sin(turn);
    const px = foot[0] + wish[w + W.left] + odd[i * 2], pz = foot[1] + wish[w + W.ahead] + odd[i * 2 + 1], bx = aside * seconds, bz = ahead * seconds;
    let ox = px * c + pz * s + bx + aside * stance, oz = pz * c - px * s + bz + ahead * stance, found = false;
    const wx = ox, wz = oz;
    miss[i * 2] = miss[i * 2 + 1] = 0;
    for (let tries = 0; tries < 3; tries += 1) {
      if (floor.find(a.x + (x.x * ox + z.x * oz) * size, a.y + (x.y * ox + z.y * oz) * size, a.z + (x.z * ox + z.z * oz) * size, y, LOOKS * long * size)) {
        found = true;
        // On its sole, and not on the bone in it.
        to[o] = floor.x + floor.nx * sole * size;
        to[o + 1] = floor.y + floor.ny * sole * size;
        to[o + 2] = floor.z + floor.nz * sole * size;
        out[o] = floor.nx;
        out[o + 1] = floor.ny;
        out[o + 2] = floor.nz;
        // Can it get there from where its hip will be? Else it is set down nearer in.
        const dx = to[o] - a.x, dy = to[o + 1] - a.y, dz = to[o + 2] - a.z;
        const hx = (dx * x.x + dy * x.y + dz * x.z) / size - bx - hipX, hy = (dx * y.x + dy * y.y + dz * y.z) / size - hipY, hz = (dx * z.x + dy * z.y + dz * z.z) / size - bz - hipZ;
        if (hx * hx + hy * hy + hz * hz < ((floor.sparse ? EASY : TAUT) * long) ** 2) {
          if (!floor.sparse) return;
          // What it has found on the other side of the body is nothing for that leg.
          const ownX = hx + bx + hipX;
          if (ownX * side > OWN_SIDE) {
            miss[i * 2] = ownX - wx;
            miss[i * 2 + 1] = hz + bz + hipZ - wz;
            return;
          }
        }
        if (floor.sparse) found = false;
      }
      ox = mix(ox, bx + hipX, 0.35);
      oz = mix(oz, bz + hipZ, 0.35);
    }
    if (found) return;
    // There is nothing to stand on: it hangs, a little lower than the ground should be. In a web that is where it was wanted.
    if (floor.sparse) {
      ox = wx;
      oz = wz;
    }
    const drop = 0.12 * long;
    to[o] = a.x + (x.x * ox + z.x * oz - y.x * drop) * size;
    to[o + 1] = a.y + (x.y * ox + z.y * oz - y.y * drop) * size;
    to[o + 2] = a.z + (x.z * ox + z.z * oz - y.z * drop) * size;
    out[o] = y.x;
    out[o + 1] = y.y;
    out[o + 2] = y.z;
  }

  /** One more moment of its way through the air. */
  private carry(i: number, f: Frame, floor: Floor, wish: Float64Array, dt: number): void {
    const { s, lasts, sure, at, from, to, mode, out, gait } = this, o = i * 3;
    s[i] += dt / lasts[i];
    let t = Math.min(1, s[i]), go = t * t * (3 - 2 * t);
    // Half way there it looks once more: the body may be going elsewhere than it seemed. From where it is just now it goes on without a jerk.
    if (sure[i] === 0 && t >= SURE) {
      sure[i] = 1;
      const wasX = to[o], wasY = to[o + 1], wasZ = to[o + 2], x = mix(from[o], wasX, go), y = mix(from[o + 1], wasY, go), z = mix(from[o + 2], wasZ, go), left = (1 - t) * lasts[i];
      this.place(i, f, floor, wish, left);
      const off = Math.hypot(to[o] - wasX, to[o + 1] - wasY, to[o + 2] - wasZ) / f.size;
      if (off > ELSEWHERE * gait.reach[0]) {
        for (let c = 0; c < 3; c += 1) from[o + c] = at[o + c];
        lasts[i] = Math.max(gait.takes[0], left, off / (gait.quick ?? QUICK));
        s[i] = dt / lasts[i];
        t = Math.min(1, s[i]);
        go = t * t * (3 - 2 * t);
      } else if (t < 1) {
        from[o] = (x - to[o] * go) / (1 - go);
        from[o + 1] = (y - to[o + 1] * go) / (1 - go);
        from[o + 2] = (z - to[o + 2] * go) / (1 - go);
      }
    }
    if (t >= 1) {
      for (let c = 0; c < 3; c += 1) at[o + c] = to[o + c];
      // It is down as soon as its leg is long enough for that: the body may still be on its way there. If that takes too long the foot goes somewhere else.
      if (this.stretch(i, f) <= AT_ITS_END) mode[i] = STANDS;
      else if (s[i] > TOO_LATE) this.begin(i, f, floor, wish, lasts[i]);
      return;
    }
    // It goes up off what it stood on, and comes down onto what it is going to stand on.
    const high = 4 * t * (1 - t) * this.lift * f.size, { y } = f;
    at[o] = mix(from[o], to[o], go) + mix(y.x, out[o], t) * high;
    at[o + 1] = mix(from[o + 1], to[o + 1], go) + mix(y.y, out[o + 1], t) * high;
    at[o + 2] = mix(from[o + 2], to[o + 2], go) + mix(y.z, out[o + 2], t) * high;
  }

  /** It has come to rest: whichever foot stands farthest from its place is set right, and then the next. With all of them well and nothing to do it moves one a little now and then. */
  private settle(f: Frame, floor: Floor, wish: Float64Array, dt: number, calm: boolean): void {
    const { at: a, x, z, size } = f, { gait, legs, at, mode, miss } = this;
    let worst = -1, most = AWRY * gait.reach[0] * (floor.sparse ? CONTENT : 1);
    for (let i = 0; i < legs.length; i += 1) {
      if (mode[i] !== STANDS) continue;
      const { foot } = legs[i], o = i * 3, w = i * WISH, dx = at[o] - a.x, dy = at[o + 1] - a.y, dz = at[o + 2] - a.z;
      const off = Math.hypot((dx * x.x + dy * x.y + dz * x.z) / size - foot[0] - wish[w + W.left] - miss[i * 2], (dx * z.x + dy * z.y + dz * z.z) / size - foot[1] - wish[w + W.ahead] - miss[i * 2 + 1]);
      if (off <= most) continue;
      most = off;
      worst = i;
    }
    if (worst >= 0) {
      if (this.wait > 0) return;
      const own = wish[worst * WISH + W.takes];
      this.begin(worst, f, floor, wish, own > 0 ? own : gait.takes[1]);
      this.wait = BETWEEN;
      return;
    }
    if (!calm) return;
    this.shift -= dt;
    if (this.shift > 0) return;
    const i = Math.floor(stableHash(this.seed, this.count, 21) * legs.length);
    if (mode[i] === STANDS) this.begin(i, f, floor, wish, gait.takes[1] * 1.3);
    this.shift = mix(SHIFTS[0], SHIFTS[1], stableHash(this.seed, this.count, 22));
  }

  private toOwn(i: number, { at: a, x, y, z, size }: Frame): void {
    const { at, own } = this, o = i * 3, dx = at[o] - a.x, dy = at[o + 1] - a.y, dz = at[o + 2] - a.z;
    own[o] = (dx * x.x + dy * x.y + dz * x.z) / size;
    own[o + 1] = (dx * y.x + dy * y.y + dz * y.z) / size;
    own[o + 2] = (dx * z.x + dy * z.y + dz * z.z) / size;
  }

  private toWorld(i: number, { at: a, x, y, z, size }: Frame): void {
    const { at, own } = this, o = i * 3, px = own[o] * size, py = own[o + 1] * size, pz = own[o + 2] * size;
    at[o] = a.x + x.x * px + y.x * py + z.x * pz;
    at[o + 1] = a.y + x.y * px + y.y * py + z.y * pz;
    at[o + 2] = a.z + x.z * px + y.z * py + z.z * pz;
  }
}
