/**
 * BUSHES, BROAD LEAVES AND CROWNS: plants made of leaves, each leaf a leaf.
 *
 * An ant stands on these and looks up through them, so a bush is a stem, the
 * limbs it forks into and the leaves on them, and not a green shape on a stick.
 * A crown is far over her head: it is clumps of foliage with sprays of leaves
 * standing out of them, so that against the sky its edge is a tree's edge.
 *
 * Everything is in the space its instance scales, foot at y = 0 (`plantTransform.ts`).
 * Each has a light form for when it is small on screen, of the same limbs in the
 * same places, so the one can take over from the other.
 *
 * All rolled from fixed seeds: every phone grows the same bush, and what is drawn
 * is what is climbed (`game/ground/plantShapes.ts` takes these very triangles).
 */
import * as THREE from 'three';
import { BROADLEAF_HALF_WIDTHS, BROADLEAF_RIB } from '../world/objects/plantTransform';
import { mulberry32 } from '../world/random';
import { Soup, STEM_BROWN, tube, turned, type P3, type RGB } from './soup';
import { unitTree, type Limb, type TreeShape } from './treeGeometry';

const plus = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Where on a bent line, 0..1: from `a`, drawn toward `b`, to `c`. */
const along = (a: P3, b: P3, c: P3, t: number): P3 => mix(mix(a, b, t), mix(b, c, t), t);
const UP: P3 = [0, 1, 0];
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Where what grows straight out of the ground begins, as a share of its height: a little under it. */
const ROOT = -0.04;

/** How wide a leaf is along its length, as a share of its widest: a stalk, a belly, a tip. */
const OUTLINE: readonly (readonly [number, number])[] = [[0, 0.1], [0.2, 0.6], [0.46, 1], [0.76, 0.78], [1, 0.05]];

/**
 * One leaf from its stalk at `foot`, setting off along `out` and bending down by `droop` of its length. `light`: a plain
 * four-cornered one.
 */
function leaf(soup: Soup, foot: P3, out: P3, length: number, width: number, droop: number, colour: RGB, light: boolean): void {
  const ahead = unit(out);
  // Across it is level, unless it stands straight up.
  const level = cross(ahead, UP), across = Math.hypot(...level) < 0.05 ? ([1, 0, 0] as const) : unit(level);
  const spot = (t: number): P3 => plus(plus(foot, ahead, length * t), UP, -droop * length * t * t);
  if (light) {
    const belly = spot(0.5), tip = spot(1);
    const l = plus(belly, across, -width / 2), r = plus(belly, across, width / 2);
    soup.tri(foot, r, l, colour, [[0, 0], [1, 0.5], [-1, 0.5]]);
    soup.tri(r, tip, l, colour, [[1, 0.5], [0, 1], [-1, 0.5]]);
    return;
  }
  const left: P3[] = [], right: P3[] = [], lit: P3[] = [];
  for (const [t, w] of OUTLINE) {
    const at = spot(t), half = (width / 2) * w;
    left.push(plus(at, across, -half));
    right.push(plus(at, across, half));
    lit.push(unit(cross(across, plus(ahead, UP, -2 * droop * t))));
  }
  soup.strip(left, right, colour, lit);
}

/** A limb of a bush, running out to nearly a point, so nobody walks in at its end. Its foot is in the stem. */
function limb(soup: Soup, points: readonly P3[], thick: number, sides: number): void {
  const n = points.length - 1;
  const rings: P3[][] = [], lit: P3[][] = [];
  for (let i = 0; i <= n; i += 1) {
    const ahead = unit(plus(points[Math.min(n, i + 1)], points[Math.max(0, i - 1)], -1));
    const side = unit(cross(ahead, Math.abs(ahead[1]) > 0.95 ? [1, 0, 0] : UP)), over = cross(side, ahead);
    const r = thick * (1 - 0.92 * (i / n) ** 2);
    const ring: P3[] = [], out: P3[] = [];
    for (let k = 0; k < sides; k += 1) {
      const a = (k / sides) * Math.PI * 2;
      const o = plus([side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a)], over, Math.sin(a));
      out.push(o);
      ring.push(plus(points[i], o, r));
    }
    rings.push(ring);
    lit.push(out);
  }
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < sides; k += 1) {
      const j = (k + 1) % sides;
      soup.quad(rings[i][k], rings[i + 1][k], rings[i + 1][j], rings[i][j], STEM_BROWN, undefined, [lit[i][k], lit[i + 1][k], lit[i + 1][j], lit[i][j]], [points[i], points[i + 1], points[i + 1], points[i]]);
    }
  }
}

