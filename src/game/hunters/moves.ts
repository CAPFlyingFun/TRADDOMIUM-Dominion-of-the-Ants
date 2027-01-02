/**
 * HOW ONE OF THEM MOVES: from where the mind has it and what it is at (`Moved`) to where every joint of it is. In every frame, in this order:
 *
 *   WHERE IT IS     the frame it stands in: the mind's, leaning as the ground under its feet does and as high as they stand (`lean`).
 *   HOW IT IS HELD  what its act wants of its body, softly (`posture.ts`), with breath, trembling and shaking on top.
 *   ITS FEET        stay in the world, step, or are held in the air (`feet.ts`).
 *   ITS LEGS        bend so that each reaches its foot (`rig.ts`).
 *
 * The body is held first and the legs follow, so whatever it does with its body, ducks, rears or is shaken, its feet stay where they stand.
 *
 * ONE THAT LIES, dead or asleep, lies on the ground with the lowest part of its body, however it is turned, and not at a height somebody wrote down.
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';
import { copy, cross, normalize, set, v3, type Vec3 } from '../vec';
import { clamp, ramp, swing } from './acts';
import type { Act, BodyKey, Moved } from './contract';
import { Feet, FREE, STANDS, W, WISH, type Floor, type Frame, type GaitPlan } from './feet';
import { AHEAD, ASIDE, BREATH, LIES, NOD, POSTURE, RISE, SHIVER, SWINGS, TILT, TURN, WAG, Want, WEAVE, type Pose, type Self } from './posture';
import { bendLeg, Rig, type JointPlan, type LegPlan } from './rig';

/** A part of the trunk as an egg: the joint it goes with, where its middle is while the animal stands, half as wide, as high and as long as it is, cm, and from where to where along the body it goes, 0 the head .. 1 the end. */
export interface Egg {
  readonly on: number;
  readonly at: readonly [number, number, number];
  readonly r: readonly [number, number, number];
  readonly along: readonly [number, number];
}

/** All there is to know of a species to move it. */
export interface Kind {
  readonly key: BodyKey;
  /** From its front to its end, cm. */
  readonly long: number;
  /** As long as this it counts when it is asked how big it comes out on the screen (`Hunters.ts`), cm. Left out: as it is. One that is nearly all legs would be a dot long before it is one. */
  readonly seems?: number;
  readonly joints: readonly JointPlan[];
  readonly legs: readonly LegPlan[];
  readonly gait: GaitPlan;
  readonly eggs: readonly Egg[];
  /** What else of it never goes into the ground: its jaws, told the same way. */
  readonly chin: readonly Pick<Egg, 'on' | 'at' | 'r'>[];
  /** How thick its legs are where they bend: so far a knee stays off the ground of one that lies there, cm. */
  readonly knee: number;
  /** How high its eyes are, cm. Left out: `EYES`. And how much is added to how far apart its feet are when it is asked how they lie (`fit`), cm²: a small one needs less. Left out: `CALM`. */
  readonly eyes?: number;
  readonly calm?: number;
  /** So far something of its trunk sticks out over its eggs, cm: a high head, hips, hair. What is eaten of a dead one goes by that (`remains.ts`). Left out: hardly at all. */
  readonly sticks?: number;
  /** How soon the last piece of a leg takes on another angle, s. Left out: at once, which nobody sees of short ones. */
  readonly gives?: number;
  readonly pose: Pose;
  /** Its other joints, once its body is in its place. `now`: how it is held. */
  readonly bend: (rig: Rig, now: Float64Array, self: Self) => void;
  /** How often a second it shakes itself from side to side, trembles, and breathes. */
  readonly shakes: number;
  readonly trembles: number;
  readonly breathes: number;
  /** How it swings its body about on its feet (`SWINGS`): how often a second, and how much of that goes up and down and how much round in a circle. Left out: it never does. */
  readonly swings?: readonly [often: number, up: number, round: number];
}

