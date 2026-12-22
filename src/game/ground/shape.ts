/**
 * WHAT SORT OF GROUND IT IS, AND HOW IT RISES AND FALLS between the survey's
 * points: lumps, crumbs, sand ripples, up to 0.6 cm above the survey.
 *
 * Everything comes from the position alone: the habitat map says how sandy,
 * rocky or leafy a place is, and the repeating pictures in `tiles.ts`, laid at
 * several sizes and angles, give the shape. The paint (`paint.ts`) reads the
 * same pictures with the same numbers, so light and shade fall on the bumps
 * her feet feel.
 *
 * Pure. The server can ask it for heights.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { BEACH_CEILING, type Habitat } from '../../engine/world/habitat';
import type { SurfaceKind } from './surface';
import { LAYER, TILE_SIDE, tiles } from './tiles';

/** Nothing here ever rises more than this above the survey, cm. Plants are rooted in the survey and must sink in, not float. */
export const MAX_RISE = 0.6;

/** How one picture is laid on the island: how wide it is, cm, and how it is turned, radians. */
export interface Laying {
  readonly size: number;
  readonly turn: number;
}

/** Odd sizes and angles, so the repeats never line up. Two of each big one, swapped patch by patch. */
export const LAYINGS = Object.freeze({
  broadA: { size: 47, turn: 0.31 },
  broadB: { size: 29, turn: 2.04 },
  wind: { size: 113, turn: 0.31 },
  midA: { size: 31, turn: -0.72 },
  midB: { size: 37, turn: 1.21 },
  fine: { size: 5.5, turn: 0.5 },
  tiny: { size: 1.7, turn: 2.6 },
  patch: { size: 811, turn: 0.17 },
  far: { size: 6130, turn: 0.9 },
} satisfies Record<string, Laying>);

/** How tall each picture is on each sort of ground, cm. */
export const RISE = Object.freeze({
  soil: { broad: 0.38, mid: 0.36 },
  sand: { broad: 0.4, mid: 0.12 },
  rock: { broad: 0.34, mid: 0.26 },
  litter: { broad: 0.36, mid: 0.32 },
});

