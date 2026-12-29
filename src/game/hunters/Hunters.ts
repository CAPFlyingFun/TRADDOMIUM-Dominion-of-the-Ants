/**
 * THE ANIMALS THAT FIGHT BACK, as they are seen, held on to, stood on and eaten: what `contract.ts` calls `HunterBodies`. Who they are, where they go and what they are at is told from outside (`Moved`); how each then moves is
 * `moves.ts`, where on it what is `places.ts`, and what is left of a dead one `remains.ts`. Here that is joined and drawn.
 *
 * THEY ARE WORKED OUT, NOT LOADED: shapes and skins are made once for each species (`ready`), a piece at a time, so that no frame waits for them. Each animal is one mesh, so one draw call and one more for its shadow. All of them share
 * two shaders, one for whoever lives and one for what is being eaten.
 *
 * THINKING goes by how big one is on the screen (`HUNTER_LOOK`): one far off moves in every second, fourth or eighth frame, and one that lies dead doesn't at all, but for a look at the ground under it now and then.
 */
import * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { stableHash } from '../../engine/world/random';
import type { Seat, Touch } from '../fight/quarry';
import type { SolidList } from '../ground/solidBox';
import type { SurfaceHit, SurfaceWorld } from '../ground/surface';
import { unpackLine, type CarcassState } from '../harvest/carcass';
import { PARTS } from '../harvest/parts';
import { insectParts } from '../life/names';
import { HARVEST, HUNTER_LOOK } from '../settings';
import { copy, normalize, set, v3, type Vec3 } from '../vec';
import { HUNTER_KEYS, isHunter } from './acts';
import { beetleShapes } from './beetle/body';
import { beetleDots, LOOK as BEETLE_LOOK } from './beetle/skin';
import type { HunterBodies, HunterKey, Moved, Zone } from './contract';
import type { SkinDots } from './dots';
import { Drawn } from './Drawn';
import { Floor } from './feet';
import { KINDS } from './kinds';
import { Moves, numberOf } from './moves';
import { hardenBody, isPlace, layPlaces, mouthAt, PLACES_ON, roomFor, seatAt, zoneOf } from './places';
import { lieOf, lineOf, pointOf, Remains, type Spot } from './remains';
import { standing, type Rig } from './rig';
import { Skins, type OwnSkin, type Rest, type SkinLook } from './skin';
import { spiderShapes } from './spider/body';
import { LOOK as SPIDER_LOOK, spiderDots } from './spider/skin';
import { bitByBit, type Steps } from './steps';

export interface HuntersOptions {
  /** The ground with everything that lies and grows on it, and no animal: their feet go on that. */
  readonly still: Pick<SurfaceWorld, 'nearest'>;
  /** The bare ground, for those that are far off. */
  readonly groundAt: (at: WorldPoint) => number;
  /** How many dots tall one so long comes out so far from the eye, cm. */
  readonly dotsAt: (length: number, distance: number) => number;
}

/** What one species is drawn with. */
interface Made {
  readonly rest: Rig;
  readonly shapes: readonly THREE.BufferGeometry[];
  readonly skins: Skins;
}

const MAKES: Readonly<Record<HunterKey, { readonly shapes: (rest: Rig) => Steps<THREE.BufferGeometry[]>; readonly dots: () => Steps<SkinDots>; readonly look: SkinLook }>> = {
  'jumping-spider': { shapes: spiderShapes, dots: spiderDots, look: SPIDER_LOOK }, 'stag-beetle': { shapes: beetleShapes, dots: beetleDots, look: BEETLE_LOOK },
};

/** One that is about. */
interface Body {
  readonly moves: Moves;
  /** What is seen of it, once its species has been made. */
  drawn: Drawn | null;
  /** Where its places are, and in which frame they were laid there. */
  readonly laid: Float64Array;
  laidIn: number;
  here: boolean;
  /** Seconds it hasn't moved for yet, and which frame is its turn. */
  waits: number;
  readonly turn: number;
}

