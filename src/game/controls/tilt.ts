/**
 * TILTING THE PHONE, as sums: which way it leans against how it was held when
 * that was called level, and what it does with that to her and to the view.
 *
 * ONLY GRAVITY IS USED, never the compass: which way is down can't drift, and a
 * player who turns round in his chair hasn't steered. So there are two leans.
 * `side`, the wheel: the right end lower than it was is right. `ahead`, the
 * yoke: the far edge tipped away is ahead. Both hold however flat or upright the
 * phone is kept, because they are measured from there.
 *
 * On her wings a lean is how fast she turns, climbs or dives (StormTracker's
 * smoothing, Sensor Studio's sideways screen). On her feet it only moves the view by
 * as much as the phone moved, and back again with it: a phone that isn't quite
 * level must never set her walking in circles.
 *
 * Pure.
 */
import { TILT } from '../settings';

export type TiltMode = 'off' | 'flight' | 'always';

export const TILT_MODES = [{ id: 'off', label: 'Off' }, { id: 'flight', label: 'In flight' }, { id: 'always', label: 'Always' }] as const satisfies readonly { readonly id: TiltMode; readonly label: string }[];

export const isTiltMode = (v: unknown): v is TiltMode => TILT_MODES.some((m) => m.id === v);

/** Which way is up, in the screen's own directions: to its right, to its top, and out of the glass. */
export interface Up {
  readonly right: number;
  readonly top: number;
  readonly out: number;
}

/** What a frame is given: turning and climbing at −1 .. 1 and how far the view nods while she flies, and the view's own turns, radians. */
export interface Tilted {
  readonly steer: number;
  readonly lift: number;
  readonly nod: number;
  readonly turn: number;
  readonly pitch: number;
}

const RAD = Math.PI / 180;
/** Both ends of the phone nearly over each other: there is no telling a tip ahead any more. */
const ON_EDGE = 0.35;

const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));
/** An angle between −π and π. */
const near = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/** From a `deviceorientation` event, degrees, and how far the page is turned on the phone: 90 with its top to the left, 270 or −90 with it to the right. */
export function upOf(beta: number, gamma: number, turned: number): Up {
  const b = beta * RAD, g = gamma * RAD, t = turned * RAD;
  const x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), s = Math.sin(t), c = Math.cos(t);
  return { right: x * c - y * s, top: x * s + y * c, out: Math.cos(b) * Math.cos(g) };
}

/** A lean as a share of a whole one: nothing within the dead zone, gentle next to it. */
export function shareOf(lean: number, sense: number, { still, full, gentle }: typeof TILT.side | typeof TILT.ahead = TILT.side): number {
  const far = (Math.abs(lean) - still * RAD) / (Math.max(1, full / sense - still) * RAD);
  return far <= 0 ? 0 : Math.sign(lean) * Math.min(1, far) ** gentle;
}

export class Tilt {
  private up: Up | null = null;
  private level: Up | null = null;
  /** The leans, smoothed, and what of them the view has been turned by. */
  private side = 0;
  private ahead = 0;
  private seenSide = 0;
  private seenAhead = 0;
  private flew = false;
  private readonly out = { steer: 0, lift: 0, nod: 0, turn: 0, pitch: 0 };

  /** Has the phone said how it is held? */
  get known(): boolean {
    return this.up !== null;
  }

  /** How it is held now. */
  feel(up: Up): void {
    this.up = up;
    this.level ??= up;
  }

  /** The way it is held now is level. */
  center(): void {
    this.level = this.up;
    this.side = this.ahead = this.seenSide = this.seenAhead = 0;
  }

  /** It has nothing more to say: turned off, or the page was put away. */
  forget(): void {
    this.up = this.level = null;
    this.center();
  }

  /** Once a frame. `yaw`, `pitch`: how sensitive it is to the side and ahead, 1 as it comes. `still`: a menu is up, so nothing it does counts, nor is made up for afterwards. */
  read(mode: TiltMode, flying: boolean, still: boolean, yaw: number, pitch: number, dt: number): Tilted {
    const { out, up } = this;
    out.steer = out.lift = out.nod = out.turn = out.pitch = 0;
    // Nobody holds it the same way all day. She sets off level however it is held just then.
    if (flying && !this.flew && mode !== 'off') this.center();
    this.flew = flying;
    const { level } = this;
    if (mode === 'off' || up === null || level === null || dt <= 0) return out;
    const k = 1 - Math.exp(-dt / TILT.ease);
    this.side += (Math.asin(clamp(level.right, -1, 1)) - Math.asin(clamp(up.right, -1, 1)) - this.side) * k;
    if (Math.hypot(up.top, up.out) > ON_EDGE && Math.hypot(level.top, level.out) > ON_EDGE) {
      this.ahead += (near(Math.atan2(level.top, level.out) - Math.atan2(up.top, up.out)) - this.ahead) * k;
    }
    if (flying && !still) {
      const dive = shareOf(this.ahead, pitch, TILT.ahead);
      out.steer = shareOf(this.side, yaw);
      out.lift = 0 - dive;
      out.nod = dive * TILT.nod * RAD;
    }
    // The dead zone here keeps an unsteady hand out of the picture.
    const most = TILT.look * RAD, side = clamp(past(this.side), -most, most) * yaw, ahead = clamp(past(this.ahead), -most, most) * pitch;
    if (mode === 'always' && !flying && !still) {
      out.turn = side - this.seenSide;
      out.pitch = ahead - this.seenAhead;
    }
    this.seenSide = side;
    this.seenAhead = ahead;
    return out;
  }
}

/** What of a lean is past the dead zone of the view. */
const past = (lean: number): number => Math.sign(lean) * Math.max(0, Math.abs(lean) - TILT.steady * RAD);
