/**
 * ONE NESTMATE'S BODY, and how she gets about. She walks as the player does (`ants/motion.ts`), over whatever is there, along a
 * way that was found for her (`route.ts`), and goes round whoever is in it.
 *
 * NEAR THE PLAYER AND IN SIGHT she takes every step. Out of sight she is moved along her way by the clock, now and then,
 * and is put on her feet where she is when somebody comes near enough to see her: that is never a jump, for it is the same way.
 *
 * What she does and why is `errands.ts`. All of it is written as if it took no time: a `yield` is until the next time her body is
 * moved, and `dt` how long that was.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { newBody, STILL, type AntBody, type AntPose } from '../ants/body';
import { bodyLength, type AntKindId } from '../ants/kinds';
import { stepAnt } from '../ants/motion';
import { notesOf, sign } from '../ants/notes';
import { allowedSpeed, shareOfTop } from '../ants/paces';
import type { Repose } from '../ants/repose';
import { tire } from '../ants/stamina';
import { speedWith } from '../carry/weight';
import { newHit, type SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import type { PathWorld, Place } from '../trail/path';
import { copy, cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { clamber, isHole, isLittered } from './clamber';
import type { Activity, Wish } from './contract';
import { ALERT, DAILY, eased, FASTEST, HASTE, hastes, isWinded, URGENT } from './gaits';
import { COLONY_NUMBERS } from './mind';
import { bendsRound, partsFrom, type Body, type Neighbour } from './passing';
import { Route, tasteOf, type Trodden, type Way } from './route';
import type { Smell } from './scent';

export type { Body, Neighbour } from './passing';

/** What a body asks of the world. */
export interface Grounds {
  readonly surface: SurfaceWorld;
  readonly path: PathWorld;
  readonly settings: WorldSettings;
  readonly trodden: Trodden;
  /** Is this place in the nest, under the ground? */
  holds(at: WorldPoint, height: number): boolean;
  /** Everybody else who is near enough to her to be walked round, and every drop but the one she has come for. */
  near(of: Walker): readonly Neighbour[];
  /** This frame has spent enough on finding ways. */
  readonly enough: () => boolean;
}

/** cm: how far ahead on her way she looks, on open ground and in a tunnel or up something, and how far off it she may be before she looks for another one. */
const AHEAD = 1.9, AHEAD_IN = 1.2, LOST = 4.5;
/** Seconds without getting on before she tries another way, and so often before she gives it up. */
const PATIENCE = 0.9, TRIES = 9;
/** cm/s. One who goes slower than this has more of it. */
const BRISK = 3.5;
/** From the second try on she pulls herself through: so many cm right along her way, over whatever it was, and so fast against her walk. */
const PULLS = 2.6, SLOWLY = 0.55;
/** Whoever is moved along by the clock gets on as fast as one who has to go round things. */
const REAL = 0.86;
/** cm to the right of the middle that she keeps, so that two who meet pass each other. In a nest there is room on the walls: there it is so many times that, for one more and for another less, so that those who go the same way don't all go in one line. */
const LANE = 0.42, LANES = [0.6, 2.1] as const;
/** Turned so far, radians, within so many cm, she is only going round in circles. */
const DIZZY = 5.5, SPOT = 1;
/** cm round a mouth of the nest that belong to its rim, past where the ground begins to fall away. */
const RIM = 0.8;
/** Body lengths: where it is looked for a hole, from her on the way she goes. */
const HOLES = [0, 0.3, 0.7] as const;
/** cm over the ground: at this height she feels whether something lies there. */
const BESIDE = 0.35;
/** Body lengths: how near to somebody she keeps with something after them, when they stand close. */
const CLOSE = 0.6;
/** cm/s: no faster than this is she moved out of somebody she has got into. */
const PARTS = 5;
/** rad/s: how fast one who only looks about turns. */
const LOOKS = 1.5;
/** cm: this near to one place on her way through a tunnel she makes for the next. She goes on its wall as well as on its floor. */
const PASSED = 1.1;
/** s: how long she takes to be as fast as she wants to be, and with a step to the side. 1/s: how briskly she turns meanwhile. */
const STARTS = 0.08, STEPS_ASIDE = 0.02, COMES_ROUND = 14;
/** How straight up something looks that she stands on, and doesn't hang from. */
const UPRIGHT = 0.7;
/** rad/s: no faster than this she turns to where her way leads. One who has to be somewhere in time turns as fast as she can. */
const TURNS = COLONY_NUMBERS.walls.turns;
/** cm: whoever is moved along her way is put back on what it lies on where it is no farther off than this, in a nest and out in the open. */
const KEEPS = 2, KEEPS_OUT = 0.3;
/** cm: so far off a way over the walls of the nest she isn't on it any more, and looks for another from where she is. */
const STRAYS = 2.2;
/** What a tick may be for one who takes every step, s. */
const STEP = 0.05;

