/**
 * THE TWO CAMERAS: behind and above her, or out of her own eyes.
 *
 * `aim` turns the view by the thumb's drag, before she moves. `follow` puts the
 * camera in place, after. Which way is up is `viewFrame.ts`.
 *
 * WHAT MAKES IT STEADY: nothing but the thumb turns the view while she is on
 * open ground; small rises are taken up by a short lag instead of jolting the
 * picture; and the camera's own squeezing out of walls is quick in, slow out.
 *
 * Everything kept from one frame to the next is a direction, a distance in body
 * lengths, or a true position. The drawing origin can move between two calls.
 */
import * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import type { AntBody } from '../ants/body';
import { isFlying } from '../ants/motion';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { set, v3, type Vec3 } from '../vec';
import { cockpit } from './cockpit';
import type { ControlFrame } from './Controls';
import { ViewFrame } from './viewFrame';

export interface CameraAnswer {
  /** Unit vectors the movement code steers by. */
  readonly look: Vec3;
  readonly right: Vec3;
}

/** Body lengths from her to the camera: to begin with, and as near and far as a pinch goes. For a worker 1 to 50 cm, Joshua's numbers; for a bigger insect that much more. */
export const START_DISTANCE = 4;
export const NEAREST_DISTANCE = 2.2;
export const FARTHEST_DISTANCE = 104;

/** Radians the view looks down (positive) or up. */
export const START_PITCH = 0.4;
const PITCH_UP = -0.35;
const PITCH_DOWN = 1.35;
const EYES_PITCH = 1.3;
/** The camera itself stays at least this far above her own level, radians. Looking higher only tilts it. */
const LOWEST_ORBIT = 0.1;

/** Body lengths above her feet that the view is centred on, and the share of the distance it is raised by. */
const CENTRE = 0.3;
const RAISE = 0.13;
/** Radians. Begun toward something, that is no higher in the picture than this over its middle, clear of the compass; and body lengths she goes until the view is down to where it usually is. */
const IN_SIGHT = 0.12;
const SEEN_FOR = 12;
/** Where her eyes are, body lengths above her feet and ahead of her middle. */
const EYES_UP = 0.36;
const EYES_AHEAD = 0.46;

/** cm. The near edge of the picture (`TwoPass.NEAREST`) is 0.1 away and its corners 0.17; out of her eyes 0.04 and 0.07. */
const CLEAR = 0.2;
const CLEAR_EYES = 0.075;
/**
 * That near edge is a little window before her eyes: across and up from its middle, in halves of it, the spots that are kept
 * so far out of everything, cm. What of a slope came through it was cut open, and she saw through the ground (Joshua, 2026-12-25).
 * In a nest the walls are drawn up to 0.07 cm nearer than they are.
 */
const WINDOW = [[0, -1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]] as const;
const CLEAR_WINDOW = 0.06;
/** How often it is moved at the most. In a corner it is pushed off the one side onto the other. */
const MOVES = 5;
/** Body lengths. Squeezed in a corner, the camera never comes nearer than this. */
const SQUEEZED = 1;

/** How many places between her and the camera are asked about at the most, and the least distance between two, cm: less than a leaf is thick. */
const LOOKS = 40;
const LEAST_STEP = 0.03;
/** cm. Solids farther than this from a point may go unreported (`CombinedSurface`), so no answer is trusted past it. */
const KNOWN = 3;

const hit = newHit();
const arm = v3();
const base = v3();
const top = v3();
const out = v3();
const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const basis = new THREE.Matrix4();

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const closing = (dt: number, seconds: number): number => 1 - Math.exp(-dt / seconds);

export class AntCamera {
  /** True while looking out of her eyes. */
  firstPerson = false;