/** One that is dead. `lies`: how it is moved from now on, which is not at all. */
interface Dead {
  readonly body: Body;
  readonly remains: Remains;
  readonly lies: Moved;
  /** Seconds until the ground under it is looked at again, and how often it has been. Whether that is the ground with its stones: somebody is near. */
  again: number;
  looked: number;
  near: boolean;
  leaves: boolean;
  /** So far it has sunk, cm. */
  sunk: number;
}

/** A step to a finer shape only when it is so much bigger than it must be. */
const BACK = 1.15;
/** How far from its middle anything of it gets, in its own lengths: its legs in a leap, its jaws. */
const REACH = 1.3;
/** No two skins are quite alike: so much lighter or darker, and so much more or less of the second colour. */
const LIGHT = 0.13, SECOND = 0.22, SALT = 0x2b83;
/** One that has just come to lie moves on until it lies still, s. After that it looks at the ground under it as often as this, s, a few times and then no more: when it was laid there the ground may not have been there yet. */
const LIES_STILL = 2.5, LOOKS_AGAIN = 1.2, LOOKS = 12;
const NONE: readonly Spot[] = [];

export class Hunters implements HunterBodies {
  readonly group = new THREE.Group();
  private readonly made = new Map<HunterKey, Made>();
  private readonly living = new Map<string, Body>();
  private readonly dead = new Map<string, Dead>();
  /** Shown to the chip once (`tryOn`), and never seen again: as long as they are there, their shaders are. */
  private readonly tried: Drawn[] = [];
  private readonly floor: Floor;
  private frame = 0;
  private making: Promise<void> | null = null;
  private gone = false;

  /** The one that is being moved is so near that the stones round it are laid out. */
  private isNear = false;

  constructor(private readonly options: HuntersOptions) {
    const { still, groundAt } = options;
    this.group.name = 'hunters';
    this.floor = new Floor({ nearest: (at, height, out) => (this.isNear ? still.nearest(at, height, out) : bareGround(groundAt, at, height, out)) });
  }

  // ---- What they are drawn with ----------------------------------------------------------------

  ready(): Promise<void> {
    return (this.making ??= this.make());
  }

  private async make(): Promise<void> {
    for (const key of HUNTER_KEYS) {
      const { joints, legs, gait } = KINDS[key], { shapes, dots, look } = MAKES[key], rest = standing(joints, legs, gait.sole), pictures = await bitByBit(dots());
      if (this.gone) return;
      const all = await bitByBit(shapes(rest));
      if (this.gone) return;
      this.made.set(key, { rest, shapes: all, skins: new Skins(pictures, look) });
    }
  }

  /** What is seen of one, if its species is made already. */
  private draw({ kind: { key, long }, name, rig }: Moves, left: Rest | null = null): Drawn | null {
    const made = this.made.get(key);
    if (made === undefined) return null;
    const drawn = new Drawn(made.shapes, made.skins.make(ownSkin(name), left), made.rest, rig, long * REACH, left === null ? null : made.skins.shade(left));
    this.group.add(drawn.mesh);
    return drawn;
  }

  /** One of each before the eye, alive and half eaten, for the chip to build what they are drawn with. The next `update` takes them away again. */
  tryOn(eye: WorldPoint, eyeHeight: number): void {
    const at = toLocal(eye);
    if (this.tried.length === 0) {
      for (const key of HUNTER_KEYS) for (const left of [null, { left: new Float32Array(PARTS).fill(0.2), sinks: new Float32Array(PARTS) }]) {
        const drawn = this.draw(new Moves(KINDS[key], `try:${key}`, 1), left);
        if (drawn !== null) this.tried.push(drawn);
      }
    }
    for (const { mesh } of this.tried) {
      mesh.matrix.makeTranslation(at.lx, eyeHeight, at.lz);
      mesh.matrixWorldNeedsUpdate = true;
      mesh.visible = mesh.castShadow = true;
    }
  }

