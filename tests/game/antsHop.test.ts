/** The small hop, and the slower gear. */
import { describe, expect, it } from 'vitest';
import { newBody } from '../../src/game/ants/body';
import { bodyLength, sprintSpeedOf } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { world } from '../../src/engine/world/coords';
import { FRAMES, OX, OZ, place, push, slab, Walker } from './antsWorlds';

const L = bodyLength('worker', DEFAULT_SETTINGS);
const jump = { jump: true };

describe('a hop', () => {
  it('goes a few body lengths up and is over in about a quarter of a second, at any frame rate', () => {
    for (const dt of FRAMES) {
      const w = new Walker(place([]));
      w.step(push(0, 0, jump), dt);
      let top = 0, time = dt;
      while (w.body.mode === 'air' && time < 2) {
        w.step(push(0, 0), dt);
        top = Math.max(top, w.y);
        time += dt;
      }
      // At 20 pictures a second the very top falls between two of them.
      expect(top / L).toBeGreaterThan(2.1);
      expect(top / L).toBeLessThan(4);
      expect(time).toBeGreaterThan(0.18);
      expect(time).toBeLessThan(0.36);
      expect(w.y).toBeCloseTo(0, 3);
      expect(Math.hypot(w.x, w.z)).toBeLessThan(0.05 * L);
    }
  });

  it('carries her on at the speed she was going, and lands her still running', () => {
    const w = new Walker(place([])).run(push(0, 1, { sprint: true }), 0.5, 1 / 60);
    const from = w.z;
    w.step(push(0, 1, { sprint: true, ...jump }), 1 / 60);
    let t = 1 / 60;
    while (w.body.mode === 'air' && t < 1) {
      w.step(push(0, 1, { sprint: true }), 1 / 60);
      t += 1 / 60;
    }
    expect((w.z - from) / t).toBeGreaterThan(0.85 * sprintSpeedOf('worker', DEFAULT_SETTINGS));
    w.step(push(0, 1, { sprint: true }), 1 / 60);
    expect(w.body.speed).toBeGreaterThan(0.8 * sprintSpeedOf('worker', DEFAULT_SETTINGS));
  });

  it('pushes her off a wall and off the underside of a leaf, and she lands on the floor unhurt', () => {
    // A wall in front of her, and she on it four centimetres up.
    const wall = place([slab(0, 10, 3, 5, 10, 0.5)]);
    const on = new Walker(wall, 'worker', 0, 4, 2.5);
    Object.assign(on.body.up, v3(0, 0, -1));
    Object.assign(on.body.forward, v3(0, 1, 0));
    on.run(push(0, 0), 0.2, 1 / 60);
    expect(on.body.mode).toBe('surface');
    on.step(push(0, 0, jump), 1 / 60);
    on.run(push(0, 0), 1.2, 1 / 60);
    expect(on.body.mode).toBe('surface');
    expect(on.y).toBeCloseTo(0, 2);
    expect(on.z).toBeLessThan(2.5 - 1.2 * L);

    const leaf = place([slab(0, 6, 0, 3, 0.05, 3)]);
    const under = new Walker(leaf, 'worker', 0, 5.95, 0);
    Object.assign(under.body.up, v3(0, -1, 0));
    under.run(push(0, 0), 0.2, 1 / 60);
    expect(under.y).toBeGreaterThan(5.8);
    under.step(push(0, 0, jump), 1 / 60);
    under.run(push(0, 0), 1.2, 1 / 60);
    expect(under.y).toBeCloseTo(0, 2);
    expect(under.body.mode).toBe('surface');
  });

  it('costs a little, needs a moment between, and is not there when she is worn out', () => {
    const w = new Walker(place([]));
    w.step(push(0, 0, jump), 1 / 60);
    expect(w.body.stamina).toBeLessThan(0.97);
    expect(w.body.stamina).toBeGreaterThan(0.9);
    let hops = 1, was: string = 'air';
    w.run(() => push(0, 0, jump), 3, 1 / 60, () => {
      if (was !== 'air' && w.body.mode === 'air') hops += 1;
      was = w.body.mode;
    });
    expect(hops).toBeLessThan(3 / 0.33);
    const tired = new Walker(place([]));
    Object.assign(tired.body, { stamina: 0.1, spent: true });
    tired.step(push(0, 0, jump), 1 / 60);
    expect(tired.body.mode).toBe('surface');
  });
});

describe('the slower gear', () => {
  const run = (gear: number, seconds: number): { far: number; left: number } => {
    const body = newBody('worker', world(OX, OZ), 0);
    const { surface } = place([]);
    for (let i = 0; i < seconds * 60; i++) stepAnt(body, push(0, 1, { sprint: true, gear }), surface, DEFAULT_SETTINGS, 1 / 60);
    return { far: body.at.wz - OZ, left: 1 - body.stamina };
  };

  it('takes her half as far for half the breath, and leaves full speed as it was', () => {
    const full = run(1, 5), half = run(0.5, 5);
    expect(full.far).toBeGreaterThan(17.5 * 5 * 0.97);
    expect(half.far / full.far).toBeCloseTo(0.5, 2);
    expect(half.left / full.left).toBeCloseTo(0.5, 2);
  });
});
