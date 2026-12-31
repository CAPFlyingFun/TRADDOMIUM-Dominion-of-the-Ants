/**
 * THE EARTHWORMS AS THEY ARE SEEN, and as what she climbs. Its body is worked out (`body.ts`), its skin drawn (`skin.ts`) and
 * its joints laid along its way (`crawl.ts`); here they are put together. A joint is a place, a way it points, and how thick
 * the worm is there just now, so the thick and thin of its crawl is in the joints and is the same in the picture, in its
 * shadow and underfoot.
 *
 * ONE THAT IS IN A FIGHT is led by that (`fight/Fight.ts`): it says where its head goes and how wildly it throws itself about
 * (`lead`), and the engine's worm is only a name meanwhile.
 *
 * ONE THAT LIES DEAD (`remnant.ts`) is told from outside how it lies and how much is left of it (`harvest/`). It wears the same
 * skin on the same joints, thinner where something is missing, and each cut end has a cap.
 *
 * One that comes into being or is forgotten rises out of the ground and sinks into it. It is never there or gone at once.
 */
import * as THREE from 'three';
import { castShade } from '../../../engine/fauna/detail';
import { hash01 } from '../../../engine/fauna/motion';
import { sizeRatio } from '../../../engine/creatures/species';
import type { CreatureState } from '../../../engine/creatures/state';
import type { WorldPoint } from '../../../engine/world/coords';
import { originAt, toLocal } from '../../../engine/world/origin';
import type { SolidList } from '../../ground/solidBox';
import { softly, unpackLine, type CarcassState } from '../../harvest/carcass';
import type { BodyView } from '../../harvest/contract';
import type { Quarry, Seat, Touch } from '../../fight/quarry';
import { rotateAbout } from '../../ants/turn';
import { isOwnName } from '../../tame/contract';
import { cross, normalize, set, type Vec3 } from '../../vec';
import { HARVEST, WORM } from '../../settings';
import { WILD } from '../wild';
import { MOST_ENDS, wormEnds, wormShapes, type WormShapes } from './body';
import { Crawl } from './crawl';
import { Remnant, type Spot } from './remnant';
import { wormSkin } from './skin';

interface Drawn {
  readonly mesh: THREE.SkinnedMesh;
  readonly bones: readonly THREE.Bone[];
  level: number;
}

/** What a fight has one of them do. */
export interface Led {
  /** Where its head is to be, and which way it goes there. On the ground its height is the ground's. */
  readonly at: WorldPoint;
  readonly height: number;
  readonly heading: number;
  readonly wild: number;
  /** How fast that goes, 1 being as it was made. */
  readonly tempo?: number;
  readonly limp: boolean;
  /** Its head is in its tunnel, and half as wide as that is, cm. */
  readonly tunnel: boolean;
  readonly wide?: number;
  /** False: it is gone, or there is nothing left of it. */
  readonly here: boolean;
}

/** How a worm lies, joint by joint. */
type Lain = Pick<Crawl, 'x' | 'y' | 'z' | 'r' | 'swell' | 'roll' | 'size' | 'length'>;

/** One that is dead. `leaves`: it is sinking into the ground. */
interface Dead {
  readonly lies: Remnant;
  readonly drawn: Drawn;
  ends: THREE.SkinnedMesh | null;
  leaves: boolean;
  /** So far it has sunk, cm. */
  sunk: number;
}

interface Worm {
  readonly crawl: Crawl;
  readonly drawn: Drawn;
  at: WorldPoint;
  height: number;
  heading: number;
  alarmed: boolean;
  here: boolean;
  wild: number;
  tempo?: number;
  limp: boolean;
  tunnel: boolean;
  wide?: number;
  blind: boolean;
  /** It has never been moved. Then: seconds it hasn't been moved for yet, and which frame is its turn. */
  isNew: boolean;
  waits: number;
  readonly turn: number;
}

/**
 * How often one is moved. As near as `close` to the eye, cm, and in a fight, in every frame. In the picture in every one, second or fourth, by how many dots a centimetre is there, for it crawls half a centimetre a second and nobody sees a
 * step of less than a dot. Out of the picture in every eighth. And whether it lies on a leaf or runs through it can be seen when it is so many dots thick.
 */
const PACE = Object.freeze({ close: 40, dots: [18, 7], turns: [1, 2, 4], unseen: 8, thick: 3 });

