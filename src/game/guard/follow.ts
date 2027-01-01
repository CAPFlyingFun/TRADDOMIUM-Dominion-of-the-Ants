/**
 * GOING WITH SOMEBODY: how a few who follow keep near her, each on her own feet. It knows nothing of guardians or players, so that any
 * later companion can go along in the same way.
 *
 * WHERE THERE IS ROOM, on open ground, each has a place of her own beside her or behind, a few body lengths off, and goes to it
 * straight, over the leaves, sticks and stones that lie there (`colony/clamber.ts`). While she goes they move along with their places.
 * The places turn with the way SHE goes, and not with where she looks, nor when she turns round on the spot, nor for a step or two to the side: it takes some way for them to come round. All of them are behind her, loosely, to either
 * side: whoever walks ahead of her seems to lead her (Joshua, 2026-12-27: he followed them before he saw that they were following him). None is
 * between her and the eye the picture is taken from, and no two are close together. Whoever has a place keeps it, until there is a much better one.
 *
 * WHERE THERE ISN'T, in a tunnel or up a stem, they come after her one behind the other, along the very way she went (`Track`): she
 * got through there, so they do. That takes no looking for a way. It is far enough behind her that she can turn round, and when she comes back they step aside, up the wall if need be, and let her by.
 *
 * WHEN SHE STANDS so do they, not all at once, and look about, and now and then one shifts a little. They set off when she has gone some
 * way and not with her every step, or they would seem to be tied to her.
 *
 * Taken over from Thronemound (`Colonist.follow`, `antStroll`, `creatureBrain`): she who is followed is read anew each tick; one is content standing off
 * and not standing on; what one has decided for holds for a while, and is harder to leave than to enter; the thinking is a few times a second, each at
 * another time, and the walking every frame. From TRADDOMIUM v0 (`missionBrain`): deciding where to and getting there are two things.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { allowedSpeed, levelAt } from '../ants/paces';
import { HIGH } from '../colony/clamber';
import { ALERT, DAILY, FASTEST, URGENT } from '../colony/gaits';
import type { Way } from '../colony/route';
import type { Body, Walker } from '../colony/Walker';
import type { WorldSettings } from '../settings';
import type { Place, Step } from '../trail/path';
import { copy, cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { GUARD_NUMBERS } from './contract';
import { Crumbs, EACH } from './crumbs';

const { places, view, way: AHEAD, file, thinks } = GUARD_NUMBERS, RAD = Math.PI / 180;

/** cm from one mark of her way to the next, and how many are kept: five metres. */
const STRIDE = 0.5, KEPT = 1000;
/** cm. What she leaps farther than this, or up or down more than that, nobody can walk after her. */
const LEAP = 2.5, STEEP = 1;
/** cm. As near as this to where she went lately, whoever follows takes the short way; and so far off it she is on it no longer. */
const SHORT = 0.9, OFF_IT = 4.5;
/** cm from her within which one goes to a place beside her, and beyond which she no longer does. */
const NEAR = 30, FAR = 40;
/** cm: no nearer than this does anybody go past her. */
const BY = 1.9;
/** Cosine of how much what she went on may turn, for whoever follows to look past that. */
const BENDS = 0.5;
/** cm: near enough for one who has found her by a way of her own. */
const CLOSE = 3.2;
/** Seconds one keeps to what she has decided for, at the least, and goes by her way after something was in hers. */
const KEEPS = 0.5, ROUND = 1.6;
/** Whoever would have got on so far, cm, in so long, s, and has got no more than such a share of it, is held up by something. */
const HELD = 0.9, WOULD = 0.8, NO_FARTHER = 0.2;
/** cm she has to go for their places to come round to the way she goes. */
const SWINGS = 2.2;
/** In a file nobody stands so near to her, cm, nor so near to the way she comes, when she is no farther off than this. */
const ROOM = 1, ASIDE = 0.75, COMES = 4;
/** cm: nor so near to another of them. */
const APART = 0.5;
/** cm/s: from this speed on whoever has a place moves along with it. 1/s: how much of what she is off it she makes good. */
const MOVES = 2, HOLDS = 1.4;
/** cm behind up to which she makes it good slowly, 1/s, and beyond which faster. So far off, cm, she runs. And so much faster than she who is followed she may always be. */
const BEHIND = 3, MAKES_GOOD = 0.5, CATCHES = 1.2, LOSES = 12, SPARE = 1.35;
/** Up a stem, a trunk or a rock there is room to pass each other, and they come after her so near, cm: the first, and each of the others behind the one before. In a tunnel it is `file`. */
const UP = { first: 4, apart: 1.8 };
/** cm below the ground: as deep as this somebody is in a tunnel, whoever dug it. */
const DEEP = 0.5;
/** cm: as near as this to where she went in, whoever follows goes in as well. */
const IN = 0.9;
/** cm over the ground, and over her: whoever is still so high up comes down the way she went before she goes to a place of her own. */
const DOWN = 1;
/** s. After so long she gives up getting to a crumb, and tries the next. */
const TRIES = 15;
/** s: caught on something for so long, without getting on by as much as the second, cm, she finds a way of her own for so long as the third, s. */
const CAUGHT = 3, GOT = 0.6, ALONE = 6;
/** What speaks against a place that something stands in. */
const TAKEN = 4;

