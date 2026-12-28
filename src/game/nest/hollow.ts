/**
 * THE HOLLOW OF A NEST: from a point, how far is the nearest wall, and which way
 * is it? Tunnels are round bars, rooms are flattened balls with a level floor,
 * and where two of them meet the edge between them is rounded off. The store has a shallow
 * basin in its floor besides, and round that the floor is smooth, for water lies level.
 *
 * What she walks on, what the camera keeps clear of and what is drawn are all
 * this one answer.
 *
 * Every question looks only at the few pieces near it: space is cut into cubes,
 * and each keeps a list of what comes near, made the first time it is asked for.
 *
 * Pure.
 */
import { set, v3, type Vec3 } from '../vec';
import type { Basin, NestPlan } from './plan';

/** A cube's side, and how far beyond it a wall is still found, cm. Farther than that from any hollow, the answer is only "at least so far". */
const CUBE = 4;
export const FAR = 4;
/** How widely the edge between two hollows is rounded, cm. */
const JOIN = 1.5;
/** The same at the rim of the basin; and from its rim on so far there are no lumps, and all of them from so far on, cm. */
const BRIM = 0.5, LEVEL = 0.35, LEVEL_TO = 1.4;
/** The floor is built up level round the basin, where a tunnel has worn it down, and falls off again so steeply beyond that. */
const BANK = 0.45;
/** How a room's wall turns into its floor. */
const SKIRT = 1.4;

/** How far the walls swell and how high their lumps are, cm; none so near a mouth, and all of it from so far on. */
const SWELL = 0.24, LUMP = 0.1, CALM = 5, CALM_TO = 9;

/** One short piece of a tunnel: from, how far along x, y and z, half as wide there and at its end, over its length squared. */
const BAR = 9;

interface Near {
  /** By tunnel: which one, and where its pieces near here begin. */
  readonly bars: readonly { readonly tunnel: number; readonly pieces: readonly number[] }[];
  readonly rooms: readonly number[];
}

const g = v3();
const NOTHING: Near = { bars: [], rooms: [] };

export class Hollow {
  private readonly bars: Float64Array;
  private readonly tunnelOf: number[] = [];
  /** By room: where, how wide and high, and its floor. */
  private readonly rooms: Float64Array;
  private readonly cubes = new Map<number, Near>();
  private lastKey = -1;
  private last: Near = NOTHING;
  // The answer in the making.
  private d = Infinity;
  private ox = 0;
  private oy = 1;
  private oz = 0;
  /** Of a tunnel that is still being dug: the last of its pieces that there is, and how much of that. */
  private ends = Infinity;
  private share = 1;
  /** The box it all lies in, walls included. */
  readonly low = v3(Infinity, Infinity, Infinity);
  readonly high = v3(-Infinity, -Infinity, -Infinity);

  constructor(readonly plan: NestPlan) {
    const { low, high } = this, bars: number[] = [];
    const take = (x: number, y: number, z: number, rx: number, ry: number): void => {
      set(low, Math.min(low.x, x - rx), Math.min(low.y, y - ry), Math.min(low.z, z - rx));
      set(high, Math.max(high.x, x + rx), Math.max(high.y, y + ry), Math.max(high.z, z + rx));
    };
    plan.tunnels.forEach(({ points, radii }, t) => {
      points.forEach((p, i) => {
        take(p.x, p.y, p.z, radii[i] + 1, radii[i] + 1);
        const q = points[i + 1];
        if (q === undefined) return;
        const x = q.x - p.x, y = q.y - p.y, z = q.z - p.z;
        bars.push(p.x, p.y, p.z, x, y, z, radii[i], radii[i + 1] - radii[i], 1 / Math.max(1e-9, x * x + y * y + z * z));
        this.tunnelOf.push(t);
      });
    });
    for (const r of plan.rooms) take(r.at.x, r.at.y, r.at.z, r.wide + 1, r.high + 1);
    this.bars = new Float64Array(bars);
    this.rooms = new Float64Array(plan.rooms.flatMap((r) => [r.at.x, r.at.y, r.at.z, r.wide, r.high, r.floor]));
  }

  /** Its first tunnel is dug only so far from where it begins, cm, and ends there in the round. All of it: Infinity. */
  openTo(far: number): void {
    const { bars } = this;
    this.ends = Infinity;
    this.share = 1;
    let left = far;
    for (let i = 0; i < this.tunnelOf.length && this.tunnelOf[i] === 0; i += 1) {
      const long = Math.sqrt(1 / bars[i * BAR + 8]);
      if (left < long) {
        this.ends = i * BAR;
        this.share = Math.max(0, left / long);
        return;
      }
      left -= long;
    }
  }

