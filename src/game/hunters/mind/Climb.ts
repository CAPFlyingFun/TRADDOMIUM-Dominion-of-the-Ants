/**
 * HOW ONE GETS ABOUT ON HER WEB: along its threads from knot to knot, hanging under them. What `Tread.ts` is for the ground.
 *
 *   HER WAY        is the shortest there is over threads that are whole (`webs/ways.ts`). When one of them tears on the way she looks for another way (`heads`)
 *   HER BODY       doesn't go round every corner of a thread, for she holds on to several at once: where she is, is the middle of a bit of her way before her and behind her (`ROUND`)
 *   WHICH WAY IS UP  is out of what she holds on to, as for everybody. So under a sheet, up is down. On a wheel it is out of the wheel, on the side it leans to. A thread that goes straight down has no under side, and there her back stays on the
 *                  side where it was. That alone takes her from under the sheet head first down a foot, from there onto the ground, and up again
 *   OFF THE WEB    she goes as well, in a straight line from some place on it, to somebody who hangs there on a thread that has come loose, or who is stuck where no thread bears her (`Off`), and back the same way
 *   WHAT SHE IS ON TEARS   and she takes hold of the next whole thread that her long legs reach (`holds`). If there is none she falls, and that is somebody else's to say
 *
 * All places here are cm from the web's own middle.
 *
 * Pure. The server runs this file.
 */
import { copy, cross, dot, normalize, set, v3, type Vec3 } from '../../vec';
import type { Web } from '../../webs/contract';
import { waysOf, type On, type Ways } from '../../webs/ways';

/** She has left the web there, along a line of her own, and is so far from it, cm. */
export interface Off {
  readonly on: On;
  readonly gone: number;
}

/** cm at her mean size: so much of her way before her and behind her she holds on to at once, and so far her legs reach for another thread. */
const ROUND = 0.45, ARMS = 1.2;
/** s: so soon she is where her new way begins, when that isn't right where she was. */
const SLIPS = 0.12;
/** How much of an under side a thread has: none up to the first, all of it from the second on (the sine of how far it is from upright). */
const UPRIGHT = [0.3, 0.6] as const;
/** A way that is so nearly straight out of her back or into her belly has no side to turn to: she only tips over. */
const TIPS = 0.2;
/** 1/s: how softly a turn ends. */
const SOFT = 14;
/** So many places the middle of a bit of her way is worked out from. */
const PLACES = 8;

/** A bit of her way. On a thread: from how far along it to how far, 0..1. Off the web: from so many cm to so many from there. */
interface Piece {
  readonly thread: number;
  readonly off: On | null;
  readonly a: number;
  readonly b: number;
}

const none = (): boolean => false;
const near = (a: Vec3, b: Vec3): boolean => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.05;
const clamp = (v: number, most: number): number => (v > most ? most : v < -most ? -most : v);

/** Turns `a` toward `b`, the two of them square to each other, by so many radians, and `b` with it. */
function tip(a: Vec3, b: Vec3, by: number): void {
  const c = Math.cos(by), s = Math.sin(by), { x, y, z } = a;
  set(a, x * c + b.x * s, y * c + b.y * s, z * c + b.z * s);
  set(b, b.x * c - x * s, b.y * c - y * s, b.z * c - z * s);
}

export class Climb {
  readonly ways: Ways;
  /** Where she holds on, the way out of that, and the way she faces. The same objects every time. */
  readonly p = v3();
  readonly up = v3();
  readonly forward = v3();
  /** Out of the web where she hangs on it. */
  readonly under: Vec3;
  /** Her way: its corners, three numbers to each, how far along it each of them is, cm, and what is between them. */
  private readonly line: number[] = [];
  private readonly far: number[] = [];
  private readonly pieces: Piece[] = [];
  /** How far she has come, cm, and on which piece that is. */
  private gone = 0;
  private i = 0;
  /** What is left between where she was and where this way began. */
  private readonly slip = v3();
  private readonly a = v3();
  private readonly b = v3();

