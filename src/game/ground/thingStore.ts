/**
 * THE SQUARES OF THINGS IN USE, made once and shared by the picture and the
 * climbing. A square asked for before it was made is made on the spot, so an
 * answer is never missing, only sometimes a twentieth of a millisecond late.
 *
 * WHAT HAS BEEN CARRIED OFF is left out of its square, whenever that is made, and
 * what has been laid down somewhere is kept here as a little square of its own.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { layOut, loadOf, piecesFrom, type Load, type Place } from './load';
import { SCRAPS, SCRAP_THICK } from './scraps';
import { plateOf, SolidList } from './solidBox';
import type { Solid, SurfaceKind } from './surface';
import { addressOf, nameOf, type ThingAddress } from './thingName';
import {
  AT_EXTRA, AT_FOOT, AT_LOOK, BALL, BITS, CLASSES, CRUMBS, GONE, LOOK, SCRAP, SHOOTS, STICK, STICK_TAPER, STRIDE, type SquareOfThings, type ThingMaker,
} from './things';

/** Things standing lower than this out of the ground are walked over, not on, cm. */
export const LOW = 0.15;

/** The sizes of things that can be climbed, and how far one sticks out of its square at the most, cm: by half its length. Grains are too low to matter. */
const CLIMBED: readonly (readonly [size: number, sticksOut: number])[] = [[CRUMBS, 1.7], [BITS, 5]];

/** cm from one place to the next along a stick, for whether it is in the way of something. */
const ALONG = 0.7;

const KINDS: readonly SurfaceKind[] = ['soil', 'sand', 'rock', 'plant', 'plant', 'wood', 'plant', 'leaf', 'leaf', 'leaf'];

interface Held {
  readonly square: SquareOfThings;
  solids: SolidList | null;
}

/** A thing that somebody laid down. */
export interface Laid {
  readonly load: Load;
  readonly at: Place;
  readonly square: SquareOfThings;
  readonly solids: SolidList;
}

/** Where the middle of one is, and how long it is, cm. */
export interface DeadLeaf {
  readonly name: string;
  readonly at: WorldPoint;
  readonly long: number;
}

const key = (ix: number, iz: number): number => (ix + 16_777_216) * 33_554_432 + (iz + 16_777_216);

export class ThingStore {
  private readonly held: Map<number, Held>[] = CLASSES.map(() => new Map());
  /** By square, the things that aren't where nature put them. */
  private readonly gone: Map<number, Set<number>>[] = CLASSES.map(() => new Map());
  private readonly laid = new Map<string, Laid>();
  /** Squares made since the start: what streaming cost. */
  made = 0;

  constructor(
    private readonly maker: ThingMaker,
    /** What nature would have laid here isn't: something else is in its place. `reach`: so far round there it goes, cm. */
    private readonly inTheWay: (size: number, wx: number, wz: number, reach: number) => boolean = () => false,
  ) {}

  /** A square as nature lays it, less what is in the way of something with any part of it. The rest keep their numbers, and so their names. */
  private make(size: number, ix: number, iz: number): SquareOfThings {
    const square = this.maker.square(size, ix, iz);
    for (let i = 0, many = 1; i < square.count; i += many) {
      many = square.form[i] === GONE ? 1 : piecesFrom(square, i);
      if (square.form[i] !== GONE && this.isInTheWay(size, square, i, many)) leaveOut(square, i);
    }
    return square;
  }

  /** Is any of the pieces of this thing? A stick begins at its thick end, and may reach a long way from there (a straw lay across the mouth of a nest). */
  private isInTheWay(size: number, { x, z, data: d, form }: SquareOfThings, first: number, many: number): boolean {
    for (let i = first; i < first + many; i += 1) {
      const o = i * STRIDE, wx = x + d[o + 9], wz = z + d[o + 11];
      if (form[i] !== STICK) {
        if (this.inTheWay(size, wx, wz, Math.max(Math.hypot(d[o], d[o + 1], d[o + 2]), Math.hypot(d[o + 6], d[o + 7], d[o + 8])))) return true;
        continue;
      }
      const thick = Math.hypot(d[o], d[o + 1], d[o + 2]), pieces = Math.max(1, Math.ceil(Math.hypot(d[o + 3], d[o + 5]) / ALONG));
      for (let k = 0; k <= pieces; k += 1) if (this.inTheWay(size, wx + (d[o + 3] * k) / pieces, wz + (d[o + 5] * k) / pieces, thick)) return true;
    }
    return false;
  }