/** A step to a finer shape only when it is so much nearer than it must be. */
const BACK = 1.15;
/** Every other joint is enough to stand on, but for this many at both ends, where it is rounded. */
const STRIDE = 2, ROUNDED = 4;
/** How one that has died lies is told in so many points. */
const LINE = 17;
const NONE: readonly Spot[] = [];

const along = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), last = new THREE.Vector3(), across = new THREE.Vector3();
/** What lies farther from the eye than this isn't drawn, cm: under a dot thick. */
const UNSEEN = 700;

export class WormView implements Quarry, BodyView {
  readonly group = new THREE.Group();
  private readonly shapes: WormShapes = wormShapes();
  private readonly skin = wormSkin();
  private readonly worms = new Map<string, Worm>();
  private readonly spare: Drawn[] = [];
  /** Those that lie dead, by name. */
  private readonly dead = new Map<string, Dead>();
  private readonly caps = wormEnds();
  /** Those that a fight leads, by id. */
  readonly led = new Map<string, Led>();
  private frame = 0;
  /** So many there have been. */
  private made = 0;
  /** Where everything was drawn from in the last frame. */
  private origin: WorldPoint | null = null;

  constructor(
    private readonly groundAt: (at: WorldPoint) => number,
    /** How many dots tall one so long comes out so far from the eye, cm. */
    private readonly dotsAt: (length: number, distance: number) => number,
    /** How far one so thick has to lift itself to lie on what is on the ground there, cm. */
    private readonly liftAt?: (at: WorldPoint, thick: number) => number,
    /** May anything of a ball there, its radius in cm, be in the picture? */
    private readonly sees: (at: WorldPoint, height: number, radius: number) => boolean = () => true,
  ) {
    this.group.name = 'earthworms';
  }

  /** Once a frame: every worm there is, near enough to be drawn. */
  update(all: readonly CreatureState[], eye: WorldPoint, eyeHeight: number, dt: number): void {
    const { worms, spare } = this, origin = originAt(), isElsewhere = origin.wx !== this.origin?.wx || origin.wz !== this.origin?.wz;
    this.origin = origin;
    this.frame += 1;
    // Nobody wears these. One of them was only shown to the chip (`tryOn`), and lay in the air for good (Joshua, 2026-12-25).
    for (const { mesh } of spare) mesh.visible = false;
    for (const w of worms.values()) w.here = false;
    for (const c of all) {
      if (c.species !== 'earthworm' || (c.tier === 'far' && !this.led.has(c.id))) continue;
      let w = worms.get(c.id);
      if (w === undefined) {
        w = { crawl: new Crawl(sizeRatio(c, WILD.earthworm), hash01(c.phase * 1e6, 5), this.groundAt, this.liftAt), drawn: spare.pop() ?? this.make(), at: c.at, height: c.height, heading: c.heading, alarmed: false, here: true, wild: 0, limp: false, tunnel: false, blind: true, isNew: true, waits: 0, turn: (this.made += 1) };
        worms.set(c.id, w);
      }
      const led = this.led.get(c.id);
      Object.assign(w, led ?? { at: c.at, height: c.height, heading: c.heading, here: true, wild: 0, tempo: 1, limp: false, tunnel: false });
      w.alarmed = led === undefined && c.behaviour === 'flee';
    }
    for (const [id, w] of worms) {
      w.waits += dt;
      const turns = this.turnsOf(w, this.led.has(id), eye, eyeHeight);
      // Its joints are told from where everything is drawn from: when that moves, so do they.
      if ((this.frame + w.turn) % turns !== 0 && !w.isNew && !(isElsewhere && w.drawn.mesh.visible)) continue;
      w.crawl.step(w, w.waits);
      w.waits = 0;
      w.isNew = false;
      if (!w.here && (w.crawl.shown <= 0 || !w.crawl.out)) {
        w.drawn.mesh.visible = false;
        spare.push(w.drawn);
        worms.delete(id);
        continue;
      }
      w.drawn.mesh.visible = w.crawl.out;
      if (w.crawl.out) this.put(w.crawl, w.drawn, eye, eyeHeight);
    }
    for (const [name, d] of this.dead) {
      if (d.leaves) {
        const deep = WORM.thick * 2.6 * d.lies.size;
        d.sunk += (dt / HARVEST.sinks) * deep;
        if (d.sunk > deep) {
          this.drop(name, d);
          continue;
        }
      }
      const { x, y, z } = d.lies, mid = x.length >> 1;
      d.drawn.mesh.visible = Math.hypot(x[mid] - eye.wx, y[mid] - eyeHeight, z[mid] - eye.wz) < UNSEEN;
      if (d.drawn.mesh.visible) this.put(d.lies, d.drawn, eye, eyeHeight, d.sunk);
      if (d.ends !== null) {
        d.ends.visible = d.drawn.mesh.visible;
        if (d.ends.visible) this.cap(d, d.ends);
      }
    }
  }

