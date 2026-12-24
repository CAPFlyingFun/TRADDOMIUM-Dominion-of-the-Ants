/**
 * WHO CARRIES WHAT, from the tap on Grab to the pebble lying on the ground again.
 *
 * The host says who has a thing and where it was let go of (`net/things.ts`).
 * This makes that visible, the same way for her and for everybody else:
 *
 *   GRAB   her head goes down to it with open jaws, they close, and it comes up
 *          into the way she holds it (`hold.ts`), which takes `CARRY.aim` and `lift`
 *   CARRY  it moves with her mouth, whatever she does and wherever she climbs
 *   DROP   it goes down to where it comes to rest (`ground/settle.ts`): put down
 *          gently when that is near, and falling as fast as it is heavy when not
 *
 * For her own ant it also looks for the thing she could take now, and asks the
 * host for it when she taps. Her head sets off at once; if the answer is no, she
 * lifts it again.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import type { AntView, JawWork } from '../ants/AntView';
import type { AntBody } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import type { GroundDetail } from '../ground/GroundDetail';
import { inward, nearestOn, newPlace, outward, wordOf, type Load, type Place } from '../ground/load';
import { quaternionOf, type Mover } from '../ground/MovedView';
import { fallen, fallSpeed, fallTime, turnOnto } from '../ground/settle';
import type { WorldLink } from '../net/link';
import { readSpotOut, spotOf, type ThingState } from '../net/things';
import { CARRY, type WorldSettings } from '../settings';
import { copy, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { holdOf, type Hold } from './hold';
import { findReach, type Found } from './reach';
import { mostFor, speedWith } from './weight';

/** What the button can do. */
export type GrabState = 'none' | 'ready' | 'heavy' | 'full';

interface Held {
  readonly load: Load;
  readonly hold: Hold;
  /** Where she has it, in its own frame, and how thick it is there, cm. */
  readonly grip: Vec3;
  readonly thick: number;
  /** Where it was before, and seconds since she went for it. */
  readonly from: Place;
  t: number;
  /** Where it is drawn. */
  readonly place: Place;
  /** Whether it was drawn there in the last frame. */
  drawn: boolean;
}

interface Falling {
  readonly load: Load;
  readonly from: Place;
  readonly rest: Place;
  readonly place: Place;
  readonly lasts: number;
  readonly fastest: number;
  t: number;
}

/** What she has just asked the host for. */
interface Asked {
  readonly found: Found;
  readonly hold: Hold;
  t: number;
}

/** Seconds between two looks round for something to take, and how long the host has to answer. */
const LOOK_EVERY = 0.1, ANSWER_WITHIN = 3;
/** cm. Let go of from no higher than this, it is put down, not dropped. */
const PUT_DOWN = 1;
/** Seconds something has to be the likeliest before it gets its gold rim, and seconds the button stays lit after the last of them: running over gravel, both would flicker. */
const STEADY = 0.18, LINGER = 0.4;
/** How wide her jaws stand open on the way down to a thing, body lengths, and for how long after she has let go, s. */
const AGAPE = 0.2, RELEASED = 0.18;
/** cm/s. Faster than this nobody picks anything up. */
const TOO_FAST = 45;

const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

const matrix = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), at3 = new THREE.Vector3();
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
const a = v3(), b = v3();

export class Loads {
  private readonly held = new Map<string, Held>();
  private readonly falling = new Map<string, Falling>();
  /** Whose jaws have just let go, and how long ago. */
  private readonly released = new Map<string, number>();
  private readonly movers: Mover[] = [];
  private readonly off: () => void;
  private asked: Asked | null = null;
  private found: Found | null = null;
  private looked = LOOK_EVERY;
  /** Seconds the same thing has been the likeliest, and since there was anything she could lift. */
  private steady = 0;
  private since = Infinity;
  /** Not looking for anything: the stress test is on. */
  resting = false;
  private here: WorldPoint;
  /** Where each ant's jaws reach to, drawn. Kept, so as not to make one every frame. */
  private readonly aims = new Map<string, THREE.Vector3>();