const off = v3(), ahead = { x: 0, z: 0 };

/** The way she has gone. */
export class Track {
  /** The first of them is the `first` there ever was. */
  readonly steps: Step[] = [];
  first = 0;
  /** Another number whenever it was broken off: nobody can go on along it. */
  piece = 0;

  get long(): number {
    return this.steps[this.steps.length - 1]?.along ?? 0;
  }

  note({ at, height, up, mode }: Pick<AntBody, 'at' | 'height' | 'up' | 'mode'>): void {
    if (mode !== 'surface') return;
    const { steps } = this, last = steps[steps.length - 1] as Step | undefined, far = last === undefined ? 0 : Math.hypot(at.wx - last.at.x, height - last.at.y, at.wz - last.at.z);
    if (last !== undefined && far < STRIDE) return;
    if (last !== undefined && (far > LEAP || Math.abs(height - last.at.y) > STEEP)) this.breakOff();
    steps.push({ at: v3(at.wx, height, at.wz), up: copy(v3(), up), along: steps.length === 0 ? 0 : this.long + far });
    if (steps.length <= KEPT) return;
    steps.shift();
    this.first += 1;
  }

  breakOff(): void {
    this.steps.length = 0;
    this.first = 0;
    this.piece += 1;
  }
}

/** Where one of them is on it, and how far behind she stays. */
class Behind implements Way {
  /** Out of all there ever were, the one she is at, and how far along that is. */
  private k = 0;
  private along = 0;
  private piece = -1;
  off = 0;
  readonly onGround = false;
  /** cm she stays behind. */
  behind = 0;

  constructor(private readonly track: Track, private readonly leader: () => Place) {}

  get to(): Place {
    return this.leader();
  }

  /** How far along it she is, cm. */
  get way(): number {
    return this.along;
  }

  get left(): number {
    return Math.max(0, this.track.long - this.behind - this.along);
  }

  readonly isLine = false;
  readonly isShort = false;

  get isOver(): boolean {
    return this.left < 0.05;
  }

  grow(): boolean {
    return true;
  }

  /** She gets onto it where it is nearest to her. False: she is nowhere near it. */
  begin({ at, height }: Place): boolean {
    const { steps, first, piece } = this.track;
    if (this.piece === piece && this.k >= first && this.off < OFF_IT) return true;
    let least = OFF_IT;
    this.piece = -1;
    steps.forEach((s, i) => {
      const d = Math.hypot(s.at.x - at.wx, s.at.y - height, s.at.z - at.wz);
      if (d > least + 0.05) return;
      least = Math.min(d, least);
      this.k = first + i;
      this.along = s.along;
      this.piece = piece;
    });
    this.off = least;
    return this.piece === piece;
  }

  leave(): void {
    this.piece = -1;
  }

  /** She is on it so far along. */
  enter(along: number): void {
    const { steps, first, piece } = this.track, i = Math.max(0, steps.findIndex((s) => s.along >= along - 1e-6));
    this.k = first + i;
    this.along = steps[i]?.along ?? 0;
    this.piece = piece;
    this.off = 0;
  }

  follow({ at, height }: Place): void {
    const { steps, first } = this.track, from = Math.max(0, this.k - first), far = (s: Step): number => Math.hypot(s.at.x - at.wx, s.at.y - height, s.at.z - at.wz);
    let best = from, least = Infinity;
    for (let i = from; i < Math.min(steps.length, from + 9); i += 1) {
      const d = far(steps[i]);
      // Of two that are as near the one farther on.
      if (d > least + 0.05) continue;
      least = Math.min(least, d);
      best = i;
    }
    // She has come back this way since: there is no need to go to where she turned.
    for (let i = steps.length - 1; i > from + 9; i -= 1) if (far(steps[i]) < SHORT) {
      best = i;
      least = far(steps[i]);
      break;
    }
    this.k = first + best;
    this.off = least;
    this.along = steps[best]?.along ?? 0;
  }