  /** She holds on there, and faces that way, as far as that can be. */
  constructor(web: Web, on: On, forward: Vec3, private readonly size = 1) {
    const { pattern, faces: { x, y, z } } = web;
    this.ways = waysOf(web);
    this.under = pattern !== 'wheel' ? v3(0, -1, 0) : y > 0 ? v3(-x, -y, -z) : v3(x, y, z);
    this.put(on, forward);
  }

  /** There she is, at once, and faces that way. */
  put(on: On, forward: Vec3): void {
    this.sits(on);
    copy(this.up, this.under);
    this.squares(forward);
  }

  /** She has come from elsewhere, from the ground: she takes hold of the web there, held as she is. */
  mounts(on: On, p: Vec3, up: Vec3, forward: Vec3): void {
    this.sits(on);
    set(this.slip, p.x - this.p.x, p.y - this.p.y, p.z - this.p.z);
    copy(this.p, p);
    copy(this.up, up);
    this.squares(forward);
  }

  /** Or of a thread of her own that is fastened there, and she is at its lower end. */
  takes(on: On, p: Vec3, up: Vec3, forward: Vec3): void {
    this.sits(on);
    if (!this.heads(on, none, p, 0)) return;
    this.gone = this.far[this.far.length - 1];
    this.i = this.pieces.length - 1;
    set(this.slip, 0, 0, 0);
    copy(this.p, p);
    copy(this.up, up);
    this.squares(forward);
  }

  private sits(on: On): void {
    const { line, far, pieces, p } = this;
    this.ways.at(on, p);
    pieces.length = 0;
    pieces.push({ thread: on.thread, off: null, a: on.t, b: on.t });
    line.length = far.length = 0;
    line.push(p.x, p.y, p.z, p.x, p.y, p.z);
    far.push(0, 0);
    this.gone = this.i = 0;
    set(this.slip, 0, 0, 0);
  }

  /** Ahead that way, but square to up. */
  private squares(way: Vec3): void {
    const { up, forward } = this, d = dot(way, up);
    normalize(set(forward, way.x - up.x * d, way.y - up.y * d, way.z - up.z * d), Math.abs(up.x) < 0.9 ? v3(1, 0, 0) : v3(0, 0, 1));
    const e = dot(forward, up);
    normalize(set(forward, forward.x - up.x * e, forward.y - up.y * e, forward.z - up.z * e));
  }

  // ---- Her way -----------------------------------------------------------------------------------

  /** Where on the web she is just now, or from where she has left it and how far. */
  get on(): On | Off {
    const { pieces, far, i, gone } = this, { thread, off, a, b } = pieces[i], long = far[i + 1] - far[i], v = a + (b - a) * (long > 1e-9 ? (gone - far[i]) / long : 1);
    // Back at the upper end of a thread of her own she is in the web again.
    return off === null ? { thread, t: v } : v < 1e-3 ? off : { on: off, gone: v };
  }

  /** The same, if she is off it: where she left it. */
  get foot(): On {
    const { on } = this;
    return 'on' in on ? on.on : on;
  }

  /** cm to where she is going. */
  get left(): number {
    return this.far[this.far.length - 1] - this.gone;
  }