  constructor(private readonly detail: GroundDetail, private readonly link: WorldLink, private readonly me: { readonly body: AntBody; readonly view: AntView }) {
    this.here = me.body.at;
    for (const thing of link.things.values()) this.hear(thing, false);
    this.off = link.onThing((thing, fresh) => this.hear(thing, fresh));
  }

  private get mine(): Held | undefined {
    return this.held.get(this.link.me);
  }

  /** What a tap on the button would do now. */
  get state(): GrabState {
    if (this.mine !== undefined) return 'full';
    if (this.asked !== null) return 'none';
    return this.since < LINGER ? 'ready' : this.found?.heavy === true ? 'heavy' : 'none';
  }

  /** What she carries, in a word, or ''. */
  get carrying(): string {
    return this.mine === undefined ? '' : wordOf(this.mine.load);
  }

  /** The share of her speed she has left with what she carries. */
  speed(settings: WorldSettings): number {
    return this.mine === undefined ? 1 : speedWith(this.mine.load.mg, this.me.body.kind, settings);
  }

  /** The button. Returns what there is to say about it, or ''. */
  press(settings: WorldSettings): string {
    if (this.mine !== undefined) {
      this.release(this.mine);
      return '';
    }
    if (this.asked !== null) return '';
    this.search(settings);
    const { found } = this, { body, view } = this.me;
    if (found === null) return 'Nothing to grab here';
    if (found.heavy) return `Too heavy for her: ${wordOf(found.load)}`;
    const hold = holdOf(found.load, found.grip, found.place, body, view.mouthHeight(settings), bodyLength(body.kind, settings));
    this.asked = { found, hold, t: 0 };
    this.link.grab(found.load.name, spotOf(hold.at.x, hold.at.y, hold.at.z, hold.up, hold.forward));
    return '';
  }

  /** Down it goes, from where it is in her jaws; on the ground just far enough ahead of them that it doesn't land on her. */
  private release({ load, place }: Held): void {
    const { body } = this.me, ahead = v3();
    let shift = 0;
    if (body.mode === 'surface' && body.up.y > 0.7) {
      normalize(tangent(ahead, body.forward, { x: 0, y: 1, z: 0 }), body.forward);
      const mouth = this.mouthOf(this.me.view, b) ? dot(set(b, b.x - place.wx, b.y - place.height, b.z - place.wz), ahead) : 0;
      // As it will lie: laid flat, a stone she held upright comes nearer to her.
      const flat = copyPlace(place);
      turnOnto(flat, { x: 0, y: 1, z: 0 });
      let nearest = Infinity;
      for (let i = 0; i < load.points.length; i += 3) nearest = Math.min(nearest, dot(outward(flat, set(a, load.points[i], load.points[i + 1], load.points[i + 2]), a), ahead));
      shift = Math.max(0, mouth - nearest);
    }
    this.link.drop(spotOf(place.wx + ahead.x * shift, place.height, place.wz + ahead.z * shift, place.up, place.forward));
  }