  ahead(cm: number): Step | null {
    const { steps, first } = this.track, to = Math.min(this.along + cm, this.track.long - this.behind);
    const from = Math.max(0, this.k - first);
    let i = from;
    // Over a lip and on along its underside is "back", seen from this side of it: no farther than to where her way bends.
    while (i < steps.length - 1 && steps[i].along < to && (i < from + 2 || dot(steps[i].up, steps[from].up) > BENDS)) i += 1;
    return steps[i] ?? null;
  }

  move(cm: number, at: Vec3, up: Vec3, forward: Vec3): void {
    const { steps, first } = this.track;
    this.along = Math.min(this.along + cm, Math.max(this.along, this.track.long - this.behind));
    this.off = 0;
    let i = Math.max(0, this.k - first);
    while (i < steps.length - 1 && steps[i + 1].along <= this.along) i += 1;
    this.k = first + i;
    const a = steps[i] as Step | undefined, b = steps[Math.min(steps.length - 1, i + 1)];
    if (a === undefined) return;
    const long = b.along - a.along, t = long > 0 ? Math.min(1, Math.max(0, (this.along - a.along) / long)) : 0;
    set(at, a.at.x + (b.at.x - a.at.x) * t, a.at.y + (b.at.y - a.at.y) * t, a.at.z + (b.at.z - a.at.z) * t);
    set(up, a.up.x, a.up.y, a.up.z);
    if (long > 0) set(forward, b.at.x - a.at.x, b.at.y - a.at.y, b.at.z - a.at.z);
  }
}

/** As far round from the way ahead, but no farther forward than any place is. */
function behindHer(turn: number): number {
  const t = Math.atan2(Math.sin(turn), Math.cos(turn));
  return Math.sign(t) * Math.max(places.least * RAD, Math.abs(t));
}

/** What following asks of the world. */
export interface Country {
  readonly settings: WorldSettings;
  heightAt(at: WorldPoint): number;
  /** Dry land where an ant would go. */
  isGood(at: WorldPoint): boolean;
  /** Nothing stands there that is too high to climb over. */
  isFree(at: WorldPoint): boolean;
}

/** One who follows. */
export class Follower {
  /** `beside`: at a place of her own. `behind`: along the way she who is followed went. `after`: she has lost her, and finds a way of her own. */
  mode: 'beside' | 'behind' | 'after' = 'after';
  readonly behind: Behind;
  /** Which place she has: how far round from the way ahead, radians, and how far off, cm; and where that is now. */
  turn = 0;
  far = 0;
  readonly place = v3();
  has = false;
  /** Seconds: until she thinks again, that she has been at what she is at, that she goes by the way for something was in hers, and until she shifts. */
  thinks: number;
  kept = 0;
  round = 0;
  shifts = 0;
  /** She is on her way to it: how long, from where, and how far she would have got, and which way, had nothing been in hers. */
  goes = false;
  readonly was = { since: 0, wx: 0, wz: 0, x: 0, z: 0 };
  /** Where on her way she has last gone in under the ground after her, cm along it. */
  door = -1;
  /** Which way she looks when she stands. */
  looks = 0;
  /** So many times as far off as is usual: she has been told so (`orders/`). */
  spread = 1;
  /** cm: so near and no nearer, and no farther than that, does she keep behind her whom she follows, and has no place beside her: her own ant, while the player goes about as an animal (`control/`). Null: she has one. */
  trails: readonly [near: number, far: number] | null = null;
  /** Then: how much of the way she has before her, cm, to which crumb of it she is on her way, or -1, and for how long, s. */
  left = 0;
  crumb = -1;
  tries = 0;
  /** How far along the very way she went it has got, cm, as it last got on. */
  got = -Infinity;
  /** Her body, since she first followed. */
  body: AntBody | null = null;

  constructor(track: Track, leader: () => Place, readonly n: number) {
    this.behind = new Behind(track, leader);
    // Each at another time.
    this.thinks = (n % 5) * thinks * 0.2;
  }
}

export class Company {
  readonly track = new Track();
  /** And the long way, kept only for whoever may be far behind (`Follower.trails`). */
  readonly crumbs = new Crumbs();
  drops = false;
  private leader: AntBody | null = null;
  private eye: Body | null = null;
  /** The way she goes or faces, flat, and whether she goes. */
  readonly heading = v3(0, 0, 1);
  /** How fast she gets on over the ground, cm/s, and which way: round the rim of a leaf and back under it that is hardly at all. */
  private readonly drift = v3();
  isGoing = false;
  /** Seconds she has stood still. */
  still = 0;
  /** She is on open ground, with room beside her. */
  isOpen = false;
  private isUnder = false;
  /** Where she went under the ground, or else where she is, and how far along her way that was. */
  private door: (Place & { readonly along: number }) | null = null;
  private readonly was = { wx: NaN, wz: NaN, height: NaN };
  private readonly all: Follower[] = [];

