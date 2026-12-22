/**
 * FEET THAT TAKE HOLD.
 *
 * The walk puts six feet on a flat floor under her. The world is a grass stem, a
 * pebble, the edge of a leaf. So each foot asks for the real surface nearest to
 * where the walk wanted it, and goes there: down into a hollow, up onto a
 * pebble, in against the sides of a stem. The toes turn to lie on it.
 *
 * On something thin all six are drawn in at once, and then she lets her body
 * down closer to it, as an ant clasping a stem does.
 *
 * One question to the surface per foot, and only for ants near enough to be
 * drawn with real legs.
 */
import * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../ground/surface';
import type { Leg } from './antLegs';

/** A foot looks this far for something to hold, in body lengths. Farther than that, it folds in under her. */
const LOOK = 0.55;
/** Time constants, s: a foot changing its hold, and the body settling closer. */
const HOLD_EASE = 0.028;
const SETTLE_EASE = 0.09;
/** Feet drawn in by this much on average, in body lengths, start to lower her; by the second she is as low as she goes. */
const DRAWN_FROM = 0.06;
const DRAWN_FULL = 0.2;
/** The most she lowers herself, as a share of the height of her hips. */
const LOWER = 0.42;

interface Hold {
  /** From the place on the flat floor to the place held, model units in her own frame. */
  readonly pull: THREE.Vector3;
  /** The way out of what is held, in her own frame. */
  readonly out: THREE.Vector3;
}

const UP = new THREE.Vector3(0, 1, 0);
const hit = newHit();
const spot = new THREE.Vector3();
const from = new THREE.Vector3();
const want = new THREE.Vector3();
const facing = new THREE.Vector3();
const back = new THREE.Quaternion();
const asked = { wx: 0, wz: 0 };

export class Grip {
  private readonly holds: Hold[];
  /** Model units she has let her body down. */
  lowered = 0;
  private readonly hips: number;
  private fresh = true;
  private ground: SurfaceWorld | null = null;
  private at: WorldPoint | null = null;
  private height = 0;
  private scale = 1;
  private length = 1;
  private share = 0;
  private readonly turned = new THREE.Quaternion();
  private keep = 0;
  private drawnIn = 0;

  /** `drop`: how far her lowest foot is under the model's origin. `length`: hers, model units. */
  constructor(legs: readonly Leg[], drop: number, length: number) {
    this.holds = legs.map(() => ({ pull: new THREE.Vector3(), out: new THREE.Vector3(0, 1, 0) }));
    this.length = length;
    this.hips = legs.length === 0 ? 0 : legs.reduce((sum, l) => sum + l.plan.root.y + drop, 0) / legs.length;
  }

  /** Before the legs. `share` is 1 on a surface and 0 in the air or afloat, where there is nothing to hold. */
  begin(ground: SurfaceWorld, at: WorldPoint, height: number, turned: THREE.Quaternion, scale: number, share: number, dt: number): void {
    this.ground = ground;
    this.at = at;
    this.height = height;
    this.turned.copy(turned);
    back.copy(turned).invert();
    this.scale = scale;
    this.share = share;
    this.keep = this.fresh ? 0 : Math.exp(-dt / HOLD_EASE);
    this.drawnIn = 0;
  }

  /**
   * One foot. `foot` comes in as the ankle's place over the flat floor and goes
   * out over the real one, `lift` clear of it, in the model's frame. `tilt` is
   * how the toes turn to lie on it. `rise` is where the model's origin is above
   * the floor.
   */
  take(i: number, foot: THREE.Vector3, lift: number, rise: number, tilt: THREE.Quaternion): void {
    const hold = this.holds[i];
    const ankle = foot.y + rise;
    want.set(0, 0, 0);
    facing.copy(UP);
    if (this.share > 0 && this.ground !== null && this.at !== null) {
      // The place on the flat floor, in the world.
      from.set(foot.x, 0, foot.z);
      spot.copy(from).multiplyScalar(this.scale).applyQuaternion(this.turned);
      asked.wx = this.at.wx + spot.x;
      asked.wz = this.at.wz + spot.z;
      this.ground.nearest(asked as unknown as WorldPoint, this.height + spot.y, hit);
      const d = hit.distance / this.scale;
      if (Math.abs(d) < LOOK * this.length) {
        facing.set(hit.normal.x, hit.normal.y, hit.normal.z).applyQuaternion(back);
        want.copy(facing).multiplyScalar(-d);
      } else want.set(-foot.x * 0.75, 0, -foot.z * 0.35);
      this.drawnIn += Math.hypot(want.x, want.z);
    }
    const k = this.keep;
    hold.pull.lerpVectors(want, hold.pull, k);
    hold.out.lerpVectors(facing, hold.out, k).normalize();
    const s = this.share;
    foot.x += (hold.pull.x + hold.out.x * (ankle + lift)) * s;
    foot.y += (hold.pull.y + hold.out.y * (ankle + lift) - ankle) * s + lift * (1 - s);
    foot.z += (hold.pull.z + hold.out.z * (ankle + lift)) * s;
    tilt.setFromUnitVectors(UP, hold.out).slerp(IDENTITY, 1 - s);
  }

  /** After the legs: how low she should hang next frame. */
  end(dt: number): void {
    const n = this.holds.length;
    const drawn = n === 0 ? 0 : this.drawnIn / n / this.length;
    const t = Math.min(1, Math.max(0, (drawn - DRAWN_FROM) / (DRAWN_FULL - DRAWN_FROM)));
    const to = t * LOWER * this.hips * this.share;
    this.lowered += (to - this.lowered) * (this.fresh ? 1 : 1 - Math.exp(-dt / SETTLE_EASE));
    this.fresh = false;
  }

  /** Hidden or far for a while: take hold afresh next time, instead of sliding there from an old place. */
  forget(): void {
    this.fresh = true;
  }
}

const IDENTITY = new THREE.Quaternion();