  // ---- Once a frame ----------------------------------------------------------------------------

  update(all: readonly Moved[], eye: WorldPoint, eyeHeight: number, dt: number): void {
    const { living, dead, tried } = this;
    this.frame += 1;
    for (const { mesh } of tried) mesh.visible = false;
    for (const b of living.values()) b.here = false;
    for (const m of all) {
      // One that lies dead is told from elsewhere from then on.
      if (dead.has(m.name)) continue;
      let b = living.get(m.name);
      if (b === undefined) living.set(m.name, b = this.body(m.species, m.name, m.size));
      b.here = true;
      this.move(b, m, eye, eyeHeight, dt);
    }
    for (const [name, b] of living) {
      if (b.here) continue;
      living.delete(name);
      b.drawn?.dispose();
    }
    for (const [name, d] of dead) this.rest(name, d, eye, eyeHeight, dt);
  }

  private body(species: HunterKey, name: string, size: number): Body {
    const moves = new Moves(KINDS[species], name, size);
    return { moves, drawn: this.draw(moves), laid: roomFor(species), laidIn: -1, here: true, waits: 0, turn: numberOf(name) & 7 };
  }

  private move(b: Body, m: Moved, eye: WorldPoint, eyeHeight: number, dt: number): void {
    const { moves } = b, { frame, kind } = moves, { rests, seen, shades } = HUNTER_LOOK, far = Math.hypot(m.at.wx - eye.wx, m.height - eyeHeight, m.at.wz - eye.wz);
    frame.size = m.size;
    b.drawn ??= this.draw(moves);
    b.waits += dt;
    const dots = this.options.dotsAt(kind.long * m.size, Math.max(0.1, far - 0.4 * kind.long * m.size)), every = far >= seen ? 8 : dots >= rests[0] ? 1 : dots >= rests[1] ? 2 : 4;
    if ((this.frame + b.turn) % every === 0) {
      this.isNear = far < HUNTER_LOOK.stones;
      moves.step(m, this.floor, Math.min(LONGEST, b.waits));
      b.waits = 0;
      b.laidIn = -1;
      b.drawn?.moved();
    }
    if (b.drawn === null) return;
    b.drawn.mesh.visible = far < seen;
    b.drawn.mesh.castShadow = far < shades;
    b.drawn.wear(levelFor(b.drawn.worn, dots));
    put(b);
  }

  // ---- Those that lie dead (`harvest/`) --------------------------------------------------------

  lay({ name, size, line }: CarcassState, was?: string): void {
    const species = insectParts(name)?.species ?? '';
    if (!isHunter(species)) return;
    const old = this.dead.get(name);
    if (old !== undefined) this.drop(name, old);
    // Whoever saw it die has it lying there already, and nothing of it moves.
    const id = was !== undefined && this.living.has(was) ? was : name, live = this.living.get(id), body = live ?? this.body(species, name, size), { moves } = body;
    this.living.delete(id);
    let at: Vec3, up: Vec3, forward: Vec3;
    if (live === undefined) ({ at, up, forward } = lieOf(unpackLine(line), this.floor));
    else {
      at = copy(v3(), moves.at);
      up = copy(v3(), moves.y);
      forward = copy(v3(), moves.z);
    }
    const remains = new Remains(moves);
    this.dead.set(name, {
      body, remains, lies: { name, species, size, at: pointOf(at), height: at.y, up, forward, speed: 0, act: 'lies', since: 0, along: 0, looks: null, weary: 0 }, again: LIES_STILL, looked: 0, near: this.isNear, leaves: false, sunk: 0,
    });
    // What is being eaten wears a skin with holes.
    body.drawn?.dispose();
    body.drawn = this.draw(moves, remains);
    if (live === undefined) moves.step(this.dead.get(name)!.lies, this.floor, 0);
    remains.look();
  }

