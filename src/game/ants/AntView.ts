/**
 * ONE ANT ON SCREEN: her own, or anybody's.
 *
 * She is told where she is and how far she has walked, and works out the rest:
 * six legs stepping in threes, feelers, a breathing abdomen, wings folded on
 * foot and beating in the air. Everything that moves is worked out from the
 * pose, so another player's ant looks as alive as your own.
 *
 * AS MUCH OF HER AS CAN BE SEEN (`engine/fauna/detail.ts`). Close up, the whole
 * model. Smaller on the screen, shapes with fewer and fewer triangles on the same
 * bones, so she walks the same in all of them. Only a dozen or two dots long, a
 * still shape that every distant ant of her kind shares, with no leg work and no
 * shadow. The view notices by itself how big she was drawn last frame; a caller
 * that knows her distance can pass it instead. Anybody else's ant also fades
 * (`crowd.ts`).
 */
import * as THREE from 'three';
import { JAW_OPEN, JAW_SHUT, newMotion, poseAntennae, poseGaster, poseHead, poseJaws } from '../../engine/fauna/motion';
import { poseWings } from '../../engine/fauna/wings';
import { toLocal } from '../../engine/world/origin';
import { INSECT_DETAIL, type WorldSettings } from '../settings';
import { castShade, isPlain, plainSkin, shapeAt, trianglesIn } from '../../engine/fauna/detail';
import { detailLevel } from '../../engine/fauna/detailLevel';
import { clearSkin, closeFrom, closeSkin, fadingSkin } from './antFade';
import { stillAnt, type FarAnt } from './antFar';
import { stepLegs, type Stride } from './antLegs';
import { antModel, copyAnt, isSkinned, shellLight, type AntModel, type AntRig } from './antModel';
import type { AntPose } from './body';
import type { Gauge } from '../carry/team';
import type { Stance } from '../control/Footholds';
import { Grip, type Planted } from './grip';
import { tintOf, type LookId } from './looks';
import { shareAt } from '../life/growth';
import { ANT_KIND_IDS, bodyLength, type AntLookId, type Living } from './kinds';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { WingBlur } from './wingBlur';

/** The level at which she is the still shape. */
export const STILL = INSECT_DETAIL.dots.length;
/** How tall the picture is, dots, until one has been drawn: a phone's at 3x. */
const TALL = 1290;

/** The quickest legs that still read as legs at 60 pictures a second, whole strides per second. A real sprint is over 60. */
const FASTEST_STRIDE = 9;
/** How far each foot reaches either side of where it rests, in body lengths: ambling, and at full tilt. */
const SHORT_REACH = 0.09;
const LONG_REACH = 0.19;
/** Body lengths a second at which the reach is full. Up to about here feet stay where they are put down. */
const FULL_REACH = 6.5;
const FOOT_LIFT = 0.06;
const FOOT_LIFT_FAST = 0.1;
const BOB = 0.012;
/** The wingbeat drawn. The real one, about 96 a second, turns into flicker at 60 pictures a second; the blur stands for it. */
const WINGBEAT = 13;
/** Time constants, s. */
const MOVING_EASE = 0.07;
const AIR_EASE = 0.12;
const TURN_EASE = 0.06;
const SPREAD_EASE = 0.07;
const READY_EASE = 0.035;
/** Held fast she pulls: how quickly her legs begin with it, s, strokes a second in the air, and on her feet body lengths a second that get her nowhere. */
const KICK_EASE = 0.04, STROKES = 5.5, SCRABBLES = 7;
/** Falling, she reaches for what she will hit in this many seconds, or is this near, body lengths. Nearer than the second her feet take hold. */
const SEEN_COMING = 0.14;
const REACHES = 0.3;
const TAKES_HOLD = 0.4;

/**
 * Lying down and asleep: how far she lets her body down, as a share of how high her hips are, how far her abdomen comes up
 * from hanging to lie flat behind her, rad (or it would go into the ground), how far her head sinks, rad, and how fast the
 * small movements of being alive go on. `ease`: how quickly she settles, s.
 */
