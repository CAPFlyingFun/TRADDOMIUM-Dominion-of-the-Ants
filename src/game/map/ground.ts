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
 * EVERY DOT ANSWERS FOR ITS OWN PLACE and for nothing else, so two pieces that lie side by side meet without a seam.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Habitat } from '../../engine/world/habitat';
import { stableHash, valueNoise } from '../../engine/world/random';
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
const GRASS: Colour = [128, 145, 72], SHRUB: Colour = [96, 122, 62], FOREST: Colour = [64, 98, 50], CROWN: Colour = [55, 90, 41];
const SHALLOW: Colour = [74, 146, 156], DEEP: Colour = [18, 54, 82];
/** The sea is as dark as it gets this deep, cm. */
const DARK = 9_000;
/** To this many cm a dot the ground is painted patch by patch, and from the second on in one colour from here to there. */
const CLOSE = 10, FAR = 80;
/**
 * Close by the bare ground between the blades is what one sees, and from far up only what grows on it. That goes over from the first of these to the
 * second, cm a dot, a little with each size of piece: two sizes are often seen side by side, while she comes nearer or goes farther out.
 */
const BARE = 5, GROWN = 1_280;
/**
 * From `from` cm a dot on trees are no longer drawn one by one (`Tiles.ts`), and the wood is crowns that stand for them: one at the most every `apart` cm, half of it
 * as wide as from the first of those two in a thin wood to the second in a thick one, give or take a third. That is how many there are, and how big (`populate.ts`). From `sign` cm a dot on they would only be speckle, and each stands for several and is as much larger: a sign for a wood, fainter by `faint`.
 */
const WOOD = Object.freeze({ from: 60, apart: 940, wide: [150, 440] as const, sign: 200, faint: 0.6, light: 0.34, shade: 0.3 });
/** The survey's own step, cm. From so many cm a dot on the light is worked out over one of those, or the plates it is made of would show as steps. */
const STEP = 5_469, SMOOTH = 160;
/** What grows ends where the survey says so, on a square's straight side. So it is looked up a little beside the place, as many cm at the most, another way every so many cm. */
const STRAYS = 1_100, WINDS = 4_200;
/** What is green is a little lighter here and darker there, over so many cm, or all of it would be one flat colour from far off. */
const UNEVEN = [2_600, 11_000, 47_000] as const, TURNS = [[0.8, 0.6], [0.28, 0.96], [0.6, -0.8]] as const, MUCH = 0.2;
/** How hard the light falls on a slope, close by and far off: a lump under her feet is little beside a mountain. And the most it can do. */
const LIGHT = [0.62, 0.24] as const, MOST = 0.5;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** What a place looks like from far up, and in the next three what its patches come to if one stands before them. */
export function landColour(h: Habitat, into: number[]): number[] {
  const { sand, rock, litter, cover, red } = recipeOf(h), soil = Math.max(0, 1 - sand - rock - litter), all = sand + rock + litter + soil, green = h.forest + h.shrub + h.grass + 1e-6;
  for (let c = 0; c < 3; c += 1) {
    const rocky = rock * ROCK[c], lies = sand * SAND[c] + litter * LITTER[c] + soil * (SOIL[c] + (RUST[c] - SOIL[c]) * red), bare = (lies + rocky + rock * (RUST[c] - ROCK[c]) * red * 0.4) / all;
    const grown = (h.forest * FOREST[c] + h.shrub * SHRUB[c] + h.grass * GRASS[c]) / green, near = (lies + rocky) / all;
    into[c] = bare + (grown - bare) * cover * 0.88;
    into[c + 3] = near + (GRASS[c] - near) * cover * (1 - sand) * FILM;
  }
  return into;
}

/** How green a patch is made by what grows on it, thin and thick, and what that comes to. */
const THIN = 0.12, THICK = 0.3, FILM = THIN + THICK / 2;

export class GroundPainter {
  // One of its own: the one the ground is painted with holds only what is round her, and must not be led astray.
  private readonly shape: GroundShape;
  private readonly spot = newSpot();
  private heights = new Float32Array(0);
  private floors = new Float32Array(0);
  private nodes = new Float32Array(0);
  /** Of each dot: how much of it a crown covers, how light that is, and how much shade falls beside one. */
  private crowns = new Float32Array(0);