  wear(name: string, shares: readonly number[]): void {
    const d = this.dead.get(name);
    if (d === undefined) return;
    d.remains.wear(shares);
    d.body.moves.step(d.lies, this.floor, 0);
    d.body.drawn?.moved();
    d.remains.look();
  }

  spots(name: string): readonly Spot[] {
    const d = this.dead.get(name);
    return d === undefined || d.leaves ? NONE : d.remains.spots;
  }

  leave(name: string): void {
    const d = this.dead.get(name);
    if (d !== undefined) d.leaves = true;
  }

  /** How one has come to lie, for `CarcassState.line`, or null: there is no such one. */
  lineOf(name: string): readonly Vec3[] | null {
    const moves = this.living.get(name)?.moves ?? this.dead.get(name)?.body.moves;
    return moves === undefined ? null : lineOf(moves);
  }

  private rest(name: string, d: Dead, eye: WorldPoint, eyeHeight: number, dt: number): void {
    const { body, remains, lies } = d, { moves } = body, { frame: { at, size }, kind } = moves, { seen, shades } = HUNTER_LOOK;
    if (d.leaves) {
      const deep = kind.long * size * 0.5;
      d.sunk += (dt / HARVEST.sinks) * deep;
      if (d.sunk > deep) {
        this.drop(name, d);
        return;
      }
    }
    if (body.drawn === null) body.drawn = this.draw(moves, remains);
    const far = Math.hypot(at.x - eye.wx, at.y - eyeHeight, at.z - eye.wz);
    this.isNear = far < HUNTER_LOOK.stones;
    if (this.isNear !== d.near) {
      // Somebody comes, and now the stones count that it lies on.
      d.near = this.isNear;
      d.looked = Math.min(d.looked, 1);
      d.again = Math.min(d.again, LOOKS_AGAIN);
    }
    // It comes to lie, and then it lies.
    const falls = d.looked === 0;
    d.again -= dt;
    if (d.again <= 0 && d.looked < LOOKS) {
      d.looked += 1;
      d.again = LOOKS_AGAIN;
      moves.lookAgain();
    }
    if (falls || d.again === LOOKS_AGAIN) {
      moves.step(lies, this.floor, dt);
      remains.look();
      body.drawn?.moved();
    }
    if (body.drawn === null) return;
    body.drawn.mesh.visible = far < seen;
    body.drawn.mesh.castShadow = far < shades;
    body.drawn.wear(levelFor(body.drawn.worn, this.options.dotsAt(kind.long * size, Math.max(0.1, far - 0.4 * kind.long * size))));
    put(body, d.sunk);
  }

  private drop(name: string, { body }: Dead): void {
    this.dead.delete(name);
    body.drawn?.dispose();
  }

  // ---- Holding on to one -----------------------------------------------------------------------

  touch(at: WorldPoint, height: number, most: number, only: string | null = null): Touch | null {
    let best: { id: string; place: number; gap: number } | null = null, least = most;
    for (const [id, b] of this.living) {
      if (only !== null && id !== only) continue;
      const { frame: { at: p, size }, kind: { long } } = b.moves;
      if (Math.hypot(p.x - at.wx, p.y - height, p.z - at.wz) > REACH * long * size + least) continue;
      const laid = this.placesNow(b);
      for (let o = 0; o < laid.length; o += 4) {
        const dx = laid[o] - at.wx, dy = laid[o + 1] - height, dz = laid[o + 2] - at.wz, gap = Math.sqrt(dx * dx + dy * dy + dz * dz) - laid[o + 3];
        if (gap >= least) continue;
        least = gap;
        best ??= { id, place: 0, gap };
        best.id = id;
        best.place = o / 4 + 1;
        best.gap = gap;
      }
    }
    return best;
  }

  placesOf(id: string): number {
    const b = this.living.get(id);
    return b === undefined ? 0 : PLACES_ON[b.moves.kind.key];
  }

