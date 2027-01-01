/**
 * WHERE EVERY FINGER IS AND WHAT IT IS DOING, as plain numbers.
 *
 * A finger is given one job when it lands and keeps it until it lifts:
 *   stick   landed on the stick, or, where that is a floating one (`STICKS`), anywhere on its
 *           side with no stick up. The middle of a fixed one is where it stands, whatever part of it
 *           is touched. That of a floating one is where the thumb landed, and stays there until that
 *           finger is gone: only a new touch moves it.
 *   look    landed anywhere else. One turns the view, two pinch.
 *   button  landed on a button. If it then slides, it turns the view as well, so
 *           she can be steered while Up is held. One that landed on a pace, on the
 *           stick's side, and slides was never after the pace: it is the stick's.
 *
 * THE STICK IS THE ONE FROM GALAXY DEFENDERS: MOTHERLANDS, drawn with its numbers:
 * 100 px from the middle to the rim at its own size, five rings each a fifth of
 * that (what they do is `pacing.ts`), and the padlock's lane up from the rim. Two
 * things are this game's own: it can come to wherever the thumb lands, and the paces
 * are not on it but at the bottom of the screen (`PacePicker.ts`).
 *
 * `Controls.ts` hands the touches in; nothing here knows about the page.
 *
 * Pure.
 */
import type { Glass } from './glass';
import { onTop, type Room } from './room';

/** Middle to rim at the stick's own size, px, and the size it is drawn at until the player changes it: as his is in Motherlands. */
export const STICK_RADIUS = 100;
export const STICK_SIZE = 0.75;
/** Where each ring begins, shares of the way to the rim. Inside the first she stands. */
export const RINGS: readonly number[] = Object.freeze([0.2, 0.4, 0.6, 0.8]);
/**
 * It stands where she has put it and is always to be seen, or it isn't there until a thumb lands on its half of the screen, and then right under that
 * (Joshua, 2026-12-27: "make the joystick fixed … or add an option").
 */
export const STICKS = [{ id: 'fixed', label: 'Fixed' }, { id: 'floating', label: 'Floating' }] as const;
export type StickKind = (typeof STICKS)[number]['id'];
/** A floating stick's share of the screen, from the side it rests on. */
export const STICK_SIDE = 0.5;
/** A thumb this near to the middle of a fixed one has it, in its radii: beside it is still meant for it. */
export const STICK_NEAR = 1.35;

/**
 * The lane to the padlock, in the stick's radii: it opens this far out, the
 * padlock's middle is this far up, and only a push within the cone of straight up
 * counts. Beyond the padlock counts as on it.
 */
export const LOCK_LANE = Object.freeze({ from: 1.1, lock: 1.55, cone: (35 * Math.PI) / 180 });
/** Past this angle the drawn thumb stops at the rim; up to the cone it may follow to the padlock. */
const LANE_GONE = (55 * Math.PI) / 180;
/** The padlock counts this far round its middle, in the stick's radii. */
export const LOCK_ROUND = 0.36;
/** Radians a point of drag turns the view: half the screen is about a right angle and a bit. */
const TURN_PER_POINT = 0.0058;
const TILT_PER_POINT = 0.0048;
/** A thumb pressing a button wobbles this far, in points, without meaning to look. */
const BUTTON_WOBBLE = 9;

/** Which ring a push is in: 0 the middle .. 4 the outermost. */
export function ringOf(reach: number): number {
  let ring = 0;
  while (ring < RINGS.length && reach >= RINGS[ring]) ring++;
  return ring;
}

/** On her wings: the share of her flying speed a push of `reach` (0 the middle, 1 the rim) asks for. Nothing in the middle ring, then evenly up to all of it. */
export function shareOfPush(reach: number): number {
  return Math.min(1, Math.max(0, (reach - RINGS[0]) / (1 - RINGS[0])));
}

/** Where a thumb on the stick is: nowhere special, on its way up to the padlock, or on it. */
export type Lane = 'none' | 'arming' | 'ready';

export interface Move {
  x: number;
  y: number;
}

/** The same way out, but no farther than `most`. */
export function within(at: Move, most: number): Move {
  const far = Math.hypot(at.x, at.y);
  if (far > most) {
    at.x *= most / far;
    at.y *= most / far;
  }
  return at;
}

export interface StickSpot {
  x: number;
  y: number;
  /** Points from the stick's middle up to its padlock's. */
  lockAt: number;
}

/** Points left clear round the outside of the whole stick. */
const CLEAR = 4;

/**
 * Where the stick stands when it is wanted at `x`, `y`: there, unless a part of
 * it or its padlock would be off the glass, or it would cover `clear`, which is
 * where the paces are picked. Then as near as it fits. On a screen too low for all
 * of it, the padlock comes nearer first.
 */
export function placeStick(x: number, y: number, size: number, glass: Glass, clear: Room | null = null): StickSpot {
  const r = STICK_RADIUS * size;
  const round = LOCK_ROUND * r;
  const lockAt = Math.max(1.05 * r + round, Math.min(LOCK_LANE.lock * r, glass.high - glass.bottom - r - round - 2 * CLEAR));
  const between = (at: number, low: number, high: number): number => Math.max(low, Math.min(Math.max(low, high), at));
  const top = lockAt + round + CLEAR, left = r + CLEAR;
  const at = { x: between(x, left, glass.wide - r - CLEAR), y: between(y, top, glass.high - glass.bottom - r - CLEAR), lockAt };
  if (clear !== null) {
    const pill = { x: (clear.left + clear.right) / 2, y: (clear.top + clear.bottom) / 2, w: clear.right - clear.left, h: clear.bottom - clear.top };
    if (onTop({ ...at, w: 2 * r, h: 2 * r }, pill, CLEAR)) {
      // Up over it, or off to the side its middle is on: whichever is the shorter way.
      const up = clear.top - r - CLEAR, aside = at.x < pill.x ? clear.left - r - CLEAR : clear.right + r + CLEAR;
      const fits = aside >= left && aside <= glass.wide - r - CLEAR;
      if (up >= top && (!fits || at.y - up <= Math.abs(aside - at.x))) at.y = up;
      else if (fits) at.x = aside;
    }
  }
  return at;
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
  /** On a button that lies where the stick may be wanted. */
  steers: boolean;
  /** Points from the stick's middle up to its padlock, settled when the thumb lands. 0: it has none. */
  lockAt: number;
}