  private readonly view = new ViewFrame();
  private readonly answer = { look: v3(0, 0, 1), right: v3(-1, 0, 0) };
  private pitch = START_PITCH;
  private eyesPitch = 0;
  /** How far down it nods on top of that, for as long as the phone is tipped. */
  private nod = 0;
  /** How much less it looks down, to begin with, so that what she was turned to is in the picture. */
  private lift = 0;
  /** What that is, cm from her feet, until the first picture is made. */
  private toward: Vec3 | null = null;
  private readonly reaches = { out: 0, over: 0 };
  /** Body lengths: what the pinch asked for, and what is shown on the way there. */
  private wanted = START_DISTANCE;
  private distance = START_DISTANCE;
  /** The share of that distance there is room for, and how long to wait before easing back out. */
  private room = 1;
  private wait = 0;
  /** cm, world axes: pushed off a surface the camera would otherwise touch. */
  private readonly nudge = v3();
  /** cm, world axes, from her feet to the camera. */
  private readonly offset = v3();
  /** cm along the view's up: a sudden step she took that the picture is still catching up with. */
  private lag = 0;
  /** Body lengths it may be at the most. */
  private most = 0.35;
  private lastX = 0;
  private lastY = 0;
  private lastZ = 0;
  private lastSpeed = 0;
  private placed = false;
  private readonly probe = { wx: 0, wz: 0 };

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  /** The way it faces, flat along its own floor. */
  get ahead(): Readonly<Vec3> {
    return this.view.ahead;
  }

  /** How far down it looks, all told. */
  private get down(): number {
    return this.firstPerson ? clamp(this.eyesPitch + this.nod, -EYES_PITCH, EYES_PITCH) : clamp(this.pitch + this.nod - this.lift, PITCH_UP, PITCH_DOWN);
  }

  /** Turn the view by this frame's drag, before the ant moves. `along`: how far she is being steered to the right, for the view to come round with her, radians. */
  aim(input: ControlFrame, along = 0): CameraAnswer {
    if (input.switchView) {
      this.firstPerson = !this.firstPerson;
      this.eyesPitch = 0;
      set(this.nudge, 0, 0, 0);
    }
    // Dragging right looks right, which is a turn the other way about `up`.
    this.view.turn(-input.turn - along);
    if (this.firstPerson) this.eyesPitch = clamp(this.eyesPitch + input.tilt, -EYES_PITCH, EYES_PITCH);
    else {
      this.pitch = clamp(this.pitch + input.tilt, PITCH_UP, PITCH_DOWN);
      this.wanted = clamp(this.wanted * input.zoom, NEAREST_DISTANCE, FARTHEST_DISTANCE);
    }
    this.nod = input.nod;
    const { look, right } = this.answer;
    this.view.directions(this.down, look, right);
    cockpit.firstPerson = this.firstPerson;
    // Looking straight up or down there is no bearing; keep the last.
    if (Math.hypot(look.x, look.z) > 0.05) cockpit.bearing = 180 - (Math.atan2(look.x, look.z) * 180) / Math.PI;
    return this.answer;
  }

  /** She is somewhere else altogether: the next picture begins behind her, looking the way she does. `toward`: with this in it, cm from her feet. */
  startAfresh(toward: Vec3 | null = null): void {
    this.placed = false;
    this.lift = 0;
    this.toward = toward;
  }

  /** She has become smaller: what is before her there stays in the picture. */
  keepIn(toward: Vec3, lengthCm: number): void {
    if (this.placed && !this.firstPerson) this.takeIn(toward, lengthCm);
  }

  /** How high over her feet the camera is with no walls about, and how far behind her, for looking this far down: body lengths. */
  private armFor(down: number): { readonly out: number; readonly over: number } {
    const orbit = Math.max(LOWEST_ORBIT, down);
    // Looking up, the centre comes down to her so she stays in the picture.
    this.reaches.out = Math.cos(orbit) * this.distance;
    this.reaches.over = (Math.sin(orbit) + RAISE * clamp((down - PITCH_UP) / 0.5, 0, 1)) * this.distance;
    return this.reaches;
  }

  /** The smaller she is the nearer the camera, and what is before her goes out at the top of the picture. Look up until it is back in. */
  private takeIn({ x, y, z }: Vec3, L: number): void {
    const { up, ahead } = this.view, off = x * ahead.x + y * ahead.y + z * ahead.z, high = x * up.x + y * up.y + z * up.z;
    // To her side or behind her it isn't in the picture, and isn't looked for.
    if (off <= 0 || Math.sqrt(Math.max(0, x * x + y * y + z * z - off * off - high * high)) > off) return;
    for (; this.lift < START_PITCH - PITCH_UP; this.lift += 0.02) {
      const { out, over } = this.armFor(this.down);
      if (this.down - Math.atan2((CENTRE + over) * L - high, off + out * L) < IN_SIGHT) return;
    }
  }