/** How soon it leans with the ground, gets up over something, and takes the mind's word for which way is up and ahead, s. */
const LEANS = 0.085, CLEARS = 0.05, SETTLES = 0.35, TURNS = 0.045;
/** Turned over as far as this, or farther, in one go: as the dot product of what was up and what is. */
const ROLLS = -0.9;
/** It leans no steeper than this, against the way the mind says is up. And on less than so many feet it doesn't change how it leans. */
const STEEPEST = 0.7, LEAST = 3;
/** How high its eyes are, cm. So far apart its feet always count, cm², or three of them close together would throw it over. */
const EYES = 0.3, CALM = 0.06;
/** So far from its middle anything of it gets at the least, in its own lengths: its legs in a leap, its jaws. */
const REACH = 1.3;
/** Right after it has begun with something else it goes there a little more softly, by so much, s, and for so long. Coming down from its hind legs in one frame it would be somewhere else and not have moved. */
const SOFTLY = 0.045, SOFTENS = 0.05;
/** Its belly stays so far off whatever is under it, cm. And so far at the most it is lifted for that: cm, or a share of its length. */
const CLEAR = 0.018, LIFTED = 0.35, LIFTS = 0.2;
/** Of one leap of a jerky way it stands still for this share. */
const WAITS = 0.55;
/** Breathing twice as deep it breathes so many times as fast besides. */
const PANTS = 26;
const NO_SWING = [0, 0, 0] as const;
/** cm at the size of its plan: one that swings its body so far to and fro (`SWINGS`) is a blur. */
const BLURS = 0.12;
const SALT = 0x51e7;

/** A whole number for a name. */
export function numberOf(name: string): number {
  let h = 0x811c_9dc5;
  for (let i = 0; i < name.length; i += 1) h = Math.imul(h ^ name.charCodeAt(i), 0x0100_0193);
  return h | 0;
}

export class Moves {
  readonly rig: Rig;
  /** Where it stands and how, as it is drawn. */
  readonly frame: Frame;
  readonly feet: Feet;
  readonly self: Self;
  /** How far from its middle anything of it gets, cm: a foot at the end of its leg, or more. */
  readonly reach: number;
  /** How it is held just now (`posture.ts`). */
  readonly now = new Float64Array(POSTURE);
  /** Of a dead one that is being eaten: what is missing of it (`remains.ts`). */
  worn: ((rig: Rig) => void) | null = null;
  private readonly want: Want;
  /** The mind's own three ways, a little softer: to its left, up and ahead. */
  readonly x = v3(1, 0, 0);
  readonly y = v3(0, 1, 0);
  readonly z = v3(0, 0, 1);
  /** Where it is, before it leans. */
  readonly at = v3();
  /** How the ground lies under it: how much higher than the mind's plane, cm at its size, and how it rises to its left and ahead. And how much more it is lifted so that its belly is clear. */
  private readonly lean = { up: 0, left: 0, ahead: 0, clear: 0 };
  /** The same, looked up under a body that lies there, and where that was. */
  private readonly bed = { up: 0, left: 0, ahead: 0, x: NaN, z: NaN };
  private fresh = true;
  /** How far it has come in jerks, and how far behind its place it is for that, cm. */
  private jerked = 0;
  private lag = 0;
  private readonly was = v3();
  /** What it was at, for how long, and how far on it is with its breath, 0..1. */
  /** What it is at just now. */
  act: Act | null = null;
  private since = 0;
  private breathed: number;
  private turn = 0;
  private readonly spot = new Float64Array(3);
  /** How much steeper the last piece of each leg is just now, and how much farther its plane is turned over, rad. */
  private readonly steep: Float64Array;
  private readonly bows: Float64Array;

  /** `size`: how many times as big as its plan. */
  constructor(readonly kind: Kind, readonly name: string, size: number) {
    const seed = numberOf(name), own = Array.from({ length: 6 }, (_, i) => stableHash(seed, i, SALT));
    this.rig = new Rig(kind.joints);
    this.want = new Want(kind.legs.length);
    this.steep = new Float64Array(kind.legs.length);
    this.bows = new Float64Array(kind.legs.length);
    this.frame = { at: v3(), x: v3(1, 0, 0), y: v3(0, 1, 0), z: v3(0, 0, 1), size };
    this.feet = new Feet(kind.legs, kind.gait, kind.long, seed);
    this.self = { clock: own[0] * 20, come: 0, breath: 0, left: 0, up: 0, far: Infinity, sees: false, speed: 0, cycle: 0, going: 0, own, falls: own[1] < 0.5 ? 1 : -1 };
    this.breathed = own[3];
    this.reach = Math.max(REACH * kind.long, ...kind.legs.map(({ hip: [x, , z], long: [a, b, c] }) => Math.hypot(x, z) + a + b + c));
  }