export class Thumbs {
  private readonly fingers = new Map<number, Finger>();
  private pinch = 0;
  private turned = 0;
  private tilted = 0;
  private zoomed = 1;
  /** Points from the stick's middle to its rim. */
  radius = STICK_RADIUS * STICK_SIZE;
  /** How far up the padlock is for a thumb that lands now, points. 0: it gets none. */
  lockAt = 0;
  /** The middle of the stick for a thumb that lands now. Null: where that lands. */
  middle: Readonly<Move> | null = null;

  /** A finger lands. `steers`: where it landed is the stick's, whatever lies there. `button` is the button under it, or ''. Says which job it got. */
  down(id: number, x: number, y: number, steers: boolean, button = ''): Job | null {
    let job: Job = 'look';
    if (button !== '') job = 'button';
    else if (steers) {
      // A second touch on the stick's side is a palm, not a wish.
      if (this.stick !== null) return null;
      job = 'stick';
    }
    const { x: fromX, y: fromY } = (job === 'stick' ? this.middle : null) ?? { x, y };
    this.fingers.set(id, { job, button, fromX, fromY, x, y, sliding: false, steers: job === 'button' && steers, lockAt: job === 'look' ? 0 : this.lockAt });
    this.pinch = this.gap();
    return job;
  }

  /** True when this finger has just become the stick's: a floating one stands where that finger landed. */
  move(id: number, x: number, y: number): boolean {
    const f = this.fingers.get(id);
    if (f === undefined) return false;
    const dx = x - f.x;
    const dy = y - f.y;
    if (f.job === 'button' && !f.sliding) {
      if (Math.hypot(x - f.fromX, y - f.fromY) < BUTTON_WOBBLE) return false;
      if (f.steers && this.stick === null) {
        f.job = 'stick';
        f.button = '';
        f.x = x;
        f.y = y;
        if (this.middle !== null) ({ x: f.fromX, y: f.fromY } = this.middle);
        return true;
      }
      // Looking starts from here, so the view doesn't jump by the wobble.
      f.sliding = true;
      f.x = x;
      f.y = y;
      return false;
    }
    f.x = x;
    f.y = y;
    // However far the thumb goes, the stick stays: a middle that came along would take the padlock with it.
    if (f.job === 'stick') return false;
    if (f.job === 'look' && this.pinch > 0) {
      const gap = this.gap();
      if (gap > 0) this.zoomed *= this.pinch / gap;
      this.pinch = gap;
      return false;
    }
    this.turned += dx * TURN_PER_POINT;
    this.tilted += dy * TILT_PER_POINT;
    return false;
  }

  /** Is the view being turned, by any finger? */
  get looks(): boolean {
    for (const f of this.fingers.values()) if (f.job === 'look' || f.sliding) return true;
    return false;
  }

  /** The button this finger is on and hasn't slid off, or ''. */
  tapping(id: number): string {
    const f = this.fingers.get(id);
    return f === undefined || f.job !== 'button' || f.sliding ? '' : f.button;
  }

  /** The stick's thumb from the stick's middle, in the stick's radii, y down. Zero with no thumb on it. */
  drag(out: Move): Move {
    const f = this.stick;
    out.x = f === null ? 0 : (f.x - f.fromX) / this.radius;
    out.y = f === null ? 0 : (f.y - f.fromY) / this.radius;
    return out;
  }

  /** The stick is another thing now under a thumb that is still on it: that thumb begins again from where it is. */
  startAfresh(): void {
    for (const f of this.fingers.values()) {
      if (f.job !== 'stick') continue;
      f.fromX = f.x;
      f.fromY = f.y;
      f.lockAt = 0;
    }
  }

  /** Where the stick's thumb is in the lane. `id`: only if it is that finger. */
  lane(id?: number): Lane {
    const f = this.stick;
    if (f === null || f.lockAt === 0 || (id !== undefined && this.fingers.get(id) !== f)) return 'none';
    const ox = f.x - f.fromX, oy = f.y - f.fromY;
    if (Math.hypot(ox, oy + f.lockAt) <= LOCK_ROUND * this.radius) return 'ready';
    const far = Math.hypot(ox, oy);
    if (Math.atan2(Math.abs(ox), -oy) > LOCK_LANE.cone || far < LOCK_LANE.from * this.radius) return 'none';
    return far >= f.lockAt ? 'ready' : 'arming';
  }

  /** Where to draw the stick's thumb, in the stick's radii: under the real one, but no farther than the rim, or in the lane the padlock. */
  nub(out: Move): Move {
    const f = this.stick;
    this.drag(out);
    const aside = Math.atan2(Math.abs(out.x), -out.y);
    const share = Math.min(1, Math.max(0, (LANE_GONE - aside) / (LANE_GONE - LOCK_LANE.cone)));
    return within(out, 1 + (f === null || f.lockAt === 0 ? 0 : (f.lockAt / this.radius - 1) * share));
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

  /** The finger on the stick, or null while there is none. */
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
