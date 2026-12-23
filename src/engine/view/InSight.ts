/**
 * ONLY WHAT IS IN THE PICTURE of the things that are stamped many times over:
 * plants, stones, pebbles, twigs. (Joshua, 2026-12-23, from Anthill Airways:
 * "only draws the people in the camera view and outside is still there but not
 * drawn".)
 *
 * Their owners write a list of everything near her. This keeps that list aside
 * and hands the chip the part of it that is in view, what is close first, so a
 * layer of the picture that ends close by (`game/scene/TwoPass.ts`) can stop
 * there. What is out of the picture but throws its shade into the ground round
 * her comes last and is drawn into the shadow map alone.
 */
import * as THREE from 'three';
import type { View } from './View';

/** A sun whose shadow map is drawn afresh, and the sort of thing that is drawn into it (`userData.casts`). */
export interface Shade {
  readonly casts: string;
  readonly light: THREE.DirectionalLight;
}

/** World units a shadow map may have moved on before the list is looked at again. */
const SHADE_ROOM = 12;

interface List {
  readonly attribute: THREE.InstancedBufferAttribute;
  readonly size: number;
  /** Everything there is, in its owner's order. */
  readonly all: Float32Array;
}

interface Held {
  readonly mesh: THREE.InstancedMesh;
  readonly lists: readonly List[];
  /** Where each one is and how big, in the group's own frame: x, y, z, radius. */
  readonly balls: Float32Array;
  /** What was decided about each: see `NEAR` and the rest. */
  readonly kinds: Uint8Array;
  total: number;
  near: number;
  seen: number;
  shown: number;
}

const NEAR = 1, SEEN = 2, SHADE = 3, OUT = 4;

interface Group {
  readonly held: readonly Held[];
  written: number;
  view: number;
  reach: number;
  /** Where the suns' maps were. */
  readonly suns: number[];
}

const axis = new THREE.Vector3(), centre = new THREE.Vector3();

export class InSight {
  private readonly groups = new Map<THREE.Object3D, Group>();

  /**
   * Before the picture is taken. `written` is a number that changes whenever
   * the owner has written its lists anew; `reach` is how far from the eye the
   * close layers go, 0 for none.
   */
  cut(root: THREE.Object3D, written: number, view: View, reach: number, shades: readonly Shade[]): void {
    let group = this.groups.get(root);
    if (group === undefined) this.groups.set(root, group = { held: hold(root), written: NaN, view: -1, reach: 0, suns: [] });
    const fresh = group.written !== written;
    if (!fresh && group.view === view.version && reach <= group.reach && !sunsMoved(group.suns, shades)) return;
    group.written = written;
    group.view = view.version;
    // A little more than was asked for, so that a hair's breadth farther isn't a new list.
    group.reach = reach * 1.1;
    group.suns.length = 0;
    for (const { light } of shades) group.suns.push(light.target.position.x, light.target.position.y, light.target.position.z, light.castShadow && light.visible ? 1 : 0);
    for (const h of group.held) {
      if (fresh) take(h);
      sort(h, root.position, view, group.reach, shades, fresh);
    }
  }

  /** For a layer that ends close by: leave out all that is farther. Returns the meshes that have nothing there at all. */
  closeOnly(): THREE.InstancedMesh[] {
    const none: THREE.InstancedMesh[] = [];
    for (const { held } of this.groups.values()) {
      for (const h of held) {
        h.mesh.count = h.near;
        if (h.near === 0) none.push(h.mesh);
      }
    }
    return none;
  }

  /** All that is in the picture again. */
  whole(): void {
    for (const { held } of this.groups.values()) for (const h of held) h.mesh.count = h.seen;
  }
}

/** How many of a mesh are to be drawn into a shadow map: those in the picture, and those that only throw a shade into it. */
export const shadeCount = (mesh: THREE.InstancedMesh): number => (mesh.userData.shades as number | undefined) ?? mesh.count;

function sunsMoved(suns: readonly number[], shades: readonly Shade[]): boolean {
  return shades.some(({ light: { target, castShadow, visible } }, i) => {
    const o = i * 4, { x, y, z } = target.position;
    return Math.hypot(x - suns[o], y - suns[o + 1], z - suns[o + 2]) > SHADE_ROOM / 2 || (castShadow && visible ? 1 : 0) !== suns[o + 3];
  });
}

