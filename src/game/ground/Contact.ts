/**
 * THE SOFT DARK LINE WHERE A THING MEETS THE GROUND.
 *
 * Little light gets in under a pebble or a fallen leaf, sun or no sun, and
 * without that dark they look pasted on. This keeps a small picture of the
 * ground round the ant, a millimetre a dot, with a soft patch under everything
 * lying there. It is cheap, works on every quality, and is redrawn only when the
 * things near her are sorted afresh.
 */
import * as THREE from 'three';
import { AT_EXTRA, AT_FOOT, BALL, GONE, SHOOTS, STICK, STICK_TAPER, STRIDE, type SquareOfThings } from './things';

/** Dots a side, and their size, cm. */
const SIDE = 176;
const DOT = 0.1;
const HALF = (SIDE * DOT) / 2;

export class Contact {
  private readonly dots = new Uint8Array(SIDE * SIDE);
  readonly texture = new THREE.DataTexture(this.dots, SIDE, SIDE, THREE.RedFormat);
  /** Where the picture's middle is, on the island. */
  private wx = 0;
  private wz = 0;

  constructor() {
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.unpackAlignment = 1;
    this.texture.needsUpdate = true;
  }

  begin(wx: number, wz: number): void {
    // On whole dots, so the patches don't shimmer as she walks.
    this.wx = Math.round(wx / DOT) * DOT;
    this.wz = Math.round(wz / DOT) * DOT;
    this.dots.fill(0);
  }

  /** Darken the ground under everything in a square. */
  add(sq: SquareOfThings): void {
    const d = sq.data;
    const bx = sq.x - this.wx, bz = sq.z - this.wz;
    for (let i = 0, o = 0; i < sq.count; i += 1, o += STRIDE) {
      const x = bx + d[o + 9], z = bz + d[o + 11];
      if (x < -HALF - 3 || x > HALF + 3 || z < -HALF - 3 || z > HALF + 3) continue;
      const form = sq.form[i];
      if (form === SHOOTS || form === GONE) continue;
      if (form === BALL) {
        const r = Math.sqrt(Math.hypot(d[o], d[o + 1], d[o + 2]) * Math.hypot(d[o + 6], d[o + 7], d[o + 8]));
        if (r > 0.055) this.patch(x, z, x, z, r, r, r * 0.75 + 0.05, 210);
      } else if (form === STICK) {
        const r = Math.hypot(d[o], d[o + 1], d[o + 2]);
        // A stick held clear of the ground darkens it less.
        const clear = Math.max(0, -d[o + AT_FOOT] - r);
        this.patch(x, z, x + d[o + 3], z + d[o + 5], r, r * STICK_TAPER, r + 0.06, Math.max(0, 190 - clear * 500));
      } else {
        const long = d[o + AT_EXTRA];
        this.patch(x - d[o + 6] * 0.25, z - d[o + 8] * 0.25, x + d[o + 6] * 0.25, z + d[o + 8] * 0.25, long * 0.22, long * 0.2, long * 0.2 + 0.05, 200);
      }
    }
  }

  /** A soft-edged bar from one point to another: full dark within its thickness, gone `soft` beyond. */
  private patch(ax: number, az: number, bx: number, bz: number, ra: number, rb: number, soft: number, dark: number): void {
    const { dots } = this;
    const reach = Math.max(ra, rb) + soft;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach + HALF) / DOT)), x1 = Math.min(SIDE - 1, Math.ceil((Math.max(ax, bx) + reach + HALF) / DOT));
    const z0 = Math.max(0, Math.floor((Math.min(az, bz) - reach + HALF) / DOT)), z1 = Math.min(SIDE - 1, Math.ceil((Math.max(az, bz) + reach + HALF) / DOT));
    const dx = bx - ax, dz = bz - az;
    const per = 1 / Math.max(1e-9, dx * dx + dz * dz);
    for (let row = z0; row <= z1; row += 1) {
      const pz = (row + 0.5) * DOT - HALF - az;
      for (let col = x0; col <= x1; col += 1) {
        const px = (col + 0.5) * DOT - HALF - ax;
        const t = Math.min(1, Math.max(0, (px * dx + pz * dz) * per));
        const ex = px - dx * t, ez = pz - dz * t;
        const off = (Math.sqrt(ex * ex + ez * ez) - (ra + (rb - ra) * t)) / soft;
        if (off >= 1) continue;
        const v = off <= 0 ? dark : dark * (1 - off) * (1 - off);
        const at = row * SIDE + col;
        if (v > dots[at]) dots[at] = v;
      }
    }
  }

  end(): void {
    this.texture.needsUpdate = true;
  }

  /** From her position to the picture's corner, in picture widths, for the shader. */
  offset(wx: number, wz: number, out: THREE.Vector2): void {
    out.set((wx - this.wx + HALF) / (2 * HALF), (wz - this.wz + HALF) / (2 * HALF));
  }

  dispose(): void {
    this.texture.dispose();
  }
}

export const CONTACT_WIDTH = 2 * HALF;
