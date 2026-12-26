/**
 * TEST HELPERS: a few ants of her own kind who walk with her and lend their jaws
 * when she takes hold of something heavy, so that carrying together can be tried
 * by one player, before there are any other insects (Joshua, 2026-12-24).
 *
 * Only in a world of her own. Each is a real player to the host in this phone,
 * with a link of her own, so all that is tried here is what happens online. They
 * know two things: to stay near her, and to find a free place at what she holds.
 * When she lets go, so do they.
 *
 * NESTMATES WHO COME WHEN SHE CALLS in a fight are the same ants (`fight/Fight.ts`): then they run to what she fights, hold on
 * to it and bite, and when it is over they run off again.
 */
import { world } from '../../engine/world/coords';
import { newBody, poseOf, STILL, type AntBody, type AntPose } from '../ants/body';
import { bodyLength, type AntKindId } from '../ants/kinds';
import { stepAnt } from '../ants/motion';
import { MARCH, RUSH } from '../ants/paces';
import type { AntView } from '../ants/AntView';
import { graspOf, type Loads, type Task } from '../carry/Loads';
import { ELBOW, newStand, roomAt, SQUEEZED, standAt, stationsRound, type Gauge, type Station } from '../carry/team';
import { mostFor } from '../carry/weight';
import type { Orders } from '../fight/Fight';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { STICK } from '../ground/things';
import type { Identity, WorldLink } from '../net/link';
import { MOST_HANDS } from '../net/things';
import type { WorldSettings } from '../settings';
import { copy, cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';

/** All in her body lengths. Where they walk behind her, how far from there they may be before they set off, and how near is there. */
const BEHIND = 2, SETS_OFF = 1.1, THERE = 0.35;
/** Farther off than this they are put down again, this far behind her. */
const LOST = 30, FETCHED = 7;
/** Called, they come from so far behind her, and are only lost this far off. When it is over they run off, and are gone after so many seconds or so far away. */
const COMES = 26, FAR = 130, GOES = 6, GONE = 45;
/** Near enough to a free place to take hold, and how wide a way they go round the thing. */
const TAKES = 0.45, ROUND = 0.9;
/** This near to straight before her place, rad, she goes straight in. */
const ASIDE = 0.5;
/** They come until together they could lift this much more than there is: the last few make it go quicker. */
const EAGER = 1.6;
/** What a centimetre of elbow room is worth, in centimetres of walking. */
const SPREAD = 3;
/** Seconds before one who got no answer looks for another place. */
const PATIENCE = 1, GIVES_UP = 4;

const NOBODY: readonly AntKindId[] = Object.freeze([]);

interface Helper {
  readonly link: WorldLink;
  readonly body: AntBody;
  /** She came because she was called. */
  readonly called: boolean;
  /** Seconds she has been on her way home, or -1. */
  leaves: number;
  in: boolean;
  placed: boolean;
  walking: boolean;
  /** The place at the thing that she is on her way to, and seconds since she asked for it. */
  station: Station | null;
  asked: number;
  /** Seconds she has been on her way there. */
  going: number;
}

const to = v3(), out = v3(), a = v3(), side = v3();
const stand = newStand();
const hit = newHit();

export interface HelpersOptions {
  readonly link: WorldLink;
  readonly body: AntBody;
  readonly view: AntView;
  readonly loads: Loads;
  readonly ground: SurfaceWorld;
}

export class Helpers {
  private readonly all: Helper[] = [];
  /** How many there have been. */
  private n = 0;

  constructor(private readonly options: HelpersOptions) {}

  /** Once a frame, before `Loads.step`. `wanted`: how many there should be. */
  update(wanted: number, dt: number, settings: WorldSettings, help: readonly AntKindId[] = NOBODY, hunt: Orders | null = null): void {
    const { all } = this;
    // A nestmate who is no longer needed runs off by herself, and once she is out of the way she is gone.
    for (let i = all.length - 1; i >= 0; i -= 1) {
      const h = all[i];
      if (!h.called) continue;
      h.leaves = help.length > 0 ? -1 : Math.max(0, h.leaves) + dt;
      if (h.leaves > GOES || (h.leaves >= 0 && this.away(h) > GONE * bodyLength(h.body, settings))) this.dismiss(all.splice(i, 1)[0], hunt);
    }
    const mates = all.filter((h) => h.called).length;
    if (mates === 0) for (const kind of help) this.hire(this.n += 1, kind, true);
    const own = all.filter((h) => !h.called);
    for (const h of own.slice(wanted)) this.dismiss(all.splice(all.indexOf(h), 1)[0]);
    for (let more = wanted - own.length; more > 0; more -= 1) this.hire(this.n += 1, this.options.body.kind, false);
    if (all.length === 0) return;
    const task = this.options.loads.task(settings), gauge = this.options.view.gauge(settings);
    this.all.forEach((h, i) => {
      if (!h.in) return;
      if (!h.placed) this.fetch(h, i, settings, hunt);
      if (h.leaves >= 0) this.goHome(h, dt, settings);
      else if (h.called && hunt !== null) this.goHunting(h, hunt, dt, settings);
      else this.guide(h, i, task, gauge, dt, settings);
      h.link.update(poseOf(h.body), 1);
    });
  }

  /** How far she is from the player, cm. */
  private away({ body }: Helper): number {
    const { body: hers } = this.options;
    return Math.hypot(hers.at.wx - body.at.wx, hers.height - body.height, hers.at.wz - body.at.wz);
  }

  /** As she stands in this phone, without the way over the host: she may be hanging on to something that whips about. */
  poseOf(id: string): AntPose | null {
    const h = this.all.find((o) => o.called && o.link.me === id);
    return h === undefined || !h.placed ? null : poseOf(h.body);
  }

  private hire(n: number, kind: AntKindId, called: boolean): void {
    const { link, body } = this.options, who: Identity = { playerId: `helper-${n}`, name: called ? 'Nestmate' : `Helper ${n}`, kind };
    const own = link.guest?.(who);
    if (own === undefined) return;
    const h: Helper = { link: own, body: newBody(kind, body.at, body.height), called, leaves: -1, in: false, placed: false, walking: false, station: null, asked: -1, going: 0 };
    own.ready.then(() => { h.in = true; }, () => {});
    this.all.push(h);
  }

  private dismiss(h: Helper, hunt: Orders | null = null): void {
    hunt?.leave(h.link.me);
    if (this.options.loads.holds(h.link.me) !== null) h.link.drop(this.options.loads.dropSpot(h.link.me));
    h.link.close();
  }

  /** Where in the group she walks: behind the player, side by side. */
  private slot(i: number, length: number, behind: number): Vec3 {
    const { body } = this.options, n = this.all.length, across = (i - (n - 1) / 2) * 0.75 + (n === 1 ? 0.8 : 0), back = behind + (i % 2) * 0.9;
    cross(side, body.up, body.forward);
    return set(to, body.at.wx + (side.x * across - body.forward.x * back) * length, body.height + (side.y * across - body.forward.y * back) * length, body.at.wz + (side.z * across - body.forward.z * back) * length);
  }

  /** Put down behind the player, on whatever is there. */
  private fetch(h: Helper, i: number, settings: WorldSettings, hunt: Orders | null = null): void {
    const { body: hers, ground } = this.options, { body } = h;
    if (hers.mode !== 'surface') return;
    const length = bodyLength(body, settings), p = hunt?.muster(i) ?? this.slot(i, length, h.called ? COMES : FETCHED);
    for (let k = 0; k < 3; k += 1) {
      ground.nearest(world(p.x, p.z), p.y, hit);
      set(p, p.x - hit.normal.x * hit.distance, p.y - hit.normal.y * hit.distance, p.z - hit.normal.z * hit.distance);
    }
    body.at = world(p.x, p.z);
    body.height = p.y;
    body.mode = 'surface';
    copy(body.up, hit.normal);
    normalize(tangent(body.forward, hers.forward, body.up), { x: 0, y: 0, z: 1 });
    h.placed = true;
  }

  /** At what she fights: there, and hold on. */
  private goHunting(h: Helper, hunt: Orders, dt: number, settings: WorldSettings): void {
    const { body } = h, length = bodyLength(body, settings);
    if (hunt.cling(body, h.link.me, length, dt)) return;
    if (this.away(h) > FAR * length) h.placed = false;
    const p = hunt.toward(body, h.link.me);
    if (p !== null) this.walk(h, set(out, p.x - body.at.wx, p.y - body.height, p.z - body.at.wz), 1, RUSH, dt, settings);
  }

  /** Off she goes, away from the player. */
  private goHome(h: Helper, dt: number, settings: WorldSettings): void {
    const { body: hers } = this.options, { body } = h;
    this.walk(h, set(out, body.at.wx - hers.at.wx, body.height - hers.height, body.at.wz - hers.at.wz), 1, RUSH, dt, settings);
  }

  private guide(h: Helper, i: number, task: Task | null, gauge: Gauge | null, dt: number, settings: WorldSettings): void {
    const { loads, body: hers } = this.options, { body, link } = h, length = bodyLength(body, settings), has = loads.holds(link.me);
    if (has === 'mine') {
      // `Loads` takes her along with the thing.
      const pose = loads.takenTo(link.me);
      h.station = null;
      h.asked = -1;
      if (pose !== null) {
        body.at = world(pose.at.wx, pose.at.wz);
        body.height = pose.height;
        copy(body.up, pose.up);
        copy(body.forward, pose.forward);
        body.mode = 'surface';
      }
      return;
    }
    if (has === 'other') {
      link.drop(loads.dropSpot(link.me));
      return;
    }
    set(a, hers.at.wx - body.at.wx, hers.height - body.height, hers.at.wz - body.at.wz);
    if (Math.hypot(a.x, a.y, a.z) > LOST * length) {
      h.placed = false;
      h.station = null;
      this.fetch(h, i, settings);
      if (!h.placed) return;
    }
    if (h.asked >= 0 && (h.asked += dt) > PATIENCE) {
      h.asked = -1;
      h.station = null;
    }
    // Something is in the way: another place may do.
    if ((h.going += dt) > GIVES_UP) h.station = null;
    if (h.station === null) h.going = 0;
    if (task === null || gauge === null) h.station = null;
    else if (h.station === null && this.isNeeded(task, settings)) h.station = this.choose(h, task, gauge);
    if (h.station !== null && task !== null && gauge !== null) this.goAndHold(h, h.station, task, gauge, dt, settings);
    else {
      const p = this.slot(i, length, BEHIND);
      set(out, p.x - body.at.wx, p.y - body.height, p.z - body.at.wz);
      const far = Math.hypot(out.x, out.y, out.z);
      h.walking = far > (h.walking ? THERE : SETS_OFF) * length;
      this.walk(h, out, h.walking ? Math.min(1, far / length) : 0, far > 3 * length ? RUSH : MARCH, dt, settings);
    }
  }

  /** Are there too few at it, or on their way? */
  private isNeeded(task: Task, settings: WorldSettings): boolean {
    const coming = this.all.filter((h) => h.station !== null).length, each = mostFor(this.options.body.kind, settings);
    return task.members.length + coming < MOST_HANDS && task.strength + coming * each < task.mg * EAGER;
  }

  /** A free place that nobody is headed for: near, but rather with elbow room, so that they spread out round the thing. */
  private choose(h: Helper, task: Task, gauge: Gauge): Station | null {
    const taken = [...task.members, ...this.all.flatMap((o) => (o.station === null ? [] : [{ station: o.station, gauge }]))];
    const all = stationsRound(task.load, task.over, gauge);
    return this.pick(h, task, gauge, all, taken, ELBOW) ?? this.pick(h, task, gauge, all, taken, SQUEEZED);
  }

  private pick(h: Helper, task: Task, gauge: Gauge, all: readonly Station[], taken: readonly { readonly station: Station; readonly gauge: Gauge }[], elbow: number): Station | null {
    let best: Station | null = null, least = Infinity;
    for (const st of all) {
      const room = roomAt(task.load, st, gauge, taken, elbow);
      if (room === 0) continue;
      standAt(task.load, st, task.place, task.over, gauge, null, stand);
      const cost = Math.hypot(stand.wx - h.body.at.wx, stand.wz - h.body.at.wz) - SPREAD * Math.min(room, 2 * gauge.length);
      if (cost >= least) continue;
      least = cost;
      best = st;
    }
    return best;
  }

  private goAndHold(h: Helper, station: Station, task: Task, gauge: Gauge, dt: number, settings: WorldSettings): void {
    const { body, link } = h, { length } = gauge, { load, place, over } = task;
    standAt(load, station, place, over, gauge, this.options.ground, stand);
    set(out, stand.wx - body.at.wx, stand.height - body.height, stand.wz - body.at.wz);
    if (Math.hypot(out.x, out.y, out.z) < TAKES * length) {
      if (h.asked < 0) {
        h.asked = 0;
        link.grab(load.name, graspOf(load, station, place, body, gauge));
      }
      this.walk(h, out, 0, MARCH, dt, settings);
      return;
    }
    // Round a pebble, not over it: until she is on the right side, make for a point beside it. A twig she just crosses.
    const hx = body.at.wx - place.wx, hz = body.at.wz - place.wz, from = Math.atan2(hx, hz), there = Math.atan2(stand.wx - place.wx, stand.wz - place.wz);
    const turn = Math.atan2(Math.sin(there - from), Math.cos(there - from)), wide = load.size + ROUND * length;
    if (load.form !== STICK && Math.abs(turn) > ASIDE && Math.hypot(hx, hz) < wide + length) {
      const next = from + Math.sign(turn) * Math.min(Math.abs(turn), 0.7);
      set(out, place.wx + Math.sin(next) * wide - body.at.wx, 0, place.wz + Math.cos(next) * wide - body.at.wz);
    }
    this.walk(h, out, 1, RUSH, dt, settings);
  }

  private walk(h: Helper, along: Vec3, push: number, pace: number, dt: number, settings: WorldSettings): void {
    const { body } = h, length = bodyLength(body, settings);
    normalize(along, body.forward);
    // Not through each other.
    for (const o of this.all) {
      if (o === h || push === 0) continue;
      set(a, body.at.wx - o.body.at.wx, body.height - o.body.height, body.at.wz - o.body.at.wz);
      const far = Math.hypot(a.x, a.y, a.z), near = 1 - far / (0.7 * length);
      if (near > 0 && far > 1e-6) set(along, along.x + (a.x / far) * near, along.y + (a.y / far) * near, along.z + (a.z / far) * near);
    }
    const look = normalize(tangent(v3(), along, body.up), body.forward), right = cross(v3(), look, body.up);
    stepAnt(body, push === 0 || dot(look, look) === 0 ? STILL : { ...STILL, moveY: push, look, right, pace }, this.options.ground, settings, dt);
  }

  dispose(): void {
    for (const h of this.all) h.link.close();
    this.all.length = 0;
  }
}