  constructor(private readonly country: Country) {}

  join(n: number): Follower {
    const f = new Follower(this.track, () => this.leader as Place, n);
    this.all.push(f);
    return f;
  }

  leave(f: Follower): void {
    this.all.splice(this.all.indexOf(f), 1);
  }

  /** Once a frame, when she has moved: she who is followed, whether she is under the ground, and where the picture is taken from, if anybody looks. */
  lead(leader: AntBody, under: boolean, eye: Body | null, dt: number): void {
    const { was, heading, drift } = this, { at, height, mode, forward } = leader, dx = at.wx - was.wx, dy = height - was.height, dz = at.wz - was.wz, far = Math.hypot(dx, dz), here = far < 10, ease = 1 - Math.exp(-dt / 0.25), flat = Math.hypot(forward.x, forward.z);
    this.leader = leader;
    this.eye = eye;
    this.track.note(leader);
    if (this.drops) this.drop(leader);
    Object.assign(was, { wx: at.wx, wz: at.wz, height });
    if (dt > 0) set(drift, here ? drift.x + (dx / dt - drift.x) * ease : 0, here ? drift.y + (dy / dt - drift.y) * ease : 0, here ? drift.z + (dz / dt - drift.z) * ease : 0);
    const fast = Math.hypot(drift.x, drift.z), goes = fast > 0.8;
    // The way she goes, or went last: they don't run round her whenever she looks about. Only when she has just come here it is the way she faces.
    if (dt > 0 && (goes || (!here && flat > 0.3))) {
      const k = here ? 1 - Math.exp(-far / SWINGS) : 1, wx = goes ? drift.x / fast : forward.x / flat, wz = goes ? drift.z / fast : forward.z / flat;
      const x = heading.x + (wx - heading.x) * k, z = heading.z + (wz - heading.z) * k, l = Math.hypot(x, z);
      if (l > 0.05) set(heading, x / l, 0, z / l);
      else set(heading, wx, 0, wz);
    }
    this.isGoing = leader.speed > (this.isGoing ? 0.3 : 0.8);
    this.still = this.isGoing ? 0 : this.still + dt;
    const over = height - this.country.heightAt(at);
    this.isUnder = under || over < -DEEP;
    if (!this.isUnder || this.track.steps.length < 2) this.door = { at: world(at.wx, at.wz), height, along: this.track.long };
    // On a leaf, a stick or a stone she is still on open ground, and under one too. Up a stem or a trunk she no longer is.
    this.isOpen = !this.isUnder && mode === 'surface' && over < HIGH;
  }

  private drop(leader: AntBody): void {
    if (leader.mode !== 'air') this.crumbs.note(leader);
    else if (this.country.isGood(leader.at)) this.crumbs.note({ at: leader.at, height: this.country.heightAt(leader.at) });
  }

  /** One tick for one of them: she keeps near her. `roll`: 0..1, another number each time. */
  follow(w: Walker, f: Follower, roll: () => number): void {
    const { leader } = this;
    if (leader === null) return;
    const far = w.farFrom(leader), i = this.all.indexOf(f);
    f.body = w.body;
    f.thinks -= w.dt;
    f.kept += w.dt;
    f.round -= w.dt;
    if (f.kept > KEEPS) this.decide(w, f, far);
    if (f.trails !== null) return this.trails(w, f, f.trails, leader, far);
    if (f.mode === 'beside') this.beside(w, f, leader, roll);
    else if (f.mode === 'behind') {
      const { behind } = f, { first, apart } = this.isUnder ? file : UP, deep = w.body.height - this.country.heightAt(w.body.at) < -DEEP;
      // She is out in the open again, and this one still up or down there: all of the way after her. There she goes to a place of her own.
      behind.behind = this.isOpen && (deep || this.isUp(w)) ? 0 : (first + i * apart * (this.isOpen ? 0.5 : 1)) * f.spread * (this.isOpen && f.round > 0 ? 0.3 : 1);
      if (!deep && this.goesIn(w, f, leader, i)) return;
      if (this.stepsAside(w, leader)) f.goes = false;
      else if (behind.left < (f.goes ? 0.3 : 1.2)) {
        f.goes = false;
        if (!this.makesRoom(w, i)) w.stop();
      } else {
        f.goes = true;
        w.along(behind, this.paceFor(w, leader.speed, behind.left));
      }
    } else if (far < CLOSE) w.stop();
    else w.chase(leader, this.paceFor(w, leader.speed, far), 6);
  }

