/**
 * WHAT LIES ON THE GROUND: grains, crumbs, pebbles, seeds, twig bits, leaf
 * scraps and moss, from half a millimetre to three centimetres.
 *
 * Three sizes, each on its own grid of squares, because a grain only matters a
 * hand's breadth away and a pebble matters across the room. Every square is
 * worked out from its own address, so any phone can make any square in any
 * order and get the same things. What a square holds follows the ground it is
 * on: `shape.ts` says how sandy, stony or leafy each spot is.
 *
 * The drawn shape is the climbed shape: balls are ellipsoids, sticks are
 * capsules, scraps are thin plates, all from the numbers in `SquareOfThings`.
 *
 * Pure.
 */
import { stableSeed } from '../../engine/world/random';
import { newSpot, type GroundShape } from './shape';
import { SCRAPS } from './scraps';

export const BALL = 0;
export const STICK = 1;
/** Leaf scraps: SCRAP + which one (`scraps.ts`). */
export const SCRAP = 2;
/** The shoots on a moss cushion. The cushion itself is a ball. */
export const SHOOTS = 6;
/** Somebody has carried it off (`thingStore.ts`): nothing is drawn, climbed or shaded for it. */
export const GONE = 255;

/** What a ball or stick is made of; picks its grain in the picture. */
/**
 * Which laying of the ground this is. A saved world knows a pebble that was moved by its name, and the name only says
 * which one in which square: so this goes up by one whenever other things come to lie in a square, and what was moved
 * before that is back in its place. `tests/game/lay.test.ts` notices when it should have.
 */
export const LAY = 1;

export const LOOK = Object.freeze({ crumb: 0, grain: 1, stone: 2, seed: 3, moss: 4, wood: 5, straw: 6, leaf: 7, shell: 8, bark: 9, meat: 10 });

export interface SizeClass {
  /** cm between neighbouring places, and places along a square's side. */
  readonly pitch: number;
  readonly places: number;
  /** cm: no thing of this class is drawn farther than this. */
  readonly far: number;
  /** A thing is drawn out to this many times its own half-size. */
  readonly sight: number;
}

export const GRAINS = 0;
export const CRUMBS = 1;
export const BITS = 2;
export const CLASSES: readonly SizeClass[] = Object.freeze([
  { pitch: 0.55, places: 10, far: 13, sight: 210 },
  { pitch: 1.6, places: 10, far: 48, sight: 230 },
  { pitch: 8.5, places: 8, far: 260, sight: 260 },
]);

/** Numbers kept for each thing: three scaled axes and a middle, a colour, and four more (below). */
export const STRIDE = 19;
/** Where in a thing's numbers to find: how far it is seen, its look, the ground's height at its middle less its own, and a shape number. */
export const AT_SEEN = 15;
export const AT_LOOK = 16;
export const AT_FOOT = 17;
/** Balls: height above the ground, cm. Sticks: thick-end radius over length. Scraps: length, cm. */
export const AT_EXTRA = 18;

/** Everything in one square. Positions are from the square's corner and `level`, cm. */
export interface SquareOfThings {
  readonly x: number;
  readonly z: number;
  readonly level: number;
  readonly count: number;
  readonly form: Uint8Array;
  readonly data: Float32Array;
}

/** A stick's thin end over its thick end. */
export const STICK_TAPER = 0.72;

const linear = (hex: number): readonly [number, number, number] => {
  const one = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return [one(((hex >> 16) & 255) / 255), one(((hex >> 8) & 255) / 255), one((hex & 255) / 255)];
};
type RGB = readonly [number, number, number];
const EARTH_DARK = linear(0x3b291c), EARTH_LIGHT = linear(0x87674a);
const RED_DARK = linear(0x4e2415), RED_LIGHT = linear(0xa35d39);
const SAND: readonly RGB[] = [0xe6dcc4, 0xd0b890, 0xeee8da, 0xb0906a, 0x5f574d, 0xc7ae88, 0x9c8568, 0xdcd2bc].map(linear);
const STONE: readonly RGB[] = [0x6d6862, 0x8b8379, 0x55504b, 0x9c8f7c, 0x7a5a45, 0xa39d92].map(linear);
const SHELL: readonly RGB[] = [0xe9e2d4, 0xd8c8b2, 0xcdb39c].map(linear);
const WOOD: readonly RGB[] = [0x6a4e37, 0x8b6f52, 0x4b3728, 0xa08a6d].map(linear);
const STRAW: readonly RGB[] = [0xb89d63, 0xa1854d, 0xcdb988, 0x8a7a45].map(linear);
const LEAF: readonly RGB[] = [0x8a5a2e, 0x6e4424, 0xa87a40, 0x5a3a22, 0xb08d4f, 0x7a6a35].map(linear);
const SEED: readonly RGB[] = [0x9a7440, 0x5d3c22, 0xc0a066].map(linear);
const MOSS: readonly RGB[] = [0x4d5f22, 0x66782c, 0x3c4c1d].map(linear);