  private near(x: number, y: number, z: number): Near {
    const ix = Math.floor(x / CUBE) + 64, iy = Math.floor(y / CUBE) + 64, iz = Math.floor(z / CUBE) + 64;
    if (ix < 0 || iy < 0 || iz < 0 || ix > 127 || iy > 127 || iz > 127) return NOTHING;
    const key = (ix * 128 + iy) * 128 + iz;
    if (key === this.lastKey) return this.last;
    let near = this.cubes.get(key);
    if (near === undefined) {
      near = this.collect((ix - 63.5) * CUBE, (iy - 63.5) * CUBE, (iz - 63.5) * CUBE);
      this.cubes.set(key, near);
    }
    this.lastKey = key;
    this.last = near;
    return near;
  }

  private collect(x: number, y: number, z: number): Near {
    // From the cube's middle to its farthest corner, and as far again as an answer reaches.
    const reach = CUBE * 0.5 * Math.sqrt(3) + FAR, byTunnel = new Map<number, number[]>(), rooms: number[] = [];
    this.tunnelOf.forEach((tunnel, i) => {
      if (this.bar(i * BAR, x, y, z, g) > reach) return;
      const pieces = byTunnel.get(tunnel) ?? [];
      pieces.push(i * BAR);
      byTunnel.set(tunnel, pieces);
    });
    for (let o = 0; o < this.rooms.length; o += 6) {
      const r = this.rooms, dx = Math.max(0, Math.hypot(x - r[o], z - r[o + 2]) - r[o + 3]), dy = Math.max(0, Math.abs(y - r[o + 1]) - r[o + 4]);
      if (Math.hypot(dx, dy) <= reach) rooms.push(o);
    }
    return byTunnel.size === 0 && rooms.length === 0 ? NOTHING : { bars: [...byTunnel].map(([tunnel, pieces]) => ({ tunnel, pieces })), rooms };
  }

  /** `most`: only so much of it is there. */
  private bar(o: number, x: number, y: number, z: number, out: Vec3, most = 1): number {
    const b = this.bars, px = x - b[o], py = y - b[o + 1], pz = z - b[o + 2], dx = b[o + 3], dy = b[o + 4], dz = b[o + 5];
    const t = Math.min(most, Math.max(0, (px * dx + py * dy + pz * dz) * b[o + 8]));
    const ax = px - dx * t, ay = py - dy * t, az = pz - dz * t, d = Math.sqrt(ax * ax + ay * ay + az * az), k = d > 1e-9 ? 1 / d : 0;
    set(out, ax * k, ay * k, az * k);
    return d - b[o + 6] - b[o + 7] * t;
  }

  private room(o: number, x: number, y: number, z: number, out: Vec3): number {
    const r = this.rooms, wide = r[o + 3], high = r[o + 4], px = (x - r[o]) / wide, py = (y - r[o + 1]) / high, pz = (z - r[o + 2]) / wide;
    const k0 = Math.sqrt(px * px + py * py + pz * pz), gx = px / wide, gy = py / high, gz = pz / wide, k1 = Math.sqrt(gx * gx + gy * gy + gz * gz);
    let d = -high;
    if (k1 > 1e-9) {
      d = (k0 * (k0 - 1)) / k1;
      set(out, gx / k1, gy / k1, gz / k1);
    } else set(out, 0, -1, 0);
    // The floor cuts it off level.
    const under = r[o + 5] - y, h = Math.min(1, Math.max(0, 0.5 + (0.5 * (under - d)) / SKIRT));
    set(out, out.x * (1 - h), out.y * (1 - h) - h, out.z * (1 - h));
    return d + (under - d) * h + SKIRT * h * (1 - h);
  }

  /** The basin: how far off its wall is, with the way out of it in `out`; a ball as flat as it is shallow, half of it over the floor. */
  private basin({ at, wide, deep }: Basin, x: number, y: number, z: number, out: Vec3): number {
    const px = (x - at.x) / wide, py = (y - at.y) / deep, pz = (z - at.z) / wide, k0 = Math.sqrt(px * px + py * py + pz * pz), gx = px / wide, gy = py / deep, gz = pz / wide, k1 = Math.sqrt(gx * gx + gy * gy + gz * gz);
    if (k1 < 1e-9) {
      set(out, 0, -1, 0);
      return -deep;
    }
    set(out, gx / k1, gy / k1, gz / k1);
    return (k0 * (k0 - 1)) / k1;
  }

  /** The floor built up round the basin: a low, flat heap of soil, rounded off against what there is so far. */
  private bank({ at, wide }: Basin, x: number, y: number, z: number): void {
    const px = x - at.x, pz = z - at.z, r = Math.hypot(px, pz), past = r - wide - LEVEL, steep = past > 0 ? BANK : 0, k = 1 / Math.hypot(1, steep);
    const e = (at.y - Math.max(0, past) * BANK - y) * k, h = 0.5 + (0.5 * (e - this.d)) / BRIM;
    if (h <= 0) return;
    const t = h > 1 ? 1 : h, side = r > 1e-9 ? (-steep * k) / r : 0;
    this.d += (e - this.d) * t + BRIM * t * (1 - t);
    this.ox += (px * side - this.ox) * t;
    this.oy += (-k - this.oy) * t;
    this.oz += (pz * side - this.oz) * t;
  }

