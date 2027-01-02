/**
 * THE JOINTS OF AN ANIMAL THAT FIGHTS BACK, as plain numbers: where each is just now, which way it is turned, and how much it is swollen. The skin hangs on them (`Drawn.ts`), and so do the places to hold on to, its
 * jaws and what of it is solid (`places.ts`). They all ask the same numbers, so an ant stands on what she sees.
 *
 * Everything is in the animal's own frame: +Z ahead, +Y up, +X to its left, the ground it stands on at 0, in cm, for one as big as the mean of its species. How big it is and where in the world is put on at the very end.
 *
 * A turn is `nod` (nose up), `turn` (to its left) and `tilt` (left side up), in radians, done in the order tilt, nod, turn.
 *
 * Pure.
 */

export interface JointPlan {
  readonly name: string;
  /** The joint it hangs on, by its number, always one before it. -1: the animal itself. */
  readonly on: number;
  /** Where it is while the animal stands, cm. */
  readonly at: readonly [number, number, number];
}

/** One leg: three pieces on three joints. The hip can turn any way, and the knee is always the highest. */
export interface LegPlan {
  /** Its first joint: the hip, and after it the knee and the ankle. */
  readonly joint: number;
  /** The joint of the body it hangs on, and where the hip is while the animal stands. */
  readonly on: number;
  readonly hip: readonly [number, number, number];
  /** From hip to knee, from knee to ankle, and from ankle to the tip of its foot, cm. */
  readonly long: readonly [number, number, number];
  /** Where its foot stands while nothing is the matter: to the left, and ahead. */
  readonly foot: readonly [number, number];
  /** How steep its last piece stands, radians over level. */
  readonly steep: number;
  /** 1 on its left, -1 on its right. */
  readonly side: 1 | -1;
  /** Which of the two sets of legs it steps with, and how much later than the others of that, as a share of a stride. */
  readonly set: 0 | 1;
  readonly late: number;
  /** How far the plane it bends in is turned over toward behind, rad. Left out: it stands upright, and the knee is over the line from hip to foot. A crab's legs and a cane spider's lie on their backs, with the knee behind and the foot ahead. */
  readonly bows?: number;
}

export class Rig {
  /** x, y, z of every joint. */
  readonly p: Float64Array;
  /** The three ways of every joint, one after another: its own x, y and z. */
  readonly r: Float64Array;
  /** How many times as wide, as high and as long as at rest what hangs on it is. */
  readonly s: Float64Array;

  constructor(readonly joints: readonly JointPlan[]) {
    const n = joints.length;
    this.p = new Float64Array(n * 3);
    this.r = new Float64Array(n * 9);
    this.s = new Float64Array(n * 3).fill(1);
    for (let j = 0; j < n; j += 1) {
      this.p.set(joints[j].at, j * 3);
      this.r[j * 9] = this.r[j * 9 + 4] = this.r[j * 9 + 8] = 1;
    }
  }

  /** Turn a joint of the body from how it is at rest, and move it by so much, both as seen from what it hangs on. What that is must be in its place already. */
  turn(j: number, nod: number, turn: number, tilt: number, x = 0, y = 0, z = 0): void {
    const { p, r, joints } = this, { on, at } = joints[j], o = j * 9, k = j * 3;
    const cn = Math.cos(nod), sn = Math.sin(nod), ct = Math.cos(turn), st = Math.sin(turn), cl = Math.cos(tilt), sl = Math.sin(tilt);
    // Its own three ways, seen from what it hangs on.
    const xx = ct * cl - st * sn * sl, xy = cn * sl, xz = -st * cl - ct * sn * sl;
    const yx = -ct * sl - st * sn * cl, yy = cn * cl, yz = st * sl - ct * sn * cl;
    const zx = st * cn, zy = sn, zz = ct * cn;
    if (on < 0) {
      r[o] = xx; r[o + 1] = xy; r[o + 2] = xz;
      r[o + 3] = yx; r[o + 4] = yy; r[o + 5] = yz;
      r[o + 6] = zx; r[o + 7] = zy; r[o + 8] = zz;
      p[k] = at[0] + x;
      p[k + 1] = at[1] + y;
      p[k + 2] = at[2] + z;
      return;
    }
    const a = on * 9, was = joints[on].at, dx = at[0] - was[0] + x, dy = at[1] - was[1] + y, dz = at[2] - was[2] + z;
    for (let c = 0; c < 3; c += 1) {
      const u = r[a + c], v = r[a + 3 + c], w = r[a + 6 + c];
      r[o + c] = u * xx + v * xy + w * xz;
      r[o + 3 + c] = u * yx + v * yy + w * yz;
      r[o + 6 + c] = u * zx + v * zy + w * zz;
      p[k + c] = p[on * 3 + c] + u * dx + v * dy + w * dz;
    }
  }

