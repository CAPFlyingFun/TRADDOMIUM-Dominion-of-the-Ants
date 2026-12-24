/** What a picture takes, and the shadows' share of it. */
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { TriangleCount } from '../../src/game/scene/triangles';
import { TwoPass } from '../../src/game/scene/TwoPass';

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
