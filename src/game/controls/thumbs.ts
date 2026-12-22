/**
 * WHERE EVERY FINGER IS AND WHAT IT IS DOING, as plain numbers.
 *
 * A finger is given one job when it lands and keeps it until it lifts:
 *   stick   landed on the left with no stick up. The stick's middle is where it landed.
 *   look    landed on the right. One turns the view, two pinch.
 *   button  landed on a button. If it then slides, it turns the view as well, so
 *           she can be steered while Up is held.
 * `Controls.ts` hands the touches in; nothing here knows about the page.
 *
 * Pure.
 */

/** Points from the middle of the stick to its rim. */
export const STICK_REACH = 56;
/** A thumb is never still. Pushes under this share of the reach are nothing. */
export const DEAD_ZONE = 0.14;
/** From this share of the reach outward she runs, so nobody has to find the exact rim. */
export const RUN_FROM = 0.92;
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
 * How hard she goes for a push of `reach` (0 the middle, 1 the rim): a creep at
 * the dead zone's edge, a walk half way out, a run near the rim.
 * Sprinting, half a push is already everything.
 */
export function paceOfPush(reach: number, sprinting = false): number {
  if (!(reach > DEAD_ZONE)) return 0;
  const t = Math.min(1, (reach - DEAD_ZONE) / (RUN_FROM - DEAD_ZONE));
  return sprinting ? Math.min(1, t * 2.2) : Math.pow(t, 1.3);
}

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
}

export class Thumbs {
  private readonly fingers = new Map<number, Finger>();
  private pinch = 0;
  private turned = 0;
  private tilted = 0;
  private zoomed = 1;

  /** A finger lands. `button` is the button under it, or ''. Mice only ever look. Says which job it got. */
  down(id: number, x: number, y: number, screenWidth: number, button = '', canSteer = true): Job | null {
    let job: Job = 'look';
    if (button !== '') job = 'button';
    else if (canSteer && x < screenWidth * STICK_SIDE) {
      // A second touch on the stick's side is a palm, not a wish.
      if (this.stick !== null) return null;
      job = 'stick';
    }
    this.fingers.set(id, { job, button, fromX: x, fromY: y, x, y, sliding: false });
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
      const ox = x - f.fromX;
      const oy = y - f.fromY;
      const far = Math.hypot(ox, oy);
      if (far > STICK_REACH) {
        f.fromX = x - (ox / far) * STICK_REACH;
        f.fromY = y - (oy / far) * STICK_REACH;
      }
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
