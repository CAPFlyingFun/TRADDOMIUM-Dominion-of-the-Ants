/** Falling through real air: nothing says how fast, it comes out of weight, outline and air. */
import { describe, expect, it } from 'vitest';
import { AIR_STEP, airDensity, fallingOf, fallStep, terminalSpeed } from '../../src/game/ants/aero';
import { newBody } from '../../src/game/ants/body';
import { FALL_SPEED } from '../../src/game/net/Host';
import { ANT_KIND_IDS } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { DEFAULT_SETTINGS, readSettings, SETTING_SPECS, type WorldSettings } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { world } from '../../src/engine/world/coords';
import { FRAMES, OX, OZ, place, push } from './antsWorlds';

const UP = v3(0, 1, 0), AHEAD = v3(0, 0, 1);
const settings = (more: Partial<WorldSettings>): WorldSettings => readSettings({ ...DEFAULT_SETTINGS, ...more });

/** Fall for some seconds, held one way, and say how fast she ends up, m/s. */
function drop(kind: 'worker' | 'soldier' | 'flyer', s: WorldSettings, up = UP, forward = AHEAD, seconds = 3, wind = v3()): { x: number; y: number; z: number } {
  const v = v3(), a = fallingOf(kind, s, 0);
  for (let t = 0; t < seconds; t += AIR_STEP) fallStep(v, a, up, forward, 1, wind);
  return v;
}

describe('how fast she falls', () => {
  it('is a metre and a half to two and a half a second, heavier ants faster, and is nowhere written down', () => {
    const speeds = (['worker', 'soldier', 'flyer'] as const).map((k) => -drop(k, DEFAULT_SETTINGS).y);
    expect(speeds[0]).toBeGreaterThan(1.4);
    expect(speeds[0]).toBeLessThan(1.9);
    expect(speeds[1]).toBeGreaterThan(speeds[0]);
    expect(speeds[2]).toBeGreaterThan(speeds[1]);
    expect(speeds[2]).toBeLessThan(3);
    // Falling and asking agree.
    (['worker', 'soldier', 'flyer'] as const).forEach((k, i) => expect(terminalSpeed(k, DEFAULT_SETTINGS)).toBeCloseTo(speeds[i], 2));
  });

  it('begins as plain gravity and is most of the way there in a fifth of a second or two', () => {
    const v = v3(), a = fallingOf('worker', DEFAULT_SETTINGS, 0);
    fallStep(v, a, UP, AHEAD, 1);
    expect(-v.y / AIR_STEP).toBeCloseTo(9.81, 0);
    for (let t = AIR_STEP; t < 0.4; t += AIR_STEP) fallStep(v, a, UP, AHEAD, 1);
    expect(-v.y).toBeGreaterThan(0.9 * terminalSpeed('worker', DEFAULT_SETTINGS));
  });

  it('answers to weight, drag, air and height the way it should', () => {
    const plain = terminalSpeed('worker', DEFAULT_SETTINGS);
    expect(terminalSpeed('worker', settings({ massWorker: 3.6 }))).toBeGreaterThan(1.3 * plain);
    expect(terminalSpeed('worker', settings({ dragWorker: 4 }))).toBeLessThan(0.6 * plain);
    expect(terminalSpeed('worker', settings({ airDensity: 5 }))).toBeLessThan(0.65 * plain);
    // Thinner air on the mountain.
    expect(airDensity(1.2, 1500)).toBeCloseTo(1.006, 2);
    expect(terminalSpeed('worker', DEFAULT_SETTINGS, 1500)).toBeGreaterThan(plain * 1.02);
    // A bigger ant is heavier for her outline.
    expect(terminalSpeed('worker', settings({ antSize: 2 }))).toBeGreaterThan(1.4 * plain);
  });

  it('depends on how she is turned and whether her legs are out', () => {
    const flat = -drop('worker', DEFAULT_SETTINGS).y;
    const noseDown = -drop('worker', DEFAULT_SETTINGS, v3(0, 0, 1), v3(0, -1, 0)).y;
    expect(noseDown).toBeGreaterThan(1.2 * flat);
    const v = v3(), a = fallingOf('worker', DEFAULT_SETTINGS, 0);
    for (let t = 0; t < 3; t += AIR_STEP) fallStep(v, a, UP, AHEAD, 0);
    expect(-v.y).toBeGreaterThan(1.08 * flat);
  });

  it('would carry her with the wind, once there is one', () => {
    const v = drop('worker', DEFAULT_SETTINGS, UP, AHEAD, 4, v3(3, 0, 0));
    expect(v.x).toBeCloseTo(3, 1);
    expect(-v.y).toBeGreaterThan(1.2);
  });

  it('stays finite and under the host’s limit at both ends of every slider', () => {
    const dials = SETTING_SPECS.filter((s) => /^(mass|drag|air|antSize)/.test(s.id));
    expect(dials).toHaveLength(8);
    for (const kind of ANT_KIND_IDS) {
      for (let bits = 0; bits < 2 ** dials.length; bits++) {
        const s = settings(Object.fromEntries(dials.map((d, i) => [d.id, bits & (1 << i) ? d.max : d.min])));
        const v = v3(0, 9, 9), a = fallingOf(kind, s, 0);
        for (let i = 0; i < 240; i++) fallStep(v, a, UP, AHEAD, 1);
        expect(Number.isFinite(v.x + v.y + v.z)).toBe(true);
        expect(v.y).toBeLessThan(0);
        expect(-v.y * 100).toBeLessThan(FALL_SPEED);
      }
    }
  });
});

