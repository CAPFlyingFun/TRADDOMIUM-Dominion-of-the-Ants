/**
 * The lighter shapes of the animals: as many legs, as thick, bending where they did, and the whole model left alone.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CREATURE_SPECIES } from '../../src/engine/creatures/species';
import { addDetail, castShade, detailOf, isPlain, plainSkin, shapeAt, trianglesIn } from '../../src/engine/fauna/detail';
import { detailLevel } from '../../src/engine/fauna/detailLevel';
import { FaunaView } from '../../src/engine/fauna/FaunaView';
import { bonesOf, findAntennae, findLegs, MEDIAN_BAND } from '../../src/engine/fauna/rig';
import { INSECT_DETAIL } from '../../src/game/settings';

const fromFile = async (name: string): Promise<THREE.Object3D> => {
  const file = readFileSync(`public/models/${name}.glb`), loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const root = (await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '')).scene;
  root.updateMatrixWorld(true);
  return root;
};
const meshesOf = (root: THREE.Object3D): THREE.SkinnedMesh[] => {
  const out: THREE.SkinnedMesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.SkinnedMesh); });
  return out;
};
/** The bones of its legs and feelers. */
const limbsOf = (root: THREE.Object3D): Set<string> => {
  const bones = bonesOf(root), at = (b: THREE.Object3D): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  const box = new THREE.Box3().setFromPoints(bones.map(at)), wide = (box.max.x - box.min.x) * MEDIAN_BAND;
  const legs = findLegs(root, bones.filter((b) => b.children.length > 0 || Math.abs(at(b).x) > wide)), names = new Set<string>();
  for (const name of [...legs.map((l) => l.femur ?? l.coxa), ...findAntennae(root, bones, legs).map((a) => a.bone)]) root.getObjectByName(name)?.traverse((o) => names.add(o.name));
  return names;
};

const SIDE = 640;
/** How many dots the triangles `keep` lets through cover, seen from four sides: thinner legs cover fewer. */
function covers(mesh: THREE.SkinnedMesh, geometry: THREE.BufferGeometry, list: ArrayLike<number>, keep: ReadonlySet<string> | null, box: THREE.Box3): number {
  const { position, skinIndex, skinWeight } = geometry.attributes, was = mesh.geometry, p = new THREE.Vector3(), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  mesh.geometry = geometry;
  const of = Array.from({ length: position.count }, (_, i) => {
    let k = 0;
    for (let q = 1; q < 4; q += 1) if (skinWeight.getComponent(i, q) > skinWeight.getComponent(i, k)) k = q;
    return keep === null || keep.has(mesh.skeleton.bones[skinIndex.getComponent(i, k)].name);
  });
  const at = Array.from({ length: position.count }, (_, i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).sub(c));
  mesh.geometry = was;
  let sum = 0;
  for (const [turn, tip] of [[0.4, 0.5], [1.7, 0.3], [2.9, 0.9], [0.2, 1.4]]) {
    const m = new THREE.Matrix4().makeRotationX(tip).multiply(new THREE.Matrix4().makeRotationY(turn)), dots = new Uint8Array(SIDE * SIDE);
    const flat = at.map((v) => { p.copy(v).applyMatrix4(m); return [(p.x / size + 0.5) * SIDE, (p.y / size + 0.5) * SIDE]; });
    for (let t = 0; t < list.length; t += 3) {
      // Where a leg meets the body a triangle belongs to where most of it is.
      if (Number(of[list[t]]) + Number(of[list[t + 1]]) + Number(of[list[t + 2]]) < 2) continue;
      const [a, b, d] = [flat[list[t]], flat[list[t + 1]], flat[list[t + 2]]], area = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(area) < 1e-9) continue;
      for (let y = Math.ceil(Math.min(a[1], b[1], d[1]) - 0.5); y <= Math.max(a[1], b[1], d[1]) - 0.5; y += 1) {
        for (let x = Math.ceil(Math.min(a[0], b[0], d[0]) - 0.5); x <= Math.max(a[0], b[0], d[0]) - 0.5; x += 1) {
          const inside = ([q, r]: readonly [number[], number[]]): boolean => ((r[0] - q[0]) * (y + 0.5 - q[1]) - (x + 0.5 - q[0]) * (r[1] - q[1])) * area >= 0;
          if (inside([a, b]) && inside([b, d]) && inside([d, a])) dots[y * SIDE + x] = 1;
        }
      }
    }
    sum += dots.reduce((n, v) => n + v, 0);
  }
  return sum;
}
const seen = (g: THREE.BufferGeometry): ArrayLike<number> => g.index!.array.slice(0, trianglesIn(g).seen * 3);
const thrown = (g: THREE.BufferGeometry): ArrayLike<number> => g.index!.array.slice(trianglesIn(g).seen * 3);