  /** Place the camera, after the ant has moved. With `dt` 0 it is only put back where it was, for a moved origin. */
  follow(body: AntBody, lengthCm: number, ground: SurfaceWorld, dt: number): void {
    if (dt > 0 || !this.placed) this.work(body, lengthCm, ground, dt);
    const p = toLocal(body.at);
    this.camera.position.set(p.lx + this.offset.x, body.height + this.offset.y, p.lz + this.offset.z);
    const { look, right } = this.answer;
    this.view.directions(this.down, look, right, top);
    X.set(right.x, right.y, right.z);
    Y.set(top.x, top.y, top.z);
    Z.set(-look.x, -look.y, -look.z);
    this.camera.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
  }

  private work(body: AntBody, L: number, ground: SurfaceWorld, dt: number): void {
    const { view, offset } = this;
    if (!this.placed) view.face(body.up, body.forward);
    // Banking and tumbling in the air are hers, not the picture's.
    else view.settle(body.mode === 'surface' ? body.up : SKYWARD, dt);
    this.catchUp(body, L, dt);
    if (this.toward !== null) this.takeIn(this.toward, L);
    this.toward = null;
    this.placed = true;
    if (this.lift > 0) this.lift = Math.max(0, this.lift - (START_PITCH * body.speed * dt) / (L * SEEN_FOR));

    const { up, ahead } = view;
    if (this.firstPerson) {
      const h = L * EYES_UP + this.lag;
      const f = L * EYES_AHEAD;
      set(offset, up.x * h + ahead.x * f, up.y * h + ahead.y * f, up.z * h + ahead.z * f);
      this.keepClear(body, ground, CLEAR_EYES, dt);
      this.keepWindowClear(body, ground);
      return;
    }

    this.distance += (this.wanted - this.distance) * (dt > 0 ? closing(dt, 0.07) : 1);
    const { out: behind, over: risen } = this.armFor(this.down), out = behind * L, rise = risen * L;
    // From her own middle, wherever the picture has got to: uphill the lag would begin the arm under her feet, in the ground, and leave no room for it.
    const h = L * CENTRE, over = rise + this.lag;
    set(base, up.x * h, up.y * h, up.z * h);
    set(arm, up.x * over - ahead.x * out, up.y * over - ahead.y * out, up.z * over - ahead.z * out);

    const long = Math.hypot(arm.x, arm.y, arm.z);
    const least = Math.min(1, (SQUEEZED * L) / long);
    const open = Math.max(least, this.openShare(body, ground, long));
    if (open < this.room) {
      this.room += (open - this.room) * (dt > 0 ? closing(dt, 0.045) : 1);
      this.wait = 0.25;
    } else if (this.wait > 0) this.wait -= dt;
    else this.room += (open - this.room) * closing(dt, 0.55);

    this.reach(this.room);
    if (!this.keepClear(body, ground, CLEAR, dt)) {
      // Still inside something: don't ease, be where there is known to be room.
      this.room = open;
      this.reach(open);
      set(this.nudge, 0, 0, 0);
    }
  }

  private reach(share: number): void {
    set(this.offset, base.x + arm.x * share, base.y + arm.y * share, base.z + arm.z * share);
  }