  seatOf(id: string, place: number, out: Seat): boolean {
    const b = this.living.get(id);
    return b !== undefined && isPlace(b.moves.kind.key, place) && seatAt(b.moves, this.placesNow(b), place, out);
  }

  zoneOf(species: HunterKey, place: number): Zone {
    return zoneOf(species, place);
  }

  mouthOf(name: string, out: Vec3): number {
    const b = this.living.get(name);
    return b === undefined ? -1 : mouthAt(b.moves, out);
  }

  /** Where all its places are, laid once in a frame and only when somebody asks. */
  private placesNow(b: Body): Float64Array {
    if (b.laidIn !== this.frame) {
      b.laidIn = this.frame;
      layPlaces(b.moves, b.laid);
    }
    return b.laid;
  }

  harden(at: WorldPoint, height: number, near: number, into: SolidList): number {
    let laid = 0;
    const lay = ({ moves }: Body, whole: Remains | null): void => {
      const { frame: { at: p, size }, kind: { long } } = moves;
      if (Math.hypot(p.x - at.wx, p.y - height, p.z - at.wz) < REACH * long * size + near) laid += hardenBody(moves, at.wx, height, at.wz, near, into, whole);
    };
    for (const b of this.living.values()) lay(b, null);
    for (const { body, remains, leaves } of this.dead.values()) if (!leaves) lay(body, remains);
    return laid;
  }

  dispose(): void {
    this.gone = true;
    this.group.removeFromParent();
    for (const b of this.living.values()) b.drawn?.dispose();
    for (const { body } of this.dead.values()) body.drawn?.dispose();
    for (const drawn of this.tried) drawn.dispose();
    for (const { shapes, skins } of this.made.values()) {
      for (const shape of shapes) shape.dispose();
      skins.dispose();
    }
    this.living.clear();
    this.dead.clear();
    this.made.clear();
    this.tried.length = 0;
  }
}

/** No step of its is longer than this, s: whoever has been away for longer goes on from where it is. */
const LONGEST = 0.12;

const ownSkin = (name: string): OwnSkin => {
  const seed = numberOf(name);
  return { light: 1 + LIGHT * (stableHash(seed, 1, SALT) * 2 - 1), second: 1 + SECOND * (stableHash(seed, 2, SALT) * 2 - 1) };
};

function levelFor(was: number, tall: number): number {
  const { dots } = HUNTER_LOOK;
  let level = was;
  while (level < dots.length && tall < dots[level]) level += 1;
  while (level > 0 && tall >= dots[level - 1] * BACK) level -= 1;
  return level;
}

/** The nearest ground, as a gentle slope: the gap in height, shortened by how steep it is. */
function bareGround(groundAt: (at: WorldPoint) => number, at: WorldPoint, height: number, out: SurfaceHit): SurfaceHit {
  const { wx, wz } = at, e = 0.1, slope = (dx: number, dz: number): number => (groundAt(pointOf(v3(wx + dx, 0, wz + dz))) - groundAt(pointOf(v3(wx - dx, 0, wz - dz)))) / (2 * e);
  normalize(set(out.normal, -slope(e, 0), 1, -slope(0, e)));
  out.distance = (height - groundAt(at)) * out.normal.y;
  out.kind = 'soil';
  return out;
}

/** Its mesh to where it is. `down`: so much lower, cm. */
function put({ moves: { frame: { at, x, y, z, size } }, drawn }: Body, down = 0): void {
  if (drawn === null) return;
  const { lx, lz } = toLocal(pointOf(at));
  drawn.mesh.matrix.set(
    x.x * size, y.x * size, z.x * size, lx,
    x.y * size, y.y * size, z.y * size, at.y - down,
    x.z * size, y.z * size, z.z * size, lz,
    0, 0, 0, 1,
  );
  drawn.mesh.matrixWorldNeedsUpdate = true;
}
