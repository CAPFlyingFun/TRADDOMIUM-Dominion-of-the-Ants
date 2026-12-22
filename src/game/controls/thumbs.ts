/**
 * WHERE EVERY FINGER IS AND WHAT IT IS DOING, as plain numbers.
 *
 * A finger is given one job when it lands and keeps it until it lifts:
 *   stick   landed on the left with no stick up. The stick's middle is where it landed.
 *   look    landed on the right. One turns the view, two pinch.
 *   button  landed on a button. If it then slides, it turns the view as well, so
 *           she can be steered while Up is held.
 *
 * THE STICK HAS TWO RINGS. In the inner one she creeps and walks, in the outer
 * one she runs. Straight up past the rim is the lane to the padlock: only a thumb
 * lifted right on it locks her (`travelLock.ts`).
 * `Controls.ts` hands the touches in; nothing here knows about the page.
 *
 * Pure.
 */

/** Points from the middle of the stick to its rim. */
export const STICK_REACH = 56;
/** A thumb is never still. Pushes under this share of the reach are nothing. */
export const DEAD_ZONE = 0.14;
/** Where the inner ring ends, as a share of the reach, and how hard she goes there. */
export const INNER_RING = 0.62;
const INNER_PACE = 0.5;
/** From this share of the reach outward she runs flat out, so nobody has to find the exact rim. */
export const RUN_FROM = 0.8;
/** Sprinting, from here on out is everything. */
const SPRINT_FROM = 0.4945;
/** The share of top speed a full push asks for when she isn't sprinting. */
export const RUN_PACE = 0.75;
/** The stick's share of the screen, from the left. */
export const STICK_SIDE = 0.45;

/** Radians a point of drag turns the view: half the screen is about a right angle and a bit. */
const TURN_PER_POINT = 0.0058;
const TILT_PER_POINT = 0.0048;
/** A thumb pressing a button wobbles this far, in points, without meaning to look. */
const BUTTON_WOBBLE = 9;

/**
 * How hard she goes for a push of `reach` (0 the middle, 1 the rim): from a creep
 * to a walk across the inner ring, then quickly up to a run in the outer one.
 * Sprinting, half a push is already everything.
 */
export function paceOfPush(reach: number, sprinting = false): number {
  if (!(reach > DEAD_ZONE)) return 0;
  if (sprinting) return Math.min(1, ((reach - DEAD_ZONE) / (SPRINT_FROM - DEAD_ZONE)));
  if (reach < INNER_RING) return INNER_PACE * Math.pow((reach - DEAD_ZONE) / (INNER_RING - DEAD_ZONE), 1.3);
  return INNER_PACE + (1 - INNER_PACE) * Math.min(1, (reach - INNER_RING) / (RUN_FROM - INNER_RING));
}

/** Points straight up from the stick's middle to the padlock's, nearer when there is little room above, and never nearer than the second. */
export const LOCK_AT = 106;
const LOCK_LEAST = 74;
/** Points: the padlock counts this far round its middle, and stays this far from the top of the screen. */
export const LOCK_SIZE = 24;
const LOCK_ROOM = 30;
/** The lane starts this far past the rim, and is this wide to either side of straight up, radians. Past the second angle the stick is as it always was. */
const LANE_FROM = 1.1;
const LANE_WIDE = (35 * Math.PI) / 180;
const LANE_GONE = (55 * Math.PI) / 180;

/** Where a thumb on the stick is: nowhere special, on its way up to the padlock, or on it. */
export type Lane = 'none' | 'arming' | 'ready';

export interface Move {
  x: number;
  y: number;
}

/** The stick's offset in points (y down, as the screen counts) to a push: right and up are positive. */
export function pushOf(dx: number, dy: number, out: Move, sprinting = false): Move {
  const far = Math.hypot(dx, dy);
  const pace = paceOfPush(far / STICK_REACH, sprinting);
  out.x = pace === 0 ? 0 : (dx / far) * pace;
  out.y = pace === 0 ? 0 : (-dy / far) * pace;
  return out;
}

/**
 * SPRINT: tap to keep on; tap again, let go of the stick, or run out of breath
 * to stop. Tapped while standing, it waits for her to set off.
 */
export class SprintLatch {
  on = false;
  private going = false;

  tap(): void {
    this.on = !this.on;
    this.going = false;
  }

  /** Once a frame. `pushing`: a thumb is on the stick, or a walking key is down. */
  update(pushing: boolean, spent: boolean): boolean {
    if (spent || (this.going && !pushing)) this.on = false;
    this.going = this.on && pushing;
    return this.on;
  }

  clear(): void {
    this.on = this.going = false;
  }
}

type Job = 'stick' | 'look' | 'button';

interface Finger {
  job: Job;
  button: string;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  /** Has a finger on a button slid far enough to be looking too? */
  sliding: boolean;
  /** The stick's thumb went right past the padlock: that was a long push, not a wish to lock. */
  past: boolean;
}

export class Thumbs {
  private readonly fingers = new Map<number, Finger>();
  private pinch = 0;
  private turned = 0;
  private tilted = 0;
  private zoomed = 1;
  /** May the stick lead to the padlock just now? */
  laneOpen = false;