  /** Where a spot of the body is now that is at x, y, z while the animal stands. It goes with joint `j`, into `out` from `o` on. */
  carry(j: number, x: number, y: number, z: number, out: Float64Array, o = 0): void {
    const { p, r, s, joints } = this, a = j * 9, k = j * 3, { at } = joints[j], dx = (x - at[0]) * s[k], dy = (y - at[1]) * s[k + 1], dz = (z - at[2]) * s[k + 2];
    out[o] = p[k] + r[a] * dx + r[a + 3] * dy + r[a + 6] * dz;
    out[o + 1] = p[k + 1] + r[a + 1] * dx + r[a + 4] * dy + r[a + 7] * dz;
    out[o + 2] = p[k + 2] + r[a + 2] * dx + r[a + 5] * dy + r[a + 8] * dz;
  }

  /** The same for a spot told in the joint's own three ways, as those of a leg are. */
  spot(j: number, x: number, y: number, z: number, out: Float64Array, o = 0): void {
    const { p, r, s } = this, a = j * 9, k = j * 3, dx = x * s[k], dy = y * s[k + 1], dz = z * s[k + 2];
    out[o] = p[k] + r[a] * dx + r[a + 3] * dy + r[a + 6] * dz;
    out[o + 1] = p[k + 1] + r[a + 1] * dx + r[a + 4] * dy + r[a + 7] * dz;
    out[o + 2] = p[k + 2] + r[a + 2] * dx + r[a + 5] * dy + r[a + 8] * dz;
  }

  /** As it stands in another one. */
  copy(from: Rig): void {
    this.p.set(from.p);
    this.r.set(from.r);
    this.s.set(from.s);
  }
}

/** So near to straight no leg goes, a share of its first two pieces together. */
const STRETCHED = 0.997;
/** From this share of its whole length on its last piece gives way to the pull, and at the second it is in line with the rest. */
const GIVES = 0.8, IN_LINE = 0.99;
/**
 * A foot that comes in under its hip and past it, as those of a dead spider do, has no way out any more, or one that points across the body, and there the knee would snap over to the other side. So the nearer a foot is to its hip, the
 * more the way out is the leg's own side: so much of its first two pieces at the hip itself, and hardly any so far from it. And a leg that hangs down keeps its knee outside, by so much.
 */
const OWN_SIDE = 0.75, WITHIN = 0.65, OUTSIDE = 0.8;
/** An ankle keeps so many times the least there can be between it and its hip. */
const ROOM = 1.5;

/** Where the hip of a leg is just now, into `out` from `o` on. */
export function hipOf({ p, r, joints }: Rig, { on, hip }: LegPlan, out: Float64Array, o = 0): void {
  const was = joints[on].at, a = on * 9, q = on * 3, gx = hip[0] - was[0], gy = hip[1] - was[1], gz = hip[2] - was[2];
  out[o] = p[q] + r[a] * gx + r[a + 3] * gy + r[a + 6] * gz;
  out[o + 1] = p[q + 1] + r[a + 1] * gx + r[a + 4] * gy + r[a + 7] * gz;
  out[o + 2] = p[q + 2] + r[a + 2] * gx + r[a + 5] * gy + r[a + 8] * gz;
}
const root = new Float64Array(3);