  /** So far behind her: by the very way she went, or from crumb to crumb, or by a way of her own. On her own feet, no faster than they are, and with an eye to her breath. */
  private trails(w: Walker, f: Follower, [near, most]: readonly [number, number], leader: AntBody, far: number): void {
    const { behind } = f, { body } = w, middle = (near + most) / 2, on = f.mode === 'behind' && f.round <= 0, flies = leader.mode === 'air';
    behind.behind = middle;
    // Up in the air there is no way to her. It is to right under her.
    const to: Place = flies ? { at: leader.at, height: this.country.heightAt(leader.at) } : leader, off = flies ? w.farFrom(to) : far;
    f.left = on ? behind.left : Math.max(0, off - middle);
    if (off < near || (on && f.goes && behind.left < 0.3) || (!f.goes && off < most)) {
      f.goes = false;
      f.crumb = -1;
      if (this.clears(w, f, leader, far)) return;
      // Whoever waits keeps an eye on her.
      if (body.mode !== 'surface' || w.faces(v3(leader.at.wx - body.at.wx, 0, leader.at.wz - body.at.wz))) w.stop();
      return;
    }
    f.goes = true;
    if (on) {
      f.crumb = -1;
      // Something there doesn't let her by, though it let the other: by a way of her own round it, for a while.
      if (behind.way > f.got + GOT || behind.way < f.got - GOT) {
        f.got = behind.way;
        f.tries = 0;
      } else if ((f.tries += w.dt) > CAUGHT) {
        f.tries = 0;
        f.round = ALONE;
        behind.leave();
        w.forget();
        return w.stop();
      }
      const over = body.height - this.country.heightAt(body.at) >= -DEEP;
      if (!over || !this.goesIn(w, f, leader, 0)) w.along(behind, this.hastens(w, leader.speed, behind.left));
      return;
    }
    const crumb = this.crumbFor(w, f, to, off);
    if (crumb !== null) f.left = Math.max(0, w.farFrom(crumb) + (this.crumbs.end - f.crumb) * EACH - middle);
    w.chase(crumb ?? to, this.hastens(w, leader.speed, f.left), crumb === null ? Math.max(6, off * 0.1) : 1);
  }

  /** The place on the long way she went that this one is to go to next, or null: straight to her. */
  private crumbFor(w: Walker, f: Follower, to: Place, off: number): Place | null {
    const { crumbs } = this, { body } = w, was = f.crumb;
    f.crumb = was < 0 ? crumbs.nearest(body) : crumbs.next(was, body);
    f.tries = f.crumb === was && was < crumbs.end ? f.tries + w.dt : 0;
    // There is no getting to that one: on to the next.
    if (f.tries > TRIES) {
      f.tries = 0;
      f.crumb += 1;
    }
    const crumb = crumbs.at(f.crumb);
    return crumb === null || off <= w.farFrom(crumb) || Math.hypot(to.at.wx - crumb.at.wx, to.at.wz - crumb.at.wz) > off * 2 ? null : crumb;
  }

  /** Out from under her, however big she is whom this one follows. False: there is room. */
  private clears(w: Walker, f: Follower, leader: AntBody, far: number): boolean {
    const { body } = w, room = places.lengths[0] * w.length * f.spread;
    if (far > room || body.mode !== 'surface' || body.height - this.country.heightAt(body.at) > HIGH) return this.stepsAside(w, leader);
    const x = body.at.wx - leader.at.wx, z = body.at.wz - leader.at.wz, l = Math.hypot(x, z), to = l < 0.1 ? v3(-this.heading.x, 0, -this.heading.z) : v3(x / l, 0, z / l), at = world(leader.at.wx + to.x * room * 1.2, leader.at.wz + to.z * room * 1.2);
    w.forget();
    w.across({ at, height: this.country.heightAt(at) }, URGENT);
    return true;
  }

  /** As fast as she who is followed while she is where she should be, and faster the farther behind she is. Short of breath she takes it easy until she has some again: running herself dry she would get no farther. */
  private hastens(w: Walker, speed: number, late: number): number {
    const { settings } = this.country, wants = levelAt(w.body, speed + Math.max(0, late) * MAKES_GOOD, settings);
    return Math.max(DAILY, Math.min(w.hastens(Infinity), wants));
  }

