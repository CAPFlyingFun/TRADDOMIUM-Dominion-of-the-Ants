/**
 * THE ENGINE'S PLANTS, TWIGS, STONES AND TREES AS THINGS TO CLIMB.
 *
 * Where each one stands comes from `populateCell` and how it is turned from
 * `plantTransformOf`, the same two functions the renderer uses, so any phone
 * gets the same answer. Its surface is the drawn shape's own triangles
 * (`plantShapes.ts` hands them in), each a thin plate, so there is no gap
 * between what she sees and what she stands on.
 *
 * Only what is near is unfolded into plates, and only when first asked for.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { HD_STEP } from '../../engine/world/dem';
import type { Habitat } from '../../engine/world/habitat';
import { CELL_SPAN, cellCentre, cellKey, type ObjectCellId } from '../../engine/world/objects/cells';
import { shareCloseBy } from '../../engine/world/objects/closeBy';
import { OBJECT_FAMILIES, type ObjectFamily } from '../../engine/world/objects/families';
import type { PlantSource } from '../../engine/world/ecology/resources';
import { GROWS_LIKE_GRASS, plantTransformOf, type PlantNormals, type PlantVector } from '../../engine/world/objects/plantTransform';
import { populateCell, GRASS_BROAD, GRASS_SEED_HEAD, TREE_PALM, TREE_SCRUB, type FamilyBatch } from '../../engine/world/objects/populate';
import { plateOf, SolidList } from './solidBox';
import { solidDistance, type Solid, type SurfaceKind } from './surface';
import { v3 } from '../vec';
import { seatOf } from '../../engine/world/objects/seat';

export interface PlantShape {
  /** Nine numbers a triangle, in the shape's own units. */
  readonly corners: Float32Array;
  /** For a solid body, the middle of it seen from each corner. Null for a sheet, and NaN where only that triangle is one: a bush has a stem and leaves. */
  readonly cores: Float32Array | null;
  readonly kind: SurfaceKind;
  /** How much of the way to its middle a body is filled in. */
  readonly fill: number;
  /** It has leaves as well as a body. */
  readonly leafy?: boolean;
}
export type PlantShapes = Readonly<Record<ObjectFamily, readonly PlantShape[]>>;

/** One plant that stands there, as the ecology wants it told (`world/ecology`), and as it is drawn. */
export interface Growing {
  readonly source: PlantSource;
  readonly cell: ObjectCellId;
  readonly site: number;
  /** The height it stands at, cm. */
  readonly foot: number;
  readonly normals: PlantNormals;
}

export interface PlantSolidsOptions {
  readonly seed: number;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  /** The survey's height: plants are rooted in it, not in the bumps. */
  readonly baseHeight: (at: WorldPoint) => number;
  /** The ground with its bumps, for what lies on it. */
  readonly groundAt?: (wx: number, wz: number) => number;
  /** Nothing grows or lies where this says so: the same as the renderer is told. */
  readonly cleared?: (wx: number, wz: number) => boolean;
  readonly shapes: PlantShapes;
  /** Only these. Left out: all of them. For whoever hangs something on what is big (`webs/SpinGround.ts`): what is small, the grass above all, is by far the dearest of it. */
  readonly families?: readonly ObjectFamily[];
}

/** Leaves and fronds are this thick, cm. */
const SHEET = 0.03;
/** Where the renderer reads the ground's tilt under a stone (`WorldObjects.CONTACT_STEP`), cm. */
const CONTACT_STEP = 25;
/** A blade drawn thinner than this is climbed as a thread, cm. */
const THREAD = 0.06;
/** Bins across a 16 m square, and the tiles plants are listed by, cm. */
const BINS = 16;
const BIN = CELL_SPAN / BINS;
const TILE = 50;

/**
 * Families worked out together. The far-reaching ones are wanted from squares
 * away; grass costs more than all the rest and gets a frame to itself.
 */
const GROUPS: readonly (readonly ObjectFamily[])[] = [
  ['tree', 'rock', 'shrub'],
  ['twig', 'stone', 'fern', 'reed', 'flower', 'leaf', 'broadleaf', 'coastal'],
  ['grass'],
];

interface FamilyIndex {
  readonly batch: FamilyBatch;
  /** Only what is drawn close by has a rank under this. */
  readonly limit: number;
  readonly starts: Uint16Array;
  readonly items: Uint16Array;
}

interface CellIndex {
  readonly id: ObjectCellId;
  readonly up: PlantVector;
  readonly families: Partial<Record<ObjectFamily, FamilyIndex>>;
}