  has(size: number, ix: number, iz: number): boolean {
    return this.held[size].has(key(ix, iz));
  }

  private get(size: number, ix: number, iz: number): Held {
    const k = key(ix, iz);
    let h = this.held[size].get(k);
    if (h === undefined) {
      h = { square: this.make(size, ix, iz), solids: null };
      for (const i of this.gone[size].get(k) ?? []) leaveOut(h.square, i);
      this.held[size].set(k, h);
      this.made += 1;
    }
    return h;
  }

  square(size: number, ix: number, iz: number): SquareOfThings {
    return this.get(size, ix, iz).square;
  }

  /** The thing of this name as nature made it, wherever it is now. Null: there is none, or it can't be lifted. */
  load(name: string): Load | null {
    const a = addressOf(name);
    // Made afresh, and nothing left out: somebody may have carried it off from where it is in the way by now.
    return a === null ? null : loadOf(this.maker.square(a.size, a.ix, a.iz), a.i, name);
  }

  /** It isn't in its own place any more, or it is again. */
  setGone(a: ThingAddress, gone: boolean): void {
    const k = key(a.ix, a.iz), list = this.gone[a.size].get(k) ?? new Set<number>();
    if (list.has(a.i) === gone) return;
    if (gone) list.add(a.i);
    else list.delete(a.i);
    if (list.size === 0) this.gone[a.size].delete(k);
    else this.gone[a.size].set(k, list);
    const h = this.held[a.size].get(k);
    if (h === undefined) return;
    // The square itself stays the same one: whoever draws it holds on to it.
    if (gone) leaveOut(h.square, a.i);
    else {
      h.square.form.set(this.make(a.size, a.ix, a.iz).form);
      for (const i of list) leaveOut(h.square, i);
    }
    h.solids = null;
  }

  /** Something lies here now. */
  lay(load: Load, at: Place, heightAt: (wx: number, wz: number) => number): Laid {
    const square = layOut(load, at, heightAt), laid = { load, at, square, solids: solidsOf(square) };
    this.laid.set(load.name, laid);
    return laid;
  }

  /** Nothing of that name lies about any more. */
  liftLaid(name: string): void {
    this.laid.delete(name);
  }

  get lying(): ReadonlyMap<string, Laid> {
    return this.laid;
  }

  /** The scraps of dead leaves that nature has laid within so many cm of there: only the bigger ones, one to three and a half cm long. */
  *leaves(at: WorldPoint, within: number): Generator<DeadLeaf> {
    const span = CLASSES[BITS].pitch * CLASSES[BITS].places;
    for (let iz = Math.floor((at.wz - within) / span); iz <= Math.floor((at.wz + within) / span); iz += 1) {
      for (let ix = Math.floor((at.wx - within) / span); ix <= Math.floor((at.wx + within) / span); ix += 1) {
        const { x, z, count, form, data } = this.square(BITS, ix, iz);
        for (let i = 0; i < count; i += 1) {
          const o = i * STRIDE, wx = x + data[o + 9], wz = z + data[o + 11];
          if (form[i] === GONE || data[o + AT_LOOK] !== LOOK.leaf || Math.hypot(wx - at.wx, wz - at.wz) > within) continue;
          yield { name: nameOf(BITS, ix, iz, i), at: world(wx, wz), long: data[o + AT_EXTRA] };
        }
      }
    }
  }

