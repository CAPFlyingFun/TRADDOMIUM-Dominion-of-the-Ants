/**
 * THE GROUND SEEN FROM STRAIGHT ABOVE, worked out dot by dot from what the game knows of it already: the survey's heights, what
 * grows where, the same patches of sand, soil, rock and leaves she walks on, and the mounds of the nests. No picture is
 * shipped for it, for a picture would one day be of another island than the game's.
 *
 * Every size of map is painted by this, so its colours are the same on all of them: close by it is the ground itself, farther
 * out what grows on it, and the light falls from the north-west, as on maps ever since there have been any (v0's `islandRelief.ts`).
 *
 * It works in rows and stops after each, so that whoever wants a piece decides how long a frame may take over it.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Habitat } from '../../engine/world/habitat';
import { valueNoise } from '../../engine/world/random';
import { GroundShape, newSpot, recipeOf } from '../ground/shape';
import { WET_SAND } from '../settings';

export interface Land {
  /** The survey's own height, cm above the sea. */
  readonly heightAt: (at: WorldPoint) => number;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  /** How much higher a nest makes it. */
  readonly moundAt: (wx: number, wz: number) => number;
}

/** A square of ground: its north-west corner, how many dots to a side, and how many cm a dot is. */
export interface Piece {
  readonly wx: number;
  readonly wz: number;
  readonly side: number;
  readonly dot: number;
}

type Colour = readonly [number, number, number];

const SOIL: Colour = [141, 109, 76], RUST: Colour = [158, 93, 58], SAND: Colour = [222, 202, 160], WET: Colour = [158, 133, 98], ROCK: Colour = [128, 120, 110], LITTER: Colour = [124, 90, 56];
const GRASS: Colour = [128, 145, 72], SHRUB: Colour = [96, 122, 62], FOREST: Colour = [64, 98, 50];
const SHALLOW: Colour = [74, 146, 156], DEEP: Colour = [18, 54, 82];
/** The sea is as dark as it gets this deep, cm. */
const DARK = 9_000;
/** To this many cm a dot the ground is painted as she sees it, and from the second on as what grows there. */
const CLOSE = 20, FAR = 160;
/** From this many cm a dot on trees are no longer drawn one by one, and the wood is uneven instead: so wide are its crowns, cm, and so much lighter or darker one is than the next. */
const WOOD = Object.freeze({ from: 80, wide: 900, much: 0.5 });
/** How hard the light falls on a slope, close by and far off: a lump under her feet is little beside a mountain. And the most it can do. */
const LIGHT = [0.62, 0.24] as const, MOST = 0.5;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** What a place looks like from far up. */
export function landColour(h: Habitat, into: number[]): number[] {
  const { sand, rock, litter, cover, red } = recipeOf(h), soil = Math.max(0, 1 - sand - rock - litter), all = sand + rock + litter + soil, green = h.forest + h.shrub + h.grass + 1e-6;
  for (let c = 0; c < 3; c += 1) {
    const bare = (sand * SAND[c] + rock * (ROCK[c] + (RUST[c] - ROCK[c]) * red * 0.4) + litter * LITTER[c] + soil * (SOIL[c] + (RUST[c] - SOIL[c]) * red)) / all;
    const grown = (h.forest * FOREST[c] + h.shrub * SHRUB[c] + h.grass * GRASS[c]) / green;
    into[c] = bare + (grown - bare) * cover * 0.88;
  }
  return into;
}

export class GroundPainter {
  // One of its own: the one the ground is painted with holds only what is round her, and must not be led astray.
  private readonly shape: GroundShape;
  private readonly spot = newSpot();
  private heights = new Float32Array(0);
  private nodes = new Float32Array(0);

  constructor(private readonly land: Land) {
    this.shape = new GroundShape(land.habitatAt);
  }