interface Plant {
  readonly family: ObjectFamily;
  readonly cell: CellIndex;
  readonly batch: FamilyBatch;
  readonly i: number;
  readonly wx: number;
  readonly wz: number;
  readonly foot: number;
  readonly size: number;
  readonly out: number;
  list: SolidList | null;
  /** The last question that looked at it. */
  asked: number;
}

/** How far a plant can reach sideways from its foot, over its size. Generous. */
const reachOf = (family: ObjectFamily, size: number, girth: number): number => {
  switch (family) {
    case 'grass': case 'reed': return size * 0.65 + 1;
    case 'twig': return size * 1.15;
    case 'stone': case 'rock': return size * 0.85;
    case 'tree': return size * 0.6;
    case 'fern': return size * girth * 1.05 + size * 0.35;
    case 'flower': return size * 0.55 + size * girth;
    case 'leaf': return size * 1.15;
    case 'shrub': return size * girth * 0.55 + size * 0.2;
    case 'broadleaf': return size * girth * 1.75 + size * 0.3;
    case 'coastal': return size * girth * 0.6 + size * 0.2;
  }
};
/** The farthest any of a family can reach, for choosing which bins to look in, cm. */
const FARTHEST: Readonly<Record<ObjectFamily, number>> = Object.freeze({
  grass: 66, reed: 118, twig: 70, stone: 18, rock: 215, tree: 1600, fern: 120, flower: 35, leaf: 15, shrub: 150, broadleaf: 90, coastal: 110,
});

/** Can anything of that plant be in the box? Low down there is only the trunk of a tree. */
function mayReach({ family, wx, wz, foot, size, out }: Plant, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  if (y0 > foot + size * 1.1 + 1) return false;
  const wide = family === 'tree' && y1 < foot + size * 0.28 ? size * 0.045 + Math.max(0, y1 - foot) * 0.3 : out;
  const dx = Math.max(x0 - wx, 0, wx - x1), dz = Math.max(z0 - wz, 0, wz - z1);
  return dx * dx + dz * dz <= wide * wide;
}

export class PlantSolids {
  private readonly cells = new Map<string, CellIndex>();
  private readonly tiles = new Map<number, Plant[]>();
  private readonly plants = new Map<string, Plant>();
  private readonly majors = new Map<string, Float64Array>();
  private asking = 0;
  private readonly families: readonly ObjectFamily[];
  private readonly groups: readonly (readonly ObjectFamily[])[];

  constructor(private readonly options: PlantSolidsOptions) {
    const { families = OBJECT_FAMILIES } = options;
    this.families = families;
    this.groups = GROUPS.map((group) => group.filter((f) => families.includes(f))).filter((group) => group.length > 0);
  }

  /** Everything to climb whose box touches this one. */
  gather(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void {
    this.asking += 1;
    for (let tz = Math.floor(z0 / TILE); tz <= Math.floor(z1 / TILE); tz += 1) {
      for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx += 1) {
        for (const p of this.tile(tx, tz)) {
          // A plant can be listed in several tiles.
          if (p.asked === this.asking) continue;
          p.asked = this.asking;
          if (!mayReach(p, x0, y0, z0, x1, y1, z1)) continue;
          if (p.list === null) {
            p.list = this.unfold(p);
            this.late += 1;
          }
          p.list.touching(x0, y0, z0, x1, y1, z1, out);
        }
      }
    }
  }