  /** One more hollow, rounded off against what there is so far. `g` holds its way out. */
  private add(e: number, join = JOIN): void {
    if (this.d === Infinity) {
      this.d = e;
      this.ox = g.x;
      this.oy = g.y;
      this.oz = g.z;
      return;
    }
    const h = 0.5 + (0.5 * (this.d - e)) / join;
    if (h <= 0) return;
    const t = h > 1 ? 1 : h;
    this.d += (e - this.d) * t - join * t * (1 - t);
    this.ox += (g.x - this.ox) * t;
    this.oy += (g.y - this.oy) * t;
    this.oz += (g.z - this.oz) * t;
  }

  /** The distance to smooth walls, in `d`, and the way out, in `ox`, `oy` and `oz`. */
  private smooth(x: number, y: number, z: number): void {
    const near = this.near(x, y, z);
    this.d = Infinity;
    for (let k = 0; k < near.bars.length; k += 1) {
      // Along one tunnel the nearest piece alone counts: rounding them off against each other would swell every joint.
      const { tunnel, pieces } = near.bars[k];
      let least = Infinity, lx = 0, ly = 0, lz = 0;
      for (let i = 0; i < pieces.length; i += 1) {
        if (tunnel === 0 && pieces[i] > this.ends) continue;
        const e = this.bar(pieces[i], x, y, z, g, pieces[i] === this.ends ? this.share : 1);
        if (e >= least) continue;
        least = e;
        lx = g.x;
        ly = g.y;
        lz = g.z;
      }
      if (least === Infinity) continue;
      set(g, lx, ly, lz);
      this.add(least);
    }
    for (let i = 0; i < near.rooms.length; i += 1) this.add(this.room(near.rooms[i], x, y, z, g));
    const { pool } = this.plan;
    if (pool === undefined || Math.abs(y - pool.at.y) > 1.5 || Math.hypot(x - pool.at.x, z - pool.at.z) > pool.wide + 2) return;
    this.bank(pool, x, y, z);
    this.add(this.basin(pool, x, y, z, g), BRIM);
  }

  /** As `distance`, but only near a wall are its lumps reckoned with: enough to tell which side of it a point is on. */
  roughly(x: number, y: number, z: number, out: Vec3): number {
    this.smooth(x, y, z);
    if (Math.abs(this.d) < SWELL + LUMP + 0.1) return this.distance(x, y, z, out);
    return this.d === Infinity ? this.told(FAR, 0, 1, 0, out) : this.told(this.d, this.ox, this.oy, this.oz, out);
  }

  /** Signed distance to the walls: negative in the hollow, positive in the soil round it. `out`: the way out of the hollow, into the wall. */
  distance(x: number, y: number, z: number, out: Vec3): number {
    this.smooth(x, y, z);
    if (this.d === Infinity) return this.told(FAR, 0, 1, 0, out);
    // Dug by mandibles, not by a drill: long swells, and lumps an ant's length across.
    let calm = 1;
    const { mouths } = this.plan;
    for (let i = 0; i < mouths.length; i += 1) {
      const { at } = mouths[i], mx = x - at.x, my = y - at.y, mz = z - at.z, away = mx * mx + my * my + mz * mz;
      // A mouth is smooth and round: the ground is drawn with a round hole there.
      if (away < CALM_TO * CALM_TO) calm = Math.min(calm, Math.max(0, (Math.sqrt(away) - CALM) / (CALM_TO - CALM)));
    }
    const { pool } = this.plan;
    if (pool !== undefined && Math.abs(y - pool.at.y) < 3) calm = Math.min(calm, Math.min(1, Math.max(0, (Math.hypot(x - pool.at.x, z - pool.at.z) - pool.wide - LEVEL) / (LEVEL_TO - LEVEL))));
    calm *= this.plan.rough ?? 1;
    if (calm === 0) return this.told(this.d, this.ox, this.oy, this.oz, out);
    const swell = SWELL * calm, lump = LUMP * calm;
    const ax = x * 0.83 + 1.1, ay = y * 0.91 + 0.4, az = z * 0.79 + 2.3, bx = x * 2.1 + 0.7, by = y * 2.3 + 1.9, bz = z * 1.9 + 0.2;
    const sax = Math.sin(ax), say = Math.sin(ay), saz = Math.sin(az), sbx = Math.sin(bx), sby = Math.sin(by), sbz = Math.sin(bz);
    return this.told(
      this.d + swell * sax * say * saz + lump * sbx * sby * sbz,
      this.ox + swell * 0.83 * Math.cos(ax) * say * saz + lump * 2.1 * Math.cos(bx) * sby * sbz,
      this.oy + swell * 0.91 * sax * Math.cos(ay) * saz + lump * 2.3 * sbx * Math.cos(by) * sbz,
      this.oz + swell * 0.79 * sax * say * Math.cos(az) + lump * 1.9 * sbx * sby * Math.cos(bz), out,
    );
  }

  private told(d: number, x: number, y: number, z: number, out: Vec3): number {
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    set(out, x / l, y / l, z / l);
    return d;
  }
}