  /** It is moved in every so many frames. And can anybody see what it lies on? */
  private turnsOf(w: Worm, isLed: boolean, eye: WorldPoint, eyeHeight: number): number {
    const { close, dots, turns, unseen, thick } = PACE, { length, size } = w.crawl, far = Math.hypot(w.at.wx - eye.wx, w.height - eyeHeight, w.at.wz - eye.wz) - length;
    w.blind = false;
    if (isLed || far < close) return 1;
    const fine = this.dotsAt(1, far), isSeen = this.sees(w.at, w.height, length);
    w.blind = !isSeen || fine * 2 * WORM.thick * size < thick;
    return !isSeen ? unseen : fine >= dots[0] ? turns[0] : fine >= dots[1] ? turns[1] : turns[2];
  }

  // ---- Those that lie dead -------------------------------------------------------------

  /** One lies here from now on. `was`: the living one it was until now, by id. */
  lay({ name, size, line }: CarcassState, was?: string): void {
    const live = was === undefined ? undefined : this.worms.get(was), old = this.dead.get(name);
    if (old !== undefined) this.drop(name, old);
    if (was !== undefined) {
      this.worms.delete(was);
      this.led.delete(was);
    }
    this.dead.set(name, { lies: new Remnant(softly(unpackLine(line), WORM.joints), size), drawn: live?.drawn ?? this.spare.pop() ?? this.make(), ends: null, leaves: false, sunk: 0 });
  }

  /** How it lies, for the host to keep: every so many of its joints. */
  lineOf(id: string): readonly Vec3[] | null {
    const crawl = this.worms.get(id)?.crawl;
    if (crawl === undefined) return null;
    const n = crawl.x.length;
    return Array.from({ length: LINE }, (_, k) => Math.round((k / (LINE - 1)) * (n - 1))).map((i) => ({ x: crawl.x[i], y: crawl.y[i], z: crawl.z[i] }));
  }

  /** One of them goes by another name from now on: it has just become somebody's, and lies as it lay. */
  renames(id: string, name: string): void {
    const w = this.worms.get(id);
    if (w === undefined || this.worms.has(name)) return;
    this.worms.delete(id);
    this.led.delete(id);
    this.worms.set(name, w);
  }

  /** So much is left of each part of it, 0..1. */
  wear(name: string, shares: readonly number[]): void {
    const d = this.dead.get(name);
    if (d === undefined) return;
    d.lies.wear(shares);
    if (d.lies.ends.length === 0 || d.ends !== null) return;
    d.ends = new THREE.SkinnedMesh(this.caps, this.skin);
    d.ends.bind(new THREE.Skeleton(this.bones(MOST_ENDS), Array.from({ length: MOST_ENDS }, () => new THREE.Matrix4())), new THREE.Matrix4());
    d.ends.boundingSphere = new THREE.Sphere();
    d.ends.receiveShadow = true;
    this.group.add(d.ends);
  }

  /** Nothing is left of it, or it has spoiled: it goes down where it lies. */
  leave(name: string): void {
    const d = this.dead.get(name);
    if (d !== undefined) d.leaves = true;
  }

  /** Where something can be had of it. */
  spots(name: string): readonly Spot[] {
    const d = this.dead.get(name);
    return d === undefined || d.leaves ? NONE : d.lies.spots;
  }

  private drop(name: string, { drawn, ends }: Dead): void {
    this.dead.delete(name);
    drawn.mesh.visible = false;
    this.spare.push(drawn);
    ends?.removeFromParent();
    ends?.skeleton.dispose();
  }

  private cap({ lies: { ends, length }, sunk }: Dead, mesh: THREE.SkinnedMesh): void {
    mesh.skeleton.bones.forEach((bone, i) => {
      const end = ends[i];
      if (end === undefined) {
        bone.matrixWorld.makeScale(0, 0, 0);
        return;
      }
      const { lx, lz } = toLocal({ wx: end.at.x, wz: end.at.z } as unknown as WorldPoint), { r } = end;
      along.set(end.out.x, end.out.y, end.out.z);
      side.set(along.z, 0, -along.x);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(along, side);
      bone.matrixWorld.makeBasis(side.multiplyScalar(r), up.multiplyScalar(r), along.multiplyScalar(r)).setPosition(lx, end.at.y - sunk, lz);
      if (i === 0) mesh.boundingSphere?.set(across.set(lx, end.at.y, lz), length);
    });
  }