const LIES = Object.freeze({
  up: { low: 0, level: 0, nod: 0, stirs: 1 },
  rest: { low: 0.52, level: 0.34, nod: 0.03, stirs: 0.6 },
  sleep: { low: 0.76, level: 0.6, nod: 0.12, stirs: 0.22 },
  ease: 0.22,
});

/** With the eye nearer than this to her, in her own lengths, a wing of hers may be right before it. */
const NEAR_BY = 2.4;

/** Her head reaching for something, or lifting it: how far it turns either way, up and down, rad (Thronemound's numbers), how far up it is held under a load, and how quickly, s. */
const NECK = Object.freeze({ aside: 0.78, up: 0.5, down: 0.6, held: -0.12, ease: 0.05 });

/** Her feelers down on the ground (`senses/`): how far they sweep to either side besides what they always do, rad, how often a second each of them, for no two go alike, and how quickly she puts them down, s. */
/** How far her abdomen goes down and forward under her for a sting, rad (up to v3.0.119 it went up). */
const STINGS = 1.15;
const SWEEPS = Object.freeze({ wide: 0.42, rates: [1.35, 1.05] as const, ease: 0.22 });

/** How she holds on to an animal that moves (`control/Clings.ts`). */
export interface OnAnimal {
  /** One for each of her legs, in the order of `stance`. */
  readonly feet: readonly Planted[];
  /** How far she has let her body down, in her own lengths. */
  readonly low: number;
  /** Where she looks, rad: to her left, and down. */
  readonly yaw: number;
  readonly nod: number;
  /** s of the world's clock: her breath and her feelers go by it. */
  readonly clock: number;
}
const stances = new WeakMap<AntModel, readonly Stance[]>();

/** What her jaws are busy with. */
export interface JawWork {
  /** What her head goes down to, where it is drawn (local, cm), or null: she has it. */
  readonly reach: THREE.Vector3 | null;
  /** How far apart the tips of her jaws are, cm. */
  readonly gape: number;
  /** How her head is turned to her left with it, and tilted left side up, rad: her jaws only close from side to side (`carry/hold.ts`). */
  readonly yaw: number;
  readonly roll: number;
}

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const basis = new THREE.Matrix4();
const spot = new THREE.Vector3();
const aim = new THREE.Vector3();
const rest = new THREE.Vector3();
const turned = new THREE.Vector3();
const turn = new THREE.Quaternion();

const ease = (from: number, to: number, time: number, dt: number): number => from + (to - from) * (1 - Math.exp(-dt / time));

const below = newHit();

/** In so many steps she darkens as she grows, too small to be seen each by itself: a skin is made for each, and whoever is as old wears the same. */
const SHADES = 24;
/** The skins that were dyed, for each colour and shade, so that two of the same share one. */
const dyes = new Map<string, WeakMap<THREE.Material, THREE.Material>>();

/** A skin in another colour, so many steps paler than it. A wing stays as clear as it is. */
function dyed(skin: THREE.Material, look: LookId, pale: number): THREE.Material {
  const { color } = skin as THREE.MeshStandardMaterial;
  if (color === undefined || skin.transparent || (look === 'natural' && pale === 0)) return skin;
  const key = `${look} ${pale}`;
  let made = dyes.get(key);
  if (made === undefined) dyes.set(key, (made = new WeakMap()));
  let own = made.get(skin);
  if (own === undefined) {
    own = skin.clone();
    const [r, g, b] = tintOf(look, pale / SHADES), c = (own as THREE.MeshStandardMaterial).color;
    c.setRGB(c.r * r, c.g * g, c.b * b);
    // A copy forgets how it is lit.
    shellLight(own);
    made.set(skin, own);
  }
  return own;
}

const farAnts = new Map<string, FarAnt>();
let born = 0;

