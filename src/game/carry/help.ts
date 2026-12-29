/**
 * HELPING TO CARRY, for whoever is told to (`orders/`): nestmates, guardians, and the test helpers in the same way (Joshua, 2026-12-29: "for heavy objects, there is no command to help assist carry item").
 *
 *   SHE COMES      to a free place round the thing (`team.ts`): a near one, but rather with elbow room, so that they spread out round it. Two never make for the same
 *   TAKES HOLD     there, and from then on `Loads` takes her along with the thing. While they aren't strong enough it lies and they stand round it
 *   GOES ALONG     as whoever has asked for it goes. Has that one no hold of it, the first of them steers: she waits, until it is taken from her or it is said where to (`Task.to`): there, or home into the store
 *   LETS GO        when it is there, when whoever asked has let go of it for good, when nothing has come of it for a while, or when she is told something else or has to fight (that is for whoever walks her to say)
 *
 * One of these for each who helps, one `tick` a frame, like everything a `Walker` does.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { AntPose } from '../ants/body';
import { URGENT } from '../colony/gaits';
import type { Walker } from '../colony/Walker';
import type { SurfaceWorld } from '../ground/surface';
import { STICK } from '../ground/things';
import { MOST_HANDS } from '../net/things';
import { ORDERS } from '../orders/contract';
import type { Place } from '../trail/path';
import { set, v3, type Vec3 } from '../vec';
import type { Task } from './Loads';
import { ELBOW, newStand, roomAt, SQUEEZED, standAt, stationsRound, type Gauge, type Station } from './team';

const { eager: EAGER, grace: GRACE, waits: WAITS, patience: PATIENCE, gives: GIVES, there: THERE } = ORDERS.carry;
/** What a centimetre of elbow room is worth, in centimetres of walking. */
const SPREAD = 3;
/** Body lengths: near enough to a free place to take hold; how wide a way she goes round the thing; and so near to it she sees to that herself, and farther off she finds a way. */
const TAKES = 0.45, ROUND = 0.9, BESIDE = 9;
/** This near to straight before her place, rad, she goes straight in. */
const ASIDE = 0.5;
/** So much nearer, cm, is getting on. */
const NEARER = 0.4;

const stand = newStand(), there = v3();

/** Somebody's place at a thing, taken or on the way to it. */
export interface Taken {
  readonly station: Station;
  readonly gauge: Gauge;
}

/** Are those who have hold of it, and those on their way, too few? The last few make it go quicker. `coming`: how many are on their way, and `each`: what one of them can lift, mg. */
export const isShort = ({ members, strength, mg }: Pick<Task, 'members' | 'strength' | 'mg'>, coming: number, each: number): boolean => members.length + coming < MOST_HANDS && strength + coming * each < mg * EAGER;

/** The best free place for one who stands there, or null: there is none left. */
export function freePlace(at: WorldPoint, { load, place, over, members }: Task, gauge: Gauge, coming: readonly Taken[]): Station | null {
  const taken = [...members, ...coming], all = stationsRound(load, over, gauge), pick = (elbow: number): Station | null => {
    let best: Station | null = null, least = Infinity;
    for (const st of all) {
      const room = roomAt(load, st, gauge, taken, elbow);
      if (room === 0) continue;
      standAt(load, st, place, over, gauge, null, stand);
      const cost = Math.hypot(stand.wx - at.wx, stand.wz - at.wz) - SPREAD * Math.min(room, 2 * gauge.length);
      if (cost >= least) continue;
      least = cost;
      best = st;
    }
    return best;
  };
  return pick(ELBOW) ?? pick(SQUEEZED);
}