  constructor(private readonly land: Land) {
    this.shape = new GroundShape(land.habitatAt);
  }

  /**
   * Paints a piece into `out`, four bytes a dot, and hands over after each row. `grain`: a little lighter or darker by the place, for a
   * picture of its own to be laid over; it is told how much wood there is.
   */
  *paint({ wx, wz, side, dot }: Piece, out: Uint8ClampedArray, grain?: (x: number, y: number, cover: number) => number): Generator<void, void> {
    const { shape, spot, land } = this, far = clamp01((Math.log2(dot) - Math.log2(CLOSE)) / Math.log2(FAR / CLOSE)), light = LIGHT[0] + (LIGHT[1] - LIGHT[0]) * far, half = Math.max(STEP, dot) / 2, grown = clamp01(Math.log2(dot / BARE) / Math.log2(GROWN / BARE));
    // What grows changes over tens of metres, so it is read at every so many dots and blended between. One more all round, for a crown that reaches in.
    const stride = Math.min(side, dot >= 4_000 ? 4 : dot >= 320 ? 8 : dot >= 40 ? 16 : 32), across = side / stride + 3;
    if (this.nodes.length < across * across * 4) this.nodes = new Float32Array(across * across * 4);
    const { nodes } = this, colour = [0, 0, 0];
    for (let z = 0; z < across; z += 1) {
      for (let x = 0; x < across; x += 1) {
        const nx = wx + (x - 1) * stride * dot, nz = wz + (z - 1) * stride * dot, o = (z * across + x) * 4;
        const h = land.habitatAt(world(nx + (valueNoise(nx / WINDS, nz / WINDS, 91) - 0.5) * 2 * STRAYS, nz + (valueNoise(nx / WINDS, nz / WINDS, 92) - 0.5) * 2 * STRAYS));
        // A place in the sea lends the shore next to it its sand.
        landColour(h, colour);
        // What is to be added to the patches there still are: all of it if there are none.
        for (let c = 0; c < 3; c += 1) nodes[o + c] = colour[c] * grown + colour[c + 3] * (far - grown);
        nodes[o + 3] = Math.min(1, h.forest + 0.4 * h.shrub);
      }
      if (z % 4 === 3) yield;
    }
    const wooded = grain === undefined && dot >= WOOD.from, large = Math.max(1, 2 ** Math.ceil(Math.log2(dot / WOOD.sign))), faint = large === 1 ? 1 : WOOD.faint;
    if (wooded) yield* this.grow({ wx, wz, side, dot }, stride * dot, across, large);
    const { crowns } = this;
    // The row before is kept, for the light is worked out from how much higher a dot is than its neighbours to the north and the west.
    if (this.heights.length < side + 1) {
      this.heights = new Float32Array(side + 1);
      this.floors = new Float32Array(side + 1);
    }
    const { heights, floors } = this, lift = (x: number, z: number): number => land.heightAt(world(x, z)) + (dot <= FAR ? land.moundAt(x, z) : 0) + (far < 1 ? shape.rise(x, z) * (1 - far) : 0);
    for (let x = 0; x <= side; x += 1) {
      heights[x] = lift(wx + (x - 0.5) * dot, wz - 0.5 * dot);
      floors[x] = land.heightAt(world(wx + (x - 0.5) * dot, wz - 0.5 * dot));
    }
    yield;
    for (let row = 0; row < side; row += 1) {
      const z = wz + (row + 0.5) * dot, v = row / stride, r0 = Math.floor(v), fv = v - r0;
      let west = lift(wx - 0.5 * dot, z), beside = land.heightAt(world(wx - 0.5 * dot, z));
      heights[0] = west;
      floors[0] = beside;
      for (let col = 0; col < side; col += 1) {
        const x = wx + (col + 0.5) * dot, i = row * side + col, o = i * 4, base = land.heightAt(world(x, z));
        // How much of the dot is above the water. Without that the coast would be a flight of steps.
        const steep = (Math.abs(base - beside) + Math.abs(base - floors[col + 1])) * 0.75, dry = steep < 1e-6 ? +(base > 0) : clamp01(0.5 + base / steep);
        let red = 0, green = 0, blue = 0, here = base;
        if (dry > 0) {
          const u = col / stride, c0 = Math.floor(u), fu = u - c0, n = ((r0 + 1) * across + c0 + 1) * 4, s = n + across * 4;
          const wa = (1 - fu) * (1 - fv), wb = fu * (1 - fv), wc = (1 - fu) * fv, wd = fu * fv;
          red = nodes[n] * wa + nodes[n + 4] * wb + nodes[s] * wc + nodes[s + 4] * wd;
          green = nodes[n + 1] * wa + nodes[n + 5] * wb + nodes[s + 1] * wc + nodes[s + 5] * wd;
          blue = nodes[n + 2] * wa + nodes[n + 6] * wb + nodes[s + 2] * wc + nodes[s + 6] * wd;
          if (far < 1) {
            shape.spot(x, z, spot);
            here += spot.rise * (1 - far);
            const { sand, rock, litter } = spot, rust = spot.soil * spot.red, soil = spot.soil - rust, near = (1 - far) * (0.9 + 0.2 * spot.vary), film = spot.cover * (1 - sand) * (THIN + THICK * spot.gather), bare = near * (1 - film), blades = near * film;
            red += (soil * SOIL[0] + rust * RUST[0] + sand * SAND[0] + rock * ROCK[0] + litter * LITTER[0]) * bare + GRASS[0] * blades;
            green += (soil * SOIL[1] + rust * RUST[1] + sand * SAND[1] + rock * ROCK[1] + litter * LITTER[1]) * bare + GRASS[1] * blades;
            blue += (soil * SOIL[2] + rust * RUST[2] + sand * SAND[2] + rock * ROCK[2] + litter * LITTER[2]) * bare + GRASS[2] * blades;
          }
          if (dot <= FAR) here += land.moundAt(x, z);
          if (base < WET_SAND.top + WET_SAND.fade && dot <= CLOSE) {
            const wet = clamp01((WET_SAND.top + WET_SAND.fade - base) / WET_SAND.fade);
            red += (WET[0] - red) * wet;
            green += (WET[1] - green) * wet;
            blue += (WET[2] - blue) * wet;
          }
          const slope = dot < SMOOTH ? (here - west + (here - heights[col + 1])) / dot : (land.heightAt(world(x + half, z)) - land.heightAt(world(x - half, z)) + land.heightAt(world(x, z + half)) - land.heightAt(world(x, z - half))) / (half * 2);
          let lit = 1 + Math.max(-MOST, Math.min(MOST, slope * light));
          if (wooded || grain !== undefined) {
            const wood = nodes[n + 3] * wa + nodes[n + 7] * wb + nodes[s + 3] * wc + nodes[s + 7] * wd;
            if (grain !== undefined) {
              // As green as with the signs for a wood on it, or it would be another island than the one just before it.
              const covered = wood * WOOD.faint * 0.56;
              red += (CROWN[0] - red) * covered;
              green += (CROWN[1] - green) * covered;
              blue += (CROWN[2] - blue) * covered;
              lit *= grain(col, row, wood);
            } else {
              lit *= 1 + unevenAt(x, z, dot) * (0.35 + 0.65 * wood);
              const c = i * 3, covered = crowns[c] * faint, bright = 1 + crowns[c + 1] * faint, shaded = 1 - crowns[c + 2] * faint;
              red = red * shaded * (1 - covered) + CROWN[0] * bright * covered;
              green = green * shaded * (1 - covered) + CROWN[1] * bright * covered;
              blue = blue * shaded * (1 - covered) + CROWN[2] * bright * covered;
            }
          }
          red *= lit;
          green *= lit;
          blue *= lit;
        }
        if (dry < 1) {
          // The shallows are most of what makes an island in the south seas look like one.
          const deep = base >= 0 ? 0 : Math.min(1, Math.sqrt(-base / DARK));
          red = red * dry + (SHALLOW[0] + (DEEP[0] - SHALLOW[0]) * deep) * (1 - dry);
          green = green * dry + (SHALLOW[1] + (DEEP[1] - SHALLOW[1]) * deep) * (1 - dry);
          blue = blue * dry + (SHALLOW[2] + (DEEP[2] - SHALLOW[2]) * deep) * (1 - dry);
        }
        heights[col + 1] = west = here;
        floors[col + 1] = beside = base;
        out[o] = red;
        out[o + 1] = green;
        out[o + 2] = blue;
        out[o + 3] = 255;
      }
      yield;
    }
  }