beforeAll(() => {
  (globalThis as { self?: unknown }).self ??= globalThis;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe.each(['worker', 'major', 'queen-winged', 'housefly', 'aphid'])('%s', (name) => {
  let root: THREE.Object3D, mesh: THREE.SkinnedMesh, before: { index: ArrayLike<number>; attributes: Record<string, unknown> }, limbs: Set<string>, box: THREE.Box3;
  beforeAll(async () => {
    root = await fromFile(name);
    mesh = meshesOf(root).reduce((a, b) => (b.geometry.index!.count > a.geometry.index!.count ? b : a));
    before = { index: mesh.geometry.index!.array.slice(), attributes: { ...mesh.geometry.attributes } };
    limbs = limbsOf(root);
    box = new THREE.Box3().setFromPoints(bonesOf(root).map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)));
    await addDetail(root, INSECT_DETAIL);
  }, 60_000);

  it('keeps the whole model just as the file has it', () => {
    const whole = detailOf(mesh.geometry)!.levels[0];
    expect(whole).toBe(mesh.geometry);
    expect(whole.attributes).toEqual(before.attributes);
    expect(trianglesIn(whole).seen).toBe(before.index.length / 3);
    expect(Array.from(seen(whole))).toEqual(Array.from(before.index));
    expect(whole.drawRange).toEqual({ start: 0, count: before.index.length });
  });

  it('gets lighter at every step, about as light as was asked for', () => {
    const { levels } = detailOf(mesh.geometry)!, counts = levels.map((g) => trianglesIn(g).seen);
    for (let i = 1; i < counts.length; i += 1) expect(counts[i]).toBeLessThanOrEqual(counts[i - 1]);
    const all = [2, 3, 4].map((l) => meshesOf(root).reduce((n, m) => n + trianglesIn(shapeAt(m.geometry, l)).seen, 0));
    // The housefly is in many loose pieces herself, and in a few more since her wings are cut free of her back (v3.0.120).
    expect(all[0]).toBeLessThan(name === 'housefly' ? 11_500 : 9_100);
    expect(all[1]).toBeLessThan(name === 'housefly' ? 5_500 : 3_200 * 1.5);
    expect(all[2]).toBeLessThanOrEqual(name === 'housefly' ? all[1] : 2_100);
    expect(counts[4]).toBeLessThan(counts[0] * 0.21);
  });

  it('keeps its picture, for its stripes and spots, in all but the still shape', () => {
    const plain = [0, 1, 2, 3, 4].map((l) => isPlain(mesh.geometry, l));
    expect(plain).toEqual([false, false, false, false, true]);
    const { levels } = detailOf(mesh.geometry)!;
    levels.forEach((g, l) => expect([g.hasAttribute('uv'), g.hasAttribute('color')]).toEqual([!plain[l], plain[l]]));
    // Two steps alike are one shape, not two in the phone's memory.
    if (name === 'housefly' || name === 'aphid') expect(levels[1]).toBe(levels[0]);
  });

  it('reads each triangle out of one piece of its picture, however many pieces that is in', () => {
    const up = new Map<number, number>(), index = before.index, uv = before.attributes.uv as THREE.BufferAttribute;
    const top = (i: number): number => {
      let at = i;
      for (let next = up.get(at); next !== undefined && next !== at; next = up.get(at)) at = next;
      up.set(i, at);
      return at;
    };
    for (let t = 0; t < index.length; t += 3) {
      up.set(top(index[t]), top(index[t + 1]));
      up.set(top(index[t + 1]), top(index[t + 2]));
    }
    const pieces = new Map<string, Set<number>>(), key = (a: THREE.BufferAttribute, i: number): string => `${a.getX(i).toFixed(6)},${a.getY(i).toFixed(6)}`;
    for (let i = 0; i < uv.count; i += 1) {
      const k = key(uv, i), known = pieces.get(k);
      if (known === undefined) pieces.set(k, new Set([top(i)]));
      else known.add(top(i));
    }
    for (const g of detailOf(mesh.geometry)!.levels.slice(1, 4)) {
      const list = seen(g), at = g.getAttribute('uv') as THREE.BufferAttribute;
      let astray = 0;
      for (let t = 0; t < list.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => pieces.get(key(at, list[t + k]))!);
        if (![...a].some((p) => b.has(p) && c.has(p))) astray += 1;
      }
      expect(astray).toBe(0);
    }
  });

  it('has legs and feelers as thick as they were, at every step and in its shadow', () => {
    expect(limbs.size).toBeGreaterThan(18);
    const { levels } = detailOf(mesh.geometry)!, full = covers(mesh, mesh.geometry, before.index, limbs, box);
    expect(full).toBeGreaterThan(5000);
    levels.slice(1).forEach((g, i) => {
      const share = covers(mesh, g, seen(g), limbs, box) / full;
      // The last is two dozen dots long at the most.
      expect(share, `step ${i + 1}`).toBeGreaterThan(i < 3 ? 0.93 : 0.9);
      expect(share, `step ${i + 1}`).toBeLessThan(1.09);
    });
    expect(covers(mesh, levels[2], thrown(levels[2]), limbs, box) / full).toBeGreaterThan(0.88);
  });

  it('has the outline of the whole model', () => {
    const { levels } = detailOf(mesh.geometry)!, full = covers(mesh, mesh.geometry, before.index, null, box);
    for (const g of levels.slice(1)) expect(covers(mesh, g, seen(g), null, box) / full).toBeCloseTo(1, 1);
  });

  it('bends at the same joints', () => {
    const { levels } = detailOf(mesh.geometry)!, knees = bonesOf(root).filter((b) => limbs.has(b.name));
    const rest = knees.map((b) => b.quaternion.clone());
    knees.forEach((b, i) => b.rotateX(Math.sin(i * 2.4) * 0.25));
    root.updateMatrixWorld(true);
    const full = covers(mesh, mesh.geometry, before.index, limbs, box);
    for (const g of levels.slice(1, 4)) {
      const share = covers(mesh, g, seen(g), limbs, box) / full;
      expect(share).toBeGreaterThan(0.9);
      expect(share).toBeLessThan(1.12);
    }
    knees.forEach((b, i) => b.quaternion.copy(rest[i]));
    root.updateMatrixWorld(true);
  });
});

