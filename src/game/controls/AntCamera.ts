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
 * IN A NARROW TUNNEL, a worm's, there is no room above her or beside her. There it runs on a rail: along the middle of the tunnel, behind her, round
 * every bend, with the picture the right way up whichever wall she walks on (`Rail`). As she goes the view comes round with the tunnel.
 * While something throws her about it stands farther off.
 *
 * Everything kept from one frame to the next is a direction, a distance in body
 * lengths, or a true position. The drawing origin can move between two calls.
 */
import * as THREE from 'three';
import { local, type WorldPoint } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import type { AntBody } from '../ants/body';
import { isFlying } from '../ants/motion';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { copy, cross, dot, set, v3, type Vec3 } from '../vec';
import { cockpit } from './cockpit';
import type { ControlFrame } from './Controls';
import { ViewFrame } from './viewFrame';

export interface CameraAnswer {
  /** Unit vectors the movement code steers by. */
  readonly look: Vec3;
  readonly right: Vec3;
}

/** The middle of a narrow tunnel where she is. x = wx, y = height, z = wz. */
export interface Rail {
  /** Along it, and square to that as near to the sky as can be. */
  readonly along: Vec3;
  readonly up: Vec3;
  /** Half as wide as it is, cm. */
  readonly wide: number;
  /** The point so far on, cm, or back. */
  readonly at: (on: number, out: Vec3) => Vec3;
}

