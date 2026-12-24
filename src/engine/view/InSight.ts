/**
 * ONLY WHAT IS IN THE PICTURE of the things that are stamped many times over:
 * plants, stones, pebbles, twigs. (Joshua, 2026-12-23, from Anthill Airways:
 * "only draws the people in the camera view and outside is still there but not
 * drawn".)
 *
 * Their owners write a list of everything near her. This keeps that list aside
 * and hands the chip the part of it that is in view.
 *
 * WHAT THROWS A SHADE IS ANOTHER LIST, on a mesh of its own (`shadeOf`): what
 * stands within the shadow map's square, in the picture or not, and nothing
 * else. A tree in the background throws no shade that is drawn, and a pebble
 * behind her may throw one she sees. The shapes are its own too, as simple as a
 * shade can be; what is seen keeps every corner it had.
 */
import * as THREE from 'three';
import type { View } from './View';

/** A sun whose shadow map is drawn afresh, and the sort of thing that is drawn into it (`userData.casts`). */
export interface Shade {
  readonly casts: string;
  readonly light: THREE.DirectionalLight;
}

/** How far a shadow map may move on before the list is looked at again: this share of its reach, and at the most so many world units. */
const SHADE_ROOM = { share: 0.5, most: 12 };

interface List {
  readonly attribute: THREE.InstancedBufferAttribute;
  readonly size: number;
  /** Everything there is, in its owner's order. */
  readonly all: Float32Array;
}

interface Held {
  readonly mesh: THREE.InstancedMesh;
  readonly lists: readonly List[];
  /** The mesh that throws its shade, and what of the lists that needs. */
  readonly shade: THREE.InstancedMesh | null;
  readonly shadeLists: readonly List[];
  /** Where each one is and how big, in the group's own frame: x, y, z, radius. */
  readonly balls: Float32Array;
  /** What was decided about each: `SEEN`, `SHADE`, both or neither. */
  readonly kinds: Uint8Array;
  total: number;
}

const SEEN = 1, SHADE = 2;

interface Group {
  readonly held: readonly Held[];
  written: number;
  view: number;
  /** Where the suns' maps were. */
  readonly suns: number[];
}

const axis = new THREE.Vector3(), centre = new THREE.Vector3();

export class InSight {
  private readonly groups = new Map<THREE.Object3D, Group>();

  /** Before the picture is taken. `written` is a number that changes whenever the owner has written its lists anew. */
  cut(root: THREE.Object3D, written: number, view: View, shades: readonly Shade[]): void {
    let group = this.groups.get(root);
    if (group === undefined) this.groups.set(root, group = { held: hold(root), written: NaN, view: -1, suns: [] });
    const fresh = group.written !== written;
    if (!fresh && group.view === view.version && !sunsMoved(group.suns, shades)) return;
    group.written = written;
    group.view = view.version;
    group.suns.length = 0;
    for (const { light } of shades) group.suns.push(light.target.position.x, light.target.position.y, light.target.position.z, light.castShadow && light.visible ? 1 : 0);
    for (const h of group.held) {
      if (fresh) take(h);
      sort(h, root.position, view, shades, fresh);
    }
  }
}

/** The mesh that throws a mesh's shade, if it throws any. */
export const shadeOf = (mesh: THREE.InstancedMesh): THREE.InstancedMesh | null => (mesh.userData.shade as THREE.InstancedMesh | undefined) ?? null;

/**
 * Have a mesh's shade thrown by another, of the shape given. `into` says into which map it goes, for `casts`. It is drawn
 * into nothing but that map, by the material `depth` if the shape needs one.
 */
export function throwShade(mesh: THREE.InstancedMesh, casts: string, shape: THREE.BufferGeometry, into: (map: THREE.Camera) => boolean, depth?: THREE.Material): THREE.InstancedMesh {
  const room = mesh.instanceMatrix.count, own = new THREE.BufferGeometry();
  // The shape may be others' as well; the numbers that go with each one are this mesh's.
  own.setIndex(shape.index);
  for (const [name, a] of Object.entries(shape.attributes)) if (!(a instanceof THREE.InstancedBufferAttribute)) own.setAttribute(name, a);
  for (const [name, a] of Object.entries(mesh.geometry.attributes)) {
    if (depth !== undefined && a instanceof THREE.InstancedBufferAttribute) own.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * a.itemSize), a.itemSize).setUsage(THREE.DynamicDrawUsage));
  }
  const { side, shadowSide } = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
  const shade = new THREE.InstancedMesh(own, new THREE.MeshBasicMaterial({ side }), room);
  shade.material.shadowSide = shadowSide;
  shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if (depth !== undefined) shade.customDepthMaterial = depth;
  shade.count = 0;
  shade.visible = false;
  shade.frustumCulled = false;
  shade.castShadow = true;
  // None of it in the picture: its count is there only while the map is drawn.
  shade.onBeforeShadow = (_gl, _mesh, _camera, map) => { shade.count = into(map) ? (shade.userData.count as number) : 0; };
  shade.onAfterShadow = () => { shade.count = 0; };
  shade.userData.isShade = true;
  shade.userData.of = mesh;
  shade.userData.count = 0;
  mesh.castShadow = false;
  mesh.userData.casts = casts;
  mesh.userData.shade = shade;
  mesh.parent?.add(shade);
  mesh.geometry.addEventListener('dispose', () => {
    own.dispose();
    shade.material.dispose();
    shade.dispose();
  });
  return shade;
}

