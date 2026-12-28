/** The real model files, posed by the real view, with only the download replaced. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { local, world } from '../../src/engine/world/coords';
import { AntView } from '../../src/game/ants/AntView';
import { antModel, type AntModel, type AntRig } from '../../src/game/ants/antModel';
import type { AntPose, MoveMode } from '../../src/game/ants/body';
import { ANT_KIND_IDS, ANT_KINDS, bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { trianglesIn } from '../../src/engine/fauna/detail';
import { newHit } from '../../src/game/ground/surface';
import { SmallAnt } from '../../src/game/ants/SmallAnt';
import { HerCamera } from '../../src/game/map/HerCamera';
import { DEFAULT_SETTINGS, MAPS } from '../../src/game/settings';
import { OX, OZ, pebble, place, rod, type Place } from './antsWorlds';

vi.mock('../../src/engine/assets/assets', () => ({
  loadModel: async (path: string) => {
    const file = readFileSync(`public/${path}`);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');
    return gltf.scene;
  },
}));
vi.mock('../../src/engine/world/origin', () => ({ toLocal: (at: { wx: number; wz: number }) => local(at.wx, at.wz) }));

const models = {} as Record<AntKindId, AntModel>;
beforeAll(async () => {
  (globalThis as { self?: unknown }).self ??= globalThis;
  // The skins are pictures, which node can't open. The shapes are what is tested.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  for (const kind of ANT_KIND_IDS) models[kind] = await antModel(kind);
});

const rigOf = (view: AntView): AntRig => (view as unknown as { rig: AntRig }).rig;
const boneAt = (view: AntView, name: string): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(rigOf(view).root.getObjectByName(name)!.matrixWorld);

async function viewOf(kind: AntKindId): Promise<AntView> {
  const view = new AntView(kind);
  await antModel(kind);
  await Promise.resolve();
  expect(view.ready).toBe(true);
  return view;
}

/** Walks a view along +Z at a steady speed, its feet looked at every frame. */
function walk(view: AntView, speed: number, seconds: number, each: () => void, mode: MoveMode = 'surface', start = 0): number {
  let z = start;
  for (let i = 0; i < seconds * 60; i++) {
    z += speed / 60;
    const pose: AntPose = { at: world(3, z), height: 7, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode, speed };
    view.update(pose, z, DEFAULT_SETTINGS, 1 / 60, 3);
    view.group.updateMatrixWorld(true);
    each();
  }
  return z;
}

describe('the three models', () => {
  it('each have six legs in alternating threes, two feelers, a head in front and an abdomen behind', () => {
    for (const kind of ANT_KIND_IDS) {
      const m = models[kind];
      expect(m.legs.map((l) => `${l.spec.side}:${l.spec.rank}`).sort()).toEqual(['-1:0', '-1:1', '-1:2', '1:0', '1:1', '1:2']);
      // Front and hind on one side step with the middle one on the other.
      for (const l of m.legs) expect(l.spec.phase).toBe(m.legs.find((o) => o.spec.side === -l.spec.side && Math.abs(o.spec.rank - l.spec.rank) === 1)!.spec.phase);
      expect(m.antennae).toHaveLength(2);
      const z = (name: string): number => new THREE.Vector3().setFromMatrixPosition(m.root.getObjectByName(name)!.matrixWorld).z;
      expect(z(m.antennae[0].bone)).toBeGreaterThan(z(m.gaster!.tip) + 0.5 * m.length);
      expect(m.wings).toHaveLength(ANT_KINDS[kind].fliesFrom !== null ? 4 : 0);
    }
  });

  it('are drawn at their real length, jaws to tail', async () => {
    for (const kind of ANT_KIND_IDS) {
      const view = await viewOf(kind);
      walk(view, 0, 0.1, () => {});
      const limbs = new Set<THREE.Object3D>();
      for (const name of [...models[kind].legs.map((l) => l.spec.coxa), ...models[kind].antennae.map((a) => a.bone), ...models[kind].wings.map((w) => w.bone)]) {
        rigOf(view).root.getObjectByName(name)!.traverse((o) => limbs.add(o));
      }
      let lo = Infinity, hi = -Infinity, low = Infinity;
      const p = new THREE.Vector3();
      for (const mesh of rigOf(view).meshes as THREE.SkinnedMesh[]) {
        mesh.skeleton.update();
        const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
        for (let i = 0; i < position.count; i += 7) {
          mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
          low = Math.min(low, p.y);
          let k = 0;
          for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, k)) k = j;
          if (limbs.has(mesh.skeleton.bones[skinIndex.getComponent(i, k)])) continue;
          lo = Math.min(lo, p.z);
          hi = Math.max(hi, p.z);
        }
      }
      const length = bodyLength(kind, DEFAULT_SETTINGS);
      expect((hi - lo) / length).toBeGreaterThan(0.95);
      expect((hi - lo) / length).toBeLessThan(1.05);
      // Feet on the ground, which is at 7 here: not sunk, not floating, by more than 2% of her length.
      expect(Math.abs(low - 7) / length).toBeLessThan(0.02);
    }
  });
});

