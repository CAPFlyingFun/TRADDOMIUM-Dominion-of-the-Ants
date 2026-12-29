/**
 * TEST HELPERS: a few ants of her own kind who walk with her and lend their jaws
 * when she takes hold of something heavy, so that carrying together can be tried
 * by one player, before there are any other insects (Joshua, 2026-12-24).
 *
 * Only in a world of her own. Each is a real player to the host in this phone,
 * with a link of her own, so all that is tried here is what happens online. They
 * know two things: to stay near her, and to find a free place at what she holds
 * (`carry/help.ts`). When she lets go, so do they.
 *
 * They are no nestmates: those live in the nest and come when she calls (`colony/`).
 */
import { world } from '../../engine/world/coords';
import { newBody, poseOf, STILL, type AntBody } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import { stepAnt } from '../ants/motion';
import { MARCH, RUSH } from '../ants/paces';
import type { AntView } from '../ants/AntView';
import { freePlace, isShort, isThere, wayIn } from '../carry/help';
import { graspOf, type Loads, type Task } from '../carry/Loads';
import type { Gauge, Station } from '../carry/team';
import { mostFor } from '../carry/weight';
import { newHit, type SurfaceWorld } from '../ground/surface';
import type { Identity, WorldLink } from '../net/link';
import type { WorldSettings } from '../settings';
import { copy, cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';

/** All in her body lengths. Where they walk behind her, how far from there they may be before they set off, and how near is there. */
const BEHIND = 2, SETS_OFF = 1.1, THERE = 0.35;
/** Farther off than this they are put down again, this far behind her. */
const LOST = 30, FETCHED = 7;
/** Seconds before one who got no answer looks for another place. */
const PATIENCE = 1, GIVES_UP = 4;

interface Helper {
  readonly link: WorldLink;
  readonly body: AntBody;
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
  update(wanted: number, dt: number, settings: WorldSettings): void {
    const { all } = this;
    for (const h of all.splice(wanted)) this.dismiss(h);
    while (all.length < wanted) this.hire(this.n += 1);
    if (all.length === 0) return;
    const task = this.options.loads.task(settings), gauge = this.options.view.gauge(settings);
    this.all.forEach((h, i) => {
      if (!h.in) return;
      if (!h.placed) this.fetch(h, i, settings);
      this.guide(h, i, task, gauge, dt, settings);
      h.link.update(poseOf(h.body), 1);
    });
  }

  private hire(n: number): void {
    const { link, body } = this.options, { kind } = body, who: Identity = { playerId: `helper-${n}`, name: `Helper ${n}`, kind };
    const own = link.guest?.(who);
    if (own === undefined) return;
    const h: Helper = { link: own, body: newBody(kind, body.at, body.height), in: false, placed: false, walking: false, station: null, asked: -1, going: 0 };
    own.ready.then(() => { h.in = true; }, () => {});
    this.all.push(h);
  }

  private dismiss(h: Helper): void {
    if (this.options.loads.holds(h.link.me) !== null) h.link.drop(this.options.loads.dropSpot(h.link.me));
    h.link.close();
  }

  /** Where in the group she walks: behind the player, side by side. */
  private slot(i: number, length: number, behind = BEHIND): Vec3 {
    const { body } = this.options, n = this.all.length, across = (i - (n - 1) / 2) * 0.75 + (n === 1 ? 0.8 : 0), back = behind + (i % 2) * 0.9;
    cross(side, body.up, body.forward);
    return set(to, body.at.wx + (side.x * across - body.forward.x * back) * length, body.height + (side.y * across - body.forward.y * back) * length, body.at.wz + (side.z * across - body.forward.z * back) * length);
  }

  /** Put down behind the player, on whatever is there. */
  private fetch(h: Helper, i: number, settings: WorldSettings): void {
    const { body: hers, ground } = this.options, { body } = h;
    if (hers.mode !== 'surface') return;
    const length = bodyLength(body, settings), p = this.slot(i, length, FETCHED);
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
      const p = this.slot(i, length);
      set(out, p.x - body.at.wx, p.y - body.height, p.z - body.at.wz);
      const far = Math.hypot(out.x, out.y, out.z);
      h.walking = far > (h.walking ? THERE : SETS_OFF) * length;
      this.walk(h, out, h.walking ? Math.min(1, far / length) : 0, far > 3 * length ? RUSH : MARCH, dt, settings);
    }
  }

  /** Are there too few at it, or on their way? */
  private isNeeded(task: Task, settings: WorldSettings): boolean {
    return isShort(task, this.all.filter((h) => h.station !== null).length, mostFor(this.options.body.kind, settings));
  }

  /** A free place that nobody is headed for. */
  private choose(h: Helper, task: Task, gauge: Gauge): Station | null {
    return freePlace(h.body.at, task, gauge, this.all.flatMap((o) => (o.station === null ? [] : [{ station: o.station, gauge }])));
  }

  private goAndHold(h: Helper, station: Station, task: Task, gauge: Gauge, dt: number, settings: WorldSettings): void {
    const { body, link } = h, { far } = wayIn(body.at, body.height, station, task, gauge, this.options.ground, out);
    if (!isThere(far, gauge)) return this.walk(h, out, 1, RUSH, dt, settings);
    if (h.asked < 0) {
      h.asked = 0;
      link.grab(task.load.name, graspOf(task.load, station, task.place, body, gauge));
    }
    this.walk(h, out, 0, MARCH, dt, settings);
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