  /** Off she goes to that place from where she is, and on from there in a straight line, to `short` cm before `beyond`. False: there is no way, and she stays as she was. */
  heads(to: On, isTorn: (thread: number) => boolean = none, beyond: Vec3 | null = null, short = 0): boolean {
    const { ways, on: was, foot: from, line, far, pieces, p, slip, a, b } = this, { web } = ways, way = ways.between(from, to, isTorn);
    if (way === null) return false;
    const { knots, threads } = way, end = (thread: number, knot: number): number => (web.from[thread] === knot ? 0 : 1);
    // She is off the web already, and from the same place she is to leave it again: she goes there straight.
    const isOff = 'on' in was && beyond !== null && near(ways.at(from, a), ways.at(to, b));
    this.straight(this.gone, a);
    line.length = far.length = pieces.length = 0;
    line.push(a.x, a.y, a.z);
    far.push(0);
    set(slip, p.x - a.x, p.y - a.y, p.z - a.z);
    if (isOff) {
      const { x, y, z } = ways.at(to, b), all = Math.hypot(beyond.x - x, beyond.y - y, beyond.z - z), goes = Math.max(0, all - short), k = all > 1e-9 ? goes / all : 0;
      this.adds(set(a, x + (beyond.x - x) * k, y + (beyond.y - y) * k, z + (beyond.z - z) * k), { thread: -1, off: to, a: (was as Off).gone, b: goes });
      this.gone = this.i = 0;
      return true;
    }
    if ('on' in was) this.adds(ways.at(from, a), { thread: -1, off: from, a: was.gone, b: 0 });
    if (knots.length > 0) this.adds(ways.knot(knots[0], a), { thread: from.thread, off: null, a: from.t, b: end(from.thread, knots[0]) });
    for (let i = 1; i < knots.length; i += 1) this.adds(ways.knot(knots[i], a), { thread: threads[i - 1], off: null, a: end(threads[i - 1], knots[i - 1]), b: end(threads[i - 1], knots[i]) });
    this.adds(ways.at(to, a), { thread: to.thread, off: null, a: knots.length > 0 ? end(to.thread, knots[knots.length - 1]) : from.t, b: to.t });
    if (beyond !== null) {
      const { x, y, z } = ways.at(to, a), all = Math.hypot(beyond.x - x, beyond.y - y, beyond.z - z), goes = Math.max(0, all - short), k = all > 1e-9 ? goes / all : 0;
      if (goes > 0) this.adds(set(a, x + (beyond.x - x) * k, y + (beyond.y - y) * k, z + (beyond.z - z) * k), { thread: -1, off: to, a: 0, b: goes });
    }
    this.gone = this.i = 0;
    return true;
  }

  private adds({ x, y, z }: Vec3, piece: Piece): void {
    const { line, far } = this, o = line.length - 3;
    far.push(far[far.length - 1] + Math.hypot(x - line[o], y - line[o + 1], z - line[o + 2]));
    line.push(x, y, z);
    this.pieces.push(piece);
  }

  /** She goes no farther on this way. */
  stops(): void {
    const { on, p, slip, a } = this;
    if (this.left <= 0) return;
    if ('thread' in on) {
      const was = copy(a, p);
      this.sits(on);
      set(slip, was.x - p.x, was.y - p.y, was.z - p.z);
      copy(p, was);
      return;
    }
    // Off the web she stays on that line, for it is the only way back.
    const { far, line, pieces, i, gone } = this, { off, a: from } = pieces[i];
    this.straight(gone, a);
    far.length = i + 1;
    line.length = 3 * (i + 1);
    pieces.length = i;
    far.push(gone);
    line.push(a.x, a.y, a.z);
    pieces.push({ thread: -1, off, a: from, b: on.gone });
  }

  /** On along it, no faster than that, cm/s, and turning no quicker than so many radians a second: turning comes before setting off. True: she is there. */
  climbs(speed: number, rate: number, dt: number): boolean {
    const { a, b, far } = this, all = far[far.length - 1], round = ROUND * this.size;
    if (all > 1e-6 && this.gone < all) {
      this.straight(Math.min(all, this.gone + round), a);
      this.straight(Math.max(0, this.gone - round), b);
      const off = this.faces(normalize(set(a, a.x - b.x, a.y - b.y, a.z - b.z), this.forward), rate, dt);
      this.gone = Math.min(all, this.gone + speed * Math.min(1, Math.max(0, Math.cos(off) * 1.4 - 0.4)) * dt);
    }
    this.places(rate, dt);
    return this.gone >= all;
  }

  /** Back along the way she has come by, and facing as she does, no faster than that, cm/s. False: nothing of it is left. */
  backs(speed: number, rate: number, dt: number): boolean {
    if (this.gone <= 0) return false;
    this.gone = Math.max(0, this.gone - speed * dt);
    while (this.i > 0 && this.gone < this.far[this.i]) this.i -= 1;
    this.places(rate, dt);
    return true;
  }

  /** On the spot, toward that way. Returns how far that still is, radians. */
  turns(way: Vec3, rate: number, dt: number): number {
    const off = this.faces(way, rate, dt);
    this.places(rate, dt);
    return off;
  }

  /** She stays where she is. */
  stays(rate: number, dt: number): void {
    this.places(rate, dt);
  }