  /** The host has spoken. */
  private hear({ name, n, by, hold, at }: ThingState, fresh: boolean): void {
    const { detail } = this;
    const load = detail.lying.load(name);
    if (this.asked?.found.load.name === name && by !== this.link.me) this.asked = null;
    if (load === null) return;
    const was = this.whereIs(name), owner = [...this.held].find(([, h]) => h.load.name === name)?.[0];
    if (owner !== undefined && owner === by) return;
    const seen = owner !== undefined && this.held.get(owner)?.drawn === true;
    if (owner !== undefined) {
      this.held.delete(owner);
      this.released.set(owner, 0);
    }
    this.falling.delete(name);
    this.found = null;
    if (by !== undefined && hold !== undefined) {
      const h = readSpotOut(hold), from = was ?? load.home, asked = this.asked;
      const grip = v3();
      // Her mouth is where the hold is measured from: the nearest of the thing to there is what she has.
      const thick = nearestOn(load, inward(h, set(a, -h.at.x, -h.at.y, -h.at.z), a), grip);
      const t = by === this.link.me && asked !== null ? Math.min(asked.t, CARRY.aim) : fresh ? 0 : Infinity;
      this.held.set(by, { load, hold: h, grip, thick, from: copyPlace(from), t, place: copyPlace(from), drawn: false });
      if (by === this.link.me) this.asked = null;
      detail.pickUp(name);
    } else if (at !== undefined) {
      const spot = readSpotOut(at), start = newPlace();
      start.wx = spot.at.x;
      start.height = spot.at.y;
      start.wz = spot.at.z;
      copy(start.up, spot.up);
      copy(start.forward, spot.forward);
      const rest = detail.letGo(load, n, start, this.here);
      if (rest !== null && seen && was !== null && fresh) {
        const drop = was.height - rest.height, fastest = fallSpeed(load, this.link.settings.now.airDensity);
        this.falling.set(name, { load, from: copyPlace(was), rest, place: copyPlace(was), fastest, lasts: drop < PUT_DOWN ? CARRY.lay : Math.max(CARRY.lay, fallTime(drop, fastest)), t: 0 });
      }
    } else detail.goHome(name);
  }

  /** Where a thing is drawn just now. */
  private whereIs(name: string): Place | null {
    for (const h of this.held.values()) if (h.load.name === name) return h.place;
    return this.falling.get(name)?.place ?? this.detail.lying.lying.get(name)?.at ?? null;
  }

  /** Before anyone is posed: what her jaws, or somebody else's, are busy with. */
  workOf(id: string, settings: WorldSettings, view: AntView): JawWork | null {
    const h = this.held.get(id), open = AGAPE * bodyLength(view.kind, settings);
    if (h !== undefined) return h.t < CARRY.aim ? { reach: this.aimAt(id, h.from, h.grip), gape: Math.max(open, h.thick) } : { reach: null, gape: h.thick };
    if (id === this.link.me && this.asked !== null) {
      const { place, grip, thick } = this.asked.found;
      return { reach: this.aimAt(id, place, grip), gape: Math.max(open, thick) };
    }
    const since = this.released.get(id);
    return since === undefined ? null : { reach: null, gape: open };
  }

  /** The spot she takes a thing at, where it is drawn. */
  private aimAt(id: string, place: Place, grip: Vec3): THREE.Vector3 {
    let to = this.aims.get(id);
    if (to === undefined) this.aims.set(id, (to = new THREE.Vector3()));
    outward(place, grip, a);
    const l = toLocal(world(place.wx + a.x, place.wz + a.z));
    return to.set(l.lx, place.height + a.y, l.lz);
  }

  /** Where an ant's mouth is, on the island. Leaves which way it points in X, Y, Z. */
  private mouthOf(view: AntView, out: Vec3): boolean {
    if (!view.mouth(matrix)) return false;
    matrix.extractBasis(X, Y, Z);
    at3.setFromMatrixPosition(matrix);
    const w = toWorld(local(at3.x, at3.z));
    set(out, w.wx, at3.y, w.wz);
    return true;
  }