const out = v3(), side = v3(), a = v3(), look = v3(), right = v3();
const hit = newHit();

export class Walker {
  readonly body: AntBody;
  /** What she has set out for, and what others see her at. */
  wish: Wish = 'explores';
  doing: Activity = 'explores';
  /** What she is doing about it (`errands.ts`). */
  work: Generator<undefined, void> | null = null;
  /** She is near and in sight: she takes every step. */
  close = false;
  /** Seconds since she was last moved, and since that was looked at. */
  owed = 0;
  dt = 0;
  /** What she has in her jaws, by name, and what it weighs, mg. */
  holds: string | null = null;
  weighs = 0;
  /** What her mouth is at, or null, and the name of what she has come to drink or eat from. */
  sips: Vec3 | null = null;
  meal: string | null = null;
  /** How often she has failed to bring home what she has. */
  failed = 0;
  /** A thing she had to let go of on the way home. */
  left: string | null = null;
  /** She has just come home with some of this, and there was more. */
  again: Smell | null = null;
  /** The piece of her day she is in, for what is left to chance in it, and how often she has chosen. */
  piece = 0;
  chosen = 0;
  /** She is on her toes: so many paces a second she gets faster, and no slow step to begin with. 0: like everybody. */
  braced = 0;
  /** She goes where she has to without turning for it, and may be going sideways or back (`led` in `AntPose`). */
  sidling = false;
  /** The share of her pace that is left to her with something holding on to her, a spider's web (`webs/Folk.ts`). 0: she goes nowhere, and what she was at waits. */
  free = 1;
  /** How often something came to nothing: for the tests and the reports. */
  readonly tale: string[] = [];
  private route: Way | null = null;
  private lane: number;
  private readonly wide: number;
  /** So near to the end of her way she is to stop, cm. */
  private stopsAt = 0;
  /** How far she still pulls herself along, cm. */
  private pulls = 0;
  /** After something that moves: where she was a moment ago, since when, s, and how often she has not got on since. */
  private readonly was = { wx: 0, wz: 0, height: 0, since: 0, tries: 0 };
  /** Where she was when she began to turn, how far she has turned since, radians, and which way she looks. */
  private readonly spun = { wx: 0, wz: 0, turned: 0, way: 0 };
  /** How she gets on while she steps aside, cm/s, and that she has just done so. */
  private readonly drift = v3();
  private sidled = false;
  /** She has come to stand and needs no more steps. */
  private stands = false;
  /** The pace she really goes at: it comes to the one she wants. And she has run herself short of breath. */
  private gait = 0;
  private winded = false;
  /** Her breath has been seen to in this tick: by the step she took, or by the animal she hangs on to. */
  private breathed = false;

  /** `body`: one that is there already, and goes by herself from here on (`control/Guarding.ts`). Left out: a new one. */
  constructor(readonly name: string, readonly n: number, readonly kind: AntKindId, private readonly grounds: Grounds, body: AntBody = newBody(kind, world(0, 0), 0)) {
    this.body = body;
    this.lane = LANE * (0.8 + 0.05 * n);
    this.wide = LANES[0] + (LANES[1] - LANES[0]) * ((n * 0.618034) % 1);
  }

  get length(): number {
    return bodyLength(this.body, this.grounds.settings);
  }

  get place(): Place {
    return this.body;
  }

  /** How much of the way she is on is still before her, cm. */
  get toGo(): number {
    return this.route?.left ?? 0;
  }

  /** How fast she gets on when she runs, cm/s. */
  private get runs(): number {
    return this.speed(FASTEST) * REAL;
  }

  /** About how long she takes for so many cm when she hurries (`hastens`), s. */
  hurries(left: number): number {
    const walks = Math.min(left, HASTE.walks), marches = Math.min(left, HASTE.runs) - walks;
    return (walks / this.speed(ALERT) + marches / this.speed(URGENT) + (left - walks - marches) / this.speed(FASTEST)) / REAL;
  }

  /** The pace at which she hurries to something so far off, cm. */
  hastens(far: number): number {
    this.winded = isWinded(this.body.stamina, this.winded);
    return hastes(far, this.winded);
  }

  farFrom({ at, height }: Body): number {
    return Math.hypot(at.wx - this.body.at.wx, height - this.body.height, at.wz - this.body.at.wz);
  }

