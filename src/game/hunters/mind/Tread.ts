/**
 * HOW IT GETS ABOUT over whatever lies there: up onto a pebble, over a twig, along a bank, round a stem, and never into water. Its feet look for their own places (`../feet.ts`). All that is worked out here is where its middle is, how
 * high that is, and which way is up there.
 *
 * IT KEEPS ON TOP. It feels the ground a little ahead, under it and beside it, each time from as high up as it climbs, so what lies there low it goes over and what stands there higher is in its way. Through the last few places it
 * has felt a flat floor is laid, and that is what it stands on: a crumb doesn't throw it about, and a slope leans it.
 *
 * WHAT IT CAN'T GET OVER it goes round: it turns until there is a way, goes on along it, and comes back to where it was heading. After a while of that it gives up, and whoever moves it thinks of something else. Whoever bars its way
 * (`bars.ts`) is one of those things.
 *
 * INTO A HOLE it never goes, nor over one: the mouth of a nest, or of a worm's tunnel. `groundAt` by itself says how high the ground would be there if nobody had dug. Asked from above it says how deep it goes down (`isHole`), and that costs
 * no more. It knows of the nest that is dug and of that tunnel, and no other nest is ever near enough: they are 20 m apart and more, and whoever thinks here is within a few metres of her.
 *
 * FEW QUESTIONS. The ground is felt once for so many millimetres of way and not in every frame, and while it stands only now and then. Whatever can wait asks first how many there are `left` in this frame.
 *
 * FAR FROM ANYBODY the pebbles and stems have not been laid out yet, and the first question about a place takes a hundred times as long as any later one. So there it goes by the bare ground alone (`bare`), which is always known, and through
 * whatever stands on it: nobody can see that from so far off. When somebody comes near (`minds`) it goes by everything, from the first place on where it stands free. So it never has to be put anywhere else, and nothing can be missing under
 * it: whatever it stands on, it is never lower than the bare ground.
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../../ground/surface';
import { nestAround } from '../../nest/catalog';
import { MOUND } from '../../nest/plan';
import { copy, normalize, set, v3, type Vec3 } from '../../vec';
import { besideThem } from './bars';
import type { Around, Bar } from './contract';

/** What there is to know of a body to walk it, cm. */
export interface Build {
  readonly long: number;
  /** Half as wide as its trunk: so much room it needs beside what stands there. */
  readonly thick: number;
  /** As high as this it steps up onto something, or down from it. */
  readonly climbs: number;
}

/** So many places it has felt are remembered. */
const FELT = 8;
/** Those close by count most: at so far off, a share of its length, a third as much. */
const COUNTS = 0.5;
/** It feels the ground anew every so much of its length on its way, so far ahead of its middle besides its own thickness, and so far out to its sides and ends by turns. */
const EVERY = 0.11, AHEAD = 0.5, ROUND = [[0.36, 0.2], [-0.36, -0.2], [0.36, -0.2], [-0.36, 0.2]] as const;
/** Standing, it feels one place in so many seconds. */
const RESTS = 0.45;
/** A floor looks up at least so much. What looks up less is the side of something. */
const FLOOR = 0.62, SIDE = 0.45;
/** cm: as near as this the next guess is right. And so far under the bare ground there is a hole. */
const SURE = 0.12, HOLE = 0.25;
/** cm: past something steep that it all but touches it looks on so much farther down at a time. */
const INCH = 0.2;
/** cm: the rim of a nest's mouth is rounded, and there the ground begins to go down so much farther out than the hole (`LIP` in `nest/Nest.ts`). It is looked for at so many places round a point. */
const RIM = 0.8, ROUND_RIM = 6;
/** cm: whoever is so far under the ground has gone down a hole. */
const UNDER = 0.8;
/** No more questions than this for one place, and for everything in one frame that can wait for the next. */
const GUESSES = 5, ENOUGH = 12;
/** cm, against how high it climbs: when the bare ground is so much higher or lower than a moment ago, and it hasn't gone up or down a slope for that, the ground has moved and not it. */
const MOVED = 2;
/** The steepest floor it lies on, as a rise by a length. */
const STEEPEST = 1.6;
/** s: how soon it is as high as the floor, and leans like it. */
const RISES = 0.05, LEANS = 0.09;
/** Of a step it has to get on at least this share. Else somebody is in its way. */
const GETS_ON = 0.25;
/** Radians: how far it turns off at a time from what is in its way, and how far before it tries the other side. And 1/s: how quickly it comes back to its own way. */
const OFF = 0.55, ROUND_IT = 2.6, STRAIGHTENS = 1.6;

