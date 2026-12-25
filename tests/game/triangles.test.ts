/** What a picture takes, and the shadows' share of it. */
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { TriangleCount } from '../../src/game/scene/triangles';
import { lap, NEAREST, SPLIT, TwoPass } from '../../src/game/scene/TwoPass';

it('counts what is seen and what goes into the shadow maps apart, a picture at a time, over both halves of it', () => {
  // As three does it: one running count, for the shadows and for what is seen.
  const render = { triangles: 5 }, info = { autoReset: true, render, reset: () => { render.triangles = 0; } };
  const shadowMap = { sun: 700, render(this: { sun: number }) { render.triangles += this.sun; } };
  const count = TriangleCount.of({ info, shadowMap } as unknown as THREE.WebGLRenderer);
  expect(info.autoReset).toBe(false);
  for (let picture = 0; picture < 2; picture += 1) {
    count.begin();
    render.triangles += 1000;
    (shadowMap.render as (...a: unknown[]) => void)([], null, null);
    render.triangles += 9000;
    count.end();
    expect(count.now).toEqual({ seen: 10_000, shade: 700 });
  }
});

it('counts one picture by what its triangles belong to when it is asked to, and leaves the renderer as it was', () => {
  const render = { triangles: 0, calls: 0 }, info = { autoReset: true, render, reset: () => { render.triangles = render.calls = 0; } };
  const gl = {
    info, shadowMap: { render: () => gl.renderBufferDirect(null, null, null, null, { name: 'ant', n: 5 }) },
    renderBufferDirect: (...a: unknown[]) => {
      const { n } = a[4] as { n: number };
      // As three does it: what has no triangles in it is no draw.
      if (n === 0) return;
      render.triangles += n;
      render.calls += 1;
    },
  };
  const count = TriangleCount.of(gl as unknown as THREE.WebGLRenderer), draw = gl.renderBufferDirect;
  const picture = (partOf: ((o: THREE.Object3D) => string) | null): void => {
    count.begin(partOf);
    (gl.shadowMap.render as (...a: unknown[]) => void)([], null, null);
    for (const [name, n] of [['ant', 30], ['sea', 100], ['sea', 11], ['sky', 0]] as const) gl.renderBufferDirect(null, null, null, null, { name, n });
    count.end();
    expect(count.now).toEqual({ seen: 141, shade: 5 });
  };
  picture(null);
  expect(count.parts.size).toBe(0);
  picture((o) => o.name);
  expect(Object.fromEntries(count.parts)).toEqual({ ant: { seen: 30, shadows: 5, draws: 2 }, sea: { seen: 111, shadows: 0, draws: 2 } });
  expect(gl.renderBufferDirect).toBe(draw);
  expect(TriangleCount.of(gl as unknown as THREE.WebGLRenderer)).toBe(count);
});

it('draws the shadows before anything of the picture, the screen wiped only then, with the eye that sees what throws them', () => {
  const said: string[] = [], names = new Map<unknown, string>();
  const gl = {
    info: { autoReset: true, render: { triangles: 0, calls: 0 }, reset: () => undefined }, autoClear: true,
    shadowMap: { enabled: false, type: 0, autoUpdate: true, needsUpdate: false, render: (_lights: unknown, _scene: unknown, camera: unknown) => { said.push(`shadows for ${names.get(camera)}`); } },
    setClearColor: () => undefined, clearDepth: () => said.push('depth wiped'),
    // As three does it.
    render: (scene: unknown, camera: unknown) => {
      if (gl.shadowMap.needsUpdate) (gl.shadowMap.render as (...a: unknown[]) => void)([], scene, camera);
      gl.shadowMap.needsUpdate = false;
      if (gl.autoClear) said.push('screen wiped');
      said.push(`${names.get(camera)} drawn`);
    },
  };
  const passes = new TwoPass(gl as unknown as THREE.WebGLRenderer);
  names.set(passes.near, 'near').set(passes.far, 'far');
  for (let picture = 0; picture < 2; picture += 1) {
    passes.render(new THREE.Scene(), new THREE.Color());
    expect(said.splice(0)).toEqual(['shadows for near', 'screen wiped', 'far drawn', 'depth wiped', 'near drawn']);
  }
});

/** How far off, cm, a phone may take the near picture's far end to be: it keeps 24 bits of a number, and a triangle there has corners half as far again. */
const mistake = (nearest: number): number => {
  const slope = (2 * nearest) / (SPLIT - nearest), far = SPLIT * 1.5, step = 2 ** (Math.floor(Math.log2(far)) - 23);
  return step / slope;
};

it('laps the two pictures over by more than the near one can be mistaken in, and by the dots of a low eye', () => {
  for (const [eyes, nearest] of [[false, NEAREST.behind], [true, NEAREST.eyes]] as const) {
    for (const height of [2, 60, 400, 1650, 50_000]) {
      const { changes, begins } = lap(eyes, height);
      // The sea of the near picture ends before that one may, by two such mistakes and half of what a dot there covers.
      const dot = (SPLIT * SPLIT * ((2 * Math.tan(Math.PI / 6)) / 430)) / height / 2;
      expect(SPLIT - changes, `${height}`).toBeGreaterThan(2 * mistake(nearest) + Math.min(290, dot));
      expect(changes - begins, `${height}`).toBeGreaterThanOrEqual(Math.min(290, dot));
      expect(begins).toBeGreaterThan(SPLIT / 3);
    }
  }
});

it('knows sand from water at every distance a shore is seen from', () => {
  // A step of a 24-bit depth buffer, cm along the view, so far off in a picture that begins at `from`.
  const step = (off: number, from: number): number => (off * off) / (from * 2 ** 24);
  expect(step(SPLIT, NEAREST.behind)).toBeLessThan(1);
  for (const height of [15, 300, 1700]) for (const off of [SPLIT, 6000, 20_000]) expect(step(off, lap(false, height).begins)).toBeLessThan(0.05);
});

it('tells the sea where to change over, whoever looks and from how high', () => {
  const seam = new THREE.Vector2(), passes = new TwoPass({ shadowMap: { render: () => undefined }, info: { render: { triangles: 0 }, reset: () => undefined } } as unknown as THREE.WebGLRenderer, seam);
  for (const [eyes, height] of [[false, 1650], [true, 1650], [false, 40]] as const) {
    passes.lookOut(eyes);
    passes.near.position.y = height;
    passes.sync();
    const { changes, begins } = lap(eyes, height);
    expect([seam.x, seam.y, passes.far.near]).toEqual([changes, SPLIT, begins]);
    // The number the sea's shader tells the two pictures apart by.
    expect(passes.near.projectionMatrix.elements[14]).toBeGreaterThan(-20);
    expect(passes.far.projectionMatrix.elements[14]).toBeLessThan(-20);
  }
});