  get inNest(): boolean {
    const { at, height, up } = this.body;
    return this.grounds.holds(at, height + 0.05) || this.grounds.holds(world(at.wx + up.x * 0.25, at.wz + up.z * 0.25), height + up.y * 0.25);
  }

  // ---- Being somewhere -----------------------------------------------------------------

  /** She is here now, however she came to be. */
  put(at: WorldPoint, height: number, forward?: Vec3): void {
    const { body } = this;
    body.at = world(at.wx, at.wz);
    body.height = height;
    body.mode = 'surface';
    body.speed = 0;
    set(body.up, 0, 1, 0);
    if (forward !== undefined) copy(body.forward, forward);
    square(body);
    this.route = null;
    this.stands = false;
    if (this.close) this.settle();
  }

  /** On whatever really is there. */
  private settle(): void {
    const { body, grounds: { surface } } = this;
    for (let i = 0; i < 4; i += 1) {
      surface.nearest(body.at, body.height, hit);
      if (Math.abs(hit.distance) < 0.004) break;
      const { normal: n, distance: d } = hit;
      body.at = world(body.at.wx - n.x * d, body.at.wz - n.z * d);
      body.height -= n.y * d;
    }
    copy(body.up, hit.normal);
    square(body);
    body.mode = 'surface';
  }

  /** From now on she takes every step, or is moved along. */
  comesNear(close: boolean): void {
    if (close === this.close) return;
    this.close = close;
    this.stands = false;
    this.pulls = 0;
    if (!close) return;
    this.settle();
    // A line is good enough only as long as nobody sees her on it.
    if (this.route?.isLine === true) this.route = this.find(this.route.to);
  }

  private find(to: Place): Route {
    const { grounds, body } = this;
    return new Route({ at: body.at, height: body.height }, to, { from: this.inNest, to: grounds.holds(to.at, to.height + 0.3) }, this.close, grounds.path, grounds.trodden, tasteOf(this.n));
  }

  // ---- Going ---------------------------------------------------------------------------

  /** Another tick, in which she stands. */
  *rests(): Generator<undefined, void> {
    this.stop();
    yield;
  }

  /** She stands, for this tick. */
  stop(): void {
    const { body } = this;
    if (this.stands) return;
    if (this.close) {
      this.step(null, 0, DAILY);
      this.stands = body.speed === 0 && body.mode === 'surface';
    } else {
      body.speed = 0;
      this.stands = true;
    }
  }

  /** She goes there. `near`: how near to it is there, cm, over the ground. False: there is no getting there. */
  *goes(to: Place, near = 0.8, pace: () => number = () => DAILY): Generator<undefined, boolean> {
    this.route = this.find(to);
    this.stopsAt = near * 0.9;
    const { body } = this;
    let best = Infinity, since = 0, tries = 0;
    for (;;) {
      if (this.isAt(to, near)) {
        this.route = null;
        // There already as she set out: that takes her a tick all the same. Whoever sends her there again and again would otherwise never come to an end, and the phone with her.
        if (best === Infinity && tries === 0) yield* this.rests();
        return true;
      }
      const now = pace(), went = this.onward(now), patience = PATIENCE * Math.max(1, BRISK / this.speed(now));
      if (went === 'over') {
        // At the end of it, and not there: the last bit straight on.
        if (this.close && this.flatTo(to) > near) this.straightTo(to, now);
        else {
          this.route = null;
          return true;
        }
      }
      yield;
      if (went !== 'waits') since += this.dt;
      const left = went === 'over' ? this.flatTo(to) : this.route?.left ?? 0;
      if (left < best - 0.5) {
        best = left;
        since = 0;
      }
      if (this.route !== null && since <= patience && !this.isOff(this.route)) continue;
      if ((tries += 1) > TRIES) {
        this.tale.push(`gave up, ${this.doing}, ${left.toFixed(1)} cm left, ${since.toFixed(1)} s without getting on, ${this.route?.off.toFixed(1)} cm off it, ${this.close ? 'near' : 'far'}, ${this.inNest ? 'in' : 'out'} at ${body.at.wx.toFixed(1)} ${body.height.toFixed(1)} ${body.at.wz.toFixed(1)} up ${body.up.y.toFixed(2)} ${body.mode}, to ${to.at.wx.toFixed(1)} ${to.at.wz.toFixed(1)}`);
        this.route = null;
        return false;
      }
      best = Infinity;
      since = 0;
      // Another way round, and on the other side of it. Under a leaf or in a crack that comes to nothing, and there she pulls herself out.
      this.lane = -this.lane;
      if (tries === 1 || this.route === null || this.isOff(this.route)) this.route = this.find(to);
      // What stands there may be bigger than one pull.
      else this.pulls = PULLS * Math.max(1, tries - 2);
    }
  }