const NOBODY: readonly Bar[] = Object.freeze([]);

export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class Tread {
  at: WorldPoint;
  height = 0;
  readonly up = v3(0, 1, 0);
  readonly forward = v3(0, 0, 1);
  /** Which way it faces over the ground: ahead is (sin, cos) in (wx, wz). */
  heading: number;
  /** How it has got on in this step, cm/s, and how fast that is over the ground. */
  readonly going = v3();
  pace = 0;
  /** Questions to the ground since it was set to nothing. */
  asked = 0;
  /** Only the bare ground counts. And somebody is near: it is to go by everything as soon as it can. */
  bare = true;
  private wakes = false;
  /** Of the place it has felt last: how far off the nearest thing was from where it began to look, and which way that looks. */
  private room = 0;
  private outX = 0;
  private outZ = 0;
  private wet = false;
  private readonly felt = new Float64Array(FELT * 3);
  private many = 0;
  private last = -1;
  /** How the floor rises to the east and to the south, and how high it is under its middle. */
  private riseX = 0;
  private riseZ = 0;
  private floor = 0;
  /** It was put there, and hasn't felt anything yet. */
  private fresh = true;
  /** The share of its speed that is left to it by what it carries. A leap or a rush through somebody is over too soon for that. */
  slows = 1;
  /** It is in the air. */
  private isUp = false;
  /** How high the bare ground was a moment ago, and where that was. */
  private soil = NaN;
  private soilX = 0;
  private soilZ = 0;
  private turnOf = 0;
  private half = false;
  /** cm since it felt the ground last, and which way it went then. s: until it feels one more place, standing. */
  private since = Infinity;
  private wayX = 0;
  private wayZ = 0;
  private rests = 0;
  /** How far it has turned off from where it is heading, to which side, how far it keeps to that yet, cm, and how often it has tried the other side. */
  private veer = 0;
  private side: 1 | -1;
  private keeps = 0;
  private tried = 0;
  private readonly was = v3();
  private readonly hit = newHit();
  private readonly spot = { wx: 0, wz: 0 };
  private ground!: SurfaceWorld;
  private bars: readonly Bar[] = NOBODY;

  constructor(readonly build: Build, at: WorldPoint, heading: number) {
    this.at = world(at.wx, at.wz);
    this.heading = heading;
    set(this.forward, Math.sin(heading), 0, Math.cos(heading));
    this.side = Math.sin(heading * 57) > 0 ? 1 : -1;
  }

  /** So many questions it has left in this frame. */
  get left(): number {
    return ENOUGH - this.asked;
  }

  /** Another phone thinks for it, and has it there (`Mind.isLed`). Whoever goes on from here has to feel the ground first. */
  isPut(at: WorldPoint, height: number, up: Vec3, forward: Vec3, going: number): void {
    this.at = world(at.wx, at.wz);
    this.height = height;
    this.heading = Math.hypot(forward.x, forward.z) > 1e-3 ? Math.atan2(forward.x, forward.z) : this.heading;
    set(this.up, up.x, up.y, up.z);
    set(this.forward, forward.x, forward.y, forward.z);
    set(this.going, forward.x * going, forward.y * going, forward.z * going);
    this.pace = going;
    this.fresh = true;
  }

  /** Before anything else in a step. */
  begins({ ground, bars = NOBODY }: Pick<Around, 'ground' | 'bars'>): void {
    this.ground = ground;
    this.bars = bars;
    if (!this.isUp) this.checks();
    if (this.fresh) this.arrives();
    if (this.wakes && this.bare && !this.fresh) this.comesOut();
    set(this.was, this.at.wx, this.height, this.at.wz);
  }

  /** And after everything else, but for one that is in the air. */
  settles(dt: number): void {
    this.isUp = false;
    this.lay();
    const { up, riseX, riseZ } = this, most = (this.pace * 1.6 + 4) * dt, off = (this.floor - this.height) * (1 - Math.exp(-dt / RISES)), k = 1 - Math.exp(-dt / LEANS), long = Math.sqrt(1 + riseX * riseX + riseZ * riseZ);
    this.height += off > most ? most : off < -most ? -most : off;
    normalize(set(up, up.x + (-riseX / long - up.x) * k, up.y + (1 / long - up.y) * k, up.z + (-riseZ / long - up.z) * k));
    this.ends(dt);
  }

  /** How it has got on, and its nose along what it stands on. */
  private ends(dt: number): void {
    const { was, at, height, up, forward, heading } = this, s = Math.sin(heading), c = Math.cos(heading), d = s * up.x + c * up.z;
    if (dt > 0) set(this.going, (at.wx - was.x) / dt, (height - was.y) / dt, (at.wz - was.z) / dt);
    this.pace = Math.hypot(this.going.x, this.going.z);
    normalize(set(forward, s - up.x * d, -up.y * d, c - up.z * d), forward);
  }

  // ---- The ground ------------------------------------------------------------------------

  /** Is the bare ground still where it was? When the finer survey of a place has come it is all of a sudden higher or lower, and everything on it. */
  private checks(): void {
    const { at: { wx, wz }, build: { climbs } } = this, soil = this.soilAt(wx, wz), far = Math.hypot(wx - this.soilX, wz - this.soilZ);
    if (Math.abs(soil - this.soil) > climbs * MOVED + STEEPEST * far) this.fresh = true;
    this.soil = soil;
    this.soilX = wx;
    this.soilZ = wz;
  }

  /** It was put there, or the ground itself has moved: it stands on the bare ground, wherever that is now. */
  private arrives(): void {
    const { at: { wx, wz } } = this, height = this.soilAt(wx, wz);
    if (!Number.isFinite(height)) return;
    this.fresh = false;
    this.bare = true;
    this.floor = height;
    this.riseX = this.riseZ = 0;
    this.forgetsFloor();
    this.note(wx, wz, height);
    for (let i = 0; i < ROUND.length; i += 1) this.feelsBeside(wx, wz);
    this.lay();
    this.height = this.floor;
  }

  /** So far it has gone through everything. Does it stand free just now, on the ground or on something low? Then it goes by all of it from here on. */
  private comesOut(): void {
    const { at: { wx, wz }, build: { climbs } } = this;
    this.bare = false;
    const height = this.feel(wx, wz, this.soilAt(wx, wz) + climbs);
    this.bare = this.isShut(height);
    if (this.bare) return;
    this.forgetsFloor();
    this.note(wx, wz, height);
  }

  private soilAt(x: number, z: number): number {
    const { spot } = this;
    spot.wx = x;
    spot.wz = z;
    return this.ground.groundAt(spot as unknown as WorldPoint);
  }

  /** How high whatever lies on top is there, looked for from that height down. NaN: there is a hole, or no ground at all. What stood beside it up there is left in `room`. */
  private feel(x: number, z: number, from: number): number {
    const { spot, hit, ground } = this, soil = this.soilAt(x, z);
    this.room = Infinity;
    this.wet = false;
    if (this.bare || !Number.isFinite(soil)) return soil;
    let y = from;
    for (let i = 0; i < GUESSES; i += 1) {
      this.asked += 1;
      const { distance: d, normal: n, kind } = ground.nearest(spot as unknown as WorldPoint, y, hit);
      if (i === 0) {
        // Something steep that near is in its way, and so is whatever it would begin in. What lies flat just under it, it steps onto.
        this.room = d < 0 || n.y < SIDE ? d : Infinity;
        this.outX = n.x;
        this.outZ = n.z;
      }
      this.wet = kind === 'drop';
      // Down to a floor it is one step, whichever way that leans. Beside anything steep only as far as there is room.
      y -= n.y > FLOOR ? d / n.y : d;
      if (y < soil - HOLE) return NaN;
      if (Math.abs(d) < SURE) break;
    }
    return y;
  }

  /** Can't it go where it has felt just now, and found the ground so high? */
  private isShut(height: number): boolean {
    if (!Number.isFinite(height) || this.wet || this.room < this.build.thick) return true;
    const water = this.ground.waterAt(this.spot as unknown as WorldPoint);
    return water !== null && water > height - 0.02;
  }

  /** Does it go down there, into a nest or into a worm's tunnel? */
  private goesDown(x: number, z: number): boolean {
    const soil = this.soilAt(x, z);
    return this.ground.groundAt(this.spot as unknown as WorldPoint, Infinity) < soil - HOLE;
  }

  /** Is there a hole, or the rim of one, where it would stand? */
  isHole(x: number, z: number): boolean {
    if (this.goesDown(x, z)) return true;
    if (nestAround(x, z, MOUND.radius) === null) return false;
    const r = RIM + this.build.thick;
    for (let i = 0; i < ROUND_RIM; i += 1) {
      const a = (i / ROUND_RIM) * Math.PI * 2;
      if (this.goesDown(x + Math.cos(a) * r, z + Math.sin(a) * r)) return true;
    }
    return false;
  }

  /** Does a hole keep it from going on to there? One that stands on the rim already may go along that and away from it. */
  private isBeforeHole(x: number, z: number): boolean {
    const { at } = this;
    return this.isHole(x, z) && (this.goesDown(x, z) || !this.isHole(at.wx, at.wz));
  }

  /** Is somebody so far under the ground there that she must have gone down a hole? */
  isUnder({ wx, wz }: WorldPoint, height: number): boolean {
    return height < this.soilAt(wx, wz) - UNDER;
  }

  private forgetsFloor(): void {
    this.many = 0;
    this.last = -1;
    this.since = Infinity;
  }

  private note(x: number, z: number, height: number): void {
    const { felt } = this, o = (this.last = (this.last + 1) % FELT) * 3;
    felt[o] = x;
    felt[o + 1] = height;
    felt[o + 2] = z;
    this.many = Math.min(FELT, this.many + 1);
  }

  /** One more place beside its middle, or beside where that is going to be. */
  private feelsBeside(wx: number, wz: number): void {
    const { heading, build: { long, climbs } } = this, [ahead, left] = ROUND[(this.turnOf = (this.turnOf + 1) % ROUND.length)], s = Math.sin(heading) * long, c = Math.cos(heading) * long;
    const x = wx + s * ahead + c * left, z = wz + c * ahead - s * left, about = this.floorAt(x, z), h = this.feel(x, z, about + climbs);
    // Where something stands its foot goes elsewhere.
    if (Number.isFinite(h) && this.room >= 0 && h > about - climbs * 2) this.note(x, z, h);
  }

  /** How high the floor is there, as far as it knows. */
  private floorAt(x: number, z: number): number {
    return this.floor + (x - this.at.wx) * this.riseX + (z - this.at.wz) * this.riseZ;
  }

  /** The flat floor that comes nearest to the places it has felt, those close by counting most: h = floor + riseX · dx + riseZ · dz. */
  private lay(): void {
    const { felt, many, at: { wx, wz }, build: { long } } = this, wide = (COUNTS * long) ** 2;
    if (many === 0) return;
    let all = 0, mx = 0, mz = 0, mh = 0;
    for (let i = 0, o = 0; i < many; i += 1, o += 3) {
      const x = felt[o] - wx, z = felt[o + 2] - wz, w = Math.exp(-(x * x + z * z) / wide) + 1e-9;
      all += w;
      mx += w * x;
      mz += w * z;
      mh += w * felt[o + 1];
    }
    mx /= all;
    mz /= all;
    mh /= all;
    // A little is added to how far apart they are, so that a few places close together don't throw it over.
    let xx = 0.02 * wide * all, zz = xx, xz = 0, xh = 0, zh = 0;
    for (let i = 0, o = 0; i < many; i += 1, o += 3) {
      const x = felt[o] - wx, z = felt[o + 2] - wz, w = Math.exp(-(x * x + z * z) / wide) + 1e-9, h = felt[o + 1] - mh;
      xx += w * (x - mx) * (x - mx);
      zz += w * (z - mz) * (z - mz);
      xz += w * (x - mx) * (z - mz);
      xh += w * (x - mx) * h;
      zh += w * (z - mz) * h;
    }
    const det = xx * zz - xz * xz;
    this.riseX = (xh * zz - zh * xz) / det;
    this.riseZ = (zh * xx - xh * xz) / det;
    const steep = Math.hypot(this.riseX, this.riseZ);
    if (steep > STEEPEST) {
      this.riseX *= STEEPEST / steep;
      this.riseZ *= STEEPEST / steep;
    }
    this.floor = mh - this.riseX * mx - this.riseZ * mz;
  }

  // ---- On its feet ---------------------------------------------------------------------------

  /** It stands there. */
  stands(dt: number): void {
    this.since = Infinity;
    this.rests -= dt;
    if (this.rests > 0 || this.asked > 0) return;
    this.rests = RESTS;
    const { at: { wx, wz } } = this;
    this.half = !this.half;
    if (this.half) this.feelsBeside(wx, wz);
    else {
      const h = this.feel(wx, wz, this.height + this.build.climbs);
      if (!this.isShut(h)) this.note(wx, wz, h);
    }
  }

  /** It turns that way, no faster than so many radians a second. Returns how far that still is. */
  turns(to: number, rate: number, dt: number): number {
    const off = wrap(to - this.heading), most = rate * dt, by = off * (1 - Math.exp(-14 * dt));
    this.heading = wrap(this.heading + (by > most ? most : by < -most ? -most : by));
    return wrap(to - this.heading);
  }

  /** On that way over the ground, however it faces, one long. `through`: nobody holds it up. False: something is in its way, and it stays where it is. */
  goes(x: number, z: number, speed: number, dt: number, through = false): boolean {
    const { build: { long } } = this, most = long * 0.3;
    let left = speed * (through ? 1 : this.slows) * dt;
    while (left > 1e-7) {
      const far = Math.min(left, most), { at: { wx, wz } } = this;
      if (!this.step(x, z, far)) return false;
      const beside = through || this.bars.length === 0 ? null : besideThem(this.at, this.height, long, far, this.bars);
      if (beside !== null) {
        const isDown = this.goesDown(beside.wx, beside.wz);
        this.at = isDown ? world(wx, wz) : beside;
        if (isDown || (beside.wx - wx) * x + (beside.wz - wz) * z < GETS_ON * far) return false;
      }
      left -= far;
    }
    return true;
  }

  private step(x: number, z: number, far: number): boolean {
    const { at, build: { long, thick, climbs } } = this;
    this.since += far;
    const feels = this.since > EVERY * long || x * this.wayX + z * this.wayZ < 0.95;
    if (feels) {
      const reach = far + AHEAD * long + thick, px = at.wx + x * reach, pz = at.wz + z * reach, about = this.floorAt(px, pz);
      let h = this.feel(px, pz, about + climbs);
      // Up a slope it goes on as it leans already. A step down is as deep as a step up is high.
      if (this.isShut(h) || h < about - climbs * 1.5 || this.isBeforeHole(px, pz)) {
        if (!this.goesDown(at.wx, at.wz)) {
          this.since = Infinity;
          return false;
        }
        // The ground has opened under itself, as when a nest is dug anew. It goes on as if nobody had dug, whichever way, until it is out of there (`comesOut`).
        this.bare = true;
        h = this.soilAt(px, pz);
      }
      this.note(px, pz, h);
      this.since = 0;
      this.wayX = x;
      this.wayZ = z;
    }
    let nx = at.wx + x * far, nz = at.wz + z * far;
    if (feels) {
      const h = this.feel(nx, nz, this.floorAt(nx, nz) + climbs);
      // It is in there already: only the way out is open.
      if (this.room < 0 && x * this.outX + z * this.outZ < 0) return false;
      if (this.room < thick) {
        // It brushes something, and is moved off it a little.
        const flat = Math.hypot(this.outX, this.outZ);
        if (flat > 0.2) {
          const by = Math.min(far, thick - this.room) / flat;
          nx += this.outX * by;
          nz += this.outZ * by;
        }
      }
      if (Number.isFinite(h)) this.note(nx, nz, h);
    }
    this.at = world(nx, nz);
    if (feels) this.feelsBeside(nx, nz);
    return true;
  }

  /** On foot toward there, turning as it goes, and round whatever is in its way. False: it has tried both sides, and there is no getting there. */
  walks(to: WorldPoint, speed: number, rate: number, dt: number): boolean {
    const { at } = this, way = Math.atan2(to.wx - at.wx, to.wz - at.wz), off = this.turns(way + this.veer, rate, dt), s = Math.sin(this.heading), c = Math.cos(this.heading);
    // Turning comes before setting off.
    const pace = speed * Math.min(1, Math.max(0, Math.cos(off) * 1.4 - 0.4));
    if (pace <= 0) return true;
    if (this.goes(s, c, pace, dt)) {
      this.keeps -= pace * dt;
      if (this.keeps <= 0) this.veer *= Math.exp(-STRAIGHTENS * dt);
      if (Math.abs(this.veer) < 0.05) this.tried = 0;
      return true;
    }
    if (this.tried === 0) {
      // To whichever side it looks. Water and a hole look to neither.
      const looks = this.outX * c - this.outZ * s;
      if (Math.abs(looks) > 0.1) this.side = looks < 0 ? -1 : 1;
      this.tried = 1;
    }
    this.veer = wrap(this.heading - way) + this.side * OFF;
    this.keeps = this.build.long;
    if (this.side * this.veer <= ROUND_IT) return true;
    this.side = this.side > 0 ? -1 : 1;
    this.veer = this.side * OFF;
    this.tried += 1;
    if (this.tried <= 3) return true;
    this.forgets();
    return false;
  }

  /** Is something in its way just now, and it goes round that? */
  get goesRound(): boolean {
    return this.tried > 0;
  }

  /** It is going somewhere else from here on. */
  forgets(): void {
    this.veer = this.keeps = this.tried = 0;
  }

  // ---- In the air -----------------------------------------------------------------------------

  /** Where it would come down there, coming from above, or NaN: it can't. */
  comesDown(x: number, z: number): number {
    const { build: { long } } = this, h = this.feel(x, z, Math.max(this.height, this.soilAt(x, z)) + 1.6 * long);
    return this.isShut(h) || this.isHole(x, z) ? NaN : h;
  }

  /**
   * It falls there from one height to another: how high whatever lies there is that it comes down on, or null, it hasn't come down yet. Beside a trunk that is nearer than any floor there is nothing to be seen of a floor from far off, and
   * `comesDown`, which only looks a few times, took the place where it had stopped looking for one: a spider lay down in the air there, and sank from then on (Joshua, 2026-12-31).
   */
  landsOn(x: number, z: number, from: number, to: number): number | null {
    const { spot, hit, ground } = this, soil = this.soilAt(x, z);
    if (this.isAmong) for (let y = from; y > to; ) {
      const { distance: d, normal: n, kind } = ground.nearest(spot as unknown as WorldPoint, y, hit);
      if (n.y > FLOOR && kind !== 'drop') {
        const top = y - d / n.y;
        if (top >= Math.max(to, soil)) return top;
        break;
      }
      y -= Math.max(INCH, d);
    }
    return to <= soil ? soil : null;
  }

  /** It is off the ground, and knows of that no more: what it is going to stand on it feels on its way (`foresees`). */
  leaves(): void {
    this.isUp = true;
    this.forgetsFloor();
  }

  /** One more place round where it is to come down at that height. */
  foresees(x: number, z: number, height: number): void {
    const { at, floor, riseX, riseZ } = this;
    this.at = world(x, z);
    this.floor = height;
    this.riseX = this.riseZ = 0;
    if (this.many === 0) this.note(x, z, height);
    this.feelsBeside(x, z);
    this.at = at;
    this.floor = floor;
    this.riseX = riseX;
    this.riseZ = riseZ;
  }

  /** It is there in the air, level. */
  flies(x: number, y: number, z: number, dt: number): void {
    const { up } = this, k = 1 - Math.exp(-dt / LEANS);
    this.at = world(x, z);
    this.height = y;
    normalize(set(up, up.x * (1 - k), up.y + (1 - up.y) * k, up.z * (1 - k)));
    this.ends(dt);
  }

  /** It holds on to something that is no ground, or falls from there: somebody else says where that is, and how it is held (`Climb.ts`). */
  clings({ x, y, z }: Vec3, up: Vec3, forward: Vec3, dt: number): void {
    const { was, going } = this;
    this.at = world(x, z);
    this.height = y;
    copy(this.up, up);
    copy(this.forward, forward);
    if (Math.hypot(forward.x, forward.z) > 0.2) this.heading = Math.atan2(forward.x, forward.z);
    if (dt > 0) set(going, (x - was.x) / dt, (y - was.y) / dt, (z - was.z) / dt);
    this.pace = Math.hypot(going.x, going.y, going.z);
  }

  /** Is there room for all of it round this point in the air? Returns how much more there is, cm. */
  roomIn(p: Vec3): number {
    const { spot, build: { thick } } = this;
    spot.wx = p.x;
    spot.wz = p.z;
    if (this.bare) return p.y - this.soilAt(p.x, p.z) - thick;
    this.asked += 1;
    return this.ground.nearest(spot as unknown as WorldPoint, p.y, this.hit).distance - thick;
  }

  /** Somebody has come near, or everybody has gone: from now on it goes by all that lies there, or by the bare ground. */
  minds(all: boolean): void {
    this.wakes = all;
    if (all || this.bare) return;
    this.bare = true;
    this.forgetsFloor();
    this.forgets();
  }

  /** Somebody is near, so whatever lies and stands round it can be asked for. One up in a web may ask before it goes by any of it itself. */
  get isAmong(): boolean {
    return this.wakes;
  }
}