/** The still shape of a kind, made the first time it is asked for. */
function farAnt(kind: AntLookId, model: AntModel, flying: boolean): FarAnt {
  const winged = flying && model.wings.length > 0;
  const key = `${kind}${winged ? ' flying' : ''}`;
  let far = farAnts.get(key);
  if (far === undefined) {
    const stand = copyAnt(model);
    stand.root.position.y = model.drop;
    const still = { ...newMotion(), air: winged ? 1 : 0 };
    // Mid-beat the wings are level.
    if (stand.wings.length > 0) poseWings(stand.wings, still, 0, 0);
    far = stillAnt(stand.root, STILL);
    // Lit as the whole one is, or she turns from red to black on the way.
    shellLight(far.material);
    freeBones(stand);
    farAnts.set(key, far);
  }
  return far;
}

/** Everything a kind of ant needs, fetched and made behind the loading screen rather than in the middle of a walk. */
export async function prepareAnt(kind: AntLookId): Promise<void> {
  const model = await antModel(kind);
  farAnt(kind, model, false);
  farAnt(kind, model, true);
}

/** The same for everybody else's: every kind. */
export async function prepareOthers(): Promise<void> {
  for (const kind of ANT_KIND_IDS) await prepareAnt(kind);
}

export class AntView implements Living<AntLookId> {
  readonly group = new THREE.Group();
  private model: AntModel | null = null;
  private rig: AntRig | null = null;
  private grip: Grip | null = null;
  private far: THREE.Mesh | null = null;
  private blur: WingBlur | null = null;
  private gone = false;
  private level = 0;
  private fades = false;
  private isClose = false;
  private clears = false;
  /** How many steps paler than a grown one she is just now (`SHADES`). */
  private pale = 0;
  /** The whole shape and skin of each of her meshes, the skin as it came: not in her colour yet. */
  private readonly whole: { mesh: THREE.Mesh; geometry: THREE.BufferGeometry; skin: THREE.Material | THREE.Material[] }[] = [];
  /** When last drawn: how tall she came out, dots, how far off she was, in her own lengths, and frames since. */
  private dots = Infinity;
  private away = 0;
  private unseen = 0;
  /** So a crowd doesn't march in step. Looks only: no two phones need to agree on it. */
  private readonly phase = (born++ * 0.618034) % 1;
  private readonly motion = newMotion();
  private readonly stride: Stride = { cycle: 0, ahead: 0, aside: 0, spin: 0, height: 0, moving: 0, air: 0, spread: 0, ready: 0, kick: 0, strokes: 0, risen: 0, most: 0 };
  private walked: number | null = null;
  /** The way she goes, in her own frame: straight ahead, but for when she is taken along. */
  private wayX = 0;
  private wayZ = 1;
  private readonly wasAhead = new THREE.Vector3();
  private turning = 0;
  /** 1 with feet on something .. 0 in the air or afloat. */
  private holding = 1;
  /** 0 on something .. 1 in the air, by whatever means. */
  private aloft = 0;
  /** How high her hips are, standing, and how far she has let herself down to lie, model units, and brought her abdomen up. */
  private hips = 0;
  private settled = 0;
  private levelled = 0;
  /** The finest she may be drawn, however near: 0 the whole model, and each more a lighter shape (`graphics.ts`). */
  finest = 0;
  /** Set before `update`: how grown she is. All of her is that much smaller, legs, wings and jaws alike, and paler. */
  growth = 1;
  /** Set before `update`: what she is taking hold of or carrying. */
  work: JawWork | null = null;
  /** Set before `update`: she has her feelers down on the ground, and her head so far down over it, rad. 0: she hasn't. */
  feels = 0;
  private feeling = 0;
  /** Set before `update`: she holds on to an animal, or null. */
  held: OnAnimal | null = null;
  /** Set before `update`: how far her abdomen is bent under her for a sting, 0..1. */
  stings = 0;
  /** Where she was last frame, true position, to know how fast the ground is coming. */
  private readonly was = { wx: 0, height: 0, wz: 0, known: false };

  /** `other`: somebody else's, one of a crowd. `look`: the colour she wears. */
  constructor(readonly kind: AntLookId, other = false, private readonly look: LookId = 'natural') {
    // Still until she has been seen, or a crowd arriving would all be drawn whole once.
    if (other) this.dots = 0;
    void antModel(kind).then((model) => this.dress(model));
  }