  /** She comes this way, or stands right here: off to the side, along whatever this one is on, and in a tunnel that is up its wall. False: she has room. */
  private stepsAside(w: Walker, leader: AntBody): boolean {
    const { drift } = this, { body, n } = w, fast = Math.hypot(drift.x, drift.y, drift.z), going = fast > 0.8;
    set(off, body.at.wx - leader.at.wx, body.height - leader.height, body.at.wz - leader.at.wz);
    const far = Math.hypot(off.x, off.y, off.z), ahead = going ? dot(off, drift) / fast : 0;
    if (far > COMES || (far > ROOM && ahead <= 0)) return false;
    // Off from the line she goes in, or, while she stands, from her.
    if (going) set(off, off.x - (drift.x / fast) * ahead, off.y - (drift.y / fast) * ahead, off.z - (drift.z / fast) * ahead);
    const by = Math.hypot(off.x, off.y, off.z);
    if (by > (going ? ASIDE : ROOM)) return false;
    // Right before her each has a side of her own.
    if (by < 0.1) normalize(cross(off, going ? drift : leader.forward, body.up), body.forward);
    if (by < 0.1 && n % 2 === 0) set(off, -off.x, -off.y, -off.z);
    const l = Math.hypot(off.x, off.y, off.z);
    w.forget();
    w.straightTo({ at: world(body.at.wx + off.x / l, body.at.wz + off.z / l), height: body.height + off.y / l }, this.isGoing ? URGENT : ALERT);
    return true;
  }

  /** Where they have all been pushed aside at once they would stand in each other: whoever comes later in the file goes a step farther, along what she is on. False: she has room. */
  private makesRoom(w: Walker, i: number): boolean {
    const { body } = w, { up, forward } = body;
    for (let k = 0; k < i; k += 1) {
      const { mode, body: o } = this.all[k];
      if (o === null || mode !== 'behind') continue;
      set(off, body.at.wx - o.at.wx, body.height - o.height, body.at.wz - o.at.wz);
      if (Math.hypot(off.x, off.y, off.z) > APART) continue;
      tangent(off, off, up);
      // Right in her, or over her: back the way she came.
      if (Math.hypot(off.x, off.y, off.z) < 0.05) set(off, -forward.x, -forward.y, -forward.z);
      normalize(off, forward);
      w.forget();
      w.straightTo({ at: world(body.at.wx + off.x, body.at.wz + off.z), height: body.height + off.y }, DAILY);
      return true;
    }
    return false;
  }

  /** She has gone under the ground, and this one is still over it: in after her where she went in, and not where it is nearest to her through the soil. False: she is there. */
  private goesIn(w: Walker, f: Follower, leader: AntBody, i: number): boolean {
    const { door, track } = this;
    if (!this.isUnder || door === null || door.along > track.long) return false;
    const far = w.flatTo(door);
    // She has gone in there already, unless she is still out here and somewhere else.
    if (f.door === door.along && far < IN * 2) return false;
    // One after the other, each when she whom she follows is far enough in for her.
    const may = track.long - door.along > f.behind.behind * 0.5;
    if (may && far < IN) {
      f.door = door.along;
      f.behind.enter(door.along);
      return false;
    }
    if (!may && far < IN + i * w.length * 1.5) w.stop();
    else {
      w.forget();
      w.across(door, this.paceFor(w, leader.speed, far));
    }
    return true;
  }

  /** Is she still up there, when she whom she follows is down again? */
  private isUp({ body: { at, height } }: Walker): boolean {
    return height - (this.leader?.height ?? 0) > DOWN && height - this.country.heightAt(at) > DOWN;
  }

  private decide(w: Walker, f: Follower, far: number): void {
    // Harder to leave than to enter.
    const over = w.body.height - this.country.heightAt(w.body.at), open = f.trails === null && this.isOpen && !w.inNest && over > -DEEP && over < HIGH * 1.2 && (f.mode === 'beside' || !this.isUp(w)) && f.round <= 0 && far < (f.mode === 'beside' ? FAR : NEAR);
    const goesIn = this.isUnder && over > -DEEP && this.door !== null && this.door.along <= this.track.long && w.flatTo(this.door) < FAR;
    const mode = open ? 'beside' : goesIn || f.behind.begin(w.body) ? 'behind' : 'after';
    if (mode === f.mode) return;
    f.mode = mode;
    f.kept = 0;
    f.has = false;
    f.was.since = 0;
    if (mode !== 'behind') f.behind.leave();
    w.forget();
  }

  /** As fast as she who is followed. Who is a little off her place makes that good little by little, and only who is really behind goes a pace or two faster. */
  private paceFor(w: Walker, speed: number, far: number): number {
    return this.within(w, speed, speed + Math.min(far, BEHIND) * MAKES_GOOD + Math.max(0, far - BEHIND) * CATCHES, far);
  }

  /** At so many cm/s, and never at a pace there is no need for: running is for whoever has lost her. */
  private within(w: Walker, speed: number, wants: number, far: number): number {
    const { settings } = this.country, most = far > LOSES ? FASTEST : Math.max(this.isGoing ? URGENT : ALERT, levelAt(w.body, speed * SPARE, settings));
    return Math.max(DAILY * 0.8, Math.min(most, FASTEST, levelAt(w.body, wants, settings)));
  }