/** How it is where she is. `farther`: so many times as far off as the player has it. */
export interface Lay {
  readonly rail?: Rail | null;
  /** Something lies in the tunnel beside her that nearly fills it. */
  readonly full?: boolean;
  readonly farther?: number;
  /** Where the eyes are of whoever it is, cm over the feet and ahead of the middle. Left out: an ant's. */
  readonly eyes?: { readonly up: number; readonly ahead: number };
}
const OPEN: Lay = Object.freeze({});
/** Seconds it takes to get onto the rail and off it, how near to a tunnel's roof it runs, cm, and no farther behind her than so many times half its width, or a bend would be between them. */
const BOARDS = 0.18, UNDER_ROOF = 0.24, BEHIND = 6;
/** It leans to her side by so much of how far round from the roof she is, and no longer when she is farther round than this, on the floor, radians. */
const LEANS = 0.6, ON_FLOOR = 2.7;
/** She is that far under the middle of the picture there, radians. */
const HER_PLACE = 0.08;
/** From one whom the player moves to another the picture goes over in so long, s: at the least, more for each cm, and at the most. On the way it is no nearer to the ground than this, cm. */
const GLIDES = { least: 0.45, each: 1 / 900, most: 1.1, over: 1.2, reach: 700 } as const;
/** Going faster than this, cm/s, the view comes round with the tunnel, so quickly, a second, unless it is turned farther from it than this, radians, or the player is turning it. */
const UNDER_WAY = 0.4, COMES_ROUND = 4, ACROSS = 1.5;
/** Pulled into a tunnel by what she holds on to, she has not turned that way herself: for so long, s, the view comes round whichever way it looked. */
const PULLED_IN = 1.5;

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
/** Which way the picture is taken where that isn't the way she is steered by (`raises`). */
const drawn = { look: v3(), right: v3() };
const out = v3();
const turnedBy = v3();
const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const basis = new THREE.Matrix4(), turned = new THREE.Quaternion();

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
  /** 1 on the rail of a narrow tunnel, 0 off it; where that has it, cm from her feet; and whether the player is turning the view. */
  private railed = 0;
  /** Seconds she has been in there, whether something else took her in, and which way it went where she was last. */
  private within = 0;
  private pulled = false;
  private readonly along = v3();
  private readonly onRail = v3();
  /** How far it leans to her side there, radians, and how far it is from the tunnel's middle, cm. */
  private leaning = 0;
  private risen = 0;
  /** How far down she is from there, radians. */
  private toHer = START_PITCH;
  private dragged = false;
  /** So many times as far off, on its way there. */
  private farther = 1;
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
    if (this.firstPerson) return clamp(this.eyesPitch + this.nod, -EYES_PITCH, EYES_PITCH);
    // On the rail it can't be as high over her as it likes: it looks to where she is from there, and by as much farther up or down as the player has it.
    return clamp(this.asked + (this.toHer - START_PITCH) * this.railed, PITCH_UP, PITCH_DOWN);
  }

  /** That, as the player has it. */
  private get asked(): number {
    return clamp(this.pitch + this.nod - this.lift, PITCH_UP, PITCH_DOWN);
  }

  /** Turn the view by this frame's drag, before the ant moves. `along`: how far she is being steered to the right, for the view to come round with her, radians. */
  aim(input: ControlFrame, along = 0): CameraAnswer {
    if (input.switchView) {
      this.firstPerson = !this.firstPerson;
      this.eyesPitch = 0;
      set(this.nudge, 0, 0, 0);
    }
    this.dragged = input.turn !== 0;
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

  /**
   * So much farther down it looks than it stands for, radians: she is higher in the picture by that, with room under her for a screen that has all of its
   * bars down there (`LayoutBox.low`). The way she is steered by isn't touched.
   */
  raises = 0;

  /** She is somewhere else altogether: the next picture begins behind her, looking the way she does. `toward`: with this in it, cm from her feet. */
  startAfresh(toward: Vec3 | null = null): void {
    this.placed = false;
    this.lift = 0;
    this.toward = toward;
  }

  /** Where the picture was taken from when it was somebody else whom the player moved, and how far over from there it is, 0..1. */
  private readonly left = { at: { wx: 0, wz: 0 }, height: 0, turn: new THREE.Quaternion(), share: 1, lasts: 1 };

  /** From the next picture on it is of somebody else, so far off, cm: it goes over there softly (Joshua, 2026-12-31), instead of being there at once. */
  glides(far: number): void {
    // From farther off there is nothing to be seen on the way but a blur, over land that isn't there yet: it is there at once.
    if (!this.placed || far > GLIDES.reach) return;
    const { left, camera: { position: { x, y, z }, quaternion } } = this, { wx, wz } = toWorld(local(x, z));
    Object.assign(left.at, { wx, wz });
    left.height = y;
    left.turn.copy(quaternion);
    left.share = 0;
    left.lasts = Math.min(GLIDES.most, GLIDES.least + far * GLIDES.each);
  }

  private over(ground: SurfaceWorld): void {
    const { left, camera } = this, k = left.share * left.share * (3 - 2 * left.share), { lx, lz } = toLocal(left.at as WorldPoint), { position: p } = camera;
    p.set(lx + (p.x - lx) * k, left.height + (p.y - left.height) * k, lz + (p.z - lz) * k);
    p.y = Math.max(p.y, ground.groundAt(toWorld(local(p.x, p.z))) + GLIDES.over * Math.sin(Math.PI * k));
    turned.copy(camera.quaternion);
    camera.quaternion.copy(left.turn).slerp(turned, k);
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
      const { out, over } = this.armFor(this.asked);
      // Without `raises`: what that takes off there is room for over it, and there is none under her.
      if (this.asked - Math.atan2((CENTRE + over) * L - high, off + out * L) < IN_SIGHT) return;
    }
  }

  /** Place the camera, after the ant has moved. With `dt` 0 it is only put back where it was, for a moved origin. */
  follow(body: AntBody, lengthCm: number, ground: SurfaceWorld, dt: number, lay = OPEN): void {
    this.left.share = Math.min(1, this.left.share + dt / this.left.lasts);
    if (dt > 0 || !this.placed) this.work(body, lengthCm, ground, dt, lay);
    const p = toLocal(body.at);
    this.camera.position.set(p.lx + this.offset.x, body.height + this.offset.y, p.lz + this.offset.z);
    this.view.directions(this.down, this.answer.look, this.answer.right, top);
    const { look, right } = this.raises === 0 || this.firstPerson ? this.answer : drawn;
    if (look === drawn.look) this.view.directions(this.down + this.raises, look, right, top);
    X.set(right.x, right.y, right.z);
    Y.set(top.x, top.y, top.z);
    Z.set(-look.x, -look.y, -look.z);
    this.camera.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
    if (this.left.share < 1) this.over(ground);
  }

  private work(body: AntBody, L: number, ground: SurfaceWorld, dt: number, { rail = null, full = false, farther = 1, eyes }: Lay): void {
    const { view, offset } = this, begins = !this.placed, upward = rail !== null && !this.firstPerson ? rail.up : body.mode === 'surface' || begins ? body.up : SKYWARD;
    if (begins) view.face(upward, body.forward);
    // Banking and tumbling in the air are hers, not the picture's.
    else view.settle(upward, dt);
    this.within = rail === null ? 0 : this.within + dt;
    if (rail !== null) {
      if (this.within <= dt) {
        this.pulled = !begins && body.speed < UNDER_WAY;
        copy(this.along, rail.along);
      }
      this.comeRound(rail, body, dt);
    }
    this.catchUp(body, L, dt);
    if (this.toward !== null) this.takeIn(this.toward, L);
    this.toward = null;
    this.placed = true;
    if (this.lift > 0) this.lift = Math.max(0, this.lift - (START_PITCH * body.speed * dt) / (L * SEEN_FOR));

    const { up, ahead } = view;
    if (this.firstPerson) {
      const h = (eyes?.up ?? L * EYES_UP) + this.lag;
      const f = eyes?.ahead ?? L * EYES_AHEAD;
      set(offset, up.x * h + ahead.x * f, up.y * h + ahead.y * f, up.z * h + ahead.z * f);
      this.keepClear(body, ground, CLEAR_EYES, dt);
      this.keepWindowClear(body, ground);
      return;
    }

    // The first picture has it so already.
    this.farther += (farther - this.farther) * (dt > 0 && !begins ? closing(dt, 0.35) : 1);
    this.distance += (this.wanted * this.farther - this.distance) * (dt > 0 && !begins ? closing(dt, 0.07) : 1);
    // From her own middle, wherever the picture has got to: uphill the lag would begin the arm under her feet, in the ground, and leave no room for it.
    const h = L * CENTRE;
    set(base, up.x * h, up.y * h, up.z * h);
    const { out: behind, over: risen } = this.armFor(this.asked), out = behind * L, over = risen * L + this.lag;
    set(arm, up.x * over - ahead.x * out, up.y * over - ahead.y * out, up.z * over - ahead.z * out);
    this.railed += ((rail === null ? 0 : 1) - this.railed) * (begins ? 1 : closing(dt, BOARDS));
    if (rail !== null) this.board(rail, body, out, full ? Infinity : risen * L, begins ? 0 : dt);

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
    const { railed, onRail } = this;
    if (railed > 0.01) set(offset, offset.x + (onRail.x - offset.x) * railed, offset.y + (onRail.y - offset.y) * railed, offset.z + (onRail.z - offset.z) * railed);
  }

  /**
   * Where the rail has it: so far behind her along the tunnel, whichever way she looks along it, and as high over its middle as the player looks down, but no
   * nearer to the roof. With a worm in there most of it is full, and she is beside that or on it: then the camera keeps right under the roof, over its
   * back (`high` without end), and leans to her side, where there is a way past it.
   */
  private board(rail: Rail, body: AntBody, behind: number, high: number, dt: number): void {
    const { up, wide, along } = rail, here = rail.at(0, this.onRail), side = cross(turnedBy, up, along), x = body.at.wx - here.x, y = body.height - here.y, z = body.at.wz - here.z;
    // How far round the tunnel she is from its roof, to that side.
    const round = Math.atan2(x * side.x + y * side.y + z * side.z, x * up.x + y * up.y + z * up.z), most = Math.min(Math.max(0, high - wide), wide - UNDER_ROOF), k = dt > 0 ? closing(dt, 0.2) : 1;
    const leans = LEANS * round * clamp((ON_FLOOR - Math.abs(round)) / 0.7, 0, 1);
    this.leaning += (leans - this.leaning) * k;
    const over = (this.risen += (most - this.risen) * k);
    const u = Math.cos(this.leaning) * over, s = Math.sin(this.leaning) * over, sx = side.x * s, sy = side.y * s, sz = side.z * s, to = rail.at(-Math.min(behind, BEHIND * wide) * dot(this.view.ahead, along), this.onRail);
    set(to, to.x + up.x * u + sx - body.at.wx, to.y + up.y * u + sy - body.height, to.z + up.z * u + sz - body.at.wz);
    const dx = base.x - to.x, dy = base.y - to.y, dz = base.z - to.z, deep = -(dx * up.x + dy * up.y + dz * up.z), down = Math.atan2(deep, Math.sqrt(Math.max(1e-6, dx * dx + dy * dy + dz * dz - deep * deep))) - HER_PLACE;
    this.toHer += (down - this.toHer) * k;
  }

  /**
   * The view turns with the tunnel as she goes along it, or she would have to be steered round every bend. The first picture down there looks along it.
   * Holding on to something that takes her along she takes no step of her own: pulled in she sees where that goes, and from then on she looks where the player
   * has her look, and round every bend with it.
   */
  private comeRound({ along }: Rail, { speed }: AntBody, dt: number): void {
    const { view, along: was } = this, { ahead, up } = view, off = dot(along, up), way = dot(along, ahead) < 0 ? -1 : 1, begins = !this.placed, bent = Math.atan2(dot(cross(turnedBy, was, along), up), dot(was, along));
    copy(was, along);
    if (this.dragged) this.pulled = false;
    if (!begins && (this.dragged || dt <= 0)) return;
    const own = speed >= UNDER_WAY;
    if (!begins && !own && this.within > PULLED_IN) {
      view.turn(bent);
      return;
    }
    if (!begins && !own && !this.pulled) return;
    set(out, (along.x - up.x * off) * way, (along.y - up.y * off) * way, (along.z - up.z * off) * way);
    const turned = Math.atan2(dot(cross(turnedBy, ahead, out), up), dot(ahead, out));
    if (begins) view.turn(turned);
    else if (Math.abs(turned) < ACROSS || !own) view.turn(turned * closing(dt, 1 / COMES_ROUND));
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