  /** Is what she is on still whole, or anything within reach of her legs? If it is another thread she is on that from now on, and on no way. False: she falls. */
  holds(isTorn: (thread: number) => boolean = none): boolean {
    const { ways, on, foot, p, slip, size, a } = this;
    if (!isTorn(foot.thread)) return true;
    // Off the web what counts is what the line she is on is fastened to.
    const next = ways.nearest('on' in on ? ways.at(foot, a) : p, ARMS * size, (thread) => ways.bears(thread) && !isTorn(thread));
    if (next === null) return false;
    const was = copy(v3(), p);
    this.sits(next);
    set(slip, was.x - p.x, was.y - p.y, was.z - p.z);
    copy(p, was);
    return true;
  }

  // ---- Where she is on it ----------------------------------------------------------------------------

  /** So far along her way, corner for corner. */
  private straight(gone: number, out: Vec3): Vec3 {
    const { far, line } = this;
    let i = Math.min(this.i, far.length - 2);
    while (i > 0 && gone < far[i]) i -= 1;
    while (i < far.length - 2 && gone > far[i + 1]) i += 1;
    const long = far[i + 1] - far[i], k = long > 1e-9 ? Math.min(1, Math.max(0, (gone - far[i]) / long)) : 1, o = i * 3;
    return set(out, line[o] + (line[o + 3] - line[o]) * k, line[o + 1] + (line[o + 4] - line[o + 1]) * k, line[o + 2] + (line[o + 5] - line[o + 2]) * k);
  }

  private places(rate: number, dt: number): void {
    const { far, gone, p, slip, a } = this, w = Math.min(ROUND * this.size, gone, far[far.length - 1] - gone);
    while (this.i < far.length - 2 && gone > far[this.i + 1]) this.i += 1;
    let x = 0, y = 0, z = 0;
    for (let k = 0; k <= PLACES; k += 1) {
      this.straight(gone - w + (2 * w * k) / PLACES, a);
      const share = (k === 0 || k === PLACES ? 0.5 : 1) / PLACES;
      x += a.x * share;
      y += a.y * share;
      z += a.z * share;
    }
    const e = Math.exp(-dt / SLIPS);
    set(slip, slip.x * e, slip.y * e, slip.z * e);
    set(p, x + slip.x, y + slip.y, z + slip.z);
    this.hangs(rate, dt);
  }

  /** Round her own length, until out of the web is where it belongs. */
  private hangs(rate: number, dt: number): void {
    const { up, forward: f, under: { x, y, z }, a, b } = this, d = x * f.x + y * f.y + z * f.z, side = Math.sqrt(Math.max(0, 1 - d * d)), k = Math.min(1, Math.max(0, (side - UPRIGHT[0]) / (UPRIGHT[1] - UPRIGHT[0])));
    if (k <= 0) return;
    set(a, (x - f.x * d) / side, (y - f.y * d) / side, (z - f.z * d) / side);
    cross(b, up, f);
    const off = Math.atan2(dot(a, b), dot(a, up));
    tip(up, b, clamp(off * (1 - Math.exp(-SOFT * dt)), rate * k * dt));
    normalize(up);
  }

  /** Turns to face that way, one long: round where she hangs, and tipping over where it leads up or down. Returns what is left of it, radians. */
  private faces(way: Vec3, rate: number, dt: number): number {
    const { up, forward, b: left } = this, soft = 1 - Math.exp(-SOFT * dt), most = rate * dt;
    cross(left, up, forward);
    const aside = dot(way, left), ahead = dot(way, forward), flat = Math.hypot(aside, ahead), turn = flat > TIPS ? Math.atan2(aside, ahead) : 0;
    // Behind her she turns first, and tips over later.
    const over = Math.atan2(dot(way, up), flat) * Math.max(0, Math.cos(turn));
    tip(forward, left, clamp(turn * soft, most));
    tip(forward, up, clamp(over * soft, most));
    normalize(forward);
    const d = dot(up, forward);
    normalize(set(up, up.x - forward.x * d, up.y - forward.y * d, up.z - forward.z * d));
    return Math.acos(Math.min(1, Math.max(-1, dot(way, forward))));
  }
}