  /** Has she lost her way? */
  private isOff(route: Way): boolean {
    return route.off > (route.onGround ? LOST : STRAYS);
  }

  /** One tick after something that may move: the way is found anew when it has. Returns how far it is, cm. */
  chase(to: Place, pace: number, moved = 5): number {
    const { route } = this;
    this.stopsAt = 0;
    if (route === null || Math.hypot(route.to.at.wx - to.at.wx, route.to.height - to.height, route.to.at.wz - to.at.wz) > Math.max(moved, route.left * 0.15) || this.isOff(route) || route.isOver) this.route = this.find({ at: world(to.at.wx, to.at.wz), height: to.height });
    const left = this.route?.left ?? 0;
    this.gets(this.onward(pace), pace, left < 6);
    return left;
  }

  /** One tick along a way that goes on as somebody else does. */
  along(way: Way, pace: number): void {
    this.route = way;
    this.stopsAt = 0;
    this.gets(this.onward(pace), pace, way.left < 1);
  }

  /** Does she get on? `near`: she is all but there, and need not. */
  private gets(went: 'goes' | 'waits' | 'over', pace: number, near: boolean): void {
    const { was, body } = this;
    if (went !== 'goes' || !this.close || this.pulls > 0 || near) was.since = 0;
    else if (was.since === 0) Object.assign(was, { wx: body.at.wx, wz: body.at.wz, height: body.height, since: this.dt });
    else if ((was.since += this.dt) > PATIENCE) {
      // Held up by something for so long, and the way is found anew each time it moves: she pulls herself on, farther each time.
      const held = Math.hypot(body.at.wx - was.wx, body.height - was.height, body.at.wz - was.wz) < this.speed(pace) * PATIENCE * 0.3;
      was.tries = held ? Math.min(4, was.tries + 1) : 0;
      if (held) this.pulls = PULLS * was.tries;
      was.since = 0;
    }
  }

  /** One tick straight at it, over whatever is there. */
  straightTo(to: Place, pace: number, push = 1): void {
    const { body } = this;
    set(out, to.at.wx - body.at.wx, to.height - body.height, to.at.wz - body.at.wz);
    if (this.close) {
      this.stands = false;
      this.step(out, push, pace);
      return;
    }
    const far = Math.hypot(out.x, out.y, out.z), goes = Math.min(far, this.speed(pace) * push * this.dt);
    if (far > 1e-6) this.shift(v3(body.at.wx + (out.x / far) * goes, body.height + (out.y / far) * goes, body.at.wz + (out.z / far) * goes), body.up, out, goes);
  }

  /** One tick toward there on open ground: over the leaves, sticks and stones that lie in between, and round what stands there. */
  across(to: Place, pace: number, push = 1): void {
    const { body } = this, far = this.flatTo(to);
    if (!this.close || body.mode !== 'surface' || far < 1e-3) return this.straightTo(to, pace, push);
    set(out, (to.at.wx - body.at.wx) / far, 0, (to.at.wz - body.at.wz) / far);
    if (!this.clambers(out, far, pace, push)) this.straightTo(to, pace, push);
  }

  /** One tick that way over what lies there, `far` cm at the most, always on top of it. `way`: over the ground, one long. False: there is nothing there. */
  private clambers(way: Vec3, far: number, pace: number, push = 1): boolean {
    const { body, grounds: { surface }, length } = this;
    this.goRound(way, length);
    normalize(set(way, way.x, 0, way.z), body.forward);
    if (!this.isLitter(way)) return false;
    const at = v3(body.at.wx, body.height, body.at.wz), up = copy(v3(), body.up), forward = copy(v3(), body.forward);
    const goes = Math.min(far, (body.speed + (this.speed(this.quickens(pace)) * push - body.speed) * (1 - Math.exp(-this.dt / STARTS))) * this.dt);
    clamber(surface, way, goes, length, this.dt, at, up, forward);
    this.shift(at, up, forward, goes);
    return true;
  }