  /** Everything to climb whose box touches this one. */
  gather(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void {
    this.gatherNatural(x0, y0, z0, x1, y1, z1, out);
    for (const l of this.laid.values()) l.solids.touching(x0, y0, z0, x1, y1, z1, out);
  }

  /** The same, without what somebody laid there. */
  gatherNatural(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void {
    for (const [size, sticksOut] of CLIMBED) this.sift(size, sticksOut, x0, y0, z0, x1, y1, z1, out);
  }

  /** Are the squares that reach in there ready to be climbed? With `makes` one that isn't is made now, or made into solids: a piece at every call. */
  isLaidOut(x0: number, z0: number, x1: number, z1: number, makes: boolean): boolean {
    for (const [size, sticksOut] of CLIMBED) {
      const span = CLASSES[size].pitch * CLASSES[size].places;
      for (let iz = Math.floor((z0 - sticksOut) / span); iz <= Math.floor((z1 + sticksOut) / span); iz += 1) {
        for (let ix = Math.floor((x0 - sticksOut) / span); ix <= Math.floor((x1 + sticksOut) / span); ix += 1) {
          const h = this.held[size].get(key(ix, iz));
          if (h !== undefined && h.solids !== null) continue;
          if (makes && h === undefined) this.get(size, ix, iz);
          else if (makes && h !== undefined) h.solids = solidsOf(h.square);
          return false;
        }
      }
    }
    return true;
  }

  private sift(size: number, out_: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void {
    const span = CLASSES[size].pitch * CLASSES[size].places;
    for (let iz = Math.floor((z0 - out_) / span); iz <= Math.floor((z1 + out_) / span); iz += 1) {
      for (let ix = Math.floor((x0 - out_) / span); ix <= Math.floor((x1 + out_) / span); ix += 1) {
        const h = this.get(size, ix, iz);
        h.solids ??= solidsOf(h.square);
        h.solids.touching(x0, y0, z0, x1, y1, z1, out);
      }
    }
  }

  /** Let go of squares that are far from here. */
  forget(wx: number, wz: number, also: WorldPoint | null = null): void {
    this.held.forEach((map, size) => {
      const c = CLASSES[size];
      const span = c.pitch * c.places, reach = c.far + span * 2.5;
      const isOut = ({ x, z }: { readonly x: number; readonly z: number }, cx: number, cz: number): boolean => Math.abs(x - cx) > reach || Math.abs(z - cz) > reach;
      for (const [k, h] of map) if (isOut(h.square, wx, wz) && (also === null || isOut(h.square, also.wx, also.wz))) map.delete(k);
    });
  }

  /** The ground itself changed: everything must be laid again. */
  clear(): void {
    for (const map of this.held) map.clear();
  }
}

/** A grain or crumb too low to climb or bump into. */
export const isLoose = (form: number, d: Float32Array, o: number): boolean => form === BALL && d[o + AT_EXTRA] < LOW && d[o + AT_LOOK] !== LOOK.moss;

function leaveOut(sq: SquareOfThings, first: number): void {
  if (first >= sq.count || sq.form[first] === GONE) return;
  const n = piecesFrom(sq, first);
  sq.form.fill(GONE, first, first + n);
}

/** The things in a square that stand high enough to climb. */
export function solidsOf(sq: SquareOfThings): SolidList {
  const list = new SolidList();
  const d = sq.data;
  for (let i = 0; i < sq.count; i += 1) {
    const o = i * STRIDE;
    const form = sq.form[i];
    if (form === GONE) continue;
    const x = sq.x + d[o + 9], y = sq.level + d[o + 10], z = sq.z + d[o + 11];
    const sx = Math.hypot(d[o], d[o + 1], d[o + 2]), sy = Math.hypot(d[o + 3], d[o + 4], d[o + 5]), sz = Math.hypot(d[o + 6], d[o + 7], d[o + 8]);
    const kind = KINDS[d[o + AT_LOOK]] ?? 'soil';
    if (form === BALL) {
      if (isLoose(form, d, o)) continue;
      list.add({
        shape: 'ellipsoid', kind, x, y, z, rx: sx, ry: sy, rz: sz,
        side: { x: d[o] / sx, y: d[o + 1] / sx, z: d[o + 2] / sx }, up: { x: d[o + 3] / sy, y: d[o + 4] / sy, z: d[o + 5] / sy },
      });
    } else if (form === STICK) {
      if (sx - d[o + AT_FOOT] < LOW * 0.9) continue;
      list.add({ shape: 'capsule', kind, ax: x, ay: y, az: z, bx: x + d[o + 3], by: y + d[o + 4], bz: z + d[o + 5], ra: sx, rb: sx * STICK_TAPER });
    } else if (form !== SHOOTS) {
      if (d[o + AT_EXTRA] < 0.5) continue;
      const { corners, triangles } = SCRAPS[form - SCRAP];
      const thick = d[o + AT_EXTRA] * SCRAP_THICK;
      const p: number[] = [];
      for (let c = 0; c < corners.length; c += 3) {
        const u = corners[c], v = corners[c + 1], w = corners[c + 2];
        p.push(x + d[o] * u + d[o + 3] * v + d[o + 6] * w, y + d[o + 1] * u + d[o + 4] * v + d[o + 7] * w, z + d[o + 2] * u + d[o + 5] * v + d[o + 8] * w);
      }
      for (let t = 0; t < triangles.length; t += 3) {
        const a = triangles[t] * 3, b = triangles[t + 1] * 3, c = triangles[t + 2] * 3;
        const plate = plateOf(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2], thick, 0.5, kind);
        if (plate !== null) list.add(plate);
      }
    }
  }
  return list;
}