  private beside(w: Walker, f: Follower, leader: AntBody, roll: () => number): void {
    if (f.thinks <= 0) {
      f.thinks = thinks;
      this.choose(w, f, leader);
    }
    if (!this.isGoing && (f.shifts -= w.dt) <= 0) {
      f.shifts = places.shifts[0] + (places.shifts[1] - places.shifts[0]) * roll();
      f.looks = (roll() - 0.5) * 2.4;
      f.turn += (roll() - 0.5) * 0.9;
      f.turn = behindHer(f.turn);
      f.far = Math.min(places.lengths[2] * w.length * f.spread, Math.max(places.lengths[0] * w.length * 0.8 * f.spread, f.far * (0.85 + 0.3 * roll())));
      f.goes = true;
    }
    this.whereIs(leader, f.turn, f.far, f.place);
    const to: Place = { at: world(f.place.x, f.place.z), height: f.place.y }, d = w.flatTo(to), l = w.length;
    if (this.isGoing && leader.speed > MOVES) return this.keepUp(w, f, leader, to);
    if (d < l * places.stands || (!f.goes && d < l * places.goes * (this.isGoing ? 0.6 : 1))) {
      f.goes = false;
      f.was.since = 0;
      // Out and away from her, each to her own side.
      const turn = f.turn + f.looks, { x, z } = this.heading;
      if (this.isGoing || w.faces(v3(x * Math.cos(turn) - z * Math.sin(turn), 0, z * Math.cos(turn) + x * Math.sin(turn)))) w.stop();
      return;
    }
    const pace = this.paceFor(w, leader.speed, d);
    f.goes = true;
    w.forget();
    const next = this.past(w, leader, to, f.turn);
    w.across(next, pace);
    this.getsOn(w, f, pace, next);
  }

  /** The place moves, and she with it: as fast as she who is followed, and besides that toward where in it she should be. Stopping there each time she would always be behind. */
  private keepUp(w: Walker, f: Follower, leader: AntBody, to: Place): void {
    const { heading, drift } = this, { at } = w.body;
    let next = this.past(w, leader, to, f.turn), pace = this.paceFor(w, leader.speed, w.flatTo(to));
    f.goes = true;
    w.forget();
    if (next === to) {
      const x = drift.x + (to.at.wx - at.wx) * HOLDS, z = drift.z + (to.at.wz - at.wz) * HOLDS, fast = Math.hypot(x, z);
      // She has got ahead of it: it comes to her.
      if (fast < MOVES * 0.5 || (x * heading.x + z * heading.z < 0 && w.flatTo(to) < BY)) {
        f.was.since = 0;
        return w.stop();
      }
      pace = this.within(w, leader.speed, fast, w.flatTo(to));
      next = { at: world(at.wx + x, at.wz + z), height: to.height };
    }
    w.across(next, pace);
    this.getsOn(w, f, pace, next);
  }

  /** Something is in her way that she doesn't get over: by the way she who is followed went, for a while. Whoever only comes slowly, or has turned round with her, isn't held up: what she wanted then comes to little. */
  private getsOn(w: Walker, f: Follower, pace: number, to: Place): void {
    const { was } = f, { at } = w.body, x = to.at.wx - at.wx, z = to.at.wz - at.wz, far = Math.hypot(x, z), k = far > 0 ? Math.min(1, (allowedSpeed(w.body, pace, w.body.spent, this.country.settings) * w.dt) / far) : 0;
    if (was.since === 0) Object.assign(was, { wx: at.wx, wz: at.wz, x: 0, z: 0 });
    was.x += x * k;
    was.z += z * k;
    if ((was.since += w.dt) < HELD) return;
    const wants = Math.hypot(was.x, was.z);
    if (w.close && wants > WOULD && (at.wx - was.wx) * was.x + (at.wz - was.wz) * was.z < wants * wants * NO_FARTHER) f.round = ROUND;
    was.since = 0;
  }

  /** Which way round from the way she goes just now somebody is, radians. Her places take some way to come round; out of her way one gets at once. */
  private roundFrom(wx: number, wz: number, way: { x: number; z: number }): number {
    const { drift, heading } = this, fast = Math.hypot(drift.x, drift.z), now = this.isGoing && fast > 0.8;
    way.x = now ? drift.x / fast : heading.x;
    way.z = now ? drift.z / fast : heading.z;
    return Math.atan2(way.z * -wx + way.x * wz, way.x * wx + way.z * wz);
  }