describe('a leg left to a lightener that does not know it is one', () => {
  it('gets a good deal thinner, which is what this is all for', async () => {
    const root = await fromFile('worker'), [mesh] = meshesOf(root), { position } = mesh.geometry.attributes, limbs = limbsOf(root), list = Uint32Array.from(mesh.geometry.index!.array);
    const box = new THREE.Box3().setFromPoints(bonesOf(root).map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)));
    await MeshoptSimplifier.ready;
    const at = Float32Array.from({ length: position.count * 3 }, (_, i) => position.getComponent(Math.floor(i / 3), i % 3));
    const [plain] = MeshoptSimplifier.simplify(list, at, 3, 1200 * 3, 1, ['Permissive']);
    expect(covers(mesh, mesh.geometry, plain, limbs, box) / covers(mesh, mesh.geometry, list, limbs, box)).toBeLessThan(0.87);
  }, 60_000);
});

/** An animal nobody has met: a ball with so many thin jointed legs, whose bones have no names that say so. */
function stranger(legs: number, sides = 24): THREE.SkinnedMesh {
  const bones = [new THREE.Bone()], shapes: { at: THREE.Vector3; face: THREE.Vector3; bone: number }[] = [], index: number[] = [];
  const grid = (rows: number, across: number, point: (r: number, c: number) => (typeof shapes)[number]): void => {
    const from = shapes.length;
    for (let r = 0; r <= rows; r += 1) for (let c = 0; c <= across; c += 1) shapes.push(point(r, c));
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < across; c += 1) { const a = from + r * (across + 1) + c, b = a + across + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
  };
  grid(48, 64, (r, c) => { const v = new THREE.Vector3().setFromSphericalCoords(1, (r / 48) * Math.PI, (c / 64) * Math.PI * 2); return { at: v, face: v, bone: 0 }; });
  for (let l = 0; l < legs; l += 1) {
    const way = new THREE.Vector3(Math.cos((l / legs) * Math.PI * 2), 0, Math.sin((l / legs) * Math.PI * 2)), across = new THREE.Vector3(-way.z, 0, way.x), up = new THREE.Vector3(0, 1, 0), first = bones.length;
    for (let j = 0; j < 4; j += 1) {
      const bone = new THREE.Bone();
      if (j === 0) bone.position.copy(way).multiplyScalar(0.9);
      else bone.position.copy(way).multiplyScalar(1.1);
      (j === 0 ? bones[0] : bones[first + j - 1]).add(bone);
      bones.push(bone);
    }
    grid(66, sides, (r, c) => {
      const s = (r / 66) * 3.6, a = (c / sides) * Math.PI * 2, face = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      return { at: way.clone().multiplyScalar(0.9 + s).addScaledVector(face, 0.06), face, bone: first + Math.min(3, Math.floor(s / 1.1)) };
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(shapes.flatMap((p) => p.at.toArray()), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(shapes.flatMap((p) => p.face.toArray()), 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(shapes.flatMap((p) => [p.bone, 0, 0, 0]), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(shapes.flatMap(() => [1, 0, 0, 0]), 4));
  geometry.setIndex(index);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  bones.forEach((b, i) => { b.name = `b${i}`; });
  return mesh;
}

describe('an animal nobody has told it about', () => {
  it('keeps its eight legs too', async () => {
    const mesh = stranger(8), limbs = new Set(mesh.skeleton.bones.slice(1).map((b) => b.name)), box = new THREE.Box3(new THREE.Vector3(-4.5, -1, -4.5), new THREE.Vector3(4.5, 1, 4.5));
    const full = covers(mesh, mesh.geometry, mesh.geometry.index!.array, limbs, box);
    await addDetail(mesh, { steps: [6000, 1500, 500], shade: 700 });
    for (const g of detailOf(mesh.geometry)!.levels.slice(1)) expect(covers(mesh, g, seen(g), limbs, box) / full).toBeGreaterThan(0.93);
    expect(trianglesIn(shapeAt(mesh.geometry, 3)).seen).toBeLessThan(1000);
  });
});

describe('its shadow', () => {
  it('is thrown by the light shape, whatever is seen, and what is seen is put back', async () => {
    const mesh = stranger(6);
    await addDetail(mesh, { steps: [6000, 1500], shade: 700 });
    castShade(mesh);
    for (const level of [0, 1, 2]) {
      const g = shapeAt(mesh.geometry, level), { seen: n, shade } = trianglesIn(g);
      expect(shade).toBeLessThan(1000);
      mesh.onBeforeShadow(null as never, mesh as never, null as never, null as never, g, null as never, null as never);
      expect(g.drawRange).toEqual({ start: n * 3, count: shade * 3 });
      mesh.onAfterShadow(null as never, mesh as never, null as never, null as never, g, null as never, null as never);
      expect(g.drawRange).toEqual({ start: 0, count: n * 3 });
    }
  });

  it('is the model’s own where there is nothing lighter', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    castShade(mesh);
    mesh.onBeforeShadow(null as never, mesh as never, null as never, null as never, mesh.geometry, null as never, null as never);
    mesh.onAfterShadow(null as never, mesh as never, null as never, null as never, mesh.geometry, null as never, null as never);
    expect(mesh.geometry.drawRange).toEqual({ start: 0, count: Infinity });
    expect(trianglesIn(mesh.geometry)).toEqual({ seen: 12, shade: 12 });
  });
});

describe('the shapes', () => {
  it('are made once, not of what is light already, and go when the model goes', async () => {
    const small = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial());
    await addDetail(small, INSECT_DETAIL);
    expect(detailOf(small.geometry)).toBeNull();
    expect(shapeAt(small.geometry, 3)).toBe(small.geometry);
    const mesh = stranger(6), plan = { steps: [6000, 1500], shade: 700 };
    await addDetail(mesh, plan);
    const first = detailOf(mesh.geometry)!, gone: number[] = [];
    await addDetail(mesh, plan);
    expect(detailOf(mesh.geometry)).toBe(first);
    first.levels.slice(1).forEach((g, i) => g.addEventListener('dispose', () => gone.push(i)));
    mesh.geometry.dispose();
    expect(gone).toEqual([0, 1]);
  });

  it('have their colours in their points in the last step, but never one whose picture cuts it out', async () => {
    const plan = { steps: [6000, 1500], shade: 700 }, mesh = stranger(6), cut = stranger(6);
    (cut.material as THREE.MeshStandardMaterial).alphaTest = 0.5;
    await addDetail(mesh, plan);
    await addDetail(cut, plan);
    expect([0, 1, 2].map((l) => isPlain(mesh.geometry, l))).toEqual([false, false, true]);
    expect([0, 1, 2].map((l) => isPlain(cut.geometry, l))).toEqual([false, false, false]);
    const skin = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), roughness: 0.4 }), plain = plainSkin(skin) as THREE.MeshStandardMaterial;
    expect(plain).toMatchObject({ map: null, vertexColors: true, roughness: 0.4 });
    expect(plainSkin(skin)).toBe(plain);
    expect(skin.map).not.toBeNull();
  });
});