describe('a fall in the game', () => {
  const fallFrom = (dt: number, kind: 'worker' | 'flyer' = 'worker', height = 300): { time: number; heights: Map<number, number>; along: number } => {
    const { surface } = place([]), body = newBody(kind, world(OX, OZ), height), heights = new Map<number, number>();
    body.mode = 'air';
    if (kind === 'flyer') stepAnt(body, push(0, 0, { fly: true }), surface, DEFAULT_SETTINGS, dt);
    else body.velocity.z = 18;
    let time = kind === 'flyer' ? dt : 0;
    while (body.mode === 'air' && time < 20) {
      stepAnt(body, push(0, 0), surface, DEFAULT_SETTINGS, dt);
      time += dt;
      const tenth = Math.round(time * 10);
      if (Math.abs(time * 10 - tenth) < 1e-6) heights.set(tenth, body.height);
    }
    return { time, heights, along: body.at.wz - OZ };
  };

  it('is the same fall at 20 pictures a second as at 240', () => {
    const fine = fallFrom(1 / 240);
    for (const dt of [1 / 120, ...FRAMES]) {
      const rough = fallFrom(dt);
      for (const [tenth, height] of fine.heights) {
        const other = rough.heights.get(tenth);
        // 3 metres down, within half a millimetre.
        if (other !== undefined && height > 1 && other > 1) expect(Math.abs(other - height)).toBeLessThan(0.05);
      }
      expect(Math.abs(rough.time - fine.time)).toBeLessThan(dt * 1.5);
    }
  });

  it('takes a worker about two seconds from three metres, and slows her sideways', () => {
    const f = fallFrom(1 / 60);
    expect(f.time).toBeGreaterThan(1.7);
    expect(f.time).toBeLessThan(2.3);
    expect(f.along).toBeGreaterThan(1);
    expect(f.along).toBeLessThan(8);
  });

  it('is for a flyer too, when she lets go of the air', () => {
    const f = fallFrom(1 / 60, 'flyer');
    expect(f.time).toBeGreaterThan(1);
    expect(f.time).toBeLessThan(1.8);
  });

  it('costs next to nothing: a thousand falling ants in a frame', () => {
    const { surface } = place([]);
    const ants = Array.from({ length: 1000 }, (_, i) => {
      const b = newBody('worker', world(OX + i, OZ), 1e5);
      b.mode = 'air';
      return b;
    });
    const still = push(0, 0);
    for (let i = 0; i < 20; i++) for (const b of ants) stepAnt(b, still, surface, DEFAULT_SETTINGS, 1 / 60);
    const began = performance.now();
    for (let i = 0; i < 30; i++) for (const b of ants) stepAnt(b, still, surface, DEFAULT_SETTINGS, 1 / 60);
    const each = (performance.now() - began) / 30_000;
    console.log(`one falling ant, one frame: ${(each * 1000).toFixed(2)} µs`);
    expect(each).toBeLessThan(0.05);
  });
});