/** The habitat is read on a grid this wide, cm, and blended between. It changes over tens of metres. */
export const HABITAT_STEP = 400;
/** Grid points remembered each way: 256 m of ground. */
export const HABITAT_SIDE = 64;
const HMASK = HABITAT_SIDE - 1;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (lo: number, hi: number, v: number): number => {
  const t = clamp01((v - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};

/** The habitat as the ground sees it: shares of 0..1. */
export interface Recipe {
  readonly sand: number;
  readonly rock: number;
  readonly litter: number;
  /** Grass and low plants, which tint the ground from afar. */
  readonly cover: number;
  /** Kauaʻi's rusty dirt. */
  readonly red: number;
  readonly damp: number;
}

export function recipeOf(h: Habitat): Recipe {
  if (h.kind === 'sea') return { sand: 1, rock: 0, litter: 0, cover: 0, red: 0, damp: 0.6 };
  const beach = h.coast * (1 - smooth(0, BEACH_CEILING, h.elevation));
  // Blown sand reaches farther inland than the beach itself. What the survey calls bare by the sea is sand, not rock.
  const sand = clamp01(1.5 * beach + beach * h.bare);
  const bare = h.bare * (1 - sand);
  const litter = clamp01(1.15 * h.forest + 0.3 * h.shrub + 0.15 * h.wet) * (1 - 0.7 * bare);
  return {
    sand,
    rock: clamp01(bare * 1.1),
    litter,
    cover: clamp01(1.2 * h.grass + 0.7 * h.shrub + 0.8 * h.forest + 0.4 * h.wet) * (1 - 0.8 * bare),
    red: clamp01(smooth(1_500, 12_000, h.elevation) * (0.55 + 0.6 * bare) + 0.25 * bare),
    damp: clamp01(h.wet + 0.35 * h.forest + 0.2 * h.exposure),
  };
}

/** What a point is made of, worked out once and read by the things that lie there. */
export interface GroundSpot {
  /** Shares that add up to 1. */
  soil: number;
  sand: number;
  rock: number;
  litter: number;
  red: number;
  damp: number;
  cover: number;
  /** Two slow noises, 0..1: where things gather and where it's clear. */
  gather: number;
  vary: number;
  /** cm above the survey. */
  rise: number;
}

export const newSpot = (): GroundSpot => ({ soil: 1, sand: 0, rock: 0, litter: 0, red: 0, damp: 0, cover: 0, gather: 0, vary: 0, rise: 0 });

/** Turn a share into patches: where the noise is under it there is all of it, with a soft edge. */
export const patchy = (share: number, noise: number): number => clamp01((share * 1.4 - 0.2 - noise) * 2.8 + 0.5);

const TEXELS = TILE_SIDE * TILE_SIDE;
const TMASK = TILE_SIDE - 1;
const PER_BYTE = 1 / 255;
/** Whole tiles, enough to make any texel position on the island positive, less the half texel. */
const LIFT = 2 ** 27 - 0.5;
const laid = (l: Laying): readonly [number, number] => [(Math.cos(l.turn) / l.size) * TILE_SIDE, (Math.sin(l.turn) / l.size) * TILE_SIDE];
const [AC, AS] = laid(LAYINGS.broadA);
const [BC, BS] = laid(LAYINGS.broadB);
const [WC, WS] = laid(LAYINGS.wind);
const [MC, MS] = laid(LAYINGS.midA);
const [NC, NS] = laid(LAYINGS.midB);
const [PC, PS] = laid(LAYINGS.patch);

export class GroundShape {
  /** Sand, rock, litter, cover; then red, damp, 0, 0. The paint uploads this as it is. */
  readonly map = new Uint8Array(HABITAT_SIDE * HABITAT_SIDE * 8);
  private readonly keyX = new Int32Array(HABITAT_SIDE * HABITAT_SIDE).fill(0x7fffffff);
  private readonly keyZ = new Int32Array(HABITAT_SIDE * HABITAT_SIDE);
  /** Grows whenever a grid point is filled in, so the paint knows to upload. */
  filled = 0;
  private readonly data = tiles().data;

  // The four corners last blended: nearly every question is about the same square as the one before.
  private cellX = 0x7fffffff;
  private cellZ = 0;
  private readonly corner = new Float64Array(24);
  // What the last question found.
  private sand = 0;
  private rock = 0;
  private litter = 0;
  private soil = 1;
  private p0 = 0;
  private p1 = 0;
  private p2 = 0;
  private p3 = 0;
  private fx = 0;
  private fz = 0;

  constructor(private readonly habitatAt: (at: WorldPoint) => Habitat) {}

  /** Read the habitat at a grid point, once. Returns its slot. */
  node(ix: number, iz: number): number {
    const slot = (iz & HMASK) * HABITAT_SIDE + (ix & HMASK);
    if (this.keyX[slot] !== ix || this.keyZ[slot] !== iz) {
      const r = recipeOf(this.habitatAt(world(ix * HABITAT_STEP, iz * HABITAT_STEP)));
      const { map } = this;
      const o = slot * 4;
      map[o] = Math.round(r.sand * 255);
      map[o + 1] = Math.round(r.rock * 255);
      map[o + 2] = Math.round(r.litter * 255);
      map[o + 3] = Math.round(r.cover * 255);
      const t = HABITAT_SIDE * HABITAT_SIDE * 4 + o;
      map[t] = Math.round(r.red * 255);
      map[t + 1] = Math.round(r.damp * 255);
      this.keyX[slot] = ix;
      this.keyZ[slot] = iz;
      this.filled += 1;
    }
    return slot;
  }

  /** True when a grid point is already known. */
  knows(ix: number, iz: number): boolean {
    const slot = (iz & HMASK) * HABITAT_SIDE + (ix & HMASK);
    return this.keyX[slot] === ix && this.keyZ[slot] === iz;
  }

  private corners(ix: number, iz: number): void {
    const { corner, map } = this;
    for (let k = 0; k < 4; k += 1) {
      const slot = this.node(ix + (k & 1), iz + (k >> 1));
      const o = slot * 4, t = HABITAT_SIDE * HABITAT_SIDE * 4 + o;
      corner[k] = map[o] / 255;
      corner[4 + k] = map[o + 1] / 255;
      corner[8 + k] = map[o + 2] / 255;
      corner[12 + k] = map[o + 3] / 255;
      corner[16 + k] = map[t] / 255;
      corner[20 + k] = map[t + 1] / 255;
    }
    this.cellX = ix;
    this.cellZ = iz;
  }

  private blend(o: number): number {
    const { corner, fx, fz } = this;
    const top = corner[o] + (corner[o + 1] - corner[o]) * fx;
    const low = corner[o + 2] + (corner[o + 3] - corner[o + 2]) * fx;
    return top + (low - top) * fz;
  }

  /** The height byte of one picture at a texel position, blended, 0..1. */
  private read(layer: number, x: number, y: number): number {
    // Half a texel, because the graphics chip counts from texel centres.
    const px = x + LIFT, py = y + LIFT;
    const x0 = px | 0, y0 = py | 0;
    const tx = px - x0, ty = py - y0;
    const { data } = this;
    const base = layer * TEXELS;
    const r0 = base + (y0 & TMASK) * TILE_SIDE, r1 = base + ((y0 + 1) & TMASK) * TILE_SIDE;
    const c0 = x0 & TMASK, c1 = (x0 + 1) & TMASK;
    const a = data[((r0 + c0) << 2) + 2], b = data[((r0 + c1) << 2) + 2];
    const c = data[((r1 + c0) << 2) + 2], d = data[((r1 + c1) << 2) + 2];
    const top = a + (b - a) * tx;
    return (top + (c + (d - c) * tx - top) * ty) * PER_BYTE;
  }

  /** All four of the slow noises at once. */
  private noises(x: number, y: number): void {
    const px = x + LIFT, py = y + LIFT;
    const x0 = px | 0, y0 = py | 0;
    const tx = px - x0, ty = py - y0;
    const { data } = this;
    const r0 = LAYER.patch * TEXELS + (y0 & TMASK) * TILE_SIDE, r1 = LAYER.patch * TEXELS + ((y0 + 1) & TMASK) * TILE_SIDE;
    const c0 = x0 & TMASK, c1 = (x0 + 1) & TMASK;
    const a = (r0 + c0) << 2, b = (r0 + c1) << 2, c = (r1 + c0) << 2, d = (r1 + c1) << 2;
    const wd = tx * ty * PER_BYTE, wc = ty * PER_BYTE - wd, wb = tx * PER_BYTE - wd, wa = PER_BYTE - wb - wc - wd;
    this.p0 = data[a] * wa + data[b] * wb + data[c] * wc + data[d] * wd;
    this.p1 = data[a + 1] * wa + data[b + 1] * wb + data[c + 1] * wc + data[d + 1] * wd;
    this.p2 = data[a + 2] * wa + data[b + 2] * wb + data[c + 2] * wc + data[d + 2] * wd;
    this.p3 = data[a + 3] * wa + data[b + 3] * wb + data[c + 3] * wc + data[d + 3] * wd;
  }

  /** The shares at a point. */
  private mix(wx: number, wz: number): void {
    const gx = wx / HABITAT_STEP, gz = wz / HABITAT_STEP;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    if (ix !== this.cellX || iz !== this.cellZ) this.corners(ix, iz);
    this.fx = gx - ix;
    this.fz = gz - iz;
    this.noises(wx * PC + wz * PS, wz * PC - wx * PS);
    const rock = patchy(this.blend(4), this.p2);
    const sand = (1 - rock) * patchy(this.blend(0), this.p0);
    const litter = (1 - rock - sand) * patchy(this.blend(8), this.p1);
    this.rock = rock;
    this.sand = sand;
    this.litter = litter;
    this.soil = 1 - rock - sand - litter;
  }

  /** How far the ground stands above the survey, cm: 0 to MAX_RISE. */
  rise(wx: number, wz: number): number {
    this.mix(wx, wz);
    const { rock, sand, litter, soil } = this;
    const t = clamp01((this.p3 - 0.42) / 0.16);
    const m = t * t * (3 - 2 * t);
    const ax = wx * AC + wz * AS, ay = wz * AC - wx * AS;
    let broad = 0.62 * this.read(LAYER.lumps, ax, ay) + 0.38 * this.read(LAYER.lumps, wx * BC + wz * BS, wz * BC - wx * BS);
    let sum = broad * (soil * RISE.soil.broad + rock * RISE.rock.broad + litter * RISE.litter.broad);
    if (sand > 0) {
      broad = 0.8 * this.read(LAYER.ripples, wx * WC + wz * WS, wz * WC - wx * WS) + 0.2 * broad;
      sum += sand * RISE.sand.broad * broad;
    }
    if (m < 1) sum += (1 - m) * this.crumbs(wx * MC + wz * MS, wz * MC - wx * MS);
    if (m > 0) sum += m * this.crumbs(wx * NC + wz * NS, wz * NC - wx * NS);
    return Math.min(MAX_RISE, sum * (0.7 + 0.5 * this.p2));
  }

  private crumbs(x: number, y: number): number {
    let sum = 0;
    if (this.soil > 0) sum += this.soil * RISE.soil.mid * this.read(LAYER.midSoil, x, y);
    if (this.sand > 0) sum += this.sand * RISE.sand.mid * this.read(LAYER.midSand, x, y);
    if (this.rock > 0) sum += this.rock * RISE.rock.mid * this.read(LAYER.midRock, x, y);
    if (this.litter > 0) sum += this.litter * RISE.litter.mid * this.read(LAYER.midLitter, x, y);
    return sum;
  }

  /** Everything about a point. */
  spot(wx: number, wz: number, out: GroundSpot): GroundSpot {
    out.rise = this.rise(wx, wz);
    out.soil = this.soil;
    out.sand = this.sand;
    out.rock = this.rock;
    out.litter = this.litter;
    out.cover = this.blend(12);
    out.red = this.blend(16);
    out.damp = this.blend(20);
    out.gather = this.p1;
    out.vary = this.p3;
    return out;
  }

  kindAt(wx: number, wz: number): SurfaceKind {
    this.mix(wx, wz);
    if (this.rock > 0.5) return 'rock';
    return this.sand > 0.5 ? 'sand' : 'soil';
  }
}