describe('which of them is drawn', () => {
  const rule = { dots: [300, 110, 48, 22], lengths: [4, 16, 30, 50] };
  it('goes by how tall she comes out on the screen', () => {
    expect([900, 301, 299, 111, 109, 49, 47, 23, 21, 1].map((dots) => detailLevel(0, dots, 1, rule))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('and by how far off she is, so that a huge screen does not draw a crowd whole', () => {
    expect([3.9, 4.1, 15.9, 16.1, 30.1, 50.1].map((lengths) => detailLevel(0, 5000, lengths, rule))).toEqual([0, 1, 1, 2, 3, 4]);
  });

  it('does not go to and fro on the line, and goes straight to where it belongs from anywhere', () => {
    let level = 0, changes = 0;
    for (let i = 0; i < 400; i += 1) {
      const next = detailLevel(level, 110 + 7 * Math.sin(i / 3), 5 + 0.2 * Math.sin(i / 7), rule);
      if (next !== level) changes += 1;
      level = next;
    }
    // Down to the first, down to the second, and there it stays.
    expect(changes).toBe(2);
    // Of the last that moves a phone that can't keep up takes nothing away, where the rule says so: legs that stand still were seen from far too near (Joshua, 2026-12-31).
    expect([true, false].map((moves) => detailLevel(0, 23, 45, { ...rule, moves }, 0.4))).toEqual([3, 4]);
    expect([true, false].map((moves) => detailLevel(0, 400, 1, { ...rule, moves }, 0.4))).toEqual([1, 1]);
    expect(detailLevel(4, 900, 1, rule)).toBe(0);
    expect(detailLevel(0, 3, 400, rule)).toBe(4);
  });

  it('gives a phone that cannot keep up less, farthest off first', () => {
    const drawn = (detail: number): number[] => [[600, 2], [160, 8], [80, 14]].map(([dots, lengths]) => detailLevel(0, dots, lengths, rule, detail));
    expect(drawn(1)).toEqual([0, 1, 2]);
    expect(drawn(0.6)).toEqual([0, 2, 2]);
    expect(drawn(0.5)).toEqual([0, 2, 3]);
  });

  it('is never finer than the player wants, however near, and gets lighter with distance all the same', () => {
    for (const finest of [0, 1, 2, 3]) {
      expect(detailLevel(0, 2000, 0.5, rule, 1, finest)).toBe(finest);
      expect(detailLevel(4, 2000, 0.5, rule, 1, finest)).toBe(finest);
      expect(detailLevel(finest, 1, 400, rule, 1, finest)).toBe(4);
      expect(detailLevel(0, 60, 8, rule, 1, finest)).toBe(Math.max(2, finest));
    }
  });
});

describe('a wild animal', () => {
  it('is drawn with the same shapes by the same rule, as light as one with bones gets at the most', async () => {
    const root = await fromFile('worker');
    await addDetail(root, INSECT_DETAIL);
    const view = new FaunaView({ species: [CREATURE_SPECIES.worker], rung: 'medium', loadModel: async () => root, shared: true, detail: { rule: INSECT_DETAIL, dotsAt: (length, distance) => (1117 * length) / distance } });
    await view.ready();
    const rig = (view as never as { slots: Map<string, { rigs: { detail: number; skins: { mesh: THREE.Mesh; whole: THREE.BufferGeometry }[] }[] }> }).slots.get('worker')!.rigs[0];
    const drawn = (lengths: number): number => {
      (view as never as { lighten(r: unknown, length: number, d2: number): void }).lighten(rig, 0.45, (0.45 * lengths) ** 2);
      for (const { mesh, whole } of rig.skins) expect(mesh.geometry).toBe(detailOf(whole)!.levels[rig.detail]);
      return rig.detail;
    };
    expect([2, 3.6, 3.9, 3.5, 3, 8, 14, 28, 200].map(drawn)).toEqual([0, 0, 1, 1, 0, 1, 2, 3, 3]);
    let gone = false;
    meshesOf(root)[0].geometry.addEventListener('dispose', () => { gone = true; });
    view.dispose();
    // Her player's ant wears it too.
    expect(gone).toBe(false);
  }, 60_000);
});