  private dress(model: AntModel): void {
    if (this.gone) return;
    this.model = model;
    this.rig = copyAnt(model);
    this.rig.root.position.y = model.drop;
    this.grip = new Grip(this.rig.legs, model.drop, model.length);
    this.hips = this.rig.legs.reduce((sum, leg) => sum + leg.plan.root.y + model.drop, 0) / Math.max(1, this.rig.legs.length);
    for (const mesh of this.rig.meshes) {
      castShade(mesh);
      mesh.onBeforeRender = this.notice;
      this.whole.push({ mesh, geometry: mesh.geometry, skin: mesh.material });
      mesh.material = this.inColour(mesh.material);
    }
    if (model.wings.length > 0) {
      this.blur = new WingBlur(model);
      this.rig.root.add(this.blur.group);
    }
    this.group.add(this.rig.root);
  }

  /** A skin of hers in the colour she wears, as pale as she is now. */
  private inColour(skin: THREE.Material | THREE.Material[]): THREE.Material | THREE.Material[] {
    return Array.isArray(skin) ? skin.map((m) => dyed(m, this.look, this.pale)) : dyed(skin, this.look, this.pale);
  }

  /** Called while she is being drawn: how tall is she in this picture? */
  private readonly notice = (gl: THREE.WebGLRenderer, _scene: THREE.Scene, camera: THREE.Camera): void => {
    if (this.model === null) return;
    spot.setFromMatrixPosition(this.group.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    this.away = Math.max(1e-3, spot.length()) / (this.model.length * this.group.scale.y);
    this.dots = (camera.projectionMatrix.elements[5] * gl.domElement.height) / (2 * this.away);
    this.unseen = 0;
  };

  /** Whether she is far enough from the player to be fading (`crowd.ts`). */
  set fading(on: boolean) {
    if (on === this.fades || this.model === null) return;
    this.fades = on;
    this.wear();
  }

  /** Whether she stands between the eye and the player, and is seen through (`antFade.ts`). Anybody else's alone. */
  get before(): boolean {
    return this.clears;
  }

  set before(on: boolean) {
    if (on === this.clears || this.model === null) return;
    this.clears = on;
    this.wear();
  }

  /** The eye is right behind her: what of her is nearest to it makes way (`antFade.ts`). My own ant's alone. `length`: how long she is, cm. */
  closeTo(eye: THREE.Vector3, length: number): void {
    if (this.model === null) return;
    const far = eye.distanceTo(this.group.position) / length, on = far < (this.isClose ? NEAR_BY * 1.1 : NEAR_BY);
    if (on) closeFrom(length);
    if (on === this.isClose) return;
    this.isClose = on;
    this.wear();
  }

  /**
   * Once a frame. `travelled` is how far she has walked in all, cm. `distance`
   * is how far she is from the eye, cm, for callers that know it. With `ground`
   * her feet take hold of what is really under them.
   */
  update(pose: AntPose, travelled: number, settings: WorldSettings, dt: number, distance?: number, ground: SurfaceWorld | null = null, detail = 1): void {
    const length = bodyLength(this, settings);
    const here = toLocal(pose.at);
    this.group.position.set(here.lx, pose.height, here.lz);
    Y.set(pose.up.x, pose.up.y, pose.up.z);
    Z.set(pose.forward.x, pose.forward.y, pose.forward.z);
    X.crossVectors(Y, Z);
    basis.makeBasis(X, Y, Z);
    this.group.quaternion.setFromRotationMatrix(basis);
    if (this.model === null || this.rig === null) return;
    this.group.scale.setScalar(length / this.model.length);

    let went = this.walked === null ? 0 : Math.min(Math.max(0, travelled - this.walked), 4 * length);
    if (pose.led === true && this.was.known && dt > 0) {
      const { was } = this;
      spot.set(pose.at.wx - was.wx, pose.height - was.height, pose.at.wz - was.wz);
      const x = spot.dot(X), z = spot.dot(Z);
      went = Math.min(Math.hypot(x, z), 4 * length);
      if (went > 0.02 * length * dt) {
        this.wayX = ease(this.wayX, x / went, MOVING_EASE, dt);
        this.wayZ = ease(this.wayZ, z / went, MOVING_EASE, dt);
      }
    } else {
      this.wayX = ease(this.wayX, 0, MOVING_EASE, dt);
      this.wayZ = ease(this.wayZ, 1, MOVING_EASE, dt);
    }
    this.walked = travelled;
    // Turning, about her own up: left is positive.
    const turned = this.wasAhead.lengthSq() === 0 ? 0 : Math.atan2(spot.crossVectors(this.wasAhead, Z).dot(Y), this.wasAhead.dot(Z));
    this.wasAhead.copy(Z);
    if (dt > 0) this.turning = ease(this.turning, turned / dt, TURN_EASE, dt);

    if (distance !== undefined) {
      // As a camera with a 60 degree view would see her.
      this.away = Math.max(1e-3, distance) / length;
      this.dots = (0.866 * TALL) / this.away;
      this.unseen = 0;
    }
    const level = detailLevel(this.level, this.dots, this.away, INSECT_DETAIL, detail, this.finest), pale = Math.round(shareAt(this.growth, 'pale') * SHADES);
    if (level !== this.level || pale !== this.pale) {
      this.level = level;
      this.pale = pale;
      this.wear();
    }
    if (this.isCheap) {
      this.far!.geometry = farAnt(this.kind, this.model, pose.mode === 'air').geometry;
      this.grip?.forget();
      return;
    }
    // Nobody has drawn her for a while: she is behind the camera, or hidden. Keep the clocks, skip the work.
    this.live(pose, length, went, dt, this.unseen++ < 3, ground);
  }

  /** Legs, feelers, abdomen, wings. */
  private live(pose: AntPose, length: number, went: number, dt: number, seen: boolean, ground: SurfaceWorld | null): void {
    const m = this.motion, model = this.model!, rig = this.rig!;
    const up = pose.mode === 'air', s = this.stride;
    // Pulling at what holds her she runs on the spot.
    s.kick = ease(s.kick, pose.kicks ?? 0, (pose.kicks ?? 0) > s.kick ? KICK_EASE : 2 * KICK_EASE, dt);
    s.strokes += STROKES * (0.35 + 0.65 * s.kick) * dt;
    const speed = (dt > 0 ? went / dt / length : 0) + (up ? 0 : s.kick * SCRABBLES);
    // Turning on the spot is stepping too: at arm's length, a radian is about 0.4 L of ground.
    const pace = Math.max(speed, Math.abs(this.turning) * 0.4);
    const lies = LIES[pose.repose ?? 'up'];
    m.alive += dt * lies.stirs;
    const { held } = this;
    if (held !== null) m.alive = held.clock * LIES.rest.stirs;
    // How low she is on an animal is worked out with where her feet are.
    this.settled = held !== null ? held.low * model.length : ease(this.settled, lies.low * this.hips, LIES.ease, dt);
    this.levelled = ease(this.levelled, lies.level, LIES.ease, dt);
    m.turnRate = this.turning;
    const winged = model.wings.length > 0;
    const falling = up && (pose.falling ?? !winged);
    this.aloft = ease(this.aloft, up ? 1 : 0, AIR_EASE, dt);
    // Wings that aren't beating fold.
    m.air = ease(m.air, up && !(falling && winged) ? 1 : 0, AIR_EASE, dt);
    const near = falling && ground !== null ? this.comingAt(pose, ground, length, dt) : 0;
    s.spread = ease(s.spread, falling ? 1 : up ? 0 : s.spread, SPREAD_EASE, dt);
    s.ready = ease(s.ready, near > 0 || !up ? 1 : 0, READY_EASE, dt);
    this.was.wx = pose.at.wx;
    this.was.height = pose.height;
    this.was.wz = pose.at.wz;
    this.was.known = true;
    m.moving = ease(m.moving, pace > 0.15 ? 1 : 0, MOVING_EASE, dt);

    // Distance drives the feet: a foot on the ground goes back exactly as fast as she goes
    // forward, until the legs would be a blur. Past that they keep to a rate the eye can follow.
    const reach = SHORT_REACH + (LONG_REACH - SHORT_REACH) * Math.min(1, pace / FULL_REACH);
    const rate = Math.min(FASTEST_STRIDE, pace / (4 * reach));
    m.strides += rate * dt;
    if (!seen) {
      this.grip?.forget();
      return;
    }
    const unit = model.length;
    const share = pace > 1e-6 ? reach / pace : 0;
    s.cycle = m.strides + this.phase;
    s.ahead = speed * share * unit * this.wayZ;
    s.aside = speed * share * unit * this.wayX;
    s.spin = this.turning * share;
    s.most = LONG_REACH * unit;
    s.height = (FOOT_LIFT + (FOOT_LIFT_FAST - FOOT_LIFT) * Math.min(1, pace / 20)) * unit;
    s.moving = m.moving;
    s.air = this.aloft;
    const grip = ground === null && held === null ? null : this.grip;
    s.risen = Math.abs(Math.sin(s.cycle * Math.PI * 2)) * BOB * unit * m.moving * (1 - this.aloft) - Math.max(grip?.lowered ?? 0, this.settled);
    const rise = model.drop + s.risen;
    rig.root.position.y = rise;
    this.holding = ease(this.holding, pose.mode === 'surface' || near > 1 ? 1 : 0, 0.05, dt);
    grip?.begin(ground, pose.at, pose.height, this.group.quaternion, this.group.scale.y, this.holding, dt, held?.feet ?? null);
    stepLegs(rig.legs, s, grip, rise);
    grip?.end(dt);
    this.feeling = ease(this.feeling, this.feels > 0 ? 1 : 0, SWEEPS.ease, dt);
    this.useJaws(rise, lies.nod + this.feels, dt);
    poseAntennae(rig.antennae, m, this.phase);
    if (this.feeling > 0.01) for (const { bone, spec: { side, up: axis } } of rig.antennae) bone.quaternion.premultiply(turn.setFromAxisAngle(axis, side * SWEEPS.wide * this.feeling * Math.sin((m.alive * SWEEPS.rates[side > 0 ? 0 : 1] + this.phase) * Math.PI * 2)));
    poseJaws(rig.jaws, m, this.phase, dt);
    poseHead(rig.head, m, this.phase);
    poseGaster(rig.gaster, m, unit, this.phase);
    if (rig.gaster !== null && this.levelled > 1e-3) rig.gaster.bone.quaternion.premultiply(turn.setFromAxisAngle(spot.copy(rig.gaster.spec.x), this.levelled));
    if (rig.gaster !== null && this.stings > 1e-3) rig.gaster.bone.quaternion.premultiply(turn.setFromAxisAngle(spot.copy(rig.gaster.spec.x), -STINGS * this.stings));
    if (rig.wings.length > 0) {
      poseWings(rig.wings, m, this.phase, WINGBEAT);
      this.blur?.set(this.fades ? 0 : m.air);
    }
  }

  /** Her head toward what she reaches for, and her jaws as wide as it is. */
  private useJaws(rise: number, sinks: number, dt: number): void {
    const { work, motion: m } = this, { mouth } = this.model!, scale = this.group.scale.y;
    let yaw = this.held?.yaw ?? 0, nod = sinks + (this.held?.nod ?? 0);
    const roll = work?.roll ?? 0;
    if (work !== null) {
      if (work.reach === null) {
        nod = NECK.held;
        yaw = work.yaw;
      } else {
        aim.copy(work.reach).sub(this.group.position).applyQuaternion(turn.copy(this.group.quaternion).invert()).divideScalar(scale);
        aim.y -= rise;
        aim.sub(mouth.neck);
        rest.subVectors(mouth.at, mouth.neck);
        const tilt = (v: THREE.Vector3): number => Math.atan2(v.y, Math.hypot(v.x, v.z));
        yaw = Math.min(NECK.aside, Math.max(-NECK.aside, Math.atan2(aim.x, aim.z) - Math.atan2(rest.x, rest.z)));
        nod = Math.min(NECK.down, Math.max(-NECK.up, tilt(rest) - tilt(aim)));
      }
    }
    m.aimYaw = ease(m.aimYaw, yaw, NECK.ease, dt);
    m.aimNod = ease(m.aimNod, nod, NECK.ease, dt);
    m.aimRoll = ease(m.aimRoll, roll, NECK.ease, dt);
    m.gape = work === null ? null : mouth.jaws.map((jaw) => {
      const want = work.gape / 2 / scale;
      // The angle at which this tip is that far out. The farther it opens, the farther out it is.
      let low = -JAW_SHUT, high: number = JAW_OPEN;
      for (let i = 0; i < 10; i += 1) {
        const middle = (low + high) / 2, out = jaw.off + (turned.copy(jaw.arm).applyAxisAngle(jaw.hinge, jaw.side * middle).x - jaw.arm.x) * jaw.side;
        if (out < want) low = middle;
        else high = middle;
      }
      return (low + high) / 2;
    });
  }

  /** Her own measures, for standing at a thing with others, or null while there is nothing of her yet. */
  gauge(settings: WorldSettings): Gauge | null {
    if (this.model === null) return null;
    const { mouth, length } = this.model, own = bodyLength(this, settings), scale = own / length;
    return { length: own, height: this.mouthHeight(settings), neck: mouth.neck.z * scale, jaw: (mouth.at.z - mouth.neck.z) * scale };
  }

  /** How she stands on her six legs, or null while there is nothing of her yet. */
  get stance(): readonly Stance[] | null {
    const { model } = this;
    if (model === null) return null;
    let own = stances.get(model);
    if (own === undefined) stances.set(model, own = model.legs.map(({ foot, root, upper, lower, spec }) => ({
      x: foot.x / model.length, z: foot.z / model.length, ankle: (foot.y + model.drop) / model.length, root: [root.x / model.length, (root.y + model.drop) / model.length, root.z / model.length] as const,
      reach: (upper.length() + lower.length()) / model.length, set: (Math.round(spec.phase) % 2) as 0 | 1,
    })));
    return own;
  }

  /** Is any work done on her legs just now? Not when she is far off, nor while nobody looks. */
  get hasLegs(): boolean {
    return this.model !== null && !this.isCheap && this.unseen < 3;
  }

  /** How high her mouth is over what she stands on, cm. */
  mouthHeight(settings: WorldSettings): number {
    return this.model === null ? 0 : ((this.model.mouth.at.y + this.model.drop) * bodyLength(this, settings)) / this.model.length;
  }

  /** Where her mouth is and which way it points, where it is drawn (local), a centimetre to a centimetre. False while there is nothing of her yet. After `update`. */
  mouth(out: THREE.Matrix4): boolean {
    const { rig, model, group } = this;
    if (rig === null || model === null) return false;
    group.updateMatrix();
    const head = this.isCheap ? undefined : rig.head?.bone;
    if (head === undefined) out.copy(group.matrix).multiply(basis.makeTranslation(model.mouth.at.x, model.mouth.at.y + model.drop, model.mouth.at.z));
    else {
      head.updateWorldMatrix(true, false);
      out.multiplyMatrices(head.matrixWorld, model.mouth.inHead);
    }
    const s = 1 / group.scale.y;
    out.scale(turned.set(s, s, s));
    return true;
  }

  /** Falling: 0 nothing near, 1 something is about to arrive, 2 it is within reach of her feet. */
  private comingAt(pose: AntPose, ground: SurfaceWorld, length: number, dt: number): 0 | 1 | 2 {
    if (!this.was.known || dt <= 0) return 0;
    ground.nearest(pose.at, pose.height, below);
    const { distance, normal } = below;
    const closing = -((pose.at.wx - this.was.wx) * normal.x + (pose.height - this.was.height) * normal.y + (pose.at.wz - this.was.wz) * normal.z) / dt;
    if (closing <= 0) return 0;
    if (distance < TAKES_HOLD * length) return 2;
    return distance < REACHES * length || distance < closing * SEEN_COMING ? 1 : 0;
  }

  /** Everything she may ever wear, at once: for having the chip build it before it is needed. She is no use afterwards. */
  tryOn(): void {
    if (this.rig === null) return;
    this.level = STILL;
    this.fades = false;
    this.wear();
    const both = (skin: THREE.Material, long: number): THREE.Material[] => [skin, fadingSkin(skin, long, shellLight)];
    this.far!.material = both(this.far!.material as THREE.Material, this.longIn(this.far!));
    for (const { mesh, skin } of this.whole) mesh.material = (Array.isArray(skin) ? skin : [skin]).flatMap((s) => [...both(s, this.longIn(mesh)), ...both(plainSkin(s, shellLight), this.longIn(mesh)), closeSkin(s, shellLight), clearSkin(s, this.longIn(mesh), shellLight), clearSkin(plainSkin(s, shellLight), this.longIn(mesh), shellLight)]);
    this.rig.root.visible = true;
  }

  /** How long she is in one of her meshes' own units: with how big it is drawn, the chip knows from that how long she is now (`antFade.ts`). */
  private longIn(mesh: THREE.Object3D): number {
    let scale = 1;
    for (let o: THREE.Object3D | null = mesh; o !== null && o !== this.group; o = o.parent) scale *= o.scale.y;
    return this.model!.length / scale;
  }

  /** Put on the shape and the skin she should have now. */
  private wear(): void {
    const cheap = this.isCheap, { kind, fades } = this;
    if (cheap && this.far === null) {
      const { geometry, material } = farAnt(kind, this.model!, false);
      this.far = new THREE.Mesh(geometry, material);
      this.far.onBeforeRender = this.notice;
      this.group.add(this.far);
    }
    if (this.far !== null) {
      this.far.visible = cheap;
      const material = dyed(farAnt(kind, this.model!, false).material, this.look, this.pale);
      this.far.material = fades ? fadingSkin(material, this.longIn(this.far), shellLight) : material;
    }
    this.rig!.root.visible = !cheap;
    for (const { mesh, geometry, skin } of this.whole) {
      mesh.geometry = shapeAt(geometry, this.level);
      const plain = isPlain(geometry, this.level);
      const skinned = (own: THREE.Material): THREE.Material => {
        const worn = plain ? plainSkin(own, shellLight) : own;
        return fades ? fadingSkin(worn, this.longIn(mesh), shellLight) : this.isClose ? closeSkin(worn, shellLight) : this.clears ? clearSkin(worn, this.longIn(mesh), shellLight) : worn;
      };
      const own = this.inColour(skin);
      mesh.material = Array.isArray(own) ? own.map(skinned) : skinned(own);
      mesh.castShadow = !fades;
    }
    if (fades) this.blur?.set(0);
  }

  /** How many triangles a shape of her has, or null while there is nothing of her yet. */
  trianglesAt(level: number): number | null {
    return this.whole.length === 0 ? null : this.whole.reduce((sum, { geometry }) => sum + trianglesIn(shapeAt(geometry, level)).seen, 0);
  }

  get ready(): boolean {
    return this.model !== null;
  }

  /** Her model couldn't be had, and something plain is shown in its place. */
  get standIn(): boolean {
    return this.model?.root.userData.isPlaceholder === true;
  }

  /** What she is drawn as just now: 0 the whole model. */
  get detail(): number {
    return this.level;
  }

  /** Whether she is the still shape just now. */
  get isCheap(): boolean {
    return this.level >= STILL;
  }

  /** Her own bones go; the shape, the skin and the pictures belong to every ant of her kind. */
  dispose(): void {
    this.gone = true;
    this.group.removeFromParent();
    if (this.rig !== null) freeBones(this.rig);
    this.rig = null;
    this.model = null;
  }
}

function freeBones(rig: AntRig): void {
  for (const mesh of rig.meshes) if (isSkinned(mesh)) mesh.skeleton.dispose();
}
