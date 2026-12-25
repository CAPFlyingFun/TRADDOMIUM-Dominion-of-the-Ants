/** How far round her the ground's detail reaches: Joshua's distances, the two multipliers, and distances of their own. */
import { describe, expect, it } from 'vitest';
import type { Vector4 } from 'three';
import { MESH_SIZES } from '../../src/game/ground/GroundMesh';
import { GroundPaint } from '../../src/game/ground/paint';
import { FAR_GLSL, NEAR_GLSL, SPARING_GLSL } from '../../src/game/ground/paintFast';
import { ORIGINAL_GLSL } from '../../src/game/ground/paintOriginal';
import { noPictures, reachUniforms } from '../../src/game/ground/Pictures';
import { LEAST_REACH, MOST_REACH, reachesOf, REACHES, reachWords, readOwn, type ReachChoice } from '../../src/game/ground/reach';
import { GroundShape } from '../../src/game/ground/shape';
import type { Habitat } from '../../src/engine/world/habitat';
import { MY_DEFAULTS, readMine } from '../../src/game/mine';
import { MATERIAL_LEVELS, TEXTURE_LEVELS } from '../../src/game/settings';

const at = (textureReach: number, materialReach: number, ownReach: ReachChoice['ownReach'] = {}): ReachChoice => ({ textureReach, materialReach, ownReach });
const row = (choice: ReachChoice, name: 'texture' | 'material'): number[] => REACHES.filter((r) => r.row === name).map((r) => reachesOf(choice)[r.id]);

describe('how far the ground’s detail reaches', () => {
  it('is half of Joshua’s distances to begin with, and all of them at 100%', () => {
    expect([MY_DEFAULTS.textureReach, MY_DEFAULTS.materialReach, MY_DEFAULTS.ownReach]).toEqual([50, 50, {}]);
    expect(row(MY_DEFAULTS, 'material')).toEqual([2.5, 6, 10, 25]);
    expect(row(at(100, 100), 'material')).toEqual([5, 12, 20, 50]);
    expect(row(at(100, 100), 'texture')).toEqual([5, 8, 10, 12, 20, 50]);
    expect(row(at(50, 100), 'texture')).toEqual([2.5, 4, 5, 6, 10, 25]);
    expect(Object.values(MATERIAL_LEVELS)).toEqual([5, 12, 20, 50]);
  });

  it('has two multipliers that leave each other alone', () => {
    expect(row(at(200, 50), 'material')).toEqual(row(at(10, 50), 'material'));
    expect(row(at(50, 200), 'texture')).toEqual(row(at(50, 10), 'texture'));
  });

  it('lets one distance be on its own, and is never finer farther off', () => {
    const own = at(50, 50, { high: 9, sampled: 40 });
    expect(row(own, 'texture')).toEqual([2.5, 9, 9, 9, 10, 25]);
    expect(row(own, 'material')).toEqual([2.5, 6, 40, 40]);
    // It stays where it is while the others move.
    expect(row(at(100, 100, { high: 9 }), 'texture')).toEqual([5, 9, 10, 12, 20, 50]);
  });

  it('never goes past what the fine mesh covers, whatever is asked for', () => {
    const most = Math.max(...row(at(200, 200, { grain: MOST_REACH, plain: MOST_REACH }), 'material'));
    for (const { steps, finest, levels } of Object.values(MESH_SIZES)) expect((steps / 2 - 2) * finest * 2 ** (levels - 1) * 0.98).toBeGreaterThan(most * 1.05);
    expect(readOwn({ max: 1e9, full: -3, high: 'far', nonsense: 4 })).toEqual({ max: TEXTURE_LEVELS.max * 4, full: LEAST_REACH });
    expect([readOwn(null), readOwn('x'), readOwn({ low: NaN })]).toEqual([{}, {}, {}]);
  });

  it('is kept with her other settings, and one that is left out goes by its multiplier again', () => {
    const some = readMine({ textureReach: 75, ownReach: { full: 4 } });
    expect([some.textureReach, some.ownReach]).toEqual([75, { full: 4 }]);
    expect(readMine({ ownReach: {} }, some).ownReach).toEqual({});
    expect(readMine({ blur: false }, some).ownReach).toEqual({ full: 4 });
    expect(readMine({ textureReach: 1e6, materialReach: -4 })).toMatchObject({ textureReach: 200, materialReach: 10 });
    expect(readMine({ groundShader: 'original' }).groundShader).toBe('original');
    expect(readMine({ groundShader: 'best' }).groundShader).toBe('new');
  });

  it('can be read in a report, short enough for a phone', () => {
    expect(reachWords(MY_DEFAULTS, 'texture')).toBe('50%: 2.5, 4, 5, 6, 10, 25 cm');
    expect(reachWords(at(50, 55, { full: 4 }), 'material')).toBe('55%: 4*, 6.6, 11, 27.5 cm');
    expect(reachWords(at(200, 200, Object.fromEntries(REACHES.map((r) => [r.id, r.most]))), 'texture').length).toBeLessThan(40);
  });
});