  /** A finger lands. `button` is the button under it, or ''. Mice only ever look. Says which job it got. */
  down(id: number, x: number, y: number, screenWidth: number, button = '', canSteer = true): Job | null {
    let job: Job = 'look';
    if (button !== '') job = 'button';
    else if (canSteer && x < screenWidth * STICK_SIDE) {
      // A second touch on the stick's side is a palm, not a wish.
      if (this.stick !== null) return null;
      job = 'stick';
    }
    this.fingers.set(id, { job, button, fromX: x, fromY: y, x, y, sliding: false, past: false });
    this.pinch = this.gap();
    return job;
  }

  move(id: number, x: number, y: number): void {
    const f = this.fingers.get(id);
    if (f === undefined) return;
    const dx = x - f.x;
    const dy = y - f.y;
    if (f.job === 'button' && !f.sliding) {
      if (Math.hypot(x - f.fromX, y - f.fromY) < BUTTON_WOBBLE) return;
      // Looking starts from here, so the view doesn't jump by the wobble.
      f.sliding = true;
      f.x = x;
      f.y = y;
      return;
    }
    f.x = x;
    f.y = y;
    if (f.job === 'stick') {
      // Past the rim the stick follows the thumb, so turning back answers at once.
      // In the lane to the padlock it waits, or nobody could ever reach it.
      const ox = x - f.fromX;
      const oy = y - f.fromY;
      const far = Math.hypot(ox, oy);
      const slack = this.slack(f, ox, oy);
      if (far > slack) {
        if (slack > STICK_REACH && Math.atan2(Math.abs(ox), -oy) < LANE_WIDE) f.past = true;
        const keep = f.past ? STICK_REACH : slack;
        f.fromX = x - (ox / far) * keep;
        f.fromY = y - (oy / far) * keep;
      } else if (far < STICK_REACH * 0.9) f.past = false;
      return;
    }
    if (f.job === 'look' && this.pinch > 0) {
      const gap = this.gap();
      if (gap > 0) this.zoomed *= this.pinch / gap;
      this.pinch = gap;
      return;
    }
    this.turned += dx * TURN_PER_POINT;
    this.tilted += dy * TILT_PER_POINT;
  }

  /** How far the thumb may get from the stick's middle, this way out, before the stick comes along. */
  private slack(f: Finger, ox: number, oy: number): number {
    const at = this.lockAt(f);
    if (at === 0 || f.past) return STICK_REACH;
    const aside = Math.atan2(Math.abs(ox), -oy);
    const share = Math.min(1, Math.max(0, (LANE_GONE - aside) / (LANE_GONE - LANE_WIDE)));
    return STICK_REACH + (at + LOCK_SIZE - STICK_REACH) * share;
  }

  /** Points from this stick's middle up to its padlock. 0: there is none, or no room for one. */
  private lockAt(f: Readonly<Finger>): number {
    if (!this.laneOpen) return 0;
    const at = Math.min(LOCK_AT, f.fromY - LOCK_ROOM);
    return at < LOCK_LEAST ? 0 : at;
  }

  /** Where the stick's thumb is in the lane, and how far up the padlock is. `id`: only if it is that finger. */
  lane(id?: number): { readonly where: Lane; readonly at: number } {
    const f = this.stick;
    const at = f === null || (id !== undefined && this.fingers.get(id) !== f) ? 0 : this.lockAt(f);
    if (f === null || at === 0) return { where: 'none', at: LOCK_AT };
    const ox = f.x - f.fromX, oy = f.y - f.fromY;
    if (f.past) return { where: 'none', at };
    if (Math.hypot(ox, oy + at) <= LOCK_SIZE) return { where: 'ready', at };
    return { where: Math.hypot(ox, oy) > STICK_REACH * LANE_FROM && Math.atan2(Math.abs(ox), -oy) < LANE_WIDE ? 'arming' : 'none', at };
  }

  /** A finger lifts, slides off the glass, or is taken by the phone: all the same. */
  up(id: number): boolean {
    const had = this.fingers.delete(id);
    if (had) this.pinch = this.gap();
    return had;
  }

  /** Let go of every finger but `keep`. One still on the glass has to land again to count. */
  liftAll(keep = -1): void {
    for (const id of [...this.fingers.keys()]) if (id !== keep) this.fingers.delete(id);
    this.pinch = this.gap();
  }

  /** The same, and forget any drag not yet taken. */
  clear(): void {
    this.liftAll();
    this.turned = this.tilted = 0;
    this.zoomed = 1;
  }

  zoomBy(factor: number): void {
    this.zoomed *= factor;
  }

  /** The stick's middle and its thumb, in points, or null while no thumb is on it. */
  get stick(): Readonly<Finger> | null {
    for (const f of this.fingers.values()) if (f.job === 'stick') return f;
    return null;
  }

  held(button: string): boolean {
    for (const f of this.fingers.values()) if (f.job === 'button' && f.button === button) return true;
    return false;
  }

  /** The drag and pinch since the last call. */
  take(out: { turn: number; tilt: number; zoom: number }): void {
    out.turn = this.turned;
    out.tilt = this.tilted;
    out.zoom = this.zoomed;
    this.turned = this.tilted = 0;
    this.zoomed = 1;
  }

  /** Points between the first two looking fingers, or 0 with fewer than two. */
  private gap(): number {
    let first: Finger | null = null;
    for (const f of this.fingers.values()) {
      if (f.job !== 'look') continue;
      if (first === null) first = f;
      else return Math.max(1, Math.hypot(f.x - first.x, f.y - first.y));
    }
    return 0;
  }
}
