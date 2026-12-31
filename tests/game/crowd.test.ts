/** Other ants: when they fade, what they are drawn as, and what a slow phone does to them. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { detailOf } from '../../src/engine/fauna/detail';
import { world } from '../../src/engine/world/coords';
import { AntView } from '../../src/game/ants/AntView';
import { antModel, type AntRig } from '../../src/game/ants/antModel';
import type { AntPose } from '../../src/game/ants/body';
import { CrowdDetail, fadeReach, isBefore } from '../../src/game/ants/crowd';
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

describe('whoever is between the eye and her', () => {
  // The eye a little behind her and over her, as it is behind a Juvenile.
  const eye = { x: 0, y: 0.3, z: -1.6 }, her = { x: 0, y: 0, z: 0 }, is = (x: number, z: number, was = false): boolean => isBefore(eye, her, { x, y: 0, z }, 0.6, 0.32, was);

  it('is seen through: a Major right behind her, or at the lens, and nobody beside her, before her or off to the side', () => {
    expect([is(0, -0.8), is(0.2, -0.8), is(0, -1.5)]).toEqual([true, true, true]);
    expect([is(0, 0.7), is(0.7, 0), is(0.7, -0.8), is(0, -2.2)]).toEqual([false, false, false, false]);
  });

  it('is not seen through and then not again for every hair she moves', () => {
    const edge = [...Array(100).keys()].map((i) => i / 100).find((x) => !is(x, -0.8))!;
    expect([is(edge, -0.8), is(edge, -0.8, true), is(edge * 1.3, -0.8, true)]).toEqual([false, true, false]);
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
    await antModel('worker');
  }, 60_000);

  const pose: AntPose = { at: world(3, 5), height: 7, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode: 'surface', speed: 0 };
  const inside = (view: AntView): { rig: AntRig; far: THREE.Mesh | null; level: number } => view as unknown as { rig: AntRig; far: THREE.Mesh | null; level: number };
  const seenFrom = async (lengths: number, other = true): Promise<AntView> => {
    const view = new AntView('worker', other);
    await antModel('worker');
    await Promise.resolve();
    view.update(pose, 0, DEFAULT_SETTINGS, 1 / 60, lengths * bodyLength('worker', DEFAULT_SETTINGS));
    return view;
  };
  const triangles = (view: AntView): number => {
    let sum = 0;
    view.group.traverseVisible((o) => { const { geometry } = o as THREE.Mesh; if (geometry?.index) sum += Math.min(geometry.drawRange.count, geometry.index.count) / 3; });
    return sum;
  };

  it('has fewer triangles at every step, on the same bones while it still walks', async () => {
    const views = [await seenFrom(3), await seenFrom(8), await seenFrom(14), await seenFrom(28), await seenFrom(120)];
    expect(views.map((v) => inside(v).level)).toEqual([0, 1, 2, 3, 4]);
    for (let i = 1; i < views.length; i += 1) expect(triangles(views[i])).toBeLessThan(triangles(views[i - 1]) * 0.5);
    expect(views.map((v) => v.isCheap)).toEqual([false, false, false, false, true]);
    const whole = inside(views[0]).rig.meshes[0].geometry;
    views.slice(1, 4).forEach((v, i) => expect(inside(v).rig.meshes[0].geometry).toBe(detailOf(whole)!.levels[i + 1]));
    for (const v of views) v.dispose();
  });

  it('puts its feet in the same places whatever it is drawn as', async () => {
    const steps = async (lengths: number): Promise<number[]> => {
      const view = await seenFrom(lengths), at = new THREE.Vector3(), feet: number[] = [];
      for (let i = 1; i <= 25; i += 1) view.update({ ...pose, at: world(3, 5 + i * 0.02), speed: 1.2 }, i * 0.02, DEFAULT_SETTINGS, 1 / 60, lengths * bodyLength('worker', DEFAULT_SETTINGS));
      view.group.updateMatrixWorld(true);
      for (const leg of inside(view).rig.legs) at.setFromMatrixPosition((leg.ankle ?? leg.knee).matrixWorld).toArray(feet, feet.length);
      view.dispose();
      return feet;
    };
    // Steps are offset from ant to ant so that a crowd doesn't march; these are to start alike.
    const same = async (lengths: number): Promise<number[]> => { const real = AntView.prototype.update; try { AntView.prototype.update = function (this: AntView, ...a) { (this as unknown as { phase: number }).phase = 0; return real.apply(this, a); }; return await steps(lengths); } finally { AntView.prototype.update = real; } };
    const whole = await same(3);
    for (const lengths of [8, 14, 28]) (await same(lengths)).forEach((v, i) => expect(v).toBeCloseTo(whole[i], 6));
  });

  it('wears a skin of its own while it fades, casts no shadow then, and gets the old one back', async () => {
    const view = await seenFrom(3), mesh = inside(view).rig.meshes[0], skin = mesh.material;
    view.fading = true;
    expect(mesh.material).not.toBe(skin);
    expect(mesh.castShadow).toBe(false);
    view.fading = false;
    expect(mesh.material).toBe(skin);
    expect(mesh.castShadow).toBe(true);
    view.dispose();
  });

  it('wears another while it stands before her, with its shadow, and one who fades far off wears that one', async () => {
    const view = await seenFrom(3), mesh = inside(view).rig.meshes[0], skin = mesh.material;
    view.before = true;
    const clear = mesh.material;
    expect([clear === skin, mesh.castShadow, view.before]).toEqual([false, true, true]);
    view.fading = true;
    expect([mesh.material === skin, mesh.material === clear]).toEqual([false, false]);
    view.fading = false;
    expect(mesh.material).toBe(clear);
    view.before = false;
    expect(mesh.material).toBe(skin);
    view.dispose();
  });

  it('has her own ant drawn by the same rule', async () => {
    const mine = await seenFrom(8, false), near = await seenFrom(3, false);
    expect([inside(mine).level, inside(near).level]).toEqual([1, 0]);
    mine.dispose();
    near.dispose();
  });

  it('is the still one until somebody has looked at it, so a crowd can arrive at once', async () => {
    const view = new AntView('worker', true);
    await antModel('worker');
    await Promise.resolve();
    view.update(pose, 0, DEFAULT_SETTINGS, 1 / 60);
    expect(inside(view).level).toBe(4);
    view.dispose();
  });
});
