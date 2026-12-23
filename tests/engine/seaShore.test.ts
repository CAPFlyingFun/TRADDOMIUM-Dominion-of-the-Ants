/**
 * The sea where it meets the sand, for somebody who stands on it: water from
 * the first two millimetres of depth, nothing pushed behind its own bed, and
 * nothing worked out that is thrown away.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OceanView } from '../../src/engine/sea/OceanView';
import type { SeaTextures } from '../../src/engine/sea/SeaTextures';
import { FRONT_HIGH, FRONT_LOW } from '../../src/engine/sea/front';
import { FOAM_LINE, makeWaterLook } from '../../src/engine/sea/waterLook';
import type { Heightfield } from '../../src/engine/world/heightfield';
import { SeaSwell } from '../../src/engine/world/sea/swell';

const swell = new SeaSwell({ groundAt: () => -4000 });
const slot = (): { value: THREE.Texture } => ({ value: new THREE.Texture() });
const source = (material: THREE.Material): string => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  (material.onBeforeCompile as unknown as (s: typeof shader) => void)(shader);
  return shader.fragmentShader;
};
const edgeOf = (glsl: string): [number, number] => {
  const [, from, to] = /float edge = smoothstep\((-?[\d.]+), (-?[\d.]+), depth\)/.exec(glsl) ?? [];
  return [Number(from), Number(to)];
};

describe('the ocean on the beach', () => {
  const ocean = new OceanView({ field: { heightAt: () => -400, revision: () => 1 } as unknown as Heightfield, swell, textures: { ripple: slot(), foam: slot() } as unknown as SeaTextures, detail: 'ultra-low' });
  const near = ocean.sheets.near.material as THREE.MeshStandardMaterial, far = ocean.sheets.far.material as THREE.MeshStandardMaterial;

  it('pushes neither sheet back: at a glancing angle that hid metres of it', () => {
    expect([near.polygonOffset, far.polygonOffset]).toEqual([false, false]);
    // Two sheets in one plane, and only one of them writes how deep it is.
    expect([near.depthWrite, far.depthWrite]).toEqual([true, false]);
  });

  it('begins where the sand goes under, and is all there an ant’s height down', () => {
    const [from, to] = edgeOf(source(near));
    expect(from).toBeGreaterThan(0);
    expect(from).toBeLessThan(0.5);
    expect(to).toBeLessThan(4);
  });

  it('ends in a front with a line of foam on it, that a crest pushes up the sand', () => {
    const glsl = source(near);
    // Up the sand is less deep. Between two waves it slides back by less than an ant is long in depth, or dry sand would be water.
    expect(FRONT_HIGH).toBeLessThan(FRONT_LOW);
    expect(FRONT_LOW).toBeLessThan(1);
    // The same swell that lifts the sheet moves the front, and the line of foam stands on the front.
    const at = (word: string): number => glsl.indexOf(word);
    expect(at('float crest = clamp(sw')).toBeGreaterThan(0);
    expect(at('float crest = clamp(sw')).toBeLessThan(at('float swash = smoothstep(-0.6, 0.4, crest)'));
    expect(at('float swash')).toBeLessThan(at('float front = max('));
    expect(glsl).toContain(`mix(${FRONT_LOW.toFixed(2)}, ${FRONT_HIGH.toFixed(2)}, swash) + tongues`);
    expect(glsl).toContain(`float heap = max(${FOAM_LINE.toFixed(2)}, 3.0 * pixel);`);
    expect(glsl).toContain('smoothstep(front + heap, front + heap * 0.3, depth)');
    // It cuts the water off there, and before anything is lit.
    expect(at('edge = smoothstep(front')).toBeLessThan(at('diffuseColor.a *= edge;'));
    // The far sheet only guesses at the bed: cut off by that guess there would be notches in the coast.
    expect(glsl).toContain('bool atEdge = depth <');
    expect(source(far)).toContain('bool atEdge = false;');
  });

  it('has the far sheet, which only guesses at the depth, run on under the land', () => {
    const [from, to] = edgeOf(source(far));
    expect(from).toBeLessThan(to);
    expect(to).toBeLessThan(-100);
  });

  it('throws away what won’t be seen before a single picture is looked up', () => {
    for (const m of [near, far]) {
      const glsl = source(m), body = glsl.slice(glsl.indexOf('float edge = smoothstep'));
      expect(body.indexOf('discard')).toBeGreaterThan(0);
      expect(body.indexOf('discard')).toBeLessThan(body.indexOf('texture2D'));
    }
    expect(source(near)).toContain('if (edge * handOver < 0.005) discard;');
    expect(source(far)).toContain('if (edge * aside < 0.005) discard;');
  });
});

it('leaves water without a shore of its own as it was, in a program of its own', () => {
  const opts = { swell, ripple: slot(), foam: slot(), green: 0, surf: 1, sink: true, edgeLo: 35, edgeHi: 95, midAt: 700, deepAt: 2600, texAmp: 0.4 };
  const plain = makeWaterLook(opts).material, shore = makeWaterLook({ ...opts, shore: true }).material;
  expect(plain.customProgramCacheKey()).not.toBe(shore.customProgramCacheKey());
  for (const word of ['gCover', 'gFoam', 'float rim', 'float open']) {
    expect(source(plain)).not.toContain(word);
    expect(source(shore)).toContain(word);
  }
});