  /**
   * One tick at so many cm/s along what she is on, whichever way that is from where she looks: a step to the side or back needs no turning round for it. She turns to look there meanwhile.
   * Over what lies about she goes as ever, and through nobody.
   */
  sidles(way: Vec3, looks: Vec3): void {
    const { body, grounds: { surface }, length, drift } = this, { at: { wx, wz }, height } = body, dt = Math.min(STEP, this.dt), fast = Math.hypot(way.x, way.y, way.z);
    if (!this.close || body.mode !== 'surface') return this.straightTo({ at: world(wx + way.x, wz + way.z), height: height + way.y }, FASTEST);
    // On from the step she is in the middle of.
    if (!this.sidling) set(drift, body.forward.x * body.speed, body.forward.y * body.speed, body.forward.z * body.speed);
    this.sidled = true;
    const most = this.speed(this.quickens(FASTEST)), of = fast > most ? most / fast : 1, k = 1 - Math.exp(-dt / STEPS_ASIDE), turn = 1 - Math.exp(-dt * COMES_ROUND);
    tangent(drift, set(drift, drift.x + (way.x * of - drift.x) * k, drift.y + (way.y * of - drift.y) * k, drift.z + (way.z * of - drift.z) * k), body.up);
    const goes = Math.hypot(drift.x, drift.y, drift.z);
    if (goes > 1e-3) {
      this.goRound(set(out, drift.x / goes, drift.y / goes, drift.z / goes), length);
      tangent(drift, set(drift, out.x * goes, out.y * goes, out.z * goes), body.up);
    }
    const at = v3(wx, height, wz), up = copy(v3(), body.up), forward = copy(v3(), body.forward), flat = Math.hypot(drift.x, drift.z);
    if (flat > 0.05 && this.isLitter(set(a, drift.x / flat, 0, drift.z / flat))) clamber(surface, a, flat * dt, length, dt, at, up, copy(v3(), forward));
    else {
      set(at, wx + drift.x * dt, height + drift.y * dt, wz + drift.z * dt);
      for (let i = 0; i < 3; i += 1) {
        const { distance: d, normal: n } = surface.nearest(world(at.x, at.z), at.y, hit);
        // There is nothing to stand on there: she stays where she is.
        if (d > length) set(at, wx, height, wz);
        if (d > length || Math.abs(d) < 0.004) break;
        set(at, at.x - n.x * d, at.y - n.y * d, at.z - n.z * d);
      }
      eases(up, hit.normal, turn);
    }
    tangent(a, looks, up);
    if (Math.hypot(a.x, a.y, a.z) > 1e-3) eases(forward, normalize(a), turn);
    this.shift(at, up, forward, Math.hypot(at.x - wx, at.y - height, at.z - wz));
  }

  /** Along these places one after the other, through where no way is found for her: a worm's tunnel. What she can't get to in time she leaves out. */
  *passes(places: readonly Vec3[], pace: number): Generator<undefined, void> {
    if (places.length === 0) return;
    this.route = null;
    for (const { x, y, z } of places) {
      const to: Place = { at: world(x, z), height: y };
      const most = Math.max(PATIENCE * 2, (this.farFrom(to) * 3) / this.speed(pace));
      for (let t = 0; t < most && this.farFrom(to) > PASSED; t += this.dt) {
        this.straightTo(to, pace);
        yield;
      }
    }
  }

  forget(): void {
    this.route = null;
  }

  /** Does something lie there that way that she has to climb over? Over a hole nothing holds her up: there her own feet take her on, round it or down into it. */
  private isLitter(way: Vec3): boolean {
    const { body, grounds: { surface }, length } = this;
    return !this.isByMouth() && isLittered(surface, body, way, length) && !HOLES.some((k) => isHole(surface, world(body.at.wx + way.x * length * k, body.at.wz + way.z * length * k)));
  }

  /** Is she in the nest, or so near to a way into it that the ground may be gone from under her at the next step? */
  private isByMouth(): boolean {
    const { body: { at }, grounds: { path: { nest, heightAt } } } = this;
    return this.inNest || nest.whole(at.wx, at.wz, heightAt(at)) < RIM;
  }

  /** Has she turned all the way round without getting anywhere? */
  private spins(): boolean {
    const { spun, body: { at, forward, up } } = this, way = Math.atan2(forward.z, forward.x);
    // On a wall "all the way round" is something else, and straight up it is no way at all.
    if (Math.hypot(at.wx - spun.wx, at.wz - spun.wz) > SPOT || up.y < UPRIGHT) Object.assign(spun, { wx: at.wx, wz: at.wz, turned: 0, way });
    spun.turned += Math.atan2(Math.sin(way - spun.way), Math.cos(way - spun.way));
    spun.way = way;
    if (Math.abs(spun.turned) < DIZZY) return false;
    spun.turned = 0;
    return true;
  }

  /** Does nothing lie there that she would have to climb? */
  private isBare(wx: number, wz: number): boolean {
    const { things, heightAt } = this.grounds.path, at = world(wx, wz);
    return things === undefined || things.nearest(at, heightAt(at) + BESIDE, hit).distance > BESIDE * 0.7;
  }

  flatTo({ at }: Place): number {
    return Math.hypot(at.wx - this.body.at.wx, at.wz - this.body.at.wz);
  }