const roomOf = (light: THREE.DirectionalLight): number => Math.min(SHADE_ROOM.most, (light.shadow.camera as THREE.OrthographicCamera).right * SHADE_ROOM.share);

function sunsMoved(suns: readonly number[], shades: readonly Shade[]): boolean {
  return shades.some(({ light }, i) => {
    const o = i * 4, { target, castShadow, visible } = light, { x, y, z } = target.position;
    return Math.hypot(x - suns[o], y - suns[o + 1], z - suns[o + 2]) > roomOf(light) / 2 || (castShadow && visible ? 1 : 0) !== suns[o + 3];
  });
}

function hold(root: THREE.Object3D): Held[] {
  const held: Held[] = [];
  for (const mesh of root.children) {
    if (!(mesh instanceof THREE.InstancedMesh) || mesh.userData.isShade === true) continue;
    const { geometry, instanceMatrix, instanceColor } = mesh;
    const attributes = [instanceMatrix, instanceColor, ...Object.values(geometry.attributes)].filter((a): a is THREE.InstancedBufferAttribute => a instanceof THREE.InstancedBufferAttribute);
    const room = instanceMatrix.count;
    if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
    const lists = attributes.map((attribute): List => ({ attribute, size: attribute.itemSize, all: new Float32Array(attribute.array.length) }));
    const shade = shadeOf(mesh), names = Object.entries(geometry.attributes);
    held.push({
      mesh, lists, shade, balls: new Float32Array(room * 4), kinds: new Uint8Array(room), total: 0,
      // The same numbers, handed to the other mesh's lists.
      shadeLists: shade === null ? [] : lists.flatMap((l): List[] => {
        const name = names.find(([, a]) => a === l.attribute)?.[0], to = l.attribute === instanceMatrix ? shade.instanceMatrix : name === undefined ? undefined : shade.geometry.attributes[name];
        return to instanceof THREE.InstancedBufferAttribute ? [{ attribute: to, size: l.size, all: l.all }] : [];
      }),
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

function sort(h: Held, at: THREE.Vector3, view: View, shades: readonly Shade[], fresh: boolean): void {
  const { mesh, balls, kinds, total } = h;
  const ex = view.eye.x - at.x, ey = view.eye.y - at.y, ez = view.eye.z - at.z;
  // Everything within the map's square, seen down the sun, is within a tube along the sun's rays.
  const shade = h.shade === null ? undefined : shades.find((s) => s.casts === mesh.userData.casts && s.light.castShadow && s.light.visible);
  let tube = 0;
  if (shade !== undefined) {
    const { light } = shade;
    axis.copy(light.position).sub(light.target.position).normalize();
    centre.copy(light.target.position).sub(at);
    tube = (light.shadow.camera as THREE.OrthographicCamera).right * Math.SQRT2 + roomOf(light);
  }
  let seen = 0, thrown = 0, sameSeen = !fresh, sameThrown = !fresh;
  for (let i = 0; i < total; i += 1) {
    const q = i * 4, r = balls[q + 3];
    let kind = 0;
    if (view.sees(balls[q] - ex, balls[q + 1] - ey, balls[q + 2] - ez, r)) {
      kind = SEEN;
      seen += 1;
    }
    if (tube > 0) {
      const sx = balls[q] - centre.x, sy = balls[q + 1] - centre.y, sz = balls[q + 2] - centre.z;
      const along = sx * axis.x + sy * axis.y + sz * axis.z, wide = tube + r;
      if (sx * sx + sy * sy + sz * sz - along * along < wide * wide) {
        kind |= SHADE;
        thrown += 1;
      }
    }
    const changed = kinds[i] ^ kind;
    if (changed !== 0) {
      kinds[i] = kind;
      if ((changed & SEEN) !== 0) sameSeen = false;
      if ((changed & SHADE) !== 0) sameThrown = false;
    }
  }
  mesh.count = seen;
  if (!sameSeen) write(h.lists, kinds, total, SEEN, seen);
  if (h.shade === null) return;
  h.shade.userData.count = thrown;
  h.shade.visible = thrown > 0;
  if (!sameThrown) write(h.shadeLists, kinds, total, SHADE, thrown);
}

function write(lists: readonly List[], kinds: Uint8Array, total: number, which: number, count: number): void {
  for (const { attribute, size, all } of lists) {
    const into = attribute.array as Float32Array;
    for (let i = 0, to = 0; i < total; i += 1) {
      if ((kinds[i] & which) === 0) continue;
      for (let e = 0, from = i * size; e < size; e += 1) into[to + e] = all[from + e];
      to += size;
    }
    attribute.clearUpdateRanges();
    // With no range at all the whole buffer would be sent, room and all.
    attribute.addUpdateRange(0, Math.max(1, count) * size);
    attribute.needsUpdate = true;
  }
}