/** Which of `SCRAPS` is a gutter of bark rather than a leaf. */
const BARK_CURL = 3;

/** Dice that give the same throws for the same place. */
class Dice {
  private state = 0;
  start(seed: number): void {
    this.state = seed >>> 0;
  }
  /** 0..1 */
  roll(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  }
  between(a: number, b: number): number {
    return a + (b - a) * this.roll();
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.roll() * list.length)];
  }
}

const TAU = Math.PI * 2;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export class ThingMaker {
  private readonly dice = new Dice();
  private readonly spot = newSpot();
  private form: number[] = [];
  private data: number[] = [];
  private x0 = 0;
  private z0 = 0;
  private level = 0;
  // The tilted frame things are laid in: up is out of the ground.
  private ux = 0;
  private uy = 1;
  private uz = 0;

  constructor(
    private readonly shape: GroundShape,
    /** Survey plus bumps, cm. */
    private readonly heightAt: (wx: number, wz: number) => number,
    /** 0..1: how close a point is to a trunk or a bush, where more has fallen. */
    private readonly underPlants: (wx: number, wz: number) => number = () => 0,
  ) {}

  /** Everything of one size in the square at (ix, iz). */
  square(size: number, ix: number, iz: number): SquareOfThings {
    const c = CLASSES[size];
    const span = c.pitch * c.places;
    this.x0 = ix * span;
    this.z0 = iz * span;
    this.form = [];
    this.data = [];
    this.level = Math.round(this.heightAt(this.x0 + span / 2, this.z0 + span / 2));
    const { dice, spot } = this;
    for (let sz = 0; sz < c.places; sz += 1) {
      for (let sx = 0; sx < c.places; sx += 1) {
        dice.start(stableSeed(ix * c.places + sx, iz * c.places + sz, 0x6d00 + size * 97));
        const wx = this.x0 + (sx + dice.between(0.04, 0.96)) * c.pitch;
        const wz = this.z0 + (sz + dice.between(0.04, 0.96)) * c.pitch;
        this.shape.spot(wx, wz, spot);
        // Things gather in drifts and leave clear ways between.
        const under = size === GRAINS ? 0 : this.underPlants(wx, wz);
        const drift = clamp01(0.12 + 1.25 * smooth(0.28, 0.72, spot.gather) + under);
        if (size === GRAINS) this.grain(wx, wz, c);
        else if (size === CRUMBS) this.crumb(wx, wz, c, drift);
        else this.bit(wx, wz, c, drift, under);
      }
    }
    return { x: this.x0, z: this.z0, level: this.level, count: this.form.length, form: Uint8Array.from(this.form), data: Float32Array.from(this.data) };
  }

  private grain(wx: number, wz: number, c: SizeClass): void {
    const { dice, spot } = this;
    const chance = 0.9 * spot.sand + 0.8 * spot.soil + 0.35 * spot.rock + 0.5 * spot.litter;
    if (dice.roll() >= chance) return;
    const r = 0.028 + 0.085 * dice.roll() ** 2.2;
    if (dice.roll() < spot.sand + 0.12) this.ball(wx, wz, r, 0.9, 0.8, dice.between(0.2, 0.45), dice.pick(SAND), LOOK.grain, c);
    else this.ball(wx, wz, r, 0.85, 0.75, dice.between(0.2, 0.45), this.earth(), LOOK.crumb, c);
  }

  private crumb(wx: number, wz: number, c: SizeClass, drift: number): void {
    const { dice, spot } = this;
    if (dice.roll() >= 0.9 * drift) return;
    const t = dice.roll();
    if (t < spot.soil) {
      const which = dice.roll();
      if (which < 0.62) this.ball(wx, wz, 0.07 + 0.2 * dice.roll() ** 2, 0.85, 0.75, dice.between(0.2, 0.45), this.earth(), LOOK.crumb, c);
      else if (which < 0.76) this.ball(wx, wz, 0.08 + 0.16 * dice.roll() ** 2, 0.8, 0.65, dice.between(0.2, 0.45), dice.pick(STONE), LOOK.stone, c);
      else if (which < 0.93) this.stick(wx, wz, dice.between(0.6, 2.4), dice.between(0.018, 0.045), 1, dice.pick(STRAW), LOOK.straw, c);
      else this.ball(wx, wz, dice.between(0.1, 0.2), 0.5, 0.42, 0.2, dice.pick(SEED), LOOK.seed, c);
    } else if (t < spot.soil + spot.sand) {
      if (dice.roll() > 0.5) return;
      const which = dice.roll();
      if (which < 0.55) this.ball(wx, wz, 0.06 + 0.1 * dice.roll() ** 3, 0.85, 0.7, dice.between(0.3, 0.55), dice.pick(SAND), LOOK.grain, c);
      else if (which < 0.85) this.scrap(wx, wz, dice.between(0.35, 0.9), 2, 0.25, dice.pick(SHELL), c, LOOK.shell);
      else this.stick(wx, wz, dice.between(0.6, 2), dice.between(0.016, 0.03), 1, dice.pick(STRAW), LOOK.straw, c);
    } else if (t < spot.soil + spot.sand + spot.rock) {
      if (dice.roll() > 0.55) return;
      this.ball(wx, wz, 0.07 + 0.2 * dice.roll() ** 2, 0.75, 0.55, dice.between(0.2, 0.4), dice.pick(STONE), LOOK.stone, c);
    } else {
      const which = dice.roll();
      if (which < 0.42) this.scrap(wx, wz, dice.between(0.5, 1.3), Math.floor(dice.roll() * 4), 0.3, dice.pick(LEAF), c);
      else if (which < 0.78) this.stick(wx, wz, dice.between(0.6, 3), dice.between(0.018, 0.06), dice.roll() < 0.4 ? 2 : 1, dice.roll() < 0.5 ? dice.pick(WOOD) : dice.pick(STRAW), LOOK.straw, c);
      else if (which < 0.94) this.ball(wx, wz, 0.07 + 0.16 * dice.roll() ** 2, 0.85, 0.7, dice.between(0.2, 0.45), this.earth(), LOOK.crumb, c);
      else this.ball(wx, wz, dice.between(0.1, 0.22), 0.6, 0.5, 0.2, dice.pick(SEED), LOOK.seed, c);
    }
  }

  private bit(wx: number, wz: number, c: SizeClass, drift: number, under: number): void {
    const { dice, spot } = this;
    if (dice.roll() < 0.4 * clamp01(spot.damp * 1.3 - 0.15) * (1 - spot.sand) * drift) {
      this.moss(wx, wz, dice.between(0.45, 1.25), c);
      return;
    }
    if (dice.roll() >= 0.62 * drift) return;
    // Under a bush or a trunk it is mostly what fell from it.
    const t = dice.roll() * (1 - 0.6 * under);
    const fallen = 1 - spot.soil - spot.sand - spot.rock;
    if (t < fallen + 0.6 * under * (1 - fallen)) {
      if (dice.roll() < 0.58) this.scrap(wx, wz, dice.between(1.1, 3.4), Math.floor(dice.roll() * 4), 0.35, dice.pick(LEAF), c);
      else this.stick(wx, wz, dice.between(2, 9), dice.between(0.05, 0.24), dice.roll() < 0.6 ? 3 : 2, dice.pick(WOOD), LOOK.wood, c);
      return;
    }
    const size = 0.24 + 1.1 * dice.roll() ** 3;
    if (dice.roll() < spot.sand) {
      const which = dice.roll();
      if (which < 0.45) this.ball(wx, wz, size * 0.8, 0.85, 0.6, dice.between(0.25, 0.5), dice.roll() < 0.5 ? dice.pick(SHELL) : dice.pick(STONE), LOOK.stone, c);
      else if (which < 0.62) this.scrap(wx, wz, dice.between(0.8, 2), 3, 0.3, dice.pick(SHELL), c, LOOK.shell);
      else if (which < 0.85) this.stick(wx, wz, dice.between(2, 8), dice.between(0.05, 0.2), 2, dice.pick(WOOD), LOOK.wood, c);
      return;
    }
    if (dice.roll() < spot.rock) {
      this.ball(wx, wz, size * 1.1, 0.75, 0.55, dice.between(0.2, 0.45), dice.pick(STONE), LOOK.stone, c);
      return;
    }
    const which = dice.roll();
    if (which < 0.4) this.ball(wx, wz, size, 0.8, 0.62, dice.between(0.22, 0.5), dice.pick(STONE), LOOK.stone, c);
    else if (which < 0.62) this.ball(wx, wz, size * 0.75, 0.85, 0.72, dice.between(0.25, 0.45), this.earth(), LOOK.crumb, c);
    else if (which < 0.82) this.stick(wx, wz, dice.between(2, 8), dice.between(0.04, 0.17), dice.roll() < 0.5 ? 3 : 2, dice.pick(WOOD), LOOK.wood, c);
    else this.scrap(wx, wz, dice.between(1, 2.8), Math.floor(dice.roll() * 4), 0.35, dice.pick(LEAF), c);
  }

  private earth(): RGB {
    const { dice, spot } = this;
    const t = dice.roll(), red = spot.red;
    const mix = (k: 0 | 1 | 2): number => {
      const brown = EARTH_DARK[k] + (EARTH_LIGHT[k] - EARTH_DARK[k]) * t;
      const rust = RED_DARK[k] + (RED_LIGHT[k] - RED_DARK[k]) * t;
      return brown + (rust - brown) * red;
    };
    return [mix(0), mix(1), mix(2)];
  }

  /** The ground's own tilt under something this wide, plus a random lean. */
  private lieOn(wx: number, wz: number, wide: number, lean: number): void {
    const e = Math.max(0.12, wide);
    const gx = (this.heightAt(wx + e, wz) - this.heightAt(wx - e, wz)) / (2 * e) + this.dice.between(-lean, lean);
    const gz = (this.heightAt(wx, wz + e) - this.heightAt(wx, wz - e)) / (2 * e) + this.dice.between(-lean, lean);
    const l = 1 / Math.hypot(gx, 1, gz);
    this.ux = -gx * l;
    this.uy = l;
    this.uz = -gz * l;
  }

  /** Write one thing: X and Z axes at `spin` round the up axis, scaled. */
  private put(
    form: number, spin: number, wx: number, y: number, wz: number, sx: number, sy: number, sz: number,
    tint: RGB, shade: number, seen: number, look: number, foot: number, extra: number,
  ): void {
    const { ux, uy, uz } = this;
    let ax = Math.cos(spin), ay = 0, az = Math.sin(spin);
    const d = ax * ux + az * uz;
    ax -= ux * d;
    ay -= uy * d;
    az -= uz * d;
    const l = 1 / Math.hypot(ax, ay, az);
    ax *= l;
    ay *= l;
    az *= l;
    this.form.push(form);
    this.data.push(
      ax * sx, ay * sx, az * sx,
      ux * sy, uy * sy, uz * sy,
      (ay * uz - az * uy) * sz, (az * ux - ax * uz) * sz, (ax * uy - ay * ux) * sz,
      wx - this.x0, y - this.level, wz - this.z0,
      tint[0] * shade, tint[1] * shade, tint[2] * shade,
      seen, look, foot, extra,
    );
  }

  /** `r` is half its longest side; `wide` and `tall` are the other two against it; `sunk` is the share under the ground. */
  private ball(wx: number, wz: number, r: number, wide: number, tall: number, sunk: number, tint: RGB, look: number, c: SizeClass): void {
    const { dice } = this;
    const b = r * wide * dice.between(0.68, 1.12), h = r * tall * dice.between(0.62, 1.15);
    this.lieOn(wx, wz, r * 0.7, 0.25);
    const ground = this.heightAt(wx, wz);
    const y = ground + h * (1 - 2 * sunk);
    this.put(BALL, dice.roll() * TAU, wx, y, wz, r, h, b, tint, dice.between(0.75, 1.25), Math.min(c.far, r * c.sight), look, ground - y, h * 2 * (1 - sunk));
  }

  private moss(wx: number, wz: number, r: number, c: SizeClass): void {
    const { dice } = this;
    const tint = dice.pick(MOSS);
    const h = r * dice.between(0.4, 0.62);
    const spin = dice.roll() * TAU;
    this.lieOn(wx, wz, r, 0.05);
    const ground = this.heightAt(wx, wz);
    const y = ground - h * 0.15;
    const seen = Math.min(c.far, r * c.sight * 0.8);
    this.put(BALL, spin, wx, y, wz, r, h, r * 0.85, tint, 0.8, seen, LOOK.moss, ground - y, h);
    this.put(SHOOTS, spin, wx, y, wz, r, h, r * 0.85, tint, dice.between(0.9, 1.3), seen, LOOK.moss, ground - y, h);
  }

  /** Set down until a quarter of its corners are on the ground or in it: a curled leaf on its back, a flat one on its edges. */
  /** A bent sheet: a scrap of leaf, unless it is said to be something else. The last of the shapes is a curl of bark. */
  private scrap(wx: number, wz: number, long: number, which: number, lean: number, tint: RGB, c: SizeClass, look: number = which === BARK_CURL ? LOOK.bark : LOOK.leaf): void {
    const { dice } = this;
    this.lieOn(wx, wz, long * 0.4, lean);
    const spin = dice.roll() * TAU, wide = long * dice.between(0.85, 1.2), tall = long * dice.between(0.5, 1.1);
    const { ux, uy, uz } = this;
    // The same axes as `put`.
    let ax = Math.cos(spin), az = Math.sin(spin);
    const d = ax * ux + az * uz;
    let ay = -uy * d;
    ax -= ux * d;
    az -= uz * d;
    const l = 1 / Math.hypot(ax, ay, az);
    ax *= l;
    ay *= l;
    az *= l;
    const bx = ay * uz - az * uy, by = az * ux - ax * uz, bz = ax * uy - ay * ux;
    const { corners } = SCRAPS[which];
    const rests: number[] = [];
    for (let i = 0; i < corners.length; i += 3) {
      const x = corners[i] * wide, y = corners[i + 1] * tall, z = corners[i + 2] * long;
      rests.push(this.heightAt(wx + ax * x + ux * y + bx * z, wz + az * x + uz * y + bz * z) - (ay * x + uy * y + by * z));
    }
    rests.sort((p, q) => q - p);
    const y = rests[rests.length >> 2] - 0.015;
    this.put(SCRAP + which, spin, wx, y, wz, wide, tall, long, tint, dice.between(0.7, 1.3), Math.min(c.far, long * 0.32 * c.sight), look, this.heightAt(wx, wz) - y, long);
  }

  /** A lying stick of one to three straight pieces, each a tapering capsule, bedded into the ground where it's highest. */
  private stick(wx: number, wz: number, long: number, thick: number, pieces: number, tint: RGB, look: number, c: SizeClass): void {
    const { dice } = this;
    let heading = dice.roll() * TAU;
    const shade = dice.between(0.75, 1.25);
    const step = long / pieces;
    const seen = Math.min(c.far, Math.max(thick * 3, long * 0.14) * c.sight);
    let x = wx - Math.cos(heading) * long * 0.5, z = wz - Math.sin(heading) * long * 0.5;
    let r = thick;
    let y = this.heightAt(x, z) + r * 0.35;
    for (let k = 0; k < pieces; k += 1) {
      const nx = x + Math.cos(heading) * step, nz = z + Math.sin(heading) * step;
      // Lift or lower the far end until the piece just beds into the ground somewhere along it.
      let far = -Infinity;
      for (let t = 0.25; t <= 1; t += 0.25) {
        const ground = this.heightAt(x + (nx - x) * t, z + (nz - z) * t) + r * 0.3;
        far = Math.max(far, y + (ground - y) / t);
      }
      far = Math.min(far, y + step * 0.5);
      const dx = nx - x, dy = far - y, dz = nz - z;
      const l = Math.hypot(dx, dy, dz);
      // Up is along the stick here; the sides are any pair square to it.
      this.ux = dx / l;
      this.uy = dy / l;
      this.uz = dz / l;
      const mid = this.heightAt(x + dx * 0.5, z + dz * 0.5);
      this.put(STICK, heading + Math.PI / 2, x, y, z, r, l, r, tint, shade, seen, look, mid - y - dy * 0.5, r / l);
      x = nx;
      y = far;
      z = nz;
      r *= STICK_TAPER;
      heading += dice.between(-0.5, 0.5);
    }
  }
}

function smooth(lo: number, hi: number, v: number): number {
  const t = clamp01((v - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
}