/**
 * Bend a leg so that the tip of its foot is at x, y, z, or as near as it gets. The knee goes up and outward (`ux`, `uy`, `uz` is the way out of the body's back), and the last piece stands `steep` radians over level,
 * or past the upright and under the body. `bows`: how far the plane of the leg is turned over just now (`LegPlan.bows`). The body has to be in its place already. Returns how far the tip still is from there, cm.
 */
export function bendLeg(rig: Rig, leg: LegPlan, x: number, y: number, z: number, ux: number, uy: number, uz: number, steep: number, bows = leg.bows ?? 0): number {
  const { p, r } = rig, { joint: j, on, long: [a, b, c], side } = leg, h = j * 3, k = h + 3, e = h + 6, o = on * 9;
  hipOf(rig, leg, root);
  const hx = root[0], hy = root[1], hz = root[2];
  let wx = x - hx, wy = y - hy, wz = z - hz;
  const far = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1e-9, wu = wx * ux + wy * uy + wz * uz;
  // The way out to the foot, level with the body.
  let ox = wx - ux * wu, oy = wy - uy * wu, oz = wz - uz * wu;
  const own = side * OWN_SIDE * (a + b) * Math.exp(-(ox * ox + oy * oy + oz * oz) / (WITHIN * (a + b)) ** 2);
  ox += r[o] * own;
  oy += r[o + 1] * own;
  oz += r[o + 2] * own;
  const lean = ox * ux + oy * uy + oz * uz;
  ox -= ux * lean;
  oy -= uy * lean;
  oz -= uz * lean;
  const out = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1e-9;
  ox /= out;
  oy /= out;
  oz /= out;
  if (bows !== 0) {
    // Turned over: what is up for this leg is up and behind.
    const cb = Math.cos(bows), sb = Math.sin(bows) * side, bx = uy * oz - uz * oy, by = uz * ox - ux * oz, bz = ux * oy - uy * ox;
    ux = ux * cb + bx * sb;
    uy = uy * cb + by * sb;
    uz = uz * cb + bz * sb;
  }
  // From the tip up its last piece: steep over the ground, and the more in line with the whole leg the farther that is stretched.
  const pull = Math.min(1, Math.max(0, (far / (a + b + c) - GIVES) / (IN_LINE - GIVES))), cs = Math.cos(steep) * (1 - pull), sn = Math.sin(steep) * (1 - pull), fx = wx / far, fy = wy / far, fz = wz / far;
  let lx = ux * sn - ox * cs - fx * pull, ly = uy * sn - oy * cs - fy * pull, lz = uz * sn - oz * cs - fz * pull;
  const l = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1e-9;
  lx /= l;
  ly /= l;
  lz /= l;
  // Its ankle may be no farther from its hip than its first two pieces reach, and no nearer than they fold. So the last piece leans toward the hip or away from it as far as it has to: told by the angle at the tip.
  const least = Math.abs(a - b) * 1.05 + 1e-4, most = (a + b) * STRETCHED, sum = far * far + c * c, leans = -(lx * fx + ly * fy + lz * fz), to = Math.max(Math.min(leans, (sum - (least * ROOM) ** 2) / (2 * c * far)), Math.min(1, (sum - most * most) / (2 * c * far)));
  if (Math.abs(to - leans) > 1e-9) {
    let sx = lx + fx * leans, sy = ly + fy * leans, sz = lz + fz * leans, sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (sl < 1e-6) {
      // In line with the leg already: then it leans up.
      const on1 = ux * fx + uy * fy + uz * fz;
      sx = ux - fx * on1;
      sy = uy - fy * on1;
      sz = uz - fz * on1;
      sl = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1e-9;
    }
    const k1 = Math.max(-1, to), k2 = Math.sqrt(Math.max(0, 1 - k1 * k1)) / sl;
    lx = -fx * k1 + sx * k2;
    ly = -fy * k1 + sy * k2;
    lz = -fz * k1 + sz * k2;
  }
  wx += lx * c;
  wy += ly * c;
  wz += lz * c;
  const reach = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1e-9, d = Math.min(most, Math.max(least, reach));
  wx /= reach;
  wy /= reach;
  wz /= reach;
  // The knee: out of the line from hip to ankle, up and outward.
  const up = ux * wx + uy * wy + uz * wz, hangs = up < 0 ? OUTSIDE * up * up : 0, vx = ux + ox * hangs, vy = uy + oy * hangs, vz = uz + oz * hangs, on1 = vx * wx + vy * wy + vz * wz;
  let kx = vx - wx * on1, ky = vy - wy * on1, kz = vz - wz * on1, kl = Math.sqrt(kx * kx + ky * ky + kz * kz);
  if (kl < 0.12) {
    // Nearly straight up or down: there the way out says which way the knee goes.
    const share = 1 - kl / 0.12, io = ox * wx + oy * wy + oz * wz, sign = up < 0 ? 1 : -1;
    kx += (ox - wx * io) * share * sign;
    ky += (oy - wy * io) * share * sign;
    kz += (oz - wz * io) * share * sign;
    kl = Math.sqrt(kx * kx + ky * ky + kz * kz) || 1e-9;
  }
  kx /= kl;
  ky /= kl;
  kz /= kl;
  const along = (a * a + d * d - b * b) / (2 * d), off = Math.sqrt(Math.max(0, a * a - along * along));
  p[h] = hx;
  p[h + 1] = hy;
  p[h + 2] = hz;
  p[k] = hx + wx * along + kx * off;
  p[k + 1] = hy + wy * along + ky * off;
  p[k + 2] = hz + wz * along + kz * off;
  p[e] = hx + wx * d;
  p[e + 1] = hy + wy * d;
  p[e + 2] = hz + wz * d;
  // All three pieces bend in one plane, and this stands square on it.
  const nx = ky * wz - kz * wy, ny = kz * wx - kx * wz, nz = kx * wy - ky * wx;
  layPiece(r, j, p[k] - p[h], p[k + 1] - p[h + 1], p[k + 2] - p[h + 2], nx, ny, nz);
  layPiece(r, j + 1, p[e] - p[k], p[e + 1] - p[k + 1], p[e + 2] - p[k + 2], nx, ny, nz);
  layPiece(r, j + 2, -lx, -ly, -lz, nx, ny, nz);
  const tx = p[e] - lx * c - x, ty = p[e + 1] - ly * c - y, tz = p[e + 2] - lz * c - z;
  return Math.sqrt(tx * tx + ty * ty + tz * tz);
}