/** The plant's own colour, a little lighter or darker and warmer or cooler. */
const tinted = (light: number, warm: number): RGB => [light * (0.94 + 0.2 * warm), light, light * (0.95 - 0.15 * warm)];

/** What makes one bush unlike another, in its own units. */
interface Bush {
  readonly seed: number;
  readonly limbs: number;
  /** Where the limbs leave the stem, lowest and highest. */
  readonly from: readonly [number, number];
  /** Where they end: how far out and how high, for the lowest and for the topmost. */
  readonly low: readonly [number, number];
  readonly top: readonly [number, number];
  /** How much a limb rises before it goes out, 0..1. */
  readonly rise: number;
  readonly thick: number;
  readonly leaf: readonly [number, number];
  readonly droop: number;
  /** Leaves on the way along a limb, and in the tuft at its end. */
  readonly on: number;
  readonly tuft: number;
}

const SHRUB: Bush = { seed: 0x5b12, limbs: 9, from: [0.14, 0.39], low: [0.37, 0.4], top: [0.07, 0.87], rise: 0.5, thick: 0.015, leaf: [0.23, 0.1], droop: 0.28, on: 6, tuft: 7 };
const COASTAL: Bush = { seed: 0xc0a5, limbs: 8, from: [0, 0.12], low: [0.76, 0.3], top: [0.2, 0.74], rise: 0.75, thick: 0.03, leaf: [0.36, 0.2], droop: 0.22, on: 5, tuft: 6 };

function bush(soup: Soup, b: Bush, light: boolean): void {
  const rand = mulberry32(b.seed);
  for (let i = 0; i < b.limbs; i += 1) {
    const t = i / (b.limbs - 1), turn = i * GOLDEN + (rand() - 0.5) * 0.7, reach = 0.88 + 0.12 * rand();
    const y0 = b.from[0] + (b.from[1] - b.from[0]) * t;
    // Round the outside of the bush from its skirt to its top.
    const out = (b.low[0] + (b.top[0] - b.low[0]) * t ** 1.6) * reach, high = b.low[1] + (b.top[1] - b.low[1]) * Math.sin((t * Math.PI) / 2);
    const foot: P3 = [0, y0, 0], end = turned([out, high, 0], turn), bend = turned([out * 0.45, y0 + (high - y0) * b.rise + 0.05, 0], turn);
    if (!light) limb(soup, [0, 0.35, 0.7, 1].map((s) => along(foot, bend, end, s)), b.thick, 4);
    else {
      // From far off a limb is a line, but without it the leaves hang in the air.
      const flat = turned([0, 0, b.thick * 0.8], turn), points = [0, 0.5, 1].map((s) => along(foot, bend, end, s));
      soup.strip(points.map((p, k) => plus(p, flat, k / 2 - 1)), points.map((p, k) => plus(p, flat, 1 - k / 2)), STEM_BROWN);
    }
    const ahead = unit(plus(end, bend, -1)), side = unit(cross(ahead, UP));
    // Leaves deep in the bush are in the others' shade.
    const shade = (s: number): number => 0.7 + 0.22 * s + 0.12 * high + 0.16 * (rand() - 0.5);
    const grow = (s: number, way: P3, size: number): void => {
      const big = size * (light ? 1.5 : 1);
      leaf(soup, along(foot, bend, end, s), way, b.leaf[0] * big, b.leaf[1] * big, b.droop * (0.6 + 0.8 * rand()), tinted(shade(s), rand()), light);
    };
    // One side and then the other on the way out. The rolls are the same for both forms, and the light one skips some.
    for (let k = 0; k < b.on; k += 1) {
      const s = 0.34 + (0.56 * k) / Math.max(1, b.on - 1), left = (k + i) % 2 === 0 ? 1 : -1, size = 0.72 + 0.35 * rand(), lift = 0.15 + 0.5 * rand();
      const way = unit(plus(plus(ahead, side, left * 1.3), UP, lift));
      if (!light || k % 3 === 1) grow(s, way, size);
    }
    const spin = rand() * 6.28;
    for (let k = 0; k < b.tuft; k += 1) {
      const a = spin + (k / b.tuft) * Math.PI * 2, size = 0.8 + 0.3 * rand(), lift = 0.25 + 0.4 * rand();
      const level = plus([Math.cos(a), 0, Math.sin(a)], ahead, 0.45);
      if (!light || k % 2 === 0) grow(1, unit(plus(level, UP, lift)), size);
    }
  }
}

