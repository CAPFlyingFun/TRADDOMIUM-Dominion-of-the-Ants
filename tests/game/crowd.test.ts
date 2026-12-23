/** Other ants: when they fade, what they are drawn as, and what a slow phone does to them. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { lighten, lighterOf } from '../../src/engine/fauna/lighter';
import { world } from '../../src/engine/world/coords';
import { AntView } from '../../src/game/ants/AntView';
import { antModel, type AntRig } from '../../src/game/ants/antModel';
import type { AntPose } from '../../src/game/ants/body';
import { CrowdDetail, fadeReach, levelOf, shareAt, type Level } from '../../src/game/ants/crowd';
import { bodyLength } from '../../src/game/ants/kinds';
import { DEFAULT_SETTINGS, OTHERS } from '../../src/game/settings';

vi.mock('../../src/engine/assets/assets', () => ({
  loadModel: async (path: string) => {
    const file = readFileSync(`public/${path}`);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    return (await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '')).scene;
  },
}));
vi.mock('../../src/engine/world/origin', () => ({ toLocal: (at: { wx: number; wz: number }) => ({ lx: at.wx, lz: at.wz }) }));

describe('fading', () => {
  it('goes from 27 to 60 cm between two workers', () => {
    const worker = bodyLength('worker', DEFAULT_SETTINGS), { from, gone } = fadeReach(worker, worker);
    expect(from).toBeCloseTo(27, 1);
    expect(gone).toBeCloseTo(60.3, 1);
  });

  it('goes by the bigger of the two, whichever way round', () => {
    expect(fadeReach(0.45, 3)).toEqual(fadeReach(3, 0.45));
    expect(fadeReach(0.45, 3).from).toBeCloseTo(180, 6);
  });
});

describe('how much of one is drawn', () => {
  it('goes down in four steps with distance', () => {
    const at = (lengths: number): Level => levelOf(0, shareAt(lengths));
    expect([4, 7.9, 8.1, 15.9, 16.1, 29.9, 30.1, 130].map(at)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    // One right in front of the camera from one moment to the next is whole at once.
    expect(levelOf(3, shareAt(3))).toBe(0);
  });

  it('does not flicker where one gives way to the next', () => {
    let level: Level = 0, changes = 0;
    for (let i = 0; i < 400; i++) {
      const next = levelOf(level, shareAt(8 + 0.5 * Math.sin(i / 3)));
      if (next !== level) changes += 1;
      level = next;
    }
    expect(changes).toBe(1);
  });

  it('takes the farthest off down first when there is less detail to give', () => {
    const drawn = (detail: number): Level[] => [3, 6, 10, 20].map((lengths) => levelOf(0, shareAt(lengths), detail));
    expect(drawn(1)).toEqual([0, 0, 1, 2]);
    expect(drawn(0.6)).toEqual([0, 1, 2, 3]);
    // Even at the least, one within reach is whole.
    expect(drawn(OTHERS.least)[0]).toBe(0);
  });
});

describe('a phone that cannot keep up', () => {
  const run = (crowd: CrowdDetail, fps: number, seconds: number, others = 10): number => {
    for (let i = 0; i < seconds * 60; i++) crowd.update(fps, others, 1 / 60);
    return crowd.now;
  };

  it('gives them less bit by bit, never less than the least, and gives it back', () => {
    const crowd = new CrowdDetail();
    expect(run(crowd, 20, 1.1)).toBeLessThan(0.8);
    expect(run(crowd, 20, 30)).toBeCloseTo(OTHERS.least, 6);
    expect(run(crowd, 31, 10)).toBeCloseTo(OTHERS.least, 6);
    expect(run(crowd, 60, 30)).toBe(1);
  });

  it('does nothing while she is alone or there is no count yet', () => {
    expect(run(new CrowdDetail(), 12, 10, 0)).toBe(1);
    expect(run(new CrowdDetail(), 0, 10)).toBe(1);
  });
});

describe('somebody else’s ant', () => {
  beforeAll(async () => {
    (globalThis as { self?: unknown }).self ??= globalThis;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await lighten((await antModel('worker')).root, OTHERS.share);
  }, 60_000);

  const pose: AntPose = { at: world(3, 5), height: 7, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode: 'surface', speed: 0 };
  const inside = (view: AntView): { rig: AntRig; far: THREE.Mesh | null; level: Level } => view as unknown as { rig: AntRig; far: THREE.Mesh | null; level: Level };
  const seenFrom = async (lengths: number, other = true): Promise<AntView> => {
    const view = new AntView('worker', other);
    await antModel('worker');
    await Promise.resolve();
    view.update(pose, 0, DEFAULT_SETTINGS, 1 / 60, lengths * bodyLength('worker', DEFAULT_SETTINGS));
    return view;
  };
  const triangles = (view: AntView): number => {
    let sum = 0;
    view.group.traverseVisible((o) => { sum += ((o as THREE.Mesh).geometry?.index?.count ?? 0) / 3; });
    return sum;
  };

  it('has fewer triangles at every step, on the same bones while it still walks', async () => {
    const [whole, lighter, still, plain] = [await seenFrom(4), await seenFrom(12), await seenFrom(22), await seenFrom(60)];
    expect([whole, lighter, still, plain].map((v) => inside(v).level)).toEqual([0, 1, 2, 3]);
    expect(triangles(lighter)).toBeLessThan(triangles(whole) * 0.4);
    expect(triangles(still)).toBeLessThan(triangles(lighter) * 0.4);
    expect(triangles(plain)).toBeLessThan(triangles(still) * 0.4);
    expect(triangles(plain)).toBeGreaterThan(200);
    const mesh = inside(lighter).rig.meshes[0], big = inside(whole).rig.meshes[0];
    expect(mesh.geometry).toBe(lighterOf(big.geometry));
    expect(mesh.geometry.attributes.position).toBe(big.geometry.attributes.position);
    for (const v of [whole, lighter, still, plain]) v.dispose();
  });

  it('wears a skin of its own while it fades, casts no shadow then, and gets the old one back', async () => {
    const view = await seenFrom(4), mesh = inside(view).rig.meshes[0], skin = mesh.material;
    view.fading = true;
    expect(mesh.material).not.toBe(skin);
    expect(mesh.castShadow).toBe(false);
    view.fading = false;
    expect(mesh.material).toBe(skin);
    expect(mesh.castShadow).toBe(true);
    view.dispose();
  });

  it('leaves her own ant whole for as far as it always was', async () => {
    const mine = await seenFrom(12, false);
    expect(inside(mine).level).toBe(0);
    mine.dispose();
  });

  it('is plain until somebody has looked at it, so a crowd can arrive at once', async () => {
    const view = new AntView('worker', true);
    await antModel('worker');
    await Promise.resolve();
    view.update(pose, 0, DEFAULT_SETTINGS, 1 / 60);
    expect(inside(view).level).toBe(3);
    view.dispose();
  });
});