  /** Is she right where the other is going? */
  private isBeforeHer({ body: { at } }: Walker, leader: AntBody): boolean {
    const wx = at.wx - leader.at.wx, wz = at.wz - leader.at.wz;
    return this.isGoing && Math.hypot(wx, wz) < AHEAD.ahead && Math.abs(this.roundFrom(wx, wz, ahead)) < AHEAD.turn * RAD;
  }

  /** Straight there. But whoever is in her way gets out of it first, to the side she is on, and nobody goes right past her nose: round behind her to the other side. */
  private past(w: Walker, leader: AntBody, to: Place, turn: number): Place {
    const { at } = w.body, wx = at.wx - leader.at.wx, wz = at.wz - leader.at.wz, side = this.roundFrom(wx, wz, ahead) < 0 ? -1 : 1, { x, z } = ahead;
    let by: number | null = null;
    if (this.isBeforeHer(w, leader)) by = side * Math.PI * 0.5;
    else {
      const dx = to.at.wx - at.wx, dz = to.at.wz - at.wz, long = Math.hypot(dx, dz), t = -(wx * dx + wz * dz) / long;
      if (long < 1e-3 || t < 0 || t > long || Math.abs(wx * dz - wz * dx) / long > BY * 0.75) return to;
      by = Math.sin(turn) * side < 0 ? Math.PI : side * Math.PI * 0.5;
    }
    const c = Math.cos(by) * BY, s = Math.sin(by) * BY, p = world(leader.at.wx + x * c - z * s, leader.at.wz + z * c + x * s);
    return { at: p, height: this.country.heightAt(p) };
  }

  /** So far round from the way ahead, and so far off. */
  private whereIs({ at }: Place, turn: number, far: number, into: Vec3): Vec3 {
    const { x, z } = this.heading, c = Math.cos(turn), s = Math.sin(turn), p = world(at.wx + (x * c - z * s) * far, at.wz + (z * c + x * s) * far);
    return set(into, p.wx, this.country.heightAt(p), p.wz);
  }

  /** The best place there is for her, the one she has if that is still a good one. */
  private choose(w: Walker, f: Follower, leader: AntBody): void {
    const i = this.all.indexOf(f), l = w.length, p = v3();
    let best = f.has ? this.cost(w, f, leader, f.turn, f.far, p, i) - places.keeps : Infinity;
    // She may have led her up to a big stone since.
    if (best < Infinity && !this.country.isFree(world(p.x, p.z))) best += TAKEN;
    // Good enough, and she stays with it.
    if (best < 0) return;
    for (const degrees of places.turns) for (const [m, many] of places.lengths.entries()) {
      const turn = degrees * RAD, far = many * l * f.spread, cost = this.cost(w, f, leader, turn, far, p, i) + m * 0.1;
      if (cost >= best || !this.country.isGood(world(p.x, p.z)) || !this.country.isFree(world(p.x, p.z))) continue;
      best = cost;
      f.turn = turn;
      f.far = far;
      f.has = true;
    }
  }

  /** What speaks against a place: that it is a long way there, that it isn't where this one likes to be, that it is in her way, in the picture's, or somebody else's. */
  private cost(w: Walker, f: Follower, leader: AntBody, turn: number, far: number, p: Vec3, i: number): number {
    this.whereIs(leader, turn, far, p);
    const round = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))), likes = Math.abs(places.turns[0]) * RAD;
    let cost = Math.hypot(p.x - w.body.at.wx, p.z - w.body.at.wz) * 0.12 + Math.abs(round - likes) * 1.1;
    if (round < AHEAD.turn * RAD && far < AHEAD.ahead) cost += 5;
    cost += this.blocks(p, leader) * 6;
    this.all.forEach((o, k) => {
      if (o === f || !o.has || o.mode !== 'beside') return;
      const gap = Math.hypot(o.place.x - p.x, o.place.z - p.z) / (places.apart * w.length);
      // The one who was there first keeps it.
      if (gap < 1) cost += (1 - gap) * (k < i ? 5 : 3);
    });
    return cost;
  }

  /** 0..1: how much of the view of her somebody at this place would take away. */
  private blocks(p: Vec3, { at, height }: Place): number {
    const { eye } = this;
    if (eye === null) return 0;
    const ex = eye.at.wx, ey = eye.height, ez = eye.at.wz, dx = at.wx - ex, dy = height + 0.1 - ey, dz = at.wz - ez, long = dx * dx + dy * dy + dz * dz;
    const px = p.x - ex, py = p.y + 0.1 - ey, pz = p.z - ez, t = long > 0 ? Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / long)) : 0;
    const line = Math.hypot(px - dx * t, py - dy * t, pz - dz * t), near = Math.hypot(px, py, pz);
    return Math.max(0, 1 - line / view.clear, 1 - near / view.eye);
  }
}