/** From here to her place at it: straight, or, while she is on the wrong side of a pebble, to a point beside it. A twig she just crosses. */
export function wayIn(at: WorldPoint, height: number, station: Station, { load, place, over }: Task, gauge: Gauge, ground: SurfaceWorld | null, out: Vec3): { readonly far: number; readonly round: boolean } {
  const { length } = gauge;
  standAt(load, station, place, over, gauge, ground, stand);
  set(out, stand.wx - at.wx, stand.height - height, stand.wz - at.wz);
  const far = Math.hypot(out.x, out.y, out.z), hx = at.wx - place.wx, hz = at.wz - place.wz, from = Math.atan2(hx, hz), to = Math.atan2(stand.wx - place.wx, stand.wz - place.wz);
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from)), wide = load.size + ROUND * length, round = load.form !== STICK && far >= TAKES * length && Math.abs(turn) > ASIDE && Math.hypot(hx, hz) < wide + length;
  if (round) {
    const next = from + Math.sign(turn) * Math.min(Math.abs(turn), 0.7);
    set(out, place.wx + Math.sin(next) * wide - at.wx, 0, place.wz + Math.cos(next) * wide - at.wz);
  }
  return { far, round };
}
/** Near enough to it to take hold? */
export const isThere = (far: number, { length }: Gauge): boolean => far < TAKES * length;

/** What she needs of the world, whoever walks her. */
export interface Scene {
  readonly surface: SurfaceWorld;
  /** The thing of this name, and who has hold of it, or null: it is gone, or falls just now. */
  job(name: string): Task | null;
  /** The measures of one like her, and what she can lift, mg. */
  gauge(w: Walker): Gauge | null;
  lifts(w: Walker): number;
  /** Where the thing takes her just now, or null: she goes by herself. */
  takenTo(w: Walker): AntPose | null;
  grabs(w: Walker, task: Task, station: Station, gauge: Gauge): void;
  /** She lets go of what she has. `home`: it is in the store now. */
  letsGo(w: Walker, home: boolean): void;
  /** A place in the store of the nest for it, or null: that isn't the nest she knows. */
  store(w: Walker): Place | null;
  /** Everybody who helps just now, for nobody makes for a place that somebody else is headed for. */
  readonly helping: Set<Helping>;
}

/** What it is about: the thing, who has asked, and where it is to go, if that has been said. */
export interface Wanted {
  readonly name: string;
  readonly by: string;
  readonly to?: Vec3 | 'home';
}

export class Helping {
  /** The place that she is on her way to, and seconds since she asked for it: less than 0, she hasn't. */
  private station: Station | null = null;
  private asked = -1;
  /** Seconds she has been on her way there. */
  private going = 0;
  /** Whoever asked has had hold of it, and so many seconds ago she let go. */
  private hers = false;
  private without = 0;
  /** Seconds that nothing has come of it. */
  private idle = 0;
  /** Where it is to go, how near to there it has come, cm, and for how many seconds it has been that near and come no nearer. */
  private goal: Place | null = null;
  private nearest = Infinity;
  private near = 0;

  constructor(readonly w: Walker, readonly what: Wanted, private readonly scene: Scene) {
    scene.helping.add(this);
  }

  /** On her way there, for the others. */
  get headed(): Station | null {
    return this.station;
  }

  /** She is through with it: somebody else says what she does from now on. */
  ends(): void {
    this.scene.helping.delete(this);
  }

  /** One tick of it. False: there is nothing more to do, and she has let go. */
  tick(): boolean {
    const { w, what: { name, by }, scene } = this, job = scene.job(name), gauge = scene.gauge(w);
    // It may only be falling, or somebody has just taken it out of its place and the word isn't here yet.
    if (job === null || gauge === null) return this.stands((this.idle += w.dt) < PATIENCE);
    const has = job.members.some(({ id }) => id === w.name), hers = job.members.some(({ id }) => id === by);
    if (hers) {
      this.hers = true;
      this.without = this.idle = 0;
    } else if (this.hers && (this.without += w.dt) > GRACE) return this.over(false);
    if (!has) return this.comes(job, gauge);
    this.station = null;
    this.asked = -1;
    // Of the weight she bears as much as she has of their strength.
    w.holds = name;
    w.weighs = job.mg * Math.min(1, scene.lifts(w) / Math.max(1e-6, job.strength));
    w.doing = 'hauls';
    if (!hers && (this.idle += w.dt) > WAITS) return this.over(false);
    const at = scene.takenTo(w), first = job.members[0].id === w.name, leads = first && !hers && at === null;
    if (at !== null) w.taken(at);
    if (hers || this.what.to === undefined) {
      if (leads) w.stop();
      return true;
    }
    return this.brings(job, leads);
  }

