/**
 * TRIANGLE SOUP: what the small plants are built out of. A list of triangles
 * with a colour each and a note of where on a leaf every corner is, which is
 * all a vertex-coloured material needs. Nothing here knows a plant.
 */
import * as THREE from 'three';

export type P3 = readonly [number, number, number];
export type RGB = readonly [number, number, number];
export const WHITE: RGB = [1, 1, 1];
export const STEM_GREEN: RGB = [0.35, 0.5, 0.25];
export const STEM_BROWN: RGB = [0.35, 0.25, 0.15];

/** Corners of something that isn't a leaf: past any edge, so nothing draws a rib there. */
const NOT_LEAF: readonly (readonly [number, number])[] = [[2, 0], [2, 0], [2, 0]];

const NO_CORE: P3 = [NaN, NaN, NaN];

/** A flat-shaded triangle soup: positions, per-face normals, a colour per face. */
export class Soup {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  /** Where on a leaf each corner is, for a material that draws veins: across (−1..1 from the rib) and along (0..1). */
  private readonly leaf: number[] = [];
  /** The middle of what each corner is the skin of, for whoever has to know that a stem isn't hollow. NaN: it is a leaf, and has no inside. */
  private readonly cores: number[] = [];
  private count = 0;

  /** `lit`: which way each corner is to be lit from, for something round. Left out, the triangle is flat. `core`: the middle of it seen from each corner. */
  tri(a: P3, b: P3, c: P3, colour: RGB, onLeaf: readonly (readonly [number, number])[] = NOT_LEAF, lit?: readonly P3[], core?: readonly P3[]): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (const [i, q] of [a, b, c].entries()) {
      this.positions.push(q[0], q[1], q[2]);
      if (lit === undefined) this.normals.push(nx, ny, nz);
      else this.normals.push(...lit[i]);
      this.colours.push(colour[0], colour[1], colour[2]);
      this.cores.push(...(core?.[i] ?? NO_CORE));
    }
    for (const [across, along] of onLeaf) this.leaf.push(across, along);
    this.count += 1;
  }

  quad(a: P3, b: P3, c: P3, d: P3, colour: RGB, onLeaf?: readonly (readonly [number, number])[], lit?: readonly P3[], core?: readonly P3[]): void {
    this.tri(a, b, c, colour, onLeaf === undefined ? undefined : [onLeaf[0], onLeaf[1], onLeaf[2]], lit === undefined ? undefined : [lit[0], lit[1], lit[2]], core === undefined ? undefined : [core[0], core[1], core[2]]);
    this.tri(a, c, d, colour, onLeaf === undefined ? undefined : [onLeaf[0], onLeaf[2], onLeaf[3]], lit === undefined ? undefined : [lit[0], lit[2], lit[3]], core === undefined ? undefined : [core[0], core[2], core[3]]);
  }

  /** A fan about a centre through a closed ring of points. */
  fan(centre: P3, ring: readonly P3[], colour: RGB): void {
    const at = (i: number): readonly [number, number] => {
      const a = (i / ring.length) * Math.PI * 2;
      return [Math.cos(a), 0.5 + 0.5 * Math.sin(a)];
    };
    for (let i = 0; i < ring.length; i += 1) this.tri(centre, ring[i], ring[(i + 1) % ring.length], colour, [[0, 0.5], at(i), at(i + 1)]);
  }

  /** A strip between two runs of points of equal length: a frond, a leaf, a tube's side. `lit`: one direction for each pair of points, so a bend is round and not a crease. */
  strip(left: readonly P3[], right: readonly P3[], colour: RGB, lit?: readonly P3[]): void {
    const n = left.length - 1;
    for (let i = 0; i < n; i += 1) this.quad(left[i], right[i], right[i + 1], left[i + 1], colour, [[-1, i / n], [1, i / n], [1, (i + 1) / n], [-1, (i + 1) / n]], lit === undefined ? undefined : [lit[i], lit[i], lit[i + 1], lit[i + 1]]);
  }

  get triangles(): number {
    return this.count;
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.leaf, 2));
    geometry.computeBoundingSphere();
    // Not for drawing.
    if (this.cores.some((v) => !Number.isNaN(v))) geometry.userData.cores = Float32Array.from(this.cores);
    return geometry;
  }
}

/** A point turned about +y by `angle`. */
export function turned(p: P3, angle: number): P3 {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c];
}

/** A closed tube along +y between two heights, `sides` faces, radii at the foot and the top. */
export function tube(soup: Soup, sides: number, y0: number, y1: number, r0: number, r1: number, colour: RGB, x1 = 0): void {
  const foot: P3[] = [];
  const top: P3[] = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * Math.PI * 2;
    foot.push([Math.cos(a) * r0, y0, Math.sin(a) * r0]);
    top.push([Math.cos(a) * r1 + x1, y1, Math.sin(a) * r1]);
  }
  for (let i = 0; i < sides; i += 1) {
    const j = (i + 1) % sides;
    soup.quad(foot[i], foot[j], top[j], top[i], colour, undefined, undefined, [[0, y0, 0], [0, y0, 0], [x1, y1, 0], [x1, y1, 0]]);
  }
}