  /** After everybody is posed. `viewOf`: the ant of that id as she is drawn, or null when she isn't. */
  update(dt: number, settings: WorldSettings, viewOf: (id: string) => AntView | null, seesOwn: boolean): void {
    const { body } = this.me, { movers, link } = this;
    this.here = body.at;
    movers.length = 0;
    for (const [id, t] of this.released) {
      if (t + dt > RELEASED) this.released.delete(id);
      else this.released.set(id, t + dt);
    }
    if (this.asked !== null && (this.asked.t += dt) > ANSWER_WITHIN) this.asked = null;
    for (const [id, h] of this.held) {
      h.t += dt;
      const view = viewOf(id);
      h.drawn = view !== null && this.carryAlong(h, view);
      if (h.drawn && (id !== link.me || seesOwn)) movers.push(h);
    }
    for (const [name, f] of this.falling) {
      f.t += dt;
      if (f.t >= f.lasts) {
        this.falling.delete(name);
        continue;
      }
      const k = smooth(f.t / Math.min(f.lasts, CARRY.lay)), drop = f.from.height - f.rest.height;
      mix(f.from, f.rest, k, f.place);
      if (drop >= PUT_DOWN) f.place.height = Math.max(f.rest.height, f.from.height - fallen(f.t, f.fastest));
      movers.push(f);
    }
    this.looked += dt;
    if (this.mine !== undefined || this.asked !== null || this.resting) this.found = null;
    else if (this.looked >= LOOK_EVERY) this.search(settings);
    const { found } = this;
    this.since = found !== null && !found.heavy ? 0 : this.mine !== undefined ? Infinity : this.since + dt;
    this.steady += dt;
    this.detail.showMoved(body.at, body.height, movers, found === null || found.heavy || this.steady < STEADY ? null : found);
  }

  /** Where a held thing is now: on its way up, or in her jaws. */
  private carryAlong(h: Held, view: AntView): boolean {
    if (!this.mouthOf(view, b)) return false;
    const { at, up, forward } = h.hold, held = kept, k = smooth((h.t - CARRY.aim) / CARRY.lift);
    held.wx = b.x + X.x * at.x + Y.x * at.y + Z.x * at.z;
    held.height = b.y + X.y * at.x + Y.y * at.y + Z.y * at.z;
    held.wz = b.z + X.z * at.x + Y.z * at.y + Z.z * at.z;
    set(held.up, X.x * up.x + Y.x * up.y + Z.x * up.z, X.y * up.x + Y.y * up.y + Z.y * up.z, X.z * up.x + Y.z * up.y + Z.z * up.z);
    set(held.forward, X.x * forward.x + Y.x * forward.y + Z.x * forward.z, X.y * forward.x + Y.y * forward.y + Z.y * forward.z, X.z * forward.x + Y.z * forward.y + Z.z * forward.z);
    mix(h.from, held, k, h.place);
    return true;
  }

  private search(settings: WorldSettings): void {
    const { body, view } = this.me;
    const was = this.found?.load.name;
    this.looked = 0;
    this.found = body.mode !== 'water' && body.speed < TOO_FAST && this.mouthOf(view, b) ? findReach(this.detail.lying, body, b, bodyLength(body.kind, settings), mostFor(body.kind, settings)) : null;
    if (this.found?.load.name !== was) this.steady = 0;
  }

  dispose(): void {
    this.off();
  }
}

const kept = newPlace();

const copyPlace = (p: Place): Place => ({ wx: p.wx, height: p.height, wz: p.wz, up: { ...p.up }, forward: { ...p.forward } });

/** Part of the way from one place to another. `out` may be neither. */
function mix(from: Place, to: Place, k: number, out: Place): void {
  out.wx = from.wx + (to.wx - from.wx) * k;
  out.height = from.height + (to.height - from.height) * k;
  out.wz = from.wz + (to.wz - from.wz) * k;
  if (k <= 0 || k >= 1) {
    copy(out.up, k <= 0 ? from.up : to.up);
    copy(out.forward, k <= 0 ? from.forward : to.forward);
    return;
  }
  quaternionOf(from, q0).slerp(quaternionOf(to, q1), k);
  at3.set(0, 1, 0).applyQuaternion(q0);
  set(out.up, at3.x, at3.y, at3.z);
  at3.set(0, 0, 1).applyQuaternion(q0);
  set(out.forward, at3.x, at3.y, at3.z);
}