describe('her legs', () => {
  const ankles = (view: AntView, kind: AntKindId): THREE.Vector3[] => models[kind].legs.map((l) => boneAt(view, l.ankle ?? l.spec.tip));

  it('stand still on the ground while she walks slowly over them, three at a time', async () => {
    for (const kind of ANT_KIND_IDS) {
      const view = await viewOf(kind);
      const length = bodyLength(kind, DEFAULT_SETTINGS);
      const speed = 5 * length;
      const start = walk(view, speed, 0.5, () => {});
      let before = ankles(view, kind);
      let planted = 0;
      walk(view, speed, 1, () => {
        const now = ankles(view, kind);
        const moves = now.map((p, i) => p.distanceTo(before[i])).sort((a, b) => a - b);
        if (moves[2] < (0.02 * speed) / 60) planted++;
        before = now;
      }, 'surface', start);
      // In the other frames the two threes are changing over, which falls between two pictures.
      expect(planted / 60).toBeGreaterThan(0.7);
    }
  });

  it('keep to a rate the eye can follow at a sprint, all six taking part', async () => {
    const view = await viewOf('worker');
    const lifts = new Array<number>(6).fill(0);
    const up = new Array<boolean>(6).fill(false);
    let rest: number[] | null = null;
    walk(view, 18, 0.3, () => (rest = ankles(view, 'worker').map((p) => p.y)));
    const floor = models.worker.legs.map((l) => 7 + (l.foot.y * 0.45) / models.worker.length);
    expect(rest).not.toBeNull();
    walk(view, 18, 1, () => ankles(view, 'worker').forEach((p, i) => {
      const lifted = p.y > floor[i] + 0.04 * 0.45;
      if (lifted && !up[i]) lifts[i]++;
      up[i] = lifted;
    }), 'surface', 100);
    for (const n of lifts) {
      expect(n).toBeGreaterThanOrEqual(7);
      expect(n).toBeLessThanOrEqual(10);
    }
  });

  it('come to rest when she stops, while her feelers and abdomen stay alive', async () => {
    const view = await viewOf('worker');
    const end = walk(view, 9, 0.5, () => {});
    walk(view, 0, 0.8, () => {}, 'surface', end);
    const feet = ankles(view, 'worker');
    const feeler = boneAt(view, models.worker.antennae[0].tip), tail = boneAt(view, models.worker.gaster!.tip);
    walk(view, 0, 0.4, () => {}, 'surface', end);
    ankles(view, 'worker').forEach((p, i) => expect(p.distanceTo(feet[i])).toBeLessThan(0.002));
    expect(boneAt(view, models.worker.antennae[0].tip).distanceTo(feeler)).toBeGreaterThan(0.002);
    expect(boneAt(view, models.worker.gaster!.tip).distanceTo(tail)).toBeGreaterThan(0.0005);
  });
});

describe('her wings', () => {
  it('lie back along her on foot, and stand out and beat in the air', async () => {
    const view = await viewOf('flyer');
    const m = models.flyer;
    const outward = (): number[] => m.wings.map((w) => {
      const d = boneAt(view, w.tip).sub(boneAt(view, w.bone));
      return (Math.atan2(Math.abs(d.x), -d.z) * 180) / Math.PI;
    });
    const end = walk(view, 5, 0.5, () => {});
    for (const a of outward()) expect(a).toBeLessThan(20);
    walk(view, 0, 0.6, () => {}, 'air', end);
    for (const a of outward()) expect(a).toBeGreaterThan(60);
    const heights: number[] = [];
    walk(view, 0, 0.5, () => heights.push(boneAt(view, m.wings[0].tip).y), 'air', end);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.2);
    walk(view, 5, 0.8, () => {}, 'surface', end);
    for (const a of outward()) expect(a).toBeLessThan(20);
  });
});