/** Its own z along the piece, x square on the plane it bends in, and y out of the bend. */
export function layPiece(r: Float64Array, j: number, zx: number, zy: number, zz: number, nx: number, ny: number, nz: number): void {
  const o = j * 9, l = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1e-9;
  zx /= l;
  zy /= l;
  zz /= l;
  // Square to the piece in earnest, for the last one may be a little out of the plane.
  const d = nx * zx + ny * zy + nz * zz;
  let x = nx - zx * d, y = ny - zy * d, z = nz - zz * d;
  const m = Math.sqrt(x * x + y * y + z * z) || 1e-9;
  x /= m;
  y /= m;
  z /= m;
  r[o] = x;
  r[o + 1] = y;
  r[o + 2] = z;
  r[o + 3] = zy * z - zz * y;
  r[o + 4] = zz * x - zx * z;
  r[o + 5] = zx * y - zy * x;
  r[o + 6] = zx;
  r[o + 7] = zy;
  r[o + 8] = zz;
}

/** Its joints as it stands still on level ground: what its skin is made on, and what every turn is counted from. `sole`: how high the end of the bone in a foot is over the ground. */
export function standing(joints: readonly JointPlan[], legs: readonly LegPlan[], sole: number): Rig {
  const rig = new Rig(joints);
  for (const leg of legs) bendLeg(rig, leg, leg.foot[0], sole, leg.foot[1], 0, 1, 0, leg.steep);
  return rig;
}
