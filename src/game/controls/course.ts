/**
 * THE WAY SHE GOES WHILE LOCKED, kept apart from where the camera looks.
 *
 * The movement code steers by a camera: "stick up" is away from it. So a locked
 * ant gets a camera of her own that nobody looks through. It behaves like the
 * real one with no thumb on it: it follows her up a wall and over the top, and
 * keeps its bearing on open ground. The player can look anywhere meanwhile.
 * What she does is therefore exactly what holding the stick up would do.
 *
 * Pure.
 */
import type { AntBody } from '../ants/body';
import { copy, cross, dot, normalize, set, v3, type Vec3 } from '../vec';
import { ViewFrame } from './viewFrame';

/** How fast a full push to the side turns her, radians a second. */
export const STEER_RATE = 1.7;
/** The unseen camera looks down on her by this much, radians, as the real one usually does. */
const PITCH = 0.35;
/** Flatter than this (the up of her world, straight up is 1) counts as open ground, where a compass makes sense. */
const LEVEL = 0.87;
/** Seconds to come back onto her bearing after a stone turned her. */
const TRUE_UP = 0.6;

const SKYWARD: Readonly<Vec3> = Object.freeze(v3(0, 1, 0));
const off = v3();

export class Course {
  private readonly view = new ViewFrame();
  private readonly bearing = v3(0, 0, 1);
  private known = false;
  readonly look = v3(0, 0, 1);
  readonly right = v3(-1, 0, 0);

  /** Set off: `ahead` is where the real camera faces, and the thumb's push (right and up positive) says which way from there. */
  begin(body: AntBody, ahead: Readonly<Vec3>, thumbX: number, thumbY: number): void {
    this.view.face(body.mode === 'surface' ? body.up : SKYWARD, ahead);
    if (thumbX !== 0 || thumbY !== 0) this.view.turn(-Math.atan2(thumbX, thumbY));
    this.known = false;
    this.view.directions(PITCH, this.look, this.right);
  }

  /** Once a frame, before she moves. `turn`: how far the player steers her this frame, radians, right positive. */
  update(body: AntBody, turn: number, dt: number): this {
    const { view, bearing } = this;
    view.turn(-turn);
    view.settle(body.mode === 'surface' ? body.up : SKYWARD, dt);
    const level = view.up.y > 0.999 && (body.mode !== 'surface' || body.up.y > LEVEL);
    if (turn !== 0) this.known = false;
    if (level && !this.known) {
      copy(bearing, view.ahead);
      normalize(set(bearing, bearing.x, 0, bearing.z), view.ahead);
      this.known = true;
    } else if (level) {
      cross(off, view.ahead, bearing);
      view.turn(Math.atan2(off.y, dot(view.ahead, bearing)) * (1 - Math.exp(-dt / TRUE_UP)));
    }
    view.directions(PITCH, this.look, this.right);
    return this;
  }
}