  /** To where it was said to go. She who steers goes so that the thing itself gets there, for she is only at its edge, and all let go when it is there. */
  private brings({ place, load }: Task, leads: boolean): boolean {
    const { w, what: { to }, scene } = this, home = to === 'home';
    this.goal ??= to === 'home' ? scene.store(w) : to === undefined ? null : { at: world(to.x, to.z), height: to.y };
    const { goal } = this;
    if (goal === null) return this.over(false);
    const off = Math.hypot(place.wx - goal.at.wx, place.wz - goal.at.wz), level = Math.abs(place.height - goal.height) < 3;
    // As near as it gets. Something may lie there.
    if (off < this.nearest - NEARER || !level || off > THERE + load.size + w.length) {
      if (off < this.nearest - NEARER) this.idle = 0;
      this.nearest = Math.min(this.nearest, off);
      this.near = 0;
    } else this.near += w.dt;
    if (level && (off < THERE + load.size * 0.5 || this.near > PATIENCE)) return this.over(home);
    if (leads) w.chase({ at: world(goal.at.wx + w.body.at.wx - place.wx, goal.at.wz + w.body.at.wz - place.wz), height: goal.height }, Math.min(URGENT, w.hastens(w.farFrom(goal))), 7);
    return true;
  }

  /** On her way to a free place, and there she takes hold. */
  private comes(job: Task, gauge: Gauge): boolean {
    const { w, scene } = this, { body } = w, { length } = gauge;
    const others = [...scene.helping].filter((o) => o !== this && o.what.name === this.what.name && o.station !== null && !job.members.some(({ id }) => id === o.w.name));
    if (this.asked >= 0 && (this.asked += w.dt) > PATIENCE) {
      this.asked = -1;
      this.station = null;
    }
    // Something is in the way: another place may do.
    if ((this.going += w.dt) > GIVES) {
      this.station = null;
      this.going = 0;
    }
    if (this.station === null) {
      // One of them comes in any case: with her it goes quicker.
      const coming = others.reduce((sum, o) => sum + scene.lifts(o.w), 0), nobody = others.length === 0 && job.members.every(({ id }) => id === this.what.by);
      if (!nobody && !isShort({ ...job, strength: job.strength + coming }, others.length, 0)) return this.stands(false);
      this.station = freePlace(body.at, job, gauge, others.flatMap((o) => {
        const theirs = scene.gauge(o.w);
        return theirs === null || o.station === null ? [] : [{ station: o.station, gauge: theirs }];
      }));
      if (this.station === null) return this.stands((this.idle += w.dt) < PATIENCE);
    }
    w.doing = 'answers';
    const { far, round } = wayIn(body.at, body.height, this.station, job, gauge, scene.surface, there);
    if (isThere(far, gauge)) {
      if (this.asked < 0) {
        this.asked = 0;
        scene.grabs(w, job, this.station, gauge);
      }
      w.stop();
      return true;
    }
    const to: Place = { at: world(body.at.wx + there.x, body.at.wz + there.z), height: round ? job.place.height : body.height + there.y };
    if (far > BESIDE * length + job.load.size) w.chase(to, w.hastens(far), 5);
    else {
      w.forget();
      w.across(to, w.hastens(far), Math.min(1, far / length + 0.2));
    }
    return true;
  }

  /** Nothing to do for a moment. */
  private stands(goesOn: boolean): boolean {
    this.w.stop();
    return goesOn || this.over(false);
  }

  private over(home: boolean): false {
    const { w, scene } = this;
    if (w.holds === this.what.name) scene.letsGo(w, home);
    this.ends();
    return false;
  }
}
