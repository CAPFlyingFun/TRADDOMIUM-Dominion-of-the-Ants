/**
 * WHICH WAY THE THUMB POINTS, on whatever she stands on.
 *
 * At the moment the stick is pushed: up on the stick is away from the camera
 * along the surface, or, when the camera looks more or less straight into the
 * surface, up it. Right on the stick is the camera's right.
 *
 * While the stick STAYS pushed, that direction is carried along with her: round
 * an edge, up a wall, over onto a ceiling, round the back of a stem. Working it
 * out afresh there would flip it (the far side of a stem has its "away" the
 * other way round) and she would walk back and forth over the same edge. It
 * still turns with the camera. Letting go, or swinging the thumb well round,
 * starts afresh.
 *
 * Pure.
 */
import { copy, cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import type { AntIntent } from './body';
import { clamp, rotateAbout } from './turn';

export interface Steering {
  /** Unit, along the surface: where stick-up goes. The walking code carries it round bends. */
  readonly ahead: Vec3;
  /** −1 where stick-right is the other hand from usual: a surface seen from behind or below. */
  hand: number;
  held: boolean;
  /** The thumb's direction when this hold began. */
  thumbX: number;
  thumbY: number;
  /** The camera's right last frame. */
  readonly right: Vec3;
}

export const newSteering = (): Steering => ({ ahead: v3(0, 0, 1), hand: 1, held: false, thumbX: 0, thumbY: 1, right: v3(-1, 0, 0) });

/** The thumb has changed its mind when it has swung this far. */
const SWUNG = Math.cos((65 * Math.PI) / 180);

/** How briskly a carried direction settles onto the plain one, per second. */
const SETTLE = 40;

const camUp = v3();
const up = v3();
const away = v3();
const flat = v3();
const climb = v3();
const side = v3();

/** The camera's own up, and what counts as "away" and "up" for steering. */
function readCamera(look: Vec3, right: Vec3): void {
  cross(camUp, right, look);
  if (Math.abs(right.y) < 0.05 && camUp.y > 0.15) {
    // A level camera: how far it tips down is a matter of view, not of where she goes.
    set(up, 0, 1, 0);
    normalize(cross(away, up, right));
  } else {
    copy(up, camUp);
    copy(away, look);
  }
}

/** The answer for a fresh push of the stick. Leaves `flat` as "away", flattened and unit when there is any. */
function fresh(s: Steering, n: Vec3, right: Vec3, stem: Vec3 | null): void {
  const into = dot(n, away);
  tangent(flat, away, n);
  tangent(climb, up, n);
  const f = Math.hypot(flat.x, flat.y, flat.z), c = Math.hypot(climb.x, climb.y, climb.z);
  if (c < 0.05) copy(s.ahead, flat);
  else if (f < 0.05) copy(s.ahead, climb);
  else {
    set(climb, climb.x / c, climb.y / c, climb.z / c);
    const share = dot(flat, climb);
    // Where "away" runs down the surface and "up" runs up it, up wins only when
    // the camera looks into it squarely; a wall she faces counts sooner than a drop beyond an edge.
    const w = share >= 0 ? Math.max(share, Math.abs(into)) : Math.abs(into) > (into < 0 ? 0.7 : 0.9) ? Math.abs(into) : share;
    set(s.ahead, flat.x + climb.x * (w - share), flat.y + climb.y * (w - share), flat.z + climb.z * (w - share));
  }
  normalize(s.ahead, { x: 0, y: 0, z: 1 });
  // On the side of a stem, up is up the stem, wherever on it she happens to be.
  if (stem !== null && dot(n, up) < 0.5 && Math.abs(dot(stem, up)) > 0.5) {
    const sense = dot(stem, up) < 0 ? -1 : 1;
    set(s.ahead, stem.x * sense, stem.y * sense, stem.z * sense);
  }
  cross(side, s.ahead, n);
  s.hand = dot(side, right) < -0.3 ? -1 : 1;
}

/**
 * Where the stick asks her to go, unit and along the surface whose outward
 * normal is `n`. Returns how hard it is pushed, 0..1; `out` is left alone at 0.
 * `stem` is the line of the thin round thing she is on, when she is on one.
 */
export function steer(s: Steering, intent: AntIntent, n: Vec3, dt: number, out: Vec3, stem: Vec3 | null = null): number {
  const push = Math.hypot(intent.moveX, intent.moveY);
  if (push < 0.02) {
    s.held = false;
    return 0;
  }
  const x = intent.moveX / push, y = intent.moveY / push;
  readCamera(intent.look, intent.right);
  if (!s.held || x * s.thumbX + y * s.thumbY < SWUNG) {
    fresh(s, n, intent.right, stem);
    s.held = true;
    s.thumbX = x;
    s.thumbY = y;
  } else {
    // The camera turned: turn with it.
    cross(side, s.right, intent.right);
    rotateAbout(s.ahead, n, s.hand * Math.atan2(dot(side, up), dot(s.right, intent.right)));
    // On anything seen from above her back, "away" is plain to see: settle onto it.
    // Rough ground would otherwise turn her a little with every pebble.
    const seen = clamp((dot(n, up) - 0.25) / 0.45, 0, 1);
    if (s.hand > 0 && seen > 0) {
      normalize(tangent(flat, away, n), s.ahead);
      cross(side, s.ahead, flat);
      rotateAbout(s.ahead, n, Math.atan2(dot(side, n), dot(s.ahead, flat)) * (1 - Math.exp(-SETTLE * dt * seen)));
    }
    normalize(tangent(s.ahead, s.ahead, n), flat);
  }
  copy(s.right, intent.right);
  cross(side, s.ahead, n);
  set(out,
    s.ahead.x * y + side.x * x * s.hand,
    s.ahead.y * y + side.y * x * s.hand,
    s.ahead.z * y + side.z * x * s.hand);
  normalize(out, s.ahead);
  return Math.min(1, push);
}