  /** What this one is seen as, or null: it is down in the ground. */
  meshOf(id: string): THREE.Mesh | null {
    const mesh = this.worms.get(id)?.drawn.mesh;
    return mesh?.visible === true ? mesh : null;
  }

  // ---- Holding on to one ------------------------------------------------------------

  /** The nearest place on any of the living to a point, no farther from its skin than `most`, cm. `only`: this one alone. `hers`: those that are somebody's as well. Nobody bites those, but she can stand on them. */
  touch(at: WorldPoint, height: number, most: number, only: string | null = null, hers = false): Touch | null {
    let best: Touch | null = null, least = most;
    for (const [id, { crawl: { x, y, z, r }, drawn }] of this.worms) {
      if (!drawn.mesh.visible || (only !== null ? id !== only : !hers && isOwnName(id))) continue;
      for (let i = 1; i < x.length - 1; i += 1) {
        const gap = Math.hypot(x[i] - at.wx, y[i] - height, z[i] - at.wz) - r[i];
        if (gap >= least) continue;
        least = gap;
        best = { id, place: i, gap };
      }
    }
    return best;
  }

  /** How far it is from there to the skin of the nearest one, alive or dead, cm. Less than 0: it is inside one. */
  gapTo(at: WorldPoint, height: number): number {
    let least = Infinity;
    const look = ({ x, y, z, r }: Lain): void => {
      for (let i = 0; i < x.length; i += 1) least = Math.min(least, Math.hypot(x[i] - at.wx, y[i] - height, z[i] - at.wz) - r[i]);
    };
    for (const { crawl, drawn } of this.worms.values()) if (drawn.mesh.visible) look(crawl);
    for (const { lies, drawn } of this.dead.values()) if (drawn.mesh.visible) look(lies);
    return least;
  }

  placesOf(id: string): number {
    return this.worms.get(id)?.crawl.x.length ?? 0;
  }

  seatOf(id: string, i: number, out: Seat): boolean {
    const crawl = this.worms.get(id)?.crawl;
    if (crawl === undefined || i < 1 || i > crawl.x.length - 2) return false;
    const { x, y, z, r, roll } = crawl, { at, x: X, y: Y, z: Z } = out;
    set(at, x[i], y[i], z[i]);
    out.r = r[i];
    normalize(set(Z, x[i + 1] - x[i - 1], y[i + 1] - y[i - 1], z[i + 1] - z[i - 1]));
    set(X, Z.z, 0, -Z.x);
    if (Math.hypot(X.x, X.z) < 1e-3) set(X, 1, 0, 0);
    normalize(X);
    cross(Y, Z, X);
    // It rolls about itself, and whoever is on it goes round with it.
    rotateAbout(X, Z, roll[i]);
    rotateAbout(Y, Z, roll[i]);
    return true;
  }

  /** The joints of one of the living as they lie now, or null: it isn't drawn. Read it now, don't keep it. */
  jointsOf(id: string): Pick<Crawl, 'x' | 'y' | 'z' | 'r' | 'length' | 'size' | 'shown'> | null {
    return this.worms.get(id)?.crawl ?? null;
  }

  /** What of them she can stand on within `near` of there. */
  harden(at: WorldPoint, height: number, near: number, into: SolidList): number {
    let laid = 0;
    for (const { crawl, drawn } of this.worms.values()) if (drawn.mesh.visible) laid += bars(crawl, at, height, near, into);
    for (const { lies, leaves } of this.dead.values()) if (!leaves) laid += bars(lies, at, height, near, into);
    return laid;
  }

  /** One before the eye, for the chip to build what it is drawn with. The next `update` takes it away again. */
  tryOn(eye: WorldPoint, eyeHeight: number): void {
    const drawn = this.spare.pop() ?? this.make(), at = toLocal(eye);
    drawn.bones.forEach((bone, i) => bone.matrixWorld.makeTranslation(at.lx, eyeHeight, at.lz + i * 0.1));
    drawn.mesh.boundingSphere?.set(along.set(at.lx, eyeHeight, at.lz), 10);
    drawn.mesh.visible = true;
    this.spare.push(drawn);
  }