  /** It throws itself about on its feet so wildly that nobody can tell any more where it is: then jaws find no place on it. */
  get isBlurred(): boolean {
    return this.now[SWINGS] > BLURS;
  }

  /** It hasn't been moved for a while: next time everything is where it belongs at once. */
  forget(): void {
    this.fresh = true;
    this.feet.forget();
    this.lookAgain();
  }

  /** Only put where it is, with its legs and all of it held as they were: nobody looks. Before it is moved again it has to `forget`. */
  put({ at, height, up, forward }: Moved<BodyKey>): void {
    const { x, y, z, frame: f } = this;
    set(this.at, at.wx, height, at.wz);
    copy(f.at, this.at);
    copy(f.y, copy(y, up));
    copy(f.z, copy(z, forward));
    copy(f.x, normalize(cross(x, y, z)));
  }

  /** What it lies on may be another ground by now: that is looked up once more. */
  lookAgain(): void {
    this.bed.x = NaN;
  }

  /** Once a frame. `under`: what its feet hold on to, if that is something else than what its body has to keep clear of: the threads of a web. */
  step(m: Moved<BodyKey>, floor: Floor, dt: number, under = floor): void {
    const { kind, rig, want, now, self, feet, frame } = this;
    this.stand(m, dt);
    this.gaze(m);
    if (m.act !== this.act || m.since < this.since) self.come = 0;
    this.act = m.act;
    this.since = m.since;
    self.clock += dt;
    this.breathed = (this.breathed + kind.breathes * (1 + PANTS * now[BREATH]) * dt) % 1;
    self.breath = Math.sin(this.breathed * Math.PI * 2);
    self.speed = m.speed / frame.size;
    self.cycle = feet.cycle;
    self.going = feet.going;
    want.clear();
    kind.pose(want, m, self);
    const k = this.fresh ? 1 : 1 - Math.exp(-dt / (want.ease + SOFTLY * Math.exp(-m.since / SOFTENS)));
    for (let i = 0; i < POSTURE; i += 1) now[i] += (want.v[i] - now[i]) * k;
    this.follow(want.jerks, dt);
    this.settle(floor, dt);
    this.hold();
    // Where a free foot is wanted goes with the part of the body its leg hangs on.
    const { legs } = want, { spot } = this;
    for (let i = 0, w = 0; i < kind.legs.length; i += 1, w += WISH) {
      if (legs[w + W.free] <= 0.5) continue;
      rig.carry(kind.legs[i].on, legs[w + W.x], legs[w + W.y], legs[w + W.z], spot);
      legs[w + W.x] = spot[0];
      legs[w + W.y] = spot[1];
      legs[w + W.z] = spot[2];
    }
    feet.step(frame, rig, under, legs, dt, want);
    this.bendLegs(dt);
    this.fit(dt);
    this.fresh = false;
  }

  /** The mind's frame. What is up and which way is ahead is taken over softly, where it is at once. */
  private stand({ at, height, up, forward }: Moved<BodyKey>, dt: number): void {
    const { x, y, z } = this, k = this.fresh ? 1 : 1 - Math.exp(-dt / TURNS);
    set(this.at, at.wx, height, at.wz);
    // From standing to hanging, or back, no way over is the shortest, and it would never begin. So it goes over by its left side.
    const rolls = !this.fresh && y.x * up.x + y.y * up.y + y.z * up.z < ROLLS ? k : 0;
    set(y, y.x + (up.x - y.x) * k + x.x * rolls, y.y + (up.y - y.y) * k + x.y * rolls, y.z + (up.z - y.z) * k + x.z * rolls);
    normalize(y);
    set(z, z.x + (forward.x - z.x) * k, z.y + (forward.y - z.y) * k, z.z + (forward.z - z.z) * k);
    normalize(cross(x, y, z), x);
    normalize(cross(z, x, y), z);
  }