describe('what the shaders are told', () => {
  const told = (choice: ReachChoice): { at: number[]; over: number; out: number[]; mat: number[] } => {
    const u = noPictures();
    reachUniforms(reachesOf(choice), u);
    const list = (name: string): number[] => (u[name].value as Vector4).toArray();
    return { at: list('uTexAt'), over: u.uTexOver.value as number, out: list('uTexOut'), mat: list('uMatAt') };
  };

  it('is exactly what was written into them up to v3.0.33, at 100%', () => {
    const { max, high, medium, low, ultraLow, plain, picturesThin, plainThins } = TEXTURE_LEVELS, now = told(at(100, 100));
    expect(now.at).toEqual([max, high, medium, low]);
    expect(now.over).toBe(1);
    now.out.forEach((v, i) => expect(v).toBeCloseTo([picturesThin, ultraLow + 1, plainThins, plain + 1][i], 9));
    expect(now.mat).toEqual([5, 12, 20, 50]);
  });

  it('fades over shorter stretches where the distances are shorter, and never from one dot to the next', () => {
    const half = told(at(50, 50)), least = told(at(10, 10));
    expect(half.over).toBe(0.5);
    half.out.forEach((v, i) => expect(v).toBeCloseTo(told(at(100, 100)).out[i] / 2, 9));
    for (const t of [half, least]) {
      expect(t.over).toBeGreaterThan(0);
      expect(t.out[1]).toBeGreaterThan(t.out[0]);
      expect(t.out[3]).toBeGreaterThan(t.out[2]);
    }
  });

  it('comes to all that wears a picture, and the original ground goes by the textures’ alone', () => {
    for (const code of [NEAR_GLSL, FAR_GLSL, ORIGINAL_GLSL]) expect(code).toContain('uniform vec4 uTexAt;');
    expect(NEAR_GLSL).toContain(SPARING_GLSL);
    for (const code of [FAR_GLSL, ORIGINAL_GLSL]) expect(code).not.toContain('uMatAt');
  });
});

describe('the ground’s two shaders', () => {
  const shader = (): { uniforms: object; vertexShader: string; fragmentShader: string } => ({
    uniforms: {}, vertexShader: 'void main() {\n#include <fog_vertex>\n}', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>',
  });
  const reads = (code: string): number => (code.match(/textureGrad\(|textureLod\(|texture\(/g) ?? []).length;

  it('are two programs, and going from one to the other is news once', () => {
    const paint = new GroundPaint(new GroundShape(() => ({}) as Habitat)), first = paint.shader;
    expect(paint.useOriginal(false)).toBe(false);
    expect(paint.useOriginal(true)).toBe(true);
    expect(paint.useOriginal(true)).toBe(false);
    expect(paint.shader).not.toBe(first);
    const old = shader(), now = shader();
    paint.patch(old as never, true);
    paint.useOriginal(false);
    paint.patch(now as never, true);
    expect(old.vertexShader).not.toContain('corner(');
    expect(now.vertexShader).toContain('corner(vGroundXZ');
    expect(old.fragmentShader).toContain(ORIGINAL_GLSL);
    expect(now.fragmentShader).toContain(NEAR_GLSL);
  });

  it('leaves nothing of the close ground in the shader of what lies far off', () => {
    const paint = new GroundPaint(new GroundShape(() => ({}) as Habitat)), far = shader();
    paint.patch(far as never, false);
    expect(far.fragmentShader).toContain(FAR_GLSL);
    expect(far.vertexShader).not.toContain('corner(');
    expect(reads(FAR_GLSL)).toBeLessThan(reads(ORIGINAL_GLSL));
  });
});
