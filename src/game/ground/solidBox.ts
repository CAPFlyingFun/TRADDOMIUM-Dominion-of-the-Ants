/**
 * SOLIDS WITH THE BOX EACH ONE FITS IN, so a crowd of them can be sifted
 * quickly. Also how to turn one flat triangle of a mesh into something to stand
 * on. Pure.
 */
import type { Solid, SurfaceKind, SlabSolid } from './surface';

/** A list of solids and their boxes: six numbers each, low corner then high. */
export class SolidList {
  readonly solids: Solid[] = [];
  readonly boxes: number[] = [];

  add(solid: Solid): void {
    this.solids.push(solid);
    const b = this.boxes;
    if (solid.shape === 'capsule') {
      const { ax, ay, az, bx, by, bz, ra, rb } = solid;
      b.push(
        Math.min(ax - ra, bx - rb), Math.min(ay - ra, by - rb), Math.min(az - ra, bz - rb),
        Math.max(ax + ra, bx + rb), Math.max(ay + ra, by + rb), Math.max(az + ra, bz + rb),
      );
      return;
    }
    const { up, side } = solid;
    const x = side.y * up.z - side.z * up.y, y = side.z * up.x - side.x * up.z, z = side.x * up.y - side.y * up.x;
    let ex: number, ey: number, ez: number;
    if (solid.shape === 'ellipsoid') {
      ex = Math.hypot(side.x * solid.rx, up.x * solid.ry, x * solid.rz);
      ey = Math.hypot(side.y * solid.rx, up.y * solid.ry, y * solid.rz);
      ez = Math.hypot(side.z * solid.rx, up.z * solid.ry, z * solid.rz);
    } else {
      const { hx, hy, hz, round } = solid;
      ex = Math.abs(side.x) * hx + Math.abs(up.x) * hy + Math.abs(x) * hz + round;
      ey = Math.abs(side.y) * hx + Math.abs(up.y) * hy + Math.abs(y) * hz + round;
      ez = Math.abs(side.z) * hx + Math.abs(up.z) * hy + Math.abs(z) * hz + round;
    }
    b.push(solid.x - ex, solid.y - ey, solid.z - ez, solid.x + ex, solid.y + ey, solid.z + ez);
  }

  /** Append to `out` every solid whose box touches the given one. */
  touching(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void {
    const { boxes, solids } = this;
    for (let i = 0, o = 0; i < solids.length; i += 1, o += 6) {
      if (boxes[o] <= x1 && boxes[o + 3] >= x0 && boxes[o + 2] <= z1 && boxes[o + 5] >= z0 && boxes[o + 1] <= y1 && boxes[o + 4] >= y0) out.push(solids[i]);
    }
  }
}

/**
 * One triangle as a three-cornered plate. `deep` is how thick it is; `sink` 1
 * puts all of that behind the face (a stone's skin), 0.5 half on each side (a
 * leaf). Null for a triangle with no area. The face is a→b→c, anticlockwise
 * seen from outside.
 */
export function plateOf(
  ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number,
  deep: number, sink: number, kind: SurfaceKind,
): SlabSolid | null {
  let sx = bx - ax, sy = by - ay, sz = bz - az;
  const wx = cx - ax, wy = cy - ay, wz = cz - az;
  let nx = sy * wz - sz * wy, ny = sz * wx - sx * wz, nz = sx * wy - sy * wx;
  const area = Math.hypot(nx, ny, nz), long = Math.hypot(sx, sy, sz);
  if (area < 1e-9 || long < 1e-6) return null;
  nx /= area;
  ny /= area;
  nz /= area;
  sx /= long;
  sy /= long;
  sz /= long;
  const mx = (ax + bx + cx) / 3 - nx * deep * (sink - 0.5), my = (ay + by + cy) / 3 - ny * deep * (sink - 0.5), mz = (az + bz + cz) / 3 - nz * deep * (sink - 0.5);
  // The third axis is side × up, as everywhere (`surface.ts`).
  const zx = sy * nz - sz * ny, zy = sz * nx - sx * nz, zz = sx * ny - sy * nx;
  const corners: number[] = [];
  let hx = 0, hz = 0;
  for (const [px, py, pz] of [[ax, ay, az], [bx, by, bz], [cx, cy, cz]]) {
    const dx = px - mx, dy = py - my, dz = pz - mz;
    const u = dx * sx + dy * sy + dz * sz, v = dx * zx + dy * zy + dz * zz;
    corners.push(u, v);
    hx = Math.max(hx, Math.abs(u));
    hz = Math.max(hz, Math.abs(v));
  }
  return { shape: 'slab', kind, x: mx, y: my, z: mz, hx, hy: deep / 2, hz, up: { x: nx, y: ny, z: nz }, side: { x: sx, y: sy, z: sz }, round: 0, corners };
}