  /** Over or under it isn't there, as long as she hangs on a wall or a ceiling. */
  isAt(to: Place, near: number): boolean {
    return this.flatTo(to) < near && (this.body.up.y > UPRIGHT ? Math.abs(to.height - this.body.height) < Math.max(2, near) : this.farFrom(to) < near);
  }

  /** Nobody is at once as fast as she wants to be. */
  private quickens(pace: number): number {
    const { braced } = this, dt = Math.min(STEP, this.dt);
    return (this.gait = braced > 0 ? Math.min(pace, Math.max(1, this.gait) + braced * dt) : eased(this.gait, pace, this.body.speed < 0.05, dt));
  }

  private speed(pace: number): number {
    const { kind, weighs, grounds: { settings } } = this;
    return allowedSpeed(this.body, pace, this.body.spent, settings) * (weighs > 0 ? speedWith(weighs, kind, settings) : 1) * this.free;
  }

  private onward(pace: number): 'goes' | 'waits' | 'over' {
    const { route, body, grounds } = this;
    if (route === null) return 'over';
    if (!route.grow(grounds.enough)) {
      this.stop();
      return 'waits';
    }
    if (!this.close) {
      const at = v3(), up = v3(0, 1, 0), forward = copy(v3(), body.forward), goes = Math.min(this.speed(pace) * REAL * this.dt, Math.max(0.02, route.left - this.stopsAt));
      set(at, body.at.wx, body.height, body.at.wz);
      route.move(goes, at, up, forward);
      this.shift(at, up, forward, goes);
      return route.isOver ? 'over' : route.isShort ? 'waits' : 'goes';
    }
    if (route.isLine) {
      this.route = this.find(route.to);
      return 'waits';
    }
    // Round and round on one spot: her feet don't find it, wherever that is.
    if (this.spins() && this.pulls <= 0) this.pulls = PULLS;
    if (this.pulls > 0) {
      this.pull(route, pace);
      return 'goes';
    }
    route.follow(body);
    if (route.isOver) return 'over';
    const next = route.ahead(route.onGround ? AHEAD : AHEAD_IN);
    if (next === null) return 'waits';
    set(out, next.at.x - body.at.wx, next.at.y - body.height, next.at.z - body.at.wz);
    // To the right of the middle, but for where the way ends, or bends over an edge.
    const calm = Math.min(1, route.left / 6) * (route.onGround ? 1 : Math.min(1, Math.max(0, dot(next.up, body.up) * 2 - 0.8))), far = Math.hypot(out.x, out.y, out.z);
    if (calm > 0.05 && far > 0.4) {
      cross(side, normalize(copy(a, out)), next.up);
      const { x, y, z } = side, k = this.lane * calm * (route.onGround ? 1 : this.wide);
      // Her way was laid clear of what lies about, and her side of it needn't be.
      if (!route.onGround || this.isBare(next.at.x + x * k, next.at.z + z * k)) set(out, out.x + x * k, out.y + y * k, out.z + z * k);
    }
    this.stands = false;
    const went = route.isShort ? 'waits' : 'goes', flat = Math.hypot(out.x, out.z);
    // On open ground whatever lies there is crossed on top of it. Her feet alone would take her round its rim, and there round and round where the way leads down
    // (Joshua, 2026-12-27: they spun on the edge of the food).
    if (route.onGround && body.mode === 'surface' && flat > 0.05 && this.clambers(set(a, out.x / flat, 0, out.z / flat), flat, pace)) return went;
    this.step(out, 1, pace);
    return went;
  }

  /** Right along her way, and not by what her feet find. */
  private pull(route: Way, pace: number): void {
    const { body } = this, at = v3(body.at.wx, body.height, body.at.wz), up = copy(v3(), body.up), forward = copy(v3(), body.forward), goes = this.speed(this.quickens(pace)) * SLOWLY * this.dt;
    route.move(goes, at, up, forward);
    set(a, at.x - body.at.wx, at.y - body.height, at.z - body.at.wz);
    // From where she is onto it, no faster than she could run.
    const far = Math.hypot(a.x, a.y, a.z), most = this.runs * this.dt, k = far > most ? most / far : 1, turn = Math.min(1, this.dt * 12);
    // Nobody is drawn through the soil to the other side of it: from here it is another way.
    if (!route.onGround && far > STRAYS) {
      this.pulls = 0;
      if (route instanceof Route) this.route = this.find(route.to);
      return;
    }
    set(at, body.at.wx + a.x * k, body.height + a.y * k, body.at.wz + a.z * k);
    // In a nest and at its mouth she would be drawn through the air to the other side of it: along the wall. In the open, where she may have to get out from under something, only once she is on her way.
    if (!route.onGround || this.isByMouth()) this.keepsOn(at, up, KEEPS);
    else if (k === 1) this.keepsOn(at, up, KEEPS_OUT);
    set(up, body.up.x + (up.x - body.up.x) * turn, body.up.y + (up.y - body.up.y) * turn, body.up.z + (up.z - body.up.z) * turn);
    normalize(forward, body.forward);
    set(forward, body.forward.x + (forward.x - body.forward.x) * turn, body.forward.y + (forward.y - body.forward.y) * turn, body.forward.z + (forward.z - body.forward.z) * turn);
    this.shift(at, up, forward, goes);
    this.pulls -= goes;
    // Let go of only where she is on it, or she would have to jump the rest of the way.
    if (k < 1) this.pulls = Math.max(this.pulls, 1e-3);
    else if (this.pulls <= 0 || route.isOver) {
      this.pulls = 0;
      this.settle();
    }
  }