/** A shrub: a short stem that forks, and leaves on every limb. Height 1, about `SHRUB_UNIT_WIDTH` across. */
export function shrubGeometry(light = false): THREE.BufferGeometry {
  const soup = new Soup();
  // An aphid counts on this stem being here (`plantSurface.ts`).
  tube(soup, light ? 3 : 5, 0, 0.4, 0.035, 0.025, STEM_BROWN);
  bush(soup, SHRUB, light);
  return soup.build();
}

/** The coastal spreader: runners from one root, up and over and out. Height about 1, `COASTAL_UNIT_SPREAD` across. */
export function coastalGeometry(light = false): THREE.BufferGeometry {
  const soup = new Soup();
  // The root its runners come from, a little under the ground, or an ant sees the whole plant floating.
  tube(soup, light ? 3 : 5, ROOT, 0.14, 0.045, 0.03, STEM_BROWN);
  bush(soup, COASTAL, light);
  return soup.build();
}

/** A broad-leaved ground plant: three wide leaves arching out from the foot, and two young ones between them. */
export function broadleafGeometry(light = false): THREE.BufferGeometry {
  const soup = new Soup();
  const rib = [[0, ROOT] as const, ...BROADLEAF_RIB], widths = [0.018, ...BROADLEAF_HALF_WIDTHS];
  const keep = light ? [0, 2, 4, 6, 8] : rib.map((_, i) => i);
  const one = (turn: number, size: number, stand: number, colour: RGB): void => {
    // Standing more upright, it goes less far out for the same length.
    const points = keep.map((i): P3 => [rib[i][0] * size * stand, rib[i][1] * (i === 0 ? 1 : size), 0]);
    const left: P3[] = [], right: P3[] = [], lit: P3[] = [];
    points.forEach((p, k) => {
      const half = widths[keep[k]] * size, a = points[Math.max(0, k - 1)], b = points[Math.min(points.length - 1, k + 1)];
      left.push(turned([p[0], p[1], -half], turn));
      right.push(turned([p[0], p[1], half], turn));
      lit.push(turned(unit([a[1] - b[1], b[0] - a[0], 0]), turn));
    });
    soup.strip(left, right, colour, lit);
  };
  for (let i = 0; i < 3; i += 1) one(i * ((2 * Math.PI) / 3) + 0.5, 1, 1, tinted(0.94 + 0.06 * i, 0.3 * i));
  if (!light) for (let i = 0; i < 2; i += 1) one(i * ((2 * Math.PI) / 3) + 0.5 + Math.PI / 3, 0.62 + 0.12 * i, 0.72, tinted(1.12, 0.7));
  return soup.build();
}

// ─── crowns ──────────────────────────────────────────────────────────

/** A number for a direction, the same wherever two faces meet: 0..1. */
const bump = (x: number, y: number, z: number, seed: number): number => 0.5 + 0.5 * Math.sin(x * 3.1 + seed) * Math.sin(y * 3.7 + seed * 1.7) * Math.cos(z * 2.9 + seed * 2.3);

/** How a spray of leaves stands out of a clump: its length and width as a share of the clump's. */
const SPRAY = [0.62, 0.27] as const;

/** One clump: a lumpy mass, darker underneath, with `sprays` of leaves standing out all round it. */
function clump(soup: Soup, ball: THREE.BufferGeometry, at: P3, r: number, squash: number, leafy: THREE.Color, sprays: number, seed: number, rand: () => number): void {
  const tone = 0.9 + 0.2 * rand();
  const shaded = (light: number): RGB => [leafy.r * tone * light, leafy.g * tone * light, leafy.b * tone * light];
  const p = ball.getAttribute('position');
  const corner = (i: number): { at: P3; lit: P3 } => {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), out = r * (0.44 + 0.36 * bump(x, y, z, seed));
    return { at: [at[0] + x * out, at[1] + y * out * squash, at[2] + z * out], lit: unit([x, y / squash, z]) };
  };
  for (let i = 0; i < p.count; i += 3) {
    const a = corner(i), b = corner(i + 1), c = corner(i + 2), up = (a.lit[1] + b.lit[1] + c.lit[1]) / 3;
    soup.tri(a.at, b.at, c.at, shaded(0.74 + 0.3 * up + 0.1 * (rand() - 0.5)), undefined, [a.lit, b.lit, c.lit]);
  }
  for (let k = 0; k < sprays; k += 1) {
    // Evenly over the whole of it, from the bottom up.
    const y = -0.85 + (1.75 * (k + 0.5)) / sprays, ring = Math.sqrt(Math.max(0, 1 - y * y)), a = k * GOLDEN + seed;
    const way: P3 = [Math.cos(a) * ring, y, Math.sin(a) * ring], from: P3 = [at[0] + way[0] * r * 0.5, at[1] + way[1] * r * 0.5 * squash, at[2] + way[2] * r * 0.5];
    const out = unit([way[0] + (rand() - 0.5) * 1.1, way[1] * squash + 0.1 + (rand() - 0.5) * 0.7, way[2] + (rand() - 0.5) * 1.1]);
    const size = r * (0.65 + 0.75 * rand());
    leaf(soup, from, out, size * SPRAY[0], size * SPRAY[1], 0.3, shaded(1.02 + 0.32 * y + 0.24 * (rand() - 0.5)), true);
  }
}