  /** The crowns that stand for a wood, into `crowns`: each a round one with the light on its north-western side and its shade on the other. `far`: cm between two of the nodes. `large`: for so many trees, each way, one stands. */
  private *grow({ wx, wz, side, dot }: Piece, far: number, across: number, large: number): Generator<void, void> {
    if (this.crowns.length < side * side * 3) this.crowns = new Float32Array(side * side * 3);
    const { crowns, nodes } = this, { wide, light, shade } = WOOD, apart = WOOD.apart * large, long = side * dot, out = wide[1] * large * 1.33 * 1.4;
    crowns.fill(0, 0, side * side * 3);
    // In the same order for whoever paints the piece beside this one, for the later lies on the earlier.
    for (let cz = Math.floor((wz - out) / apart); cz <= Math.floor((wz + long + out) / apart); cz += 1) {
      for (let cx = Math.floor((wx - out) / apart); cx <= Math.floor((wx + long + out) / apart); cx += 1) {
        const x = (cx + stableHash(cx, cz, 71)) * apart, z = (cz + stableHash(cx, cz, 72)) * apart, u = Math.max(0, Math.min(across - 1.001, (x - wx) / far + 1)), v = Math.max(0, Math.min(across - 1.001, (z - wz) / far + 1));
        const c0 = Math.floor(u), r0 = Math.floor(v), fu = u - c0, fv = v - r0, n = (r0 * across + c0) * 4 + 3, s = n + across * 4;
        const wood = (nodes[n] * (1 - fu) + nodes[n + 4] * fu) * (1 - fv) + (nodes[s] * (1 - fu) + nodes[s + 4] * fu) * fv, dice = stableHash(cx, cz, 73);
        if (dice > wood) continue;
        const r = ((wide[0] + (wide[1] - wide[0]) * wood) * (0.67 + 0.66 * stableHash(cx, cz, 74)) * large) / dot, tone = (dice / Math.max(0.05, wood) - 0.5) * 0.24;
        const mx = (x - wx) / dot - 0.5, mz = (z - wz) / dot - 0.5, cast = r * 0.34, reach = r + cast + 1;
        for (let row = Math.max(0, Math.ceil(mz - r - 1)); row <= Math.min(side - 1, mz + reach); row += 1) {
          for (let col = Math.max(0, Math.ceil(mx - r - 1)); col <= Math.min(side - 1, mx + reach); col += 1) {
            const dx = col - mx, dz = row - mz, o = (row * side + col) * 3, on = clamp01(r - Math.sqrt(dx * dx + dz * dz) + 0.5);
            const under = clamp01(r - Math.hypot(dx - cast, dz - cast) + 0.5) * shade;
            crowns[o + 2] = Math.max(crowns[o + 2], under);
            crowns[o + 1] += (tone - ((dx + dz) / r) * light - crowns[o + 1]) * on - under * (1 - on) * crowns[o];
            crowns[o] += (1 - crowns[o]) * on;
          }
        }
      }
      yield;
    }
  }
}

/** How much lighter or darker, from three sizes of it, those that are more than a few dots wide. Each lies askew, or one would see the squares it is made of. */
function unevenAt(x: number, z: number, dot: number): number {
  let sum = 0;
  for (let k = 0; k < UNEVEN.length; k += 1) {
    const wide = UNEVEN[k], share = clamp01((wide / dot - 4) / 8);
    if (share > 0) sum += (valueNoise((x * TURNS[k][0] - z * TURNS[k][1]) / wide, (x * TURNS[k][1] + z * TURNS[k][0]) / wide, 81 + k) - 0.5) * share;
  }
  return sum * MUCH;
}