  /** Onto what is nearest there, with the way up from it, if that is no farther off than `most`, cm. */
  private keepsOn(at: Vec3, up: Vec3, most: number): void {
    const { surface } = this.grounds;
    for (let i = 0; i < 3; i += 1) {
      const { distance: d, normal: n } = surface.nearest(world(at.x, at.z), at.y, hit);
      if (Math.abs(d) > most) return;
      copy(up, n);
      if (Math.abs(d) < 0.004) return;
      set(at, at.x - n.x * d, at.y - n.y * d, at.z - n.z * d);
    }
  }

  /** Moved, not walking. */
  private shift(at: Vec3, up: Vec3, forward: Vec3, went: number): void {
    const { body } = this;
    body.at = world(at.x, at.z);
    body.height = at.y;
    copy(body.up, up);
    copy(body.forward, forward);
    square(body);
    body.mode = 'surface';
    body.repose = 'up';
    body.speed = this.dt > 0 ? went / this.dt : 0;
    body.travelled += went;
    this.stands = false;
  }

  /** One step on her own feet. `along`: where to, or null: nowhere. */
  private step(along: Vec3 | null, push: number, pace: number, turn?: number): void {
    const { body, grounds, weighs, kind } = this, { settings, surface } = grounds, { length } = this;
    const slowed = (weighs > 0 ? speedWith(weighs, kind, settings) : 1) * this.free;
    let share = 0;
    if (along !== null && push > 0) {
      // By what her feet are on, and not by her body, which comes round to that a little later.
      const { steering, normal } = notesOf(body);
      normalize(along, body.forward);
      const free = turn === undefined ? this.goRound(along, length, this.speed(pace) * push) : 1;
      normalize(tangent(look, along, normal), body.forward);
      cross(right, look, normal);
      share = push * slowed * free;
      // Which way is on lasts for as long as a thumb is held (`ants/steer.ts`), round an edge and up a wall. Nobody holds one here: at each step it is where she wants to go, or she
      // would run away from it after an edge.
      steering.held = false;
    }
    const dt = Math.min(STEP, this.dt);
    this.breathed = true;
    // Nobody gives an order to one who has lost her footing.
    if (body.mode === 'air') stepAnt(body, STILL, surface, settings, dt);
    else stepAnt(body, share === 0 ? STILL : { ...STILL, moveY: share, look: copy(v3(), look), right: copy(v3(), right), pace: this.quickens(pace), slowed, ...(turn === undefined && this.braced > 0 ? {} : { turn: turn ?? TURNS }) }, surface, settings, dt);
    if (share > 0 && turn === undefined) this.parts(length);
  }

  /** Not through anybody (`passing.ts`). Returns the share of her speed that is left to her. */
  private goRound(along: Vec3, length: number, fast = this.speed(this.gait)): number {
    const { body, grounds } = this;
    if (this.braced === 0) return bendsRound(along, body, notesOf(body).normal, fast, length, grounds.near(this));
    for (const { body: o, length: theirs, wide = 1 } of grounds.near(this)) {
      set(a, body.at.wx - o.at.wx, body.height - o.height, body.at.wz - o.at.wz);
      const far = Math.hypot(a.x, a.y, a.z), near = 1 - far / (CLOSE * 0.5 * (length + theirs * wide));
      if (near <= 0 || far < 1e-6) continue;
      const ahead = -dot(a, along) / far;
      if (ahead > 0.2) {
        cross(side, along, body.up);
        const k = near * ahead * 1.1;
        set(along, along.x + side.x * k, along.y + side.y * k, along.z + side.z * k);
      }
      const k = near * 0.9;
      set(along, along.x + (a.x / far) * k, along.y + (a.y / far) * k, along.z + (a.z / far) * k);
      normalize(along, body.forward);
    }
    return 1;
  }