  /**
   * Paints a piece into `out`, four bytes a dot, and hands over after each row. `grain`: a little lighter or darker by the place, for a
   * picture of its own to be laid over; it is told how much wood there is.
   */
  *paint({ wx, wz, side, dot }: Piece, out: Uint8ClampedArray, grain?: (x: number, y: number, cover: number) => number): Generator<void, void> {
    const { shape, spot, land } = this, far = clamp01((Math.log2(dot) - Math.log2(CLOSE)) / Math.log2(FAR / CLOSE)), light = LIGHT[0] + (LIGHT[1] - LIGHT[0]) * far;
    // What grows changes over tens of metres, so it is read at every so many dots and blended between.
    const stride = dot >= 640 ? 4 : dot >= 80 ? 8 : 16, across = side / stride + 1;
    if (this.nodes.length < across * across * 4) this.nodes = new Float32Array(across * across * 4);
    const { nodes } = this, colour = [0, 0, 0];
    for (let z = 0; z < across; z += 1) {
      for (let x = 0; x < across; x += 1) {
        const h = land.habitatAt(world(wx + x * stride * dot, wz + z * stride * dot)), o = (z * across + x) * 4;
        // A place in the sea lends the shore next to it its sand.
        landColour(h, colour);
        nodes[o] = colour[0];
        nodes[o + 1] = colour[1];
        nodes[o + 2] = colour[2];
        nodes[o + 3] = Math.min(1, h.forest + 0.4 * h.shrub);
      }
      if (z % 4 === 3) yield;
    }
    // The row before is kept, for the light is worked out from how much higher a dot is than its neighbours to the north and the west.
    if (this.heights.length < side + 1) this.heights = new Float32Array(side + 1);
    const { heights } = this, lift = (x: number, z: number): number => land.heightAt(world(x, z)) + (dot <= FAR ? land.moundAt(x, z) : 0) + (far < 1 ? shape.rise(x, z) * (1 - far) : 0);
    for (let x = 0; x <= side; x += 1) heights[x] = lift(wx + (x - 0.5) * dot, wz - 0.5 * dot);
    yield;
    for (let row = 0; row < side; row += 1) {
      const z = wz + (row + 0.5) * dot, v = row / stride, r0 = Math.floor(v), fv = v - r0;
      let west = lift(wx - 0.5 * dot, z);
      heights[0] = west;
      for (let col = 0; col < side; col += 1) {
        const x = wx + (col + 0.5) * dot, o = (row * side + col) * 4, base = land.heightAt(world(x, z));
        let red = 0, green = 0, blue = 0, here = base;
        const u = col / stride, c0 = Math.floor(u), fu = u - c0, n = (r0 * across + c0) * 4, s = n + across * 4;
        const wa = (1 - fu) * (1 - fv), wb = fu * (1 - fv), wc = (1 - fu) * fv, wd = fu * fv;
        if (far > 0) {
          red = (nodes[n] * wa + nodes[n + 4] * wb + nodes[s] * wc + nodes[s + 4] * wd) * far;
          green = (nodes[n + 1] * wa + nodes[n + 5] * wb + nodes[s + 1] * wc + nodes[s + 5] * wd) * far;
          blue = (nodes[n + 2] * wa + nodes[n + 6] * wb + nodes[s + 2] * wc + nodes[s + 6] * wd) * far;
        }
        if (far < 1) {
          shape.spot(x, z, spot);
          here += spot.rise * (1 - far);
          const { sand, rock, litter } = spot, rust = spot.soil * spot.red, soil = spot.soil - rust, near = (1 - far) * (0.9 + 0.2 * spot.vary), film = spot.cover * (1 - sand) * (0.12 + 0.3 * spot.gather), bare = near * (1 - film), grown = near * film;
          red += (soil * SOIL[0] + rust * RUST[0] + sand * SAND[0] + rock * ROCK[0] + litter * LITTER[0]) * bare + GRASS[0] * grown;
          green += (soil * SOIL[1] + rust * RUST[1] + sand * SAND[1] + rock * ROCK[1] + litter * LITTER[1]) * bare + GRASS[1] * grown;
          blue += (soil * SOIL[2] + rust * RUST[2] + sand * SAND[2] + rock * ROCK[2] + litter * LITTER[2]) * bare + GRASS[2] * grown;
        }
        if (dot <= FAR) here += land.moundAt(x, z);
        if (base <= 0) {
          // The shallows are most of what makes an island in the south seas look like one.
          const deep = Math.min(1, Math.sqrt(-base / DARK));
          red = SHALLOW[0] + (DEEP[0] - SHALLOW[0]) * deep;
          green = SHALLOW[1] + (DEEP[1] - SHALLOW[1]) * deep;
          blue = SHALLOW[2] + (DEEP[2] - SHALLOW[2]) * deep;
        } else {
          if (base < WET_SAND.top + WET_SAND.fade && dot <= CLOSE) {
            const wet = clamp01((WET_SAND.top + WET_SAND.fade - base) / WET_SAND.fade);
            red += (WET[0] - red) * wet;
            green += (WET[1] - green) * wet;
            blue += (WET[2] - blue) * wet;
          }
          const slope = (here - west + (here - heights[col + 1])) / dot;
          let lit = 1 + Math.max(-MOST, Math.min(MOST, slope * light));
          if (dot >= WOOD.from) {
            const wood = nodes[n + 3] * wa + nodes[n + 7] * wb + nodes[s + 3] * wc + nodes[s + 7] * wd;
            if (grain !== undefined) lit *= grain(col, row, wood);
            else if (wood > 0.05) lit *= 1 + (valueNoise(x / WOOD.wide, z / WOOD.wide, 7) - 0.5) * WOOD.much * wood;
          }
          red *= lit;
          green *= lit;
          blue *= lit;
        }
        heights[col + 1] = west = here;
        out[o] = red;
        out[o + 1] = green;
        out[o + 2] = blue;
        out[o + 3] = 255;
      }
      yield;
    }
  }
}