  /** Joints that stand in the world by themselves. */
  private bones(count: number): THREE.Bone[] {
    return Array.from({ length: count }, () => {
      const bone = new THREE.Bone();
      bone.matrixAutoUpdate = bone.matrixWorldAutoUpdate = false;
      return bone;
    });
  }

  private make(): Drawn {
    const bones = this.bones(this.shapes.inverses.length);
    const mesh = new THREE.SkinnedMesh(this.shapes.levels[0], this.skin);
    // The joints stand in the world by themselves, and the mesh nowhere in particular.
    mesh.bind(new THREE.Skeleton(bones, [...this.shapes.inverses]), new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere();
    mesh.receiveShadow = true;
    mesh.visible = false;
    castShade(mesh);
    this.group.add(mesh);
    return { mesh, bones, level: 0 };
  }

  /** Its skin onto its joints. `down`: so much lower, cm. */
  private put(crawl: Lain, drawn: Drawn, eye: WorldPoint, eyeHeight: number, down = 0): void {
    const { x, y, z, swell, roll, size } = crawl, n = x.length, here = toLocal({ wx: x[0], wz: z[0] } as unknown as WorldPoint), ox = here.lx - x[0], oz = here.lz - z[0];
    let near = Infinity;
    last.set(0, 0, 0);
    for (let i = 0; i < n; i += 1) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), wide = swell[i] * size;
      along.set(x[b] - x[a], y[b] - y[a], z[b] - z[a]).normalize();
      // Its back stays up. Where it goes straight down it keeps the side it had.
      side.set(along.z, 0, -along.x);
      if (side.lengthSq() < 0.04) side.copy(last).addScaledVector(along, -last.dot(along));
      if (side.lengthSq() < 1e-9) side.set(1, 0, 0);
      side.normalize();
      last.copy(side);
      up.crossVectors(along, side);
      if (roll[i] !== 0) {
        side.applyAxisAngle(along, roll[i]);
        up.applyAxisAngle(along, roll[i]);
      }
      drawn.bones[i].matrixWorld.set(
        side.x * wide, up.x * wide, along.x * size, x[i] + ox,
        side.y * wide, up.y * wide, along.y * size, y[i] - down,
        side.z * wide, up.z * wide, along.z * size, z[i] + oz,
        0, 0, 0, 1,
      );
      near = Math.min(near, Math.hypot(x[i] - eye.wx, y[i] - eyeHeight, z[i] - eye.wz));
    }
    const mid = n >> 1;
    drawn.mesh.boundingSphere?.set(along.set(x[mid] + ox, y[mid], z[mid] + oz), crawl.length * 0.75);
    const dots = this.dotsAt((WORM.long * size) / WORM.segments, Math.max(1e-3, near)), fits = (level: number, room: number): boolean => dots >= WORM.dots[level] * room;
    let { level } = drawn;
    while (level < WORM.dots.length && !fits(level, 1)) level += 1;
    while (level > 0 && fits(level - 1, BACK)) level -= 1;
    drawn.level = level;
    drawn.mesh.geometry = this.shapes.levels[level];
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of this.group.children) (mesh as THREE.SkinnedMesh).skeleton.dispose();
    for (const level of this.shapes.levels) level.dispose();
    this.caps.dispose();
    this.skin.map?.dispose();
    this.skin.normalMap?.dispose();
    this.skin.dispose();
    this.worms.clear();
    this.dead.clear();
  }
}

/** What of one can be stood on within `near` of there: a bar from joint to joint. */
function bars({ x, y, z, r }: Lain, at: WorldPoint, height: number, near: number, into: SolidList): number {
  const end = x.length - 1;
  let laid = 0;
  for (let i = 0, j = 0; i < end; i = j) {
    j = Math.min(end, i + (i < ROUNDED || i >= end - ROUNDED - 1 ? 1 : STRIDE));
    // Not across a gap: up to the last joint before it.
    if (j - i > 1 && r[j] === 0) j = i + 1;
    if (r[i] === 0 || r[j] === 0 || Math.hypot((x[i] + x[j]) / 2 - at.wx, (y[i] + y[j]) / 2 - height, (z[i] + z[j]) / 2 - at.wz) > near) continue;
    into.add({ shape: 'capsule', kind: 'plant', ax: x[i], ay: y[i], az: z[i], bx: x[j], by: y[j], bz: z[j], ra: r[i], rb: r[j] });
    laid += 1;
  }
  return laid;
}