function hold(root: THREE.Object3D): Held[] {
  const held: Held[] = [];
  for (const mesh of root.children) {
    if (!(mesh instanceof THREE.InstancedMesh)) continue;
    const { geometry, instanceMatrix, instanceColor } = mesh;
    const attributes = [instanceMatrix, instanceColor, ...Object.values(geometry.attributes)].filter((a): a is THREE.InstancedBufferAttribute => a instanceof THREE.InstancedBufferAttribute);
    const room = instanceMatrix.count;
    if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
    held.push({
      mesh, balls: new Float32Array(room * 4), kinds: new Uint8Array(room), total: 0, near: 0, seen: 0, shown: 0,
      lists: attributes.map((attribute) => ({ attribute, size: attribute.itemSize, all: new Float32Array(attribute.array.length) })),
    });
  }
  return held;
}

/** Keep what the owner has just written, and work out where each one is. */
function take(h: Held): void {
  const { mesh, lists, balls } = h;
  h.total = mesh.count;
  for (const { attribute, size, all } of lists) all.set((attribute.array as Float32Array).subarray(0, h.total * size));
  const { center: c, radius } = mesh.geometry.boundingSphere as THREE.Sphere;
  const m = lists[0].all;
  for (let i = 0; i < h.total; i += 1) {
    const o = i * 16, q = i * 4;
    balls[q] = m[o] * c.x + m[o + 4] * c.y + m[o + 8] * c.z + m[o + 12];
    balls[q + 1] = m[o + 1] * c.x + m[o + 5] * c.y + m[o + 9] * c.z + m[o + 13];
    balls[q + 2] = m[o + 2] * c.x + m[o + 6] * c.y + m[o + 10] * c.z + m[o + 14];
    const big = Math.max(m[o] ** 2 + m[o + 1] ** 2 + m[o + 2] ** 2, m[o + 4] ** 2 + m[o + 5] ** 2 + m[o + 6] ** 2, m[o + 8] ** 2 + m[o + 9] ** 2 + m[o + 10] ** 2);
    // A shader may round an end off a little past the shape it was given.
    balls[q + 3] = radius * Math.sqrt(big) * 1.15 + 0.1;
  }
}

function sort(h: Held, at: THREE.Vector3, view: View, reach: number, shades: readonly Shade[], fresh: boolean): void {
  const { mesh, balls, kinds, total } = h;
  const ex = view.eye.x - at.x, ey = view.eye.y - at.y, ez = view.eye.z - at.z;
  // Everything within the map's square, seen down the sun, is within a tube along the sun's rays.
  const shade = mesh.castShadow ? shades.find((s) => s.casts === mesh.userData.casts && s.light.castShadow && s.light.visible) : undefined;
  let tube = 0;
  if (shade !== undefined) {
    const { light } = shade;
    axis.copy(light.position).sub(light.target.position).normalize();
    centre.copy(light.target.position).sub(at);
    tube = (light.shadow.camera as THREE.OrthographicCamera).right * Math.SQRT2 + SHADE_ROOM;
  }
  let near = 0, seen = 0, shades_ = 0, same = !fresh;
  for (let i = 0; i < total; i += 1) {
    const q = i * 4, r = balls[q + 3];
    const x = balls[q] - ex, y = balls[q + 1] - ey, z = balls[q + 2] - ez;
    let kind = OUT;
    if (view.sees(x, y, z, r)) {
      const far = reach + r + 3;
      if (x * x + y * y + z * z < far * far) {
        kind = NEAR;
        near += 1;
      } else {
        kind = SEEN;
        seen += 1;
      }
    } else if (tube > 0) {
      const sx = balls[q] - centre.x, sy = balls[q + 1] - centre.y, sz = balls[q + 2] - centre.z;
      const along = sx * axis.x + sy * axis.y + sz * axis.z, wide = tube + r;
      if (sx * sx + sy * sy + sz * sz - along * along < wide * wide) {
        kind = SHADE;
        shades_ += 1;
      }
    }
    if (kinds[i] !== kind) {
      kinds[i] = kind;
      same = false;
    }
  }
  h.near = near;
  h.seen = near + seen;
  h.shown = near + seen + shades_;
  mesh.count = h.seen;
  mesh.userData.shades = h.shown;
  if (same) return;
  for (const { attribute, size, all } of h.lists) {
    const into = attribute.array as Float32Array;
    let a = 0, b = near * size, c = (near + seen) * size;
    for (let i = 0; i < total; i += 1) {
      const kind = kinds[i];
      if (kind === OUT) continue;
      let to: number;
      if (kind === NEAR) {
        to = a;
        a += size;
      } else if (kind === SEEN) {
        to = b;
        b += size;
      } else {
        to = c;
        c += size;
      }
      for (let e = 0, from = i * size; e < size; e += 1) into[to + e] = all[from + e];
    }
    attribute.clearUpdateRanges();
    // With no range at all the whole buffer would be sent, room and all.
    attribute.addUpdateRange(0, Math.max(1, h.shown) * size);
    attribute.needsUpdate = true;
  }
}