describe('many ants', () => {
  it('share shapes and skins, and letting one go leaves the others whole', async () => {
    const [a, b] = [await viewOf('soldier'), await viewOf('soldier')];
    const ma = rigOf(a).meshes[0] as THREE.SkinnedMesh, mb = rigOf(b).meshes[0] as THREE.SkinnedMesh;
    expect(ma.geometry).toBe(mb.geometry);
    expect(ma.material).toBe(mb.material);
    expect(ma.skeleton).not.toBe(mb.skeleton);
    const lost = vi.fn();
    ma.geometry.addEventListener('dispose', lost);
    (ma.material as THREE.Material).addEventListener('dispose', lost);
    const scene = new THREE.Scene().add(a.group, b.group);
    a.dispose();
    expect(scene.children).toEqual([b.group]);
    expect(lost).not.toHaveBeenCalled();
    walk(b, 9, 0.1, () => {});
    // Let go before her model arrived: she never turns up.
    const early = new AntView('soldier');
    early.dispose();
    await viewOf('soldier');
    expect(early.group.children).toHaveLength(0);
  });

  it('turn into a light shape with no bones and no shadow far away, and back close up', async () => {
    for (const kind of ANT_KIND_IDS) {
      const view = await viewOf(kind);
      const length = bodyLength(kind, DEFAULT_SETTINGS);
      const pose: AntPose = { at: world(0, 0), height: 0, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode: 'surface', speed: 0 };
      const at = (lengths: number): THREE.Mesh[] => {
        view.update(pose, 0, DEFAULT_SETTINGS, 1 / 60, lengths * length);
        const shown: THREE.Mesh[] = [];
        view.group.traverseVisible((o) => {
          if ((o as THREE.Mesh).isMesh) shown.push(o as THREE.Mesh);
        });
        return shown;
      };
      const triangles = (list: THREE.Mesh[]): number => list.reduce((n, o) => n + trianglesIn(o.geometry).seen, 0);
      const near = at(3), heavy = triangles(near);
      expect(near.every((o) => o.castShadow && (o as THREE.SkinnedMesh).isSkinnedMesh)).toBe(true);
      const far = at(60);
      expect(view.isCheap).toBe(true);
      expect(far).toHaveLength(1);
      expect(far[0].castShadow).toBe(false);
      expect((far[0] as THREE.SkinnedMesh).isSkinnedMesh).toBeUndefined();
      expect(triangles(far) * 10).toBeLessThan(heavy);
      // The same ant, not a blob: as long, wide and tall as the real one, near enough.
      far[0].geometry.computeBoundingBox();
      expect(far[0].geometry.boundingBox!.max.z - far[0].geometry.boundingBox!.min.z).toBeGreaterThan(models[kind].length);
      // It doesn't flicker between the two at the edge.
      const edge = 48;
      at(edge);
      expect(view.isCheap).toBe(true);
      at(20);
      expect(view.isCheap).toBe(false);
      at(edge);
      expect(view.isCheap).toBe(false);
    }
  });
});

describe('feet that take hold', () => {
  /** How far each ankle is from the surface, beyond where it belongs, in body lengths. */
  function slack(view: AntView, kind: AntKindId, where: Place): number[] {
    const hit = newHit();
    return models[kind].legs.map((l) => {
      const p = boneAt(view, l.ankle ?? l.spec.tip);
      const rest = (l.foot.y + models[kind].drop) * view.group.scale.y;
      return (where.surface.nearest(world(p.x, p.z), p.y, hit).distance - rest) / bodyLength(kind, DEFAULT_SETTINGS);
    });
  }
  const show = (view: AntView, pose: AntPose, where: Place | null): void => {
    for (let i = 0; i < 40; i++) view.update(pose, 0, DEFAULT_SETTINGS, 1 / 60, 3, where?.surface ?? null);
    view.group.updateMatrixWorld(true);
  };

  it('stand just as before on open ground', async () => {
    const where = place([], () => 7);
    const pose: AntPose = { at: world(OX, OZ), height: 7, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode: 'surface', speed: 0 };
    for (const kind of ANT_KIND_IDS) {
      const view = await viewOf(kind);
      show(view, pose, where);
      for (const s of slack(view, kind, where)) expect(Math.abs(s)).toBeLessThan(0.02);
    }
  });

  it('clasp a grass stem thinner than she is wide, where before they stood on air', async () => {
    const where = place([rod(0, 0, 0, 0, 30, 0, 0.06)], () => 0);
    // On its south side, heading up it.
    const pose: AntPose = { at: world(OX, OZ + 0.06), height: 12, up: { x: 0, y: 0, z: 1 }, forward: { x: 0, y: 1, z: 0 }, mode: 'surface', speed: 0 };
    for (const kind of ANT_KIND_IDS) {
      const view = await viewOf(kind);
      show(view, pose, null);
      expect(Math.max(...slack(view, kind, where))).toBeGreaterThan(0.2);
      show(view, pose, where);
      expect(Math.max(...slack(view, kind, where).map(Math.abs)), kind).toBeLessThan(0.06);
    }
  });

  it('reach down over the edge of a step and up onto a pebble', async () => {
    const where = place([pebble(0.2, 0, 0.1, 0.12, 0.08, 0.12)], () => 0);
    const pose: AntPose = { at: world(OX, OZ), height: 0, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode: 'surface', speed: 0 };
    const view = await viewOf('worker');
    show(view, pose, where);
    for (const s of slack(view, 'worker', where)) expect(Math.abs(s)).toBeLessThan(0.05);
  });

  it('let go in the air', async () => {
    const where = place([], () => 0);
    const pose: AntPose = { at: world(OX, OZ), height: 0.3, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode: 'air', speed: 0 };
    const with_ = await viewOf('worker'), without = await viewOf('worker');
    show(with_, pose, where);
    show(without, pose, null);
    slack(with_, 'worker', where).forEach((s, i) => expect(s).toBeCloseTo(slack(without, 'worker', where)[i], 2));
  });
});