  /** Where whoever it looks at is, from the way it faces. */
  private gaze({ looks }: Moved<BodyKey>): void {
    const { self, x, y, z, at, frame: { size }, kind } = this;
    self.sees = looks !== null;
    if (looks === null) {
      self.left = self.up = 0;
      self.far = Infinity;
      return;
    }
    // From where its eyes are, about.
    const dx = looks.x - at.x - z.x * kind.long * 0.4 * size, dy = looks.y - at.y - y.y * (kind.eyes ?? EYES) * size, dz = looks.z - at.z - z.z * kind.long * 0.4 * size;
    const a = dx * x.x + dy * x.y + dz * x.z, u = dx * y.x + dy * y.y + dz * y.z, f = dx * z.x + dy * z.y + dz * z.z;
    self.left = Math.atan2(a, f);
    self.up = Math.atan2(u, Math.hypot(a, f));
    self.far = Math.sqrt(dx * dx + dy * dy + dz * dz) / size;
  }

  /** A way made in jerks: it waits while its place goes on, and then is there all at once. */
  private follow(jerks: number, dt: number): void {
    const { at, was, z, frame: { size } } = this, far = this.fresh ? 0 : Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z) / size;
    set(was, at.x, at.y, at.z);
    this.self.come += far;
    let lag = 0;
    if (jerks > 0 && !this.fresh && far < jerks) {
      this.jerked = (this.jerked + far) % jerks;
      const u = this.jerked / jerks;
      lag = jerks * (u - ramp(WAITS, 1, u));
    } else this.jerked = 0;
    this.lag += (lag - this.lag) * (this.fresh ? 1 : 1 - Math.exp(-dt / 0.02));
    at.x -= z.x * this.lag * size;
    at.y -= z.y * this.lag * size;
    at.z -= z.z * this.lag * size;
  }

  /** The frame it is drawn in: as the ground under it leans. */
  private settle(floor: Floor, dt: number): void {
    const { x, y, z, at, lean, bed, frame: f, now } = this, lies = clamp(now[LIES], 0, 1);
    if (lies > 0.02) this.feel(floor);
    const p = lean.left + (bed.left - lean.left) * lies, q = lean.ahead + (bed.ahead - lean.ahead) * lies, h = (lean.up + lean.clear) * (1 - lies) + bed.up * lies;
    set(f.y, y.x - x.x * p - z.x * q, y.y - x.y * p - z.y * q, y.z - x.z * p - z.z * q);
    normalize(f.y);
    normalize(cross(f.x, f.y, z), x);
    cross(f.z, f.x, f.y);
    set(f.at, at.x + y.x * h * f.size, at.y + y.y * h * f.size, at.z + y.z * h * f.size);
    if (lies > 0.5) lean.clear = 0;
    else this.keepClear(floor, dt);
  }

  /** Is there something under its belly? One question a frame, before and behind by turns. */
  private keepClear(floor: Floor, dt: number): void {
    const { frame: { at, x, y, z, size }, kind: { eggs, long }, rig, lean, spot } = this;
    this.turn = (this.turn + 1) % eggs.length;
    const { on, at: [ex, ey, ez], r } = eggs[this.turn];
    rig.carry(on, ex, ey - r[1], ez, spot);
    // Seen from where it would be if it weren't lifted already.
    const px = spot[0] * size, py = (spot[1] - lean.clear) * size, pz = spot[2] * size;
    const gap = floor.gap(at.x + x.x * px + y.x * py + z.x * pz, at.y + x.y * px + y.y * py + z.y * pz, at.z + x.z * px + y.z * py + z.z * pz) / size;
    const to = clamp(CLEAR - gap, 0, Math.max(LIFTED, LIFTS * long));
    // Up at once, and down again slowly: it is only one of several places it asks about.
    lean.clear += (to - lean.clear) * (this.fresh ? 1 : 1 - Math.exp(-dt / (to > lean.clear ? CLEARS : SETTLES)));
  }

  /** How the ground lies under a body that lies on it: asked at four places, once, and again when it has been moved. */
  private feel(floor: Floor): void {
    const { at, x, y, z, bed, kind: { long }, frame: { size } } = this;
    // NaN: nowhere yet.
    if (Math.hypot(at.x - bed.x, at.z - bed.z) < 0.05) return;
    bed.x = at.x;
    bed.z = at.z;
    const a = 0.17 * long, b = 0.32 * long, high = (u: number, w: number): number => {
      const px = at.x + (x.x * u + z.x * w) * size, py = at.y + (x.y * u + z.y * w) * size, pz = at.z + (x.z * u + z.z * w) * size;
      return floor.find(px, py, pz, y, long * size) ? ((floor.x - px) * y.x + (floor.y - py) * y.y + (floor.z - pz) * y.z) / size : 0;
    };
    const lf = high(a, b), rf = high(-a, b), lb = high(a, -b), rb = high(-a, -b);
    bed.up = (lf + rf + lb + rb) / 4;
    bed.left = clamp((lf + lb - rf - rb) / (4 * a), -STEEPEST, STEEPEST);
    bed.ahead = clamp((lf + rf - lb - rb) / (4 * b), -STEEPEST, STEEPEST);
  }

  /** Its body and all that hangs on it but the legs. */
  private hold(): void {
    const { rig, kind, now, self } = this, { clock: t, own } = self, shiver = now[SHIVER], wag = now[WAG], weave = now[WEAVE];
    const to = swing(t, kind.shakes, own[2]), fro = swing(t, kind.shakes, own[2] + 0.2), [often, up, round] = kind.swings ?? NO_SWING, about = now[SWINGS], left = about * swing(t, often), on = about * swing(t, often, 0.25);
    rig.s.fill(1);
    rig.turn(0,
      now[NOD] + wag * 0.25 * swing(t, kind.shakes * 2, own[2]) + weave * 0.4 * swing(t, 0.83, own[3]),
      now[TURN] + wag * 0.85 * fro + weave * 0.6 * swing(t, 0.71, own[4]),
      now[TILT] + wag * to + weave * swing(t, 0.9, own[5]) + shiver * 0.8 * swing(t, kind.trembles * 0.83, own[3]),
      now[ASIDE] + shiver * swing(t, kind.trembles, own[4]) + wag * 0.05 * to + left * round,
      now[RISE] + shiver * 0.6 * swing(t, kind.trembles * 0.91, own[5]) + wag * 0.05 * Math.abs(to) + left * up,
      now[AHEAD] + shiver * 0.5 * swing(t, kind.trembles * 1.13, own[2]) + on * round,
    );
    kind.bend(rig, now, self);
    this.worn?.(rig);
    // One that lies is on the ground with whatever of it is lowest. One that stands may duck as low as that and no lower.
    const lies = clamp(now[LIES], 0, 1), low = Math.min(this.lowest(kind.eggs), this.lowest(kind.chin)), down = low * lies + Math.min(0, low - CLEAR) * (1 - lies);
    if (down !== 0) for (let j = 1; j < rig.p.length; j += 3) rig.p[j] -= down;
  }

  /** How high the lowest of these parts of it is over the ground, cm. */
  private lowest(parts: Kind['chin']): number {
    const { rig, spot } = this, { r, s } = rig;
    let low = Infinity;
    for (let i = 0; i < parts.length; i += 1) {
      const { on, at, r: [a, b, c] } = parts[i], o = on * 9, k = on * 3, u = a * s[k] * r[o + 1], v = b * s[k + 1] * r[o + 4], w = c * s[k + 2] * r[o + 7];
      rig.carry(on, at[0], at[1], at[2], spot);
      low = Math.min(low, spot[1] - Math.sqrt(u * u + v * v + w * w));
    }
    return low;
  }

  private bendLegs(dt: number): void {
    const { rig, kind: { legs, knee, gives }, feet, frame: { at: a, x, y, z, size }, want, now, steep, bows } = this, k1 = this.fresh || gives === undefined ? 1 : 1 - Math.exp(-dt / gives), { at, mode } = feet, ux = rig.r[3], uy = rig.r[4], uz = rig.r[5], lies = clamp(now[LIES], 0, 1);
    let deep = 0;
    for (let i = 0; i < legs.length; i += 1) {
      const o = i * 3, k = legs[i].joint * 3 + 4, dx = (at[o] - a.x) / size, dy = (at[o + 1] - a.y) / size, dz = (at[o + 2] - a.z) / size, foot = dx * y.x + dy * y.y + dz * y.z;
      steep[i] += (want.legs[i * WISH + W.steep] - steep[i]) * k1;
      bows[i] += (want.legs[i * WISH + W.bows] - bows[i]) * k1;
      bendLeg(rig, legs[i], dx * x.x + dy * x.y + dz * x.z, foot, dx * z.x + dy * z.y + dz * z.z, ux, uy, uz, legs[i].steep + steep[i], (legs[i].bows ?? 0) + bows[i]);
      // One that has been eaten off (`remains.ts`) is no wider than a point.
      if (mode[i] === FREE && rig.s[k - 1] > 0) deep = Math.max(deep, knee - Math.min(rig.p[k], rig.p[k + 3], foot));
    }
    // One that goes over goes over its own legs, and they lift it: none of them is ever in the ground.
    if (lies > 0 && deep > 0) for (let j = 1; j < rig.p.length; j += 3) rig.p[j] += deep * lies;
  }

  /** How the feet it stands on lie: the flat floor that comes nearest to all of them, against the mind's. With too few of them on the ground it stays as it was, and in the air it is level. */
  private fit(dt: number): void {
    const { feet: { at, mode }, at: a, x, y, z, lean, kind: { legs, gait, calm: own = CALM }, frame: { size }, want } = this;
    let n = 0, sx = 0, sz = 0, sh = 0;
    for (let i = 0; i < legs.length; i += 1) {
      if (mode[i] !== STANDS) continue;
      const o = i * 3, dx = at[o] - a.x, dy = at[o + 1] - a.y, dz = at[o + 2] - a.z;
      n += 1;
      sx += dx * x.x + dy * x.y + dz * x.z;
      sz += dx * z.x + dy * z.y + dz * z.z;
      sh += dx * y.x + dy * y.y + dz * y.z;
    }
    const k = this.fresh ? 1 : 1 - Math.exp(-dt / LEANS);
    if (n < LEAST) {
      if (!want.holds) return;
      lean.up -= lean.up * k;
      lean.left -= lean.left * k;
      lean.ahead -= lean.ahead * k;
      return;
    }
    sx /= n;
    sz /= n;
    sh /= n;
    const calm = own * size * size * n;
    let xx = calm, zz = calm, xz = 0, xh = 0, zh = 0;
    for (let i = 0; i < legs.length; i += 1) {
      if (mode[i] !== STANDS) continue;
      const o = i * 3, dx = at[o] - a.x, dy = at[o + 1] - a.y, dz = at[o + 2] - a.z, u = dx * x.x + dy * x.y + dz * x.z - sx, w = dx * z.x + dy * z.y + dz * z.z - sz, h = dx * y.x + dy * y.y + dz * y.z - sh;
      xx += u * u;
      zz += w * w;
      xz += u * w;
      xh += u * h;
      zh += w * h;
    }
    const det = xx * zz - xz * xz, left = clamp((xh * zz - zh * xz) / det, -STEEPEST, STEEPEST), ahead = clamp((zh * xx - xh * xz) / det, -STEEPEST, STEEPEST);
    lean.left += (left - lean.left) * k;
    lean.ahead += (ahead - lean.ahead) * k;
    lean.up += ((sh - left * sx - ahead * sz) / size - gait.sole - lean.up) * k;
  }

  /** A place of its body told in the animal's own frame, into the world. */
  world(p: ArrayLike<number>, o: number, out: Vec3): Vec3 {
    const { at, x, y, z, size } = this.frame, a = p[o] * size, b = p[o + 1] * size, c = p[o + 2] * size;
    return set(out, at.x + x.x * a + y.x * b + z.x * c, at.y + x.y * a + y.y * b + z.y * c, at.z + x.z * a + y.z * b + z.z * c);
  }

  /** The same for a way: no place in it, only a direction. */
  way(r: ArrayLike<number>, o: number, out: Vec3): Vec3 {
    const { x, y, z } = this.frame, a = r[o], b = r[o + 1], c = r[o + 2];
    return set(out, x.x * a + y.x * b + z.x * c, x.y * a + y.y * b + z.y * c, x.z * a + y.z * b + z.z * c);
  }
}