  /** Is what stands in there ready to be climbed? With `makes` one tile that isn't listed yet is listed now, or one plant unfolded: a piece at every call. */
  isLaidOut(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, makes: boolean): boolean {
    for (let tz = Math.floor(z0 / TILE); tz <= Math.floor(z1 / TILE); tz += 1) {
      for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx += 1) {
        const plants = this.tiles.get(tileKey(tx, tz));
        if (plants === undefined) {
          if (makes && !this.indexes(tx, tz)) this.tile(tx, tz);
          return false;
        }
        for (const p of plants) {
          if (p.list !== null || !mayReach(p, x0, y0, z0, x1, y1, z1)) continue;
          if (makes) p.list = this.unfold(p);
          return false;
        }
      }
    }
    return true;
  }

  /** Whatever a tile there has to look at, and isn't known yet: some families of one square, and no more in one go. False: all of it is known. */
  private indexes(tx: number, tz: number): boolean {
    for (const family of this.families) {
      const far = FARTHEST[family], x1 = Math.floor((tx * TILE + TILE + far) / CELL_SPAN), z1 = Math.floor((tz * TILE + TILE + far) / CELL_SPAN);
      for (let cz = Math.floor((tz * TILE - far) / CELL_SPAN); cz <= z1; cz += 1) for (let cx = Math.floor((tx * TILE - far) / CELL_SPAN); cx <= x1; cx += 1) {
        const c = this.cell(cx, cz);
        if (c.families[family] !== undefined) continue;
        this.index(c, this.groupOf(family));
        return true;
      }
    }
    return false;
  }

  /** Everything of these families that is rooted in a square of 16 m: where, and how big. The same on every phone. */
  rooted({ cx, cz }: ObjectCellId, families: readonly ObjectFamily[]): readonly { readonly family: ObjectFamily; readonly wx: number; readonly wz: number; readonly size: number }[] {
    const c = this.cell(cx, cz);
    return families.flatMap((family) => {
      if (c.families[family] === undefined) this.index(c, this.groupOf(family));
      const { batch, items } = c.families[family] as FamilyIndex;
      return Array.from(items, (i) => ({ family, wx: batch.wx[i], wz: batch.wz[i], size: batch.size[i] }));
    });
  }

  private readonly groupOf = (family: ObjectFamily): readonly ObjectFamily[] => this.groups.find((group) => group.includes(family)) as readonly ObjectFamily[];

  /** Work ahead: a few families of one nearby square a frame, then the tiles round her. True if there was something to do. */
  prepare(at: WorldPoint): boolean {
    const near = 260;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const cx = Math.floor((at.wx + dx * near) / CELL_SPAN), cz = Math.floor((at.wz + dz * near) / CELL_SPAN);
        const c = this.cell(cx, cz);
        for (const group of this.groups) {
          if (c.families[group[0]] !== undefined) continue;
          this.index(c, group);
          return true;
        }
      }
    }
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const tx = Math.floor(at.wx / TILE) + dx, tz = Math.floor(at.wz / TILE) + dz;
        if (this.tiles.has(tileKey(tx, tz))) continue;
        this.tile(tx, tz);
        return true;
      }
    }
    return false;
  }

  /**
   * Ahead of her: the nearest plant within so many cm that isn't ready to be climbed yet is made so now, one in one go. True if there was one. The first question to a place unfolds whatever stands there all at once, so a leaf is never missing;
   * but a bush is a thousand plates, and several of them in the frame in which she comes up to them are to be felt.
   */
  unfolds({ wx, wz }: WorldPoint, within: number): boolean {
    let best: Plant | null = null, least = within;
    for (let tz = Math.floor((wz - within) / TILE); tz <= Math.floor((wz + within) / TILE); tz += 1) {
      for (let tx = Math.floor((wx - within) / TILE); tx <= Math.floor((wx + within) / TILE); tx += 1) {
        for (const p of this.tiles.get(tileKey(tx, tz)) ?? NONE) {
          if (p.list !== null) continue;
          const far = Math.hypot(p.wx - wx, p.wz - wz) - p.out;
          if (far >= least) continue;
          least = far;
          best = p;
        }
      }
    }
    if (best === null) return false;
    best.list = this.unfold(best);
    return true;
  }

  /** How many had to be unfolded by a question, for nobody had done it before. For tests. */
  late = 0;

  /** 0..1: how near a trunk or bush this is. The same on every phone and quality. */
  under(wx: number, wz: number): number {
    let most = 0;
    const cx = Math.floor(wx / CELL_SPAN), cz = Math.floor(wz / CELL_SPAN);
    const u = wx / CELL_SPAN - cx, v = wz / CELL_SPAN - cz;
    const edge = 160 / CELL_SPAN;
    for (let dz = v < edge ? -1 : 0; dz <= (v > 1 - edge ? 1 : 0); dz += 1) {
      for (let dx = u < edge ? -1 : 0; dx <= (u > 1 - edge ? 1 : 0); dx += 1) {
        const m = this.majorsOf(cx + dx, cz + dz);
        for (let i = 0; i < m.length; i += 3) most = Math.max(most, 1 - Math.hypot(wx - m[i], wz - m[i + 1]) / m[i + 2]);
      }
    }
    return Math.min(1, most * 1.4);
  }

  /** Trunks and bushes in a square: where, and how far their fallen leaves lie. */
  private majorsOf(cx: number, cz: number): Float64Array {
    const key = `${cx},${cz}`;
    let m = this.majors.get(key);
    if (m === undefined) {
      const p = populateCell({ cx, cz }, { seed: this.options.seed, habitatAt: this.options.habitatAt, families: ['tree', 'shrub'], cleared: this.options.cleared });
      const out: number[] = [];
      for (const family of ['tree', 'shrub'] as const) {
        const b = p.batches[family];
        for (let i = 0; i < b.count; i += 1) out.push(b.wx[i], b.wz[i], Math.min(160, family === 'tree' ? 50 + b.size[i] * 0.06 : 15 + b.size[i] * 0.5));
      }
      m = Float64Array.from(out);
      if (this.majors.size > 60) this.majors.clear();
      this.majors.set(key, m);
    }
    return m;
  }

  private cell(cx: number, cz: number): CellIndex {
    const key = cellKey({ cx, cz });
    let c = this.cells.get(key);
    if (c === undefined) {
      const id = { cx, cz };
      c = { id, up: this.upAt(cellCentre(id), HD_STEP), families: {} };
      this.cells.set(key, c);
    }
    return c;
  }

  private index(c: CellIndex, group: readonly ObjectFamily[]): void {
    const population = populateCell(c.id, { seed: this.options.seed, habitatAt: this.options.habitatAt, families: group, cleared: this.options.cleared });
    for (const family of group) c.families[family] = this.sorted(c, family, population.batches[family]);
  }

  /** One family of one square in bins, keeping only what is drawn close by, on every phone the same (`closeBy.ts`). */
  private sorted(c: CellIndex, family: ObjectFamily, batch: FamilyBatch): FamilyIndex {
    const limit = shareCloseBy(family, batch.count);
    const starts = new Uint16Array(BINS * BINS + 1);
    const binOf = (i: number): number => {
      const x = Math.min(BINS - 1, Math.max(0, Math.floor((batch.wx[i] - c.id.cx * CELL_SPAN) / BIN)));
      const z = Math.min(BINS - 1, Math.max(0, Math.floor((batch.wz[i] - c.id.cz * CELL_SPAN) / BIN)));
      return z * BINS + x;
    };
    let kept = 0;
    for (let i = 0; i < batch.count; i += 1) {
      if (batch.rank[i] >= limit) continue;
      starts[binOf(i) + 1] += 1;
      kept += 1;
    }
    for (let b = 0; b < BINS * BINS; b += 1) starts[b + 1] += starts[b];
    const fill = starts.slice();
    const items = new Uint16Array(kept);
    for (let i = 0; i < batch.count; i += 1) if (batch.rank[i] < limit) items[fill[binOf(i)]++] = i;
    return { batch, limit, starts, items };
  }

  /** The plants that might reach into a half-metre tile. */
  private tile(tx: number, tz: number): readonly Plant[] {
    const key = tileKey(tx, tz);
    let list = this.tiles.get(key);
    if (list !== undefined) return list;
    list = [];
    const x0 = tx * TILE, z0 = tz * TILE, x1 = x0 + TILE, z1 = z0 + TILE;
    for (const family of this.families) {
      const far = FARTHEST[family];
      const bx0 = Math.floor((x0 - far) / BIN), bx1 = Math.floor((x1 + far) / BIN), bz0 = Math.floor((z0 - far) / BIN), bz1 = Math.floor((z1 + far) / BIN);
      for (let bz = bz0; bz <= bz1; bz += 1) {
        for (let bx = bx0; bx <= bx1; bx += 1) {
          const cx = Math.floor(bx / BINS), cz = Math.floor(bz / BINS);
          const c = this.cell(cx, cz);
          if (c.families[family] === undefined) this.index(c, this.groupOf(family));
          const f = c.families[family] as FamilyIndex;
          const bin = (bz - cz * BINS) * BINS + bx - cx * BINS;
          for (let k = f.starts[bin]; k < f.starts[bin + 1]; k += 1) {
            const i = f.items[k];
            const wx = f.batch.wx[i], wz = f.batch.wz[i];
            const out = reachOf(family, f.batch.size[i], f.batch.girth[i]);
            const dx = Math.max(x0 - wx, 0, wx - x1), dz = Math.max(z0 - wz, 0, wz - z1);
            if (dx * dx + dz * dz > out * out) continue;
            const id = `${family}:${cx},${cz}:${i}`;
            let p = this.plants.get(id);
            if (p === undefined) {
              p = { family, cell: c, batch: f.batch, i, wx, wz, foot: this.options.baseHeight(world(wx, wz)), size: f.batch.size[i], out, list: null, asked: 0 };
              this.plants.set(id, p);
            }
            list.push(p);
          }
        }
      }
    }
    this.tiles.set(key, list);
    return list;
  }

  /** The way out of the survey's ground at a point, read this far to each side, as the renderer reads it. */
  private upAt(at: WorldPoint, step: number): PlantVector {
    const h = this.options.baseHeight;
    const gx = (h(world(at.wx - step, at.wz)) - h(world(at.wx + step, at.wz))) / (2 * step);
    const gz = (h(world(at.wx, at.wz - step)) - h(world(at.wx, at.wz + step))) / (2 * step);
    const l = Math.hypot(gx, 1, gz);
    return { x: gx / l, y: 1 / l, z: gz / l };
  }

  /** Turn one plant's drawn triangles into plates, where it stands. */
  private unfold(p: Plant): SolidList {
    const { family, batch, i } = p;
    const list = new SolidList();
    const variant = batch.variant[i];
    const t = plantTransformOf(
      { family, size: batch.size[i], variant, girth: batch.girth[i], spin: batch.spin[i], lean: batch.lean[i], leanDir: batch.leanDir[i] },
      { ground: GROWS_LIKE_GRASS.has(family) ? p.cell.up : this.upAt(world(p.wx, p.wz), CONTACT_STEP), cell: p.cell.up },
    );
    const shapes = this.options.shapes[family];
    const shape = shapes[whichShape(family, variant, shapes.length)];
    const seat = this.options.groundAt === undefined ? 0 : seatOf(family, t, p.wx, p.wz, p.foot, this.options.groundAt);
    const ox = p.wx + t.origin.x, oy = p.foot + t.origin.y + seat, oz = p.wz + t.origin.z;
    const xx = t.x.x * t.scaleX, xy = t.x.y * t.scaleX, xz = t.x.z * t.scaleX;
    const yx = t.y.x * t.scaleY, yy = t.y.y * t.scaleY, yz = t.y.z * t.scaleY;
    const zx = t.z.x * t.scaleZ, zy = t.z.y * t.scaleZ, zz = t.z.z * t.scaleZ;
    if (family === 'grass' && t.scaleX * 0.0655 < THREAD) {
      const r = Math.max(0.02, t.scaleX * 0.033);
      list.add({ shape: 'capsule', kind: 'plant', ax: ox, ay: oy, az: oz, bx: ox + yx, by: oy + yy, bz: oz + yz, ra: r, rb: r });
      return list;
    }
    const place = (from: Float32Array, o: number, into: number[]): void => {
      const a = from[o], b = from[o + 1], c = from[o + 2];
      into.push(ox + xx * a + yx * b + zx * c, oy + xy * a + yy * b + zy * c, oz + xz * a + yz * b + zz * c);
    };
    const v: number[] = [], m: number[] = [];
    for (let o = 0; o < shape.corners.length; o += 9) {
      v.length = 0;
      for (let k = 0; k < 9; k += 3) place(shape.corners, o + k, v);
      if (shape.cores === null || Number.isNaN(shape.cores[o])) {
        const plate = plateOf(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], SHEET, 0.5, shape.kind);
        if (plate !== null) list.add(plate);
        continue;
      }
      m.length = 0;
      for (let k = 0; k < 9; k += 3) place(shape.cores, o + k, m);
      // Which way is out, and how far in the middle is, measured square to the face.
      const ux = v[3] - v[0], uy = v[4] - v[1], uz = v[5] - v[2], wx = v[6] - v[0], wy = v[7] - v[1], wz = v[8] - v[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      let deep = Infinity, side = 0;
      for (let k = 0; k < 9; k += 3) {
        const d = (v[k] - m[k]) * nx + (v[k + 1] - m[k + 1]) * ny + (v[k + 2] - m[k + 2]) * nz;
        side += d;
        deep = Math.min(deep, Math.abs(d));
      }
      deep = Math.max(shape.leafy === true ? SHEET : 0.01, deep * shape.fill);
      const plate = side >= 0
        ? plateOf(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], deep, 1, shape.kind)
        : plateOf(v[0], v[1], v[2], v[6], v[7], v[8], v[3], v[4], v[5], deep, 1, shape.kind);
      if (plate !== null) list.add(plate);
    }
    return list;
  }

  /** The plant, stone or stick somebody at this place has her feet on, or null. `than`: farther off than this, cm, she is on something else. */
  underfoot(at: WorldPoint, height: number, than: number): { readonly batch: FamilyBatch; readonly i: number } | null {
    const { wx, wz } = at, x0 = wx - than, x1 = wx + than, z0 = wz - than, z1 = wz + than;
    let best: Plant | null = null, least = than;
    for (const p of this.tile(Math.floor(wx / TILE), Math.floor(wz / TILE))) {
      if (height > p.foot + p.size * 1.1 + 1 || Math.hypot(wx - p.wx, wz - p.wz) > p.out + than) continue;
      this.touched.length = 0;
      p.list ??= this.unfold(p);
      p.list.touching(x0, height - than, z0, x1, height + than, z1, this.touched);
      for (const s of this.touched) {
        const d = solidDistance(s, wx, height, wz, this.out);
        if (d >= least) continue;
        least = d;
        best = p;
      }
    }
    return best;
  }
  private readonly touched: Solid[] = [];
  private readonly out = v3();

  /** What stands within `reach` of a point, of these families. Only what is there on every phone, which is what can be climbed. */
  growing(at: WorldPoint, reach: number, families: ReadonlySet<string>): Growing[] {
    const out = new Map<Plant, Growing>();
    for (let tz = Math.floor((at.wz - reach) / TILE); tz <= Math.floor((at.wz + reach) / TILE); tz += 1) {
      for (let tx = Math.floor((at.wx - reach) / TILE); tx <= Math.floor((at.wx + reach) / TILE); tx += 1) {
        for (const p of this.tile(tx, tz)) {
          const { family, batch: b, i, wx, wz } = p;
          if (!families.has(family) || out.has(p) || Math.hypot(wx - at.wx, wz - at.wz) > reach) continue;
          out.set(p, {
            cell: p.cell.id, site: b.site[i], foot: p.foot, normals: { ground: GROWS_LIKE_GRASS.has(family) ? p.cell.up : this.upAt(world(wx, wz), CONTACT_STEP), cell: p.cell.up },
            source: { family, at: world(wx, wz), size: b.size[i], id: `${family}:${cellKey(p.cell.id)}:${b.site[i]}`, variant: b.variant[i], girth: b.girth[i], spin: b.spin[i], lean: b.lean[i], leanDir: b.leanDir[i] },
          });
        }
      }
    }
    return [...out.values()];
  }

  /** Where every plant of a family that can be climbed stands, within `reach` of a point. For tests. */
  standing(at: WorldPoint, reach: number, family: ObjectFamily): WorldPoint[] {
    const out = new Map<Plant, WorldPoint>();
    for (let tz = Math.floor((at.wz - reach) / TILE); tz <= Math.floor((at.wz + reach) / TILE); tz += 1) {
      for (let tx = Math.floor((at.wx - reach) / TILE); tx <= Math.floor((at.wx + reach) / TILE); tx += 1) {
        for (const p of this.tile(tx, tz)) if (p.family === family && Math.hypot(p.wx - at.wx, p.wz - at.wz) < reach) out.set(p, world(p.wx, p.wz));
      }
    }
    return [...out.values()];
  }

  /** Let go of what is far from here. */
  forget(wx: number, wz: number, also: WorldPoint | null = null): void {
    if (this.tiles.size > 160 || this.plants.size > 3000) {
      this.tiles.clear();
      this.plants.clear();
    }
    for (const [key, c] of this.cells) {
      const x = (c.id.cx + 0.5) * CELL_SPAN, z = (c.id.cz + 0.5) * CELL_SPAN, off = (cx: number, cz: number): number => Math.max(Math.abs(x - cx), Math.abs(z - cz));
      if (Math.min(off(wx, wz), also === null ? Infinity : off(also.wx, also.wz)) > CELL_SPAN * 2.6) this.cells.delete(key);
    }
  }

  /** The survey changed: every foot and tilt must be read again. */
  clear(): void {
    this.tiles.clear();
    this.plants.clear();
    this.cells.clear();
  }
}

const NONE: readonly Plant[] = Object.freeze([]);
const tileKey = (tx: number, tz: number): number => (tx + 1_048_576) * 4_194_304 + (tz + 1_048_576);

/** The same choice `WorldObjects.compose` makes. */
function whichShape(family: ObjectFamily, variant: number, count: number): number {
  if (family === 'grass') return variant === GRASS_SEED_HEAD ? 2 : variant === GRASS_BROAD ? 1 : 0;
  if (family === 'tree') return variant === TREE_PALM ? 2 : variant === TREE_SCRUB ? 1 : 0;
  if (family === 'stone') return variant & 1;
  return variant % count;
}
