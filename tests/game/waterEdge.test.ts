/** She is in the water where the foam is, and nowhere else: the edge that is drawn and the one her feet ask for are one. */
import { describe, expect, it } from 'vitest';
import { FRONT_DEEPEST, FRONT_GLSL, FRONT_HIGH, FRONT_LEAST, FRONT_LOW, folded, frontAt, waterOver } from '../../src/engine/sea/front';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { SeaSwell } from '../../src/engine/world/sea/swell';
import { newBody } from '../../src/game/ants/body';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { CombinedSurface } from '../../src/game/ground/surface';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { push } from './antsWorlds';

/** The first beach: seven centimetres down for every metre east. */
const SHORE = world(2_553_765, -914_692);
const survey = (at: WorldPoint): number => (SHORE.wx - at.wx) * 0.07;
/** And the little bumps of its sand. */
const bumps = (at: WorldPoint): number => 0.09 * Math.sin(at.wx * 2.1) * Math.sin(at.wz * 1.7) + 0.05 * Math.sin(at.wx * 5.3 + at.wz * 4.1);

const beach = (): { swell: SeaSwell; surface: CombinedSurface } => {
  const swell = new SeaSwell({ groundAt: survey });
  return { swell, surface: new CombinedSurface({ heightAt: (at) => survey(at) + bumps(at) }, null, (at) => waterOver(swell, at, -survey(at))) };
};

describe('the water’s edge', () => {
  it('is the same sum in the shader and out of it', () => {
    // The shader's own words, read as if they were ours.
    const js = FRONT_GLSL.replace(/vec2 round_ = frontXZ \* ([\d.]+);/, 'const round_ = { x: x * $1, y: z * $1 };').replace(/float (\w+) =/g, 'const $1 =');
    const run = new Function('crest', 'x', 'z', 'sin', 'max', 'mix', 'smoothstep', `${js}\nreturn front;`) as (...a: unknown[]) => number;
    const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
    const smoothstep = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < 400; i += 1) {
      const crest = Math.sin(i * 1.7), wx = 2_553_000 + i * 37.3, wz = -914_000 - i * 91.1;
      expect(run(crest, folded(wx), folded(wz), Math.sin, Math.max, mix, smoothstep)).toBeCloseTo(frontAt(crest, wx, wz), 4);
    }
  });

  it('runs up the sand under a crest and back after it, and never out of its bounds', () => {
    let low = 0, high = 0;
    for (let i = 0; i < 2000; i += 1) {
      const wx = i * 13.7, wz = i * 7.9;
      low += frontAt(-1, wx, wz) / 2000;
      high += frontAt(1, wx, wz) / 2000;
      expect(frontAt(-1, wx, wz)).toBeLessThanOrEqual(FRONT_DEEPEST);
      expect(frontAt(1, wx, wz)).toBeGreaterThanOrEqual(FRONT_LEAST);
    }
    expect(low).toBeCloseTo(FRONT_LOW, 1);
    expect(high).toBeCloseTo(FRONT_HIGH, 1);
  });

  it('is where she begins to be in the water, to less than her own length, through whole waves', () => {
    const { swell, surface } = beach();
    let most = 0;
    for (let t = 0; t < 40; t += 1) {
      swell.tick(0.11);
      const wz = SHORE.wz + t * 31;
      // From the land toward the sea.
      let foam = NaN, wet = NaN;
      for (let x = -20; x < 60 && Number.isNaN(wet); x += 0.02) {
        const at = world(SHORE.wx + x, wz), depth = -survey(at);
        if (Number.isNaN(foam) && depth > frontAt(swell.crestAt(at), at.wx, at.wz)) foam = x;
        const level = surface.waterAt(at);
        if (level !== null && level - 0.08 * 0.6 > surface.groundAt(at)) wet = x;
      }
      expect(wet).toBeGreaterThanOrEqual(foam);
      most = Math.max(most, wet - foam);
    }
    expect(most).toBeLessThan(bodyLength('flyer', DEFAULT_SETTINGS) * 1.5);
  });

  for (const kind of ['worker', 'flyer'] as const satisfies readonly AntKindId[]) {
    for (const dt of [1 / 60, 1 / 30, 1 / 12]) {
      it(`lifts a ${kind} and sets her down again without letting her fall, at ${Math.round(1 / dt)} frames a second`, () => {
        const { swell, surface } = beach();
        let seen = 0, dry = 0, fell = 0, jolt = 0;
        for (const off of [6, 9, 12]) {
          const at = world(SHORE.wx + off, SHORE.wz + off * 40);
          const body = newBody(kind, at, surface.groundAt(at));
          for (let t = 0; t < 8; t += dt) {
            swell.tick(dt);
            const was = body.height;
            stepAnt(body, push(0, 0), surface, DEFAULT_SETTINGS, dt);
            jolt = Math.max(jolt, Math.abs(body.height - was) / dt);
            if (body.mode === 'water') seen += 1;
            else if (body.mode === 'surface') dry += 1;
            else fell += 1;
          }
        }
        expect(seen).toBeGreaterThan(0);
        expect(dry).toBeGreaterThan(0);
        expect(fell).toBe(0);
        expect(jolt).toBeLessThan(90);
      });
    }
  }
});