/** A palm's crown: fronds arching out from the top of the trunk, each a rib with leaflets hanging from both sides. */
function fronds(soup: Soup, at: P3, reach: number, leafy: THREE.Color, light: boolean, rand: () => number): void {
  const many = light ? 11 : 17;
  for (let i = 0; i < many; i += 1) {
    // The young ones stand up in the middle and the old ones hang.
    const age = i / (many - 1), turn = i * GOLDEN, rise = 0.95 - 1.15 * age, length = reach * (0.8 + 0.25 * rand());
    const out = unit(turned([1, rise, 0], turn)), across = unit(cross(out, UP));
    const spot = (t: number): P3 => plus(plus(at, out, length * t), UP, -length * (0.42 + 0.25 * age) * t * t);
    const tone = 0.95 - 0.25 * age + 0.12 * (rand() - 0.5), colour: RGB = [leafy.r * tone * (1 + 0.35 * age), leafy.g * tone, leafy.b * tone];
    const parts = light ? 3 : 5;
    const rib = Array.from({ length: parts + 1 }, (_, k) => spot(k / parts));
    const half = (k: number): number => length * (light ? 0.1 * Math.sin(Math.PI * Math.min(0.96, 0.12 + 0.84 * (k / parts))) : 0.008);
    soup.strip(rib.map((p, k) => plus(p, across, -half(k))), rib.map((p, k) => plus(p, across, half(k))), colour);
    if (light) continue;
    const pairs = 13;
    for (let k = 0; k < pairs; k += 1) {
      const t = 0.14 + (0.85 * k) / (pairs - 1), a = spot(t), b = spot(Math.min(1, t + 0.055)), ahead = unit(plus(b, a, -1));
      const long = length * 0.3 * Math.sin(Math.PI * (0.16 + 0.78 * t)) + length * 0.05;
      for (const side of [-1, 1]) {
        const way = unit(plus(plus(plus([0, 0, 0], across, side), ahead, 0.75), UP, -0.35 - 0.3 * age));
        const tip = plus(a, way, long);
        if (side < 0) soup.tri(a, b, tip, colour);
        else soup.tri(b, a, tip, colour);
      }
    }
  }
}

/** What stands on a tree's wood, on the unit tree (`treeGeometry.unitTree`). `light` is for a far one. */
export function crownGeometry(shape: TreeShape, seed: number, light: boolean): THREE.BufferGeometry {
  const { limbs, tufts, leaf: green } = unitTree(shape, seed);
  const soup = new Soup(), rand = mulberry32((seed ^ 0x1eaf) >>> 0);
  const leafy = new THREE.Color(green);
  const spot = (v: THREE.Vector3): P3 => [v.x, v.y, v.z];
  if (shape === 'palm') {
    fronds(soup, spot(tufts[0].at), tufts[0].r * 1.35, leafy, light, rand);
    return soup.build();
  }
  const ball = new THREE.IcosahedronGeometry(1, light ? 0 : 1), small = new THREE.IcosahedronGeometry(1, 0);
  tufts.forEach((t, i) => clump(soup, ball, spot(t.at), t.r * 1.85, 0.62, leafy, light ? 13 : 46, i * 1.9, rand));
  // Along each bough as well as at its end, or a crown is a handful of balls.
  if (!light) {
    const boughs = limbs.filter((l): l is Limb => l.order === 1);
    for (let i = 1; i < boughs.length; i += 3) clump(soup, small, spot(boughs[i].b), tufts[Math.floor(i / 3)].r * 1.4, 0.6, leafy, 26, 40 + i, rand);
  }
  ball.dispose();
  small.dispose();
  return soup.build();
}
