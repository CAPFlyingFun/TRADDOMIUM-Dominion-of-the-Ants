/** What a picture takes, and the shadows' share of it. */
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { TriangleCount } from '../../src/game/scene/triangles';

it('counts what is seen and what goes into the shadow maps apart, a picture at a time, over both halves of it', () => {
  // As three does it: one running count, for the shadows and for what is seen.
  const render = { triangles: 5 }, info = { autoReset: true, render, reset: () => { render.triangles = 0; } };
  const shadowMap = { sun: 700, render(this: { sun: number }) { render.triangles += this.sun; } };
  const count = new TriangleCount({ info, shadowMap } as unknown as THREE.WebGLRenderer);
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