  /** Has she got into somebody, she is moved out of her again: aside along what she is on. */
  private parts(length: number): void {
    const { body, grounds: { surface } } = this;
    if (this.braced > 0 || body.mode !== 'surface' || !partsFrom(body, body.up, length, this.grounds.near(this), out)) return;
    const far = Math.hypot(out.x, out.y, out.z), k = Math.min(0.5, (PARTS * Math.min(STEP, this.dt)) / Math.max(1e-6, far)), notes = notesOf(body);
    set(out, body.at.wx + out.x * k, body.height + out.y * k, body.at.wz + out.z * k);
    for (let i = 0; i < 2; i += 1) {
      const { distance: d, normal: n } = surface.nearest(world(out.x, out.z), out.y, hit);
      // Not over an edge, and not onto something else.
      if (Math.abs(d) > length * 0.5) return;
      set(out, out.x - n.x * d, out.y - n.y * d, out.z - n.z * d);
    }
    body.at = world(out.x, out.z);
    body.height = out.y;
    sign(body, notes);
  }

  // ---- Staying -------------------------------------------------------------------------

  /** She turns on the spot, until she looks this way or that takes too long. */
  *turns(way: Vec3, fast: number = LOOKS): Generator<undefined, void> {
    for (let t = 0; t < 3 && !this.faces(way, fast); t += this.dt) yield;
    this.stop();
  }

  /** One tick of that. True: she looks that way. */
  faces(way: Vec3, fast: number = LOOKS): boolean {
    const { body } = this;
    tangent(a, way, body.up);
    if (Math.hypot(a.x, a.y, a.z) < 1e-3 || dot(normalize(a), body.forward) > 0.97) return true;
    if (this.close) {
      this.stands = false;
      this.step(copy(out, way), 0.03, 1, fast);
    } else {
      copy(body.forward, way);
      square(body);
    }
    return false;
  }

  /** She stands there so many seconds, and now and then looks another way. */
  *stays(seconds: number, looks: () => Vec3 | null = () => null, every: readonly number[] = [2, 6], roll: () => number = () => 0.5): Generator<undefined, void> {
    let next = every[0] + (every[1] - every[0]) * roll();
    for (let t = 0; t < seconds; t += this.dt) {
      if ((next -= this.dt) <= 0) {
        next = every[0] + (every[1] - every[0]) * roll();
        const way = looks();
        if (way !== null) yield* this.turns(way);
      }
      this.stop();
      yield;
    }
  }

  /** Somebody else says where she is just now: she holds on to it. */
  clings(): void {
    this.route = null;
    this.stands = false;
    this.breathed = true;
  }

  /** What she and others carry takes her along: she is there now, and may be going sideways or backward (`carry/team.ts`). */
  taken({ at, height, up, forward }: Pick<AntPose, 'at' | 'height' | 'up' | 'forward'>): void {
    const { body } = this, went = Math.hypot(at.wx - body.at.wx, height - body.height, at.wz - body.at.wz);
    this.clings();
    this.shift(v3(at.wx, height, at.wz), up, forward, went);
    this.sidled = true;
    body.repose = 'up';
  }

  /** Lies down, sleeps or gets up. */
  lies(repose: Repose): void {
    const { body } = this;
    if (body.mode !== 'surface') return;
    body.repose = repose;
    body.speed = 0;
  }

  /** So many seconds go by for her. */
  tick(dt: number): void {
    this.dt = dt;
    this.sips = null;
    if (this.free <= 0) {
      this.stands = this.sidling = false;
      tire(this.body, 0, this.grounds.settings, dt);
      return;
    }
    this.breathed = false;
    this.sidled = false;
    if (this.work?.next().done === true) this.work = null;
    this.sidling = this.sidled;
    if (this.breathed || this.body.mode !== 'surface') return;
    // Whoever stands, lies or is moved along took no step, and gets her breath back or loses it all the same.
    const { body, kind, weighs, grounds: { settings } } = this;
    tire(body, body.repose === 'up' ? shareOfTop(body, body.speed, settings, weighs > 0 ? speedWith(weighs, kind, settings) : 1) : 0, settings, dt);
  }
}

/** So much of the way from one direction to another. */
function eases(from: Vec3, to: Vec3, k: number): void {
  set(from, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, from.z + (to.z - from.z) * k);
}

/** Her forward square to her up. */
function square(body: AntBody): void {
  normalize(body.up);
  normalize(tangent(body.forward, copy(a, body.forward), body.up), Math.abs(body.up.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 });
}