  /** A crumb underfoot lifts her in one frame. The picture takes a tenth of a second over it. */
  private catchUp(body: AntBody, L: number, dt: number): void {
    const { up } = this.view;
    const dx = body.at.wx - this.lastX;
    const dy = body.height - this.lastY;
    const dz = body.at.wz - this.lastZ;
    this.lastX = body.at.wx;
    this.lastY = body.height;
    this.lastZ = body.at.wz;
    // Put somewhere else, she is farther off than her own speed takes her. In a fall that is 4 to 6 cm a frame: held against
    // a fixed 4.8, every longer frame passed for a jump, and she hopped to and fro between two places (Joshua, 2026-12-24).
    const speed = Math.max(body.speed, this.lastSpeed);
    this.lastSpeed = body.speed;
    if (!this.placed || Math.hypot(dx, dy, dz) > L * 6 + speed * dt) {
      this.lag = 0;
      return;
    }
    // The same for a hop, so she is seen to leave the ground and the ground isn't seen to leave her.
    if (!isFlying(body)) this.lag -= dx * up.x + dy * up.y + dz * up.z;
    const hopping = body.mode === 'air' && !isFlying(body);
    // Down again, what the picture had to catch up with in the air is not dropped in the one frame she lands in.
    this.most = hopping ? 1.6 : Math.max(0.35, this.most * Math.exp(-dt / 0.1));
    this.lag = clamp(this.lag * Math.exp(-dt / (hopping ? 0.4 : 0.08)), -this.most * L, this.most * L);
  }

  /**
   * How much of the arm is open, 0..1, walking out from her toward the camera.
   * Each answer says how far the next step is safe, so nothing between
   * the two is stepped over. In the open that is eight or ten steps.
   */
  private openShare(body: AntBody, ground: SurfaceWorld, long: number): number {
    let t = 0;
    for (let i = 0; i < LOOKS && t < long; i++) {
      const share = t / long;
      const gap = this.gapAt(body, ground, base.x + arm.x * share, base.y + arm.y * share, base.z + arm.z * share);
      if (gap < 0) return Math.max(0, t - CLEAR) / long;
      t += Math.max(LEAST_STEP, Math.min(KNOWN, gap));
    }
    return Math.min(1, t / long);
  }

  /** Push the camera off anything nearer than `clear`. False: it is still inside something. */
  private keepClear(body: AntBody, ground: SurfaceWorld, clear: number, dt: number): boolean {
    const { offset, nudge } = this;
    const keep = Math.exp(-dt / 0.12);
    set(nudge, nudge.x * keep, nudge.y * keep, nudge.z * keep);
    let gap = 0;
    for (let i = 0; i < 2; i++) {
      gap = this.gapAt(body, ground, offset.x + nudge.x, offset.y + nudge.y, offset.z + nudge.z);
      if (gap >= clear) break;
      const n = hit.normal;
      const by = clear - gap;
      set(nudge, nudge.x + n.x * by, nudge.y + n.y * by, nudge.z + n.z * by);
    }
    set(offset, offset.x + nudge.x, offset.y + nudge.y, offset.z + nudge.z);
    return gap >= 0;
  }

  /** Out of her own eyes: move them until nothing comes through the near edge of the picture either. */
  private keepWindowClear(body: AntBody, ground: SurfaceWorld): void {
    const { camera: { near, fov, aspect }, offset, nudge, answer: { look, right } } = this, high = Math.tan((fov * Math.PI) / 360) * near, wide = high * aspect;
    this.view.directions(this.down, look, right, top);
    for (let i = 0; i < MOVES; i += 1) {
      let least = CLEAR_WINDOW;
      for (const [a, b] of WINDOW) {
        const x = a * wide, y = b * high;
        const gap = this.gapAt(body, ground, offset.x + look.x * near + right.x * x + top.x * y, offset.y + look.y * near + right.y * x + top.y * y, offset.z + look.z * near + right.z * x + top.z * y);
        if (gap >= least) continue;
        least = gap;
        set(out, hit.normal.x, hit.normal.y, hit.normal.z);
      }
      const by = CLEAR_WINDOW - least;
      if (by <= 0) return;
      set(offset, offset.x + out.x * by, offset.y + out.y * by, offset.z + out.z * by);
      set(nudge, nudge.x + out.x * by, nudge.y + out.y * by, nudge.z + out.z * by);
    }
  }

  private gapAt(body: AntBody, ground: SurfaceWorld, x: number, y: number, z: number): number {
    this.probe.wx = body.at.wx + x;
    this.probe.wz = body.at.wz + z;
    return ground.nearest(this.probe as WorldPoint, body.height + y, hit).distance;
  }
}

const SKYWARD: Readonly<Vec3> = Object.freeze(v3(0, 1, 0));
