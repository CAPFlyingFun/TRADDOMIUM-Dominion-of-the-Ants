/**
 * HOW SOMEBODY'S BODY IS IN A WEB, hers, a guardian's or a nestmate's: she dangles at what holds her, tilted a little and turning slowly, and with every pull she is jerked about and rows with her legs. On her feet she lunges and her legs
 * scrabble, and she stays where she is.
 *
 * WHERE she is says the web (`snare.ts`). What is here only has to look right, and no two phones need to agree on it.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import type { AntBody } from '../ants/body';
import { notesOf, sign, tossed } from '../ants/notes';
import { setDown } from '../fight/inTheWay';
import type { SurfaceWorld } from '../ground/surface';
import { copy, set, v3, type Vec3 } from '../vec';

/** The middle of her is so high over her feet, body lengths. */
const MIDDLE = 0.2;
/** Hanging, she gets into it in this time, s; tilts nose down from .. to, and to one side as far as that, rad; turns to and fro that far and that fast, rad and rad/s; and kicks a little all the time. */
const EASE = 0.18, NOSE = [-0.35, 0.8] as const, ASIDE = 0.55, TWIST = 0.45, TWISTS = 0.7, IDLE = 0.22;
/** A pull: how fast it throws her, cm/s, hanging and on her feet; how hard that is drawn back and how soon it is over, 1/s² and 1/s; how far it tilts her, rad, and so long her legs go on, s. */
const JERK = 3.4, LUNGE = 1.5, SPRING = 130, DAMP = 5, ROCKS = 0.32, KICKS = 0.3;
const LOT = 0x5_a130;

/** Where the middle of her is, x = wx, y = height, z = wz. */
export const middleOf = ({ at, height, up }: Pick<AntBody, 'at' | 'height' | 'up'>, length: number, out: Vec3): Vec3 => set(out, at.wx + up.x * MIDDLE * length, height + up.y * MIDDLE * length, at.wz + up.z * MIDDLE * length);

const f = v3(), u = v3(), a = v3();

export class Dangling {
  /** How far a pull has thrown her from where she hangs or stands, cm, and how fast that goes on. */
  private readonly off = v3();
  private readonly speed = v3();
  private kick = 0;
  private many = 0;
  private seconds = 0;
  /** Which way she faces, rad, and how much of a hanging one she is by now, 0..1. */
  private yaw = 0;
  private hung = 0;

  /** She pulls, that way (world axes, no longer than 1), or, if she wants to go nowhere, any. */
  pulls({ x, z }: { readonly x: number; readonly z: number }, hangs: boolean): void {
    this.many += 1;
    const far = Math.hypot(x, z), turn = this.many * 2.4, dx = far > 0.1 ? x / far : Math.cos(turn), dz = far > 0.1 ? z / far : Math.sin(turn), hard = hangs ? JERK : LUNGE;
    set(this.speed, this.speed.x + dx * hard, this.speed.y - (hangs ? 0.4 * hard : 0), this.speed.z + dz * hard);
    this.kick = 1;
  }

  private steps(dt: number): void {
    const { off, speed } = this;
    this.seconds += dt;
    this.kick = Math.max(0, this.kick - dt / KICKS);
    // In small steps, or on a slow phone the spring would throw her farther with every frame.
    for (let left = dt; left > 1e-6; left -= 0.01) {
      const h = Math.min(0.01, left), k = Math.exp(-DAMP * h);
      set(speed, (speed.x - off.x * SPRING * h) * k, (speed.y - off.y * SPRING * h) * k, (speed.z - off.z * SPRING * h) * k);
      set(off, off.x + speed.x * h, off.y + speed.y * h, off.z + speed.z * h);
    }
  }

  /** Once a frame, instead of her own step: she hangs there by the middle of her. `own`: whoever she is, a number of her own. `turns`: how fast she turns herself, rad/s. */
  hangs(body: AntBody, at: Vec3, length: number, dt: number, own: number, turns = 0): void {
    if (this.hung === 0) this.yaw = Math.atan2(body.forward.x, body.forward.z);
    this.steps(dt);
    this.yaw += turns * dt;
    this.hung += (1 - this.hung) * (1 - Math.exp(-dt / EASE));
    const { off, kick, seconds: t, hung } = this, [least, most] = NOSE, lot = (n: number): number => stableHash(own, n, LOT);
    const yaw = this.yaw + hung * TWIST * Math.sin(TWISTS * t + 6 * lot(1)), nose = hung * (least + (most - least) * lot(2) + 0.07 * Math.sin(1.3 * t)) + kick * ROCKS * Math.sin(25 * t), aside = hung * ASIDE * (2 * lot(3) - 1) + kick * ROCKS * Math.sin(19 * t + 1);
    const s = Math.sin(yaw), c = Math.cos(yaw), n = Math.sin(nose), l = Math.cos(nose), r = Math.sin(aside), q = Math.cos(aside);
    set(f, s * l, -n, c * l);
    set(u, s * n, l, c * n);
    // To one side: her own right is (−c, 0, s).
    set(body.up, u.x * q - c * r, u.y * q, u.z * q + s * r);
    copy(body.forward, f);
    body.at = world(at.x + off.x - body.up.x * MIDDLE * length, at.z + off.z - body.up.z * MIDDLE * length);
    body.height = at.y + off.y - body.up.y * MIDDLE * length;
    body.speed = 0;
    body.repose = 'up';
    set(body.velocity, 0, 0, 0);
    body.kicks = Math.max(kick, IDLE * hung);
    tossed(body);
  }

  /** Once a frame, after her own step: she is on her feet, or on her wings, and something has hold of her. */
  stands(body: AntBody, length: number, surface: SurfaceWorld, dt: number): void {
    const { off } = this;
    this.hung = 0;
    copy(a, off);
    this.steps(dt);
    off.y = this.speed.y = 0;
    body.kicks = this.kick;
    if (body.mode === 'surface') shift(body, set(a, off.x - a.x, 0, off.z - a.z), length, surface);
  }

  /** She is out of it. */
  over(body: AntBody): void {
    set(this.off, 0, 0, 0);
    set(this.speed, 0, 0, 0);
    this.kick = this.hung = 0;
    body.kicks = 0;
  }
}

/** Something has moved her so far, and it was no leap: she goes on from there. On her feet she stays on whatever she stands on. */
export function shift(body: AntBody, by: Vec3, length: number, surface: SurfaceWorld): void {
  if (by.x === 0 && by.y === 0 && by.z === 0) return;
  const notes = notesOf(body);
  body.at = world(body.at.wx + by.x, body.at.wz + by.z);
  body.height += by.y;
  if (body.mode === 'surface') setDown(body, length, surface);
  sign(body, notes);
}