describe('taking hold of things', () => {
  const frame = new THREE.Matrix4(), at = new THREE.Vector3();
  const pose = (up = { x: 0, y: 1, z: 0 }, forward = { x: 0, y: 0, z: 1 }): AntPose => ({ at: world(3, 9), height: 7, up, forward, mode: 'surface', speed: 0 });
  const mouthOf = (view: AntView): THREE.Vector3 => {
    expect(view.mouth(frame)).toBe(true);
    return at.setFromMatrixPosition(frame).clone();
  };
  const hold = (view: AntView, seconds: number, p = pose()): void => {
    for (let i = 0; i < seconds * 60; i += 1) view.update(p, 0, DEFAULT_SETTINGS, 1 / 60, 3);
  };
  /** Between the tips of her jaws, cm: the skin that follows each, foremost. */
  const gape = (view: AntView, kind: AntKindId): number => {
    const { mouth } = models[kind], { jaws, root } = rigOf(view);
    root.updateMatrixWorld(true);
    const xs = jaws.map((j, i) => {
      const spec = mouth.jaws[i];
      return (spec.off + (spec.arm.clone().applyAxisAngle(spec.hinge, spec.side * j.angle).x - spec.arm.x) * spec.side) * view.group.scale.y;
    });
    return xs[0] + xs[1];
  };

  it('every kind has two jaws, and her mouth is between them at the very front of her', () => {
    for (const kind of ANT_KIND_IDS) {
      const { mouth, length, jaws, root } = models[kind];
      expect(jaws, kind).toHaveLength(2);
      const span = new THREE.Box3().setFromObject(root), feelers = 0.35 * length;
      expect(mouth.at.z).toBeGreaterThan(span.max.z - feelers - 0.3 * length);
      expect(Math.abs(mouth.at.x)).toBeLessThan(0.02 * length);
      expect(mouth.at.y).toBeGreaterThan(0.08 * length);
      expect(mouth.at.z).toBeGreaterThan(mouth.neck.z + 0.15 * length);
    }
  });

  it('her head goes down to a thing, up again with it, and her jaws are as wide as it is', async () => {
    for (const kind of ANT_KIND_IDS) {
      const view = await viewOf(kind), length = bodyLength(kind, DEFAULT_SETTINGS);
      hold(view, 0.5);
      const rest = mouthOf(view);
      expect(rest.y - 7).toBeCloseTo(view.mouthHeight(DEFAULT_SETTINGS), 1);
      expect(rest.z - 9).toBeGreaterThan(0.35 * length);
      // On the ground just ahead, a little to her left.
      const thing = new THREE.Vector3(rest.x + 0.1 * length, 7.01, rest.z + 0.02 * length);
      view.work = { reach: thing, gape: 0.05 * length, yaw: 0, roll: 0 };
      hold(view, 0.3);
      const low = mouthOf(view);
      expect(low.y, kind).toBeLessThan(rest.y - 0.015 * length);
      expect(low.x, kind).toBeGreaterThan(rest.x + 0.03 * length);
      expect(low.distanceTo(thing), kind).toBeLessThan(rest.distanceTo(thing));
      view.work = { reach: null, gape: 0.05 * length, yaw: 0, roll: 0 };
      hold(view, 0.4);
      expect(mouthOf(view).y, kind).toBeGreaterThan(rest.y);
      const shut = gape(view, kind);
      view.work = { reach: null, gape: 0.2 * length, yaw: 0, roll: 0 };
      hold(view, 0.4);
      // The worker's are too short to open far, but they do open.
      expect(gape(view, kind), kind).toBeGreaterThan(shut + 0.005 * length);
      if (kind !== 'worker') expect(shut, kind).toBeCloseTo(0.05 * length, 1);
      view.work = null;
      hold(view, 0.6);
      expect(Math.abs(mouthOf(view).y - rest.y), kind).toBeLessThan(0.03 * length);
      view.dispose();
    }
  });

  it('what she holds goes with her up a wall and along a ceiling, a centimetre a centimetre', async () => {
    for (const [up, forward] of [[{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }], [{ x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }]] as const) {
      const view = await viewOf('soldier'), length = bodyLength('soldier', DEFAULT_SETTINGS);
      view.work = { reach: null, gape: 0.1, yaw: 0, roll: 0 };
      hold(view, 0.5, pose(up, forward));
      const mouth = mouthOf(view).sub(new THREE.Vector3(3, 7, 9)), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
      frame.extractBasis(X, Y, Z);
      for (const axis of [X, Y, Z]) expect(axis.length()).toBeCloseTo(1, 3);
      expect(mouth.dot(new THREE.Vector3(forward.x, forward.y, forward.z))).toBeGreaterThan(0.3 * length);
      expect(mouth.dot(new THREE.Vector3(up.x, up.y, up.z))).toBeGreaterThan(0.1 * length);
      expect(Y.dot(new THREE.Vector3(up.x, up.y, up.z))).toBeGreaterThan(0.97);
      view.dispose();
    }
  });
});

