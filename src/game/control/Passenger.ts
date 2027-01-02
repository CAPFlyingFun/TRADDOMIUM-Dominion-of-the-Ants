/**
 * SOMEBODY RIDES ALONG ON AN ANIMAL (`docs/CREATURES.md`; Joshua, 2026-12-31: “If she’s already physically climbing or standing on the creature, she automatically becomes a passenger”). She holds on by her own feet. That is neither being carried in
 * its jaws (`hold.ts`) nor moving it, and takes up nothing of it.
 *
 * SHE CRAWLS TO HER SEAT by herself, over its body (`hunters/climbs.ts`), and lies low there. A Flyer, who rides nobody, crawls down to the ground.
 *
 * HOW FAR SHE HAS COME follows from when that began, by the world's clock, from how long she is and how big the animal: so it is said once (`Sits`), and is the same on every phone. Each has the animal's legs a little different, and sets her on them as
 * it draws them. Whoever sees it from the start never sees her jump, whatever the clock does: she only crawls a little faster until she is where she should be.
 *
 * One of these is for one ant on one phone, and holds nothing but what makes it smooth.
 *
 * Pure.
 */
import { wayOver, type Way } from '../hunters/climbs';
import type { PartsKey } from '../hunters/contract';
import type { Jointed } from '../hunters/bodies';
import { intoFrame, isPerch, partsOf, skinGap, type Perch } from '../hunters/perches';
import { cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { RIDE } from './ride';

/** Where on it she begins, and where her seat is, or null: she is to get down. */
export interface Boards {
  readonly from: Perch;
  readonly to: Perch | null;
}
/** And since when, ms of the world. */
export interface Sits extends Boards {
  readonly since: number;
}

export function readBoards(raw: unknown): Boards | null {
  const { from, to } = (raw ?? {}) as Partial<Record<keyof Boards, unknown>>;
  return isPerch(from) && (to === null || isPerch(to)) ? { from: { part: from.part, at: from.at }, to: to === null ? null : { part: to.part, at: to.at } } : null;
}
export function readSits(raw: unknown): Sits | null {
  const boards = readBoards(raw), since = (raw as Partial<Sits> | null)?.since;
  return boards !== null && typeof since === 'number' && Number.isFinite(since) ? { ...boards, since } : null;
}
/** Has one of these such a place at all? */
export const canBoard = (key: PartsKey, { from, to }: Boards): boolean => from.part < partsOf(key) && (to === null || to.part < partsOf(key));

/** As she is there: x = wx, y = height, z = wz. `speed`: how fast she crawls, cm/s. `isThere`: she is where she wanted to go. */
export interface Aboard {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
  speed: number;
  isThere: boolean;
}
export const newAboard = (): Aboard => ({ at: v3(), up: v3(0, 1, 0), forward: v3(0, 0, 1), speed: 0, isThere: false });

const { rides: R } = RIDE;
/** Her feet are not at one spot but all round it: so many looks at the way, and how far they reach either way, of her length: for where she is, and for which way is up. */
const LOOKS = 5, FEET = 0.15, LEANS = 0.28;
/** s: what is left between where she was seen last and where she belongs goes in that time. cm: farther than that she isn't drawn there from. */
const SETTLES = 0.14, NEAR = 1.2;
/** s: so soon she is as far out as she has to be, where one part of it goes into another. So often that is looked for, and of her length no farther out than that. */
const RISES = 0.03, TRIES = 16, HIGHEST = 0.9;
/** So much faster than she crawls she makes up for what the clock is ahead. */
const HURRIES = 1.8;
/** As near as this, a cosine, she faces the way she is to lie. */
const FACED = 0.985;

const p = v3(), n = v3(), at = v3(), up = v3(), skin = v3(), ahead = v3(), back = v3(), side = v3();

export class Passenger {
  private way: Way | null = null;
  /** How far along she is seen, cm of the plan. NaN: nobody has seen her yet. */
  private along = NaN;
  private risen = 0;
  /** The part of it she is on just now. */
  part: number;
  /** What is added to her place, and which way she faces: in the animal's own frame, so that it goes along with it. */
  private readonly off = v3();
  private readonly faces = v3();

  /** `was`: where she is seen just now, and which way she faces, in the world. Left out: nowhere yet. */
  constructor(readonly sits: Sits, private was: { readonly at: Vec3; readonly forward: Vec3 } | null = null) {
    this.part = sits.from.part;
  }

  /** When the animal has moved: she on it. `length`: how long she is, cm. */
  step(moves: Jointed, length: number, worldMs: number, dt: number, out: Aboard): void {
    const { sits, off, faces } = this, { kind: { key }, frame: { size, x, y, z, at: mid } } = moves, way = this.way ??= wayOver(key, sits.from, sits.to), l = length / size, pace = R.crawls * l, isNew = Number.isNaN(this.along);
    const to = Math.min(way.long, Math.max(0, (worldMs - sits.since) / 1000) * pace), was = isNew ? to : this.along;
    // Never back: a clock that is set right is no reason to.
    const now = this.along = Math.max(was, Math.min(to, was + pace * HURRIES * dt));
    this.part = way.partAt(now);
    this.look(moves, way, now, FEET * l, at, n);
    this.look(moves, way, now, LEANS * l, p, up);
    // A leg that swings goes into the trunk with its upper end, and between two looks the skin may be higher than both: there she is so much farther out, the way her back points.
    const rises = this.over(moves, way, l), soon = isNew ? 1 : 1 - Math.exp(-dt / RISES);
    this.risen += (rises - this.risen) * soon;
    set(at, at.x + up.x * this.risen, at.y + up.y * this.risen, at.z + up.z * this.risen);
    if (isNew && this.was !== null) {
      intoFrame(moves, this.was.at, p);
      set(off, p.x - at.x, p.y - at.y, p.z - at.z);
      if (Math.hypot(off.x, off.y, off.z) * size > NEAR) set(off, 0, 0, 0);
    }
    const rest = dt > 0 || !isNew ? Math.exp(-dt / SETTLES) : 1;
    set(off, off.x * rest, off.y * rest, off.z * rest);
    set(at, at.x + off.x, at.y + off.y, at.z + off.z);
    // She faces where she goes, and lying there the way the animal does.
    this.look(moves, way, Math.min(way.long, now + l * 0.25), 0, ahead, n);
    this.look(moves, way, Math.max(0, now - l * 0.25), 0, back, n);
    const left = way.long - now, turns = sits.to === null || left > l * R.turns || way.long === 0 ? 0 : 1;
    set(side, ahead.x - back.x, ahead.y - back.y, ahead.z - back.z);
    if (turns === 1 || Math.hypot(side.x, side.y, side.z) < 1e-6) set(side, turns === 1 ? 0 : faces.x, turns === 1 ? 0 : faces.y, turns === 1 ? 1 : faces.z);
    if (isNew) {
      const { was: seen } = this;
      if (seen !== null) set(faces, dot(seen.forward, x), dot(seen.forward, y), dot(seen.forward, z));
      else set(faces, side.x, side.y, side.z);
    }
    tangent(side, side, up);
    tangent(faces, faces, up);
    if (Math.hypot(side.x, side.y, side.z) > 1e-6) turned(faces, normalize(side), up, isNew && this.was === null ? Math.PI : R.faces * dt);
    normalize(faces, Math.abs(up.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 });
    tangent(faces, faces, up);
    normalize(faces);
    this.was = null;
    set(out.at, mid.x + (x.x * at.x + y.x * at.y + z.x * at.z) * size, mid.y + (x.y * at.x + y.y * at.y + z.y * at.z) * size, mid.z + (x.z * at.x + y.z * at.y + z.z * at.z) * size);
    set(out.up, x.x * up.x + y.x * up.y + z.x * up.z, x.y * up.x + y.y * up.y + z.y * up.z, x.z * up.x + y.z * up.y + z.z * up.z);
    set(out.forward, x.x * faces.x + y.x * faces.y + z.x * faces.z, x.y * faces.x + y.y * faces.y + z.y * faces.z, x.z * faces.x + y.z * faces.y + z.z * faces.z);
    out.speed = dt > 0 ? ((now - was) * size) / dt : 0;
    // And turned: she doesn't lie down before that.
    out.isThere = now >= way.long - 1e-9 && (turns === 0 || dot(faces, normalize(side)) > FACED);
  }

  /** So far from `at` the way she has up it is out of the skin, cm of the plan. */
  private over(moves: Jointed, way: Way, l: number): number {
    let high = 0;
    for (let i = 0; i < TRIES && high < HIGHEST * l; i += 1) {
      const gap = skinGap(moves, set(p, at.x + up.x * high, at.y + up.y * high, at.z + up.z * high), skin, way.leg);
      if (gap > -1e-4) break;
      high -= gap;
    }
    return Math.min(high, HIGHEST * l);
  }

  /** The middle of some looks at the way round so far along it, each that much to either side at the most. */
  private look(moves: Jointed, way: Way, along: number, wide: number, to: Vec3, out: Vec3): void {
    if (wide === 0) return way.at(moves, along, to, out);
    const here = v3(), over = v3();
    set(to, 0, 0, 0);
    set(out, 0, 0, 0);
    for (let i = 0; i < LOOKS; i += 1) {
      way.at(moves, Math.min(way.long, Math.max(0, along + wide * ((2 * i) / (LOOKS - 1) - 1))), here, over);
      set(to, to.x + here.x / LOOKS, to.y + here.y / LOOKS, to.z + here.z / LOOKS);
      set(out, out.x + over.x / LOOKS, out.y + over.y / LOOKS, out.z + over.z / LOOKS);
    }
    normalize(out);
  }
}

/** One way turned toward another round `axis`, by no more than so much, rad. Both are square to it. */
function turned(from: Vec3, to: Vec3, axis: Vec3, most: number): void {
  normalize(from, to);
  const c = v3();
  cross(c, axis, from);
  const a = Math.atan2(dot(c, to), dot(from, to)), by = Math.max(-most, Math.min(most, a)), k = Math.cos(by), s = Math.sin(by);
  set(from, from.x * k + c.x * s, from.y * k + c.y * s, from.z * k + c.z * s);
}