describe('the camera over her, for the maps', () => {
  /** A graphics card that only writes down what it is told to draw, and says when it has read a picture. */
  const card = () => {
    const drawn: { scene: THREE.Scene; eye: THREE.OrthographicCamera; into: unknown }[] = [], ready: (() => void)[] = [];
    let into: unknown = 'the screen';
    const gl = {
      shadowMap: { enabled: true }, autoClear: false, getRenderTarget: () => into, setRenderTarget: (t: unknown) => (into = t), getClearAlpha: () => 1, getClearColor: (c: THREE.Color) => c.set(0x123456), setClearColor: () => {},
      render: (scene: THREE.Scene, eye: THREE.OrthographicCamera) => {
        scene.updateMatrixWorld();
        eye.updateMatrixWorld();
        drawn.push({ scene, eye, into });
      },
      readRenderTargetPixelsAsync: () => new Promise((_, no) => ready.push(() => no(new Error('nothing to look at here')))),
    };
    return { gl: gl as unknown as THREE.WebGLRenderer, drawn, ready, into: () => into };
  };
  const skinned = (from: THREE.Object3D): THREE.SkinnedMesh[] => {
    const all: THREE.SkinnedMesh[] = [];
    from.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) all.push(o);
    });
    return all;
  };

  it('has nothing to fetch or to keep for it: it is her own shapes and pictures, one that is light, on a target of its own', async () => {
    for (const kind of ANT_KIND_IDS) {
      const view = await viewOf(kind), { gl, drawn, into } = card(), over = new HerCamera(gl, view), own = skinned(rigOf(view).root);
      over.update(bodyLength(kind, DEFAULT_SETTINGS), 0, 20, 0.25, 0.1);
      const small = skinned(drawn[0].scene), parts = view.parts(MAPS.her.shape), pictureOf = (m: THREE.Material | THREE.Material[]): unknown => ((Array.isArray(m) ? m[0] : m) as THREE.MeshLambertMaterial).map;
      expect(small.length, kind).toBe(own.length);
      small.forEach((mesh, i) => expect([mesh.geometry === parts[i].geometry, pictureOf(mesh.material) === pictureOf(parts[i].skin)], kind).toEqual([true, true]));
      expect(small.reduce((all, { geometry }) => all + trianglesIn(geometry).seen, 0), kind).toBeLessThan(6000);
      // Never on the screen itself, and the game finds its card as it left it.
      expect([drawn[0].into instanceof THREE.WebGLRenderTarget, into(), gl.shadowMap.enabled, gl.autoClear]).toEqual([true, 'the screen', true, false]);
      over.dispose();
      view.dispose();
    }
  });

  it('has the legs go at the share of her pace that it is told, and hers go on as they do', async () => {
    const kind = 'worker', length = bodyLength(kind, DEFAULT_SETTINGS), swings = (z: readonly number[]): number => z.filter((v, i) => i > 0 && v > 0 !== z[i - 1] > 0).length;
    const seen = async (share: number): Promise<[number, number]> => {
      const view = await viewOf(kind), small = new SmallAnt(view.moves!.rig, view.moves!.model), leg = models[kind].legs[0], tip = leg.ankle ?? leg.spec.tip, hers: number[] = [], own: number[] = [];
      const zOf = (from: THREE.Object3D): number => from.worldToLocal(new THREE.Vector3().setFromMatrixPosition(from.getObjectByName(tip)!.matrixWorld)).z - leg.foot.z;
      walk(view, 6 * length, 4, () => {
        small.pose(view.moves!, share);
        small.group.updateMatrixWorld(true);
        view.group.updateMatrixWorld(true);
        hers.push(zOf(rigOf(view).root));
        own.push(zOf(small.rig.root));
      });
      small.dispose();
      view.dispose();
      return [swings(hers), swings(own)];
    };
    const [hers, all] = await seen(1), [same, quarter] = await seen(0.25);
    expect(hers).toBeGreaterThan(30);
    expect(Math.abs(same - hers)).toBeLessThanOrEqual(2);
    expect(Math.abs(all - hers)).toBeLessThanOrEqual(2);
    expect(quarter / hers).toBeGreaterThan(0.18);
    expect(quarter / hers).toBeLessThan(0.32);
  });

  it('is right over her back wherever she sits, with all of her in the picture and her head up', async () => {
    for (const kind of ANT_KIND_IDS) {
      const view = await viewOf(kind), { gl, drawn } = card(), over = new HerCamera(gl, view);
      walk(view, 3, 0.4, () => {});
      over.update(bodyLength(kind, DEFAULT_SETTINGS), 40, 20, 0.25, 0.1);
      const { eye, scene } = drawn[0], feelers = models[kind].antennae.map((a) => boneAt(view, a.tip).project(eye)), tail = boneAt(view, models[kind].gaster!.tip).project(eye), from = new THREE.Vector3().setFromMatrixPosition(view.group.matrixWorld).project(eye);
      expect([from.x, from.y], kind).toEqual([expect.closeTo(0, 4), expect.closeTo(0, 4)]);
      for (const tip of feelers) expect(tip.y, kind).toBeGreaterThan(0.2);
      expect(tail.y, kind).toBeLessThan(-0.1);
      const at = new THREE.Vector3();
      let far = 0;
      for (const twin of skinned(scene)) {
        const { count } = twin.geometry.attributes.position;
        for (let i = 0; i < count; i += 7) {
          twin.getVertexPosition(i, at).applyMatrix4(twin.matrixWorld).project(eye);
          far = Math.max(far, Math.abs(at.x), Math.abs(at.y));
        }
      }
      expect(far, kind).toBeGreaterThan(0.4);
      expect(far, kind).toBeLessThan(1);
      over.dispose();
      view.dispose();
    }
  });

  it('takes one at a time, so many a second, and never waits for it', async () => {
    const view = await viewOf('worker'), { gl, drawn, ready } = card(), over = new HerCamera(gl, view), length = bodyLength('worker', DEFAULT_SETTINGS);
    for (let i = 0; i < 60; i += 1) over.update(length, 0, MAPS.her.moving, 0.25, 1 / 60);
    expect(drawn).toHaveLength(1);
    const second = async (often: number): Promise<number> => {
      const before = drawn.length;
      for (let i = 0; i < 60; i += 1) {
        ready.splice(0).forEach((done) => done());
        await new Promise((r) => setTimeout(r, 0));
        over.update(length, 0, often, 0.25, 1 / 60);
      }
      return drawn.length - before;
    };
    const moving = await second(MAPS.her.moving), still = await second(MAPS.her.still);
    expect(moving).toBeGreaterThanOrEqual(MAPS.her.moving - 1);
    expect(moving).toBeLessThanOrEqual(MAPS.her.moving + 1);
    expect(still).toBeLessThanOrEqual(MAPS.her.still + 1);
    over.dispose();
    view.dispose();
  });
});
