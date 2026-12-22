/** The small hop, and the slower gear. */
import { describe, expect, it } from 'vitest';
import { newBody } from '../../src/game/ants/body';
import { bodyLength, hopHeightOf, sprintSpeedOf, type AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { DEFAULT_SETTINGS, readSettings, type WorldSettings } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { world } from '../../src/engine/world/coords';
import { FRAMES, OX, OZ, pebble, place, push, slab, Walker } from './antsWorlds';

const L = bodyLength('worker', DEFAULT_SETTINGS);
const jump = { jump: true };
const settings = (more: Partial<WorldSettings>): WorldSettings => ({ ...DEFAULT_SETTINGS, ...more });

/** One hop from standing or running on flat ground at `y`: how high, how long up and in all, and how far. */
function hopOnce(kind: AntKindId, s: WorldSettings, dt: number, run = 0, y = 0, gear = 1): { high: number; up: number; long: number; far: number; used: number } {
  const w = new Walker(place([], () => y), kind, 0, y, 0, s);
  const go = { sprint: run > 0, gear };
  if (run > 0) w.run(push(0, 1, go), 0.5, dt);
  const z = w.z, before = w.body.stamina;
  let high = 0, up = 0, long = 0;
  w.step(push(0, run, { ...go, ...jump }), dt);
  for (long = dt; w.body.mode === 'air' && long < 4; long += dt) {
    if (w.y - y > high) {
      high = w.y - y;
      up = long;
    }
    w.step(push(0, run, go), dt);
  }
  return { high, up, long, far: w.z - z, used: before - w.body.stamina };
}

describe('a hop', () => {
  it('is one and a half of her own body lengths high, whichever ant she is and however high the ground is', () => {
    for (const kind of ['worker', 'soldier'] as const) {
      const length = bodyLength(kind, DEFAULT_SETTINGS);
      expect(hopHeightOf(kind, DEFAULT_SETTINGS)).toBeCloseTo(1.5 * length, 9);
      for (const y of [0, 250, 90_000]) expect(hopOnce(kind, DEFAULT_SETTINGS, 1 / 120, 0, y).high / length).toBeCloseTo(1.5, 1);
      // At 20 pictures a second the very top may fall between two of them.
      for (const dt of FRAMES) {
        const { high } = hopOnce(kind, DEFAULT_SETTINGS, dt);
        expect(high / length).toBeGreaterThan(1.35);
        expect(high / length).toBeLessThanOrEqual(1.5);
      }
    }
  });

  it('can be set for each ant on her own, and never above two body lengths', () => {
    const s = readSettings({ hopWorker: 9, hopSoldier: 0.7 });
    expect(hopOnce('worker', s, 1 / 120).high / L).toBeCloseTo(2, 1);
    expect(hopOnce('soldier', s, 1 / 120).high / bodyLength('soldier', s)).toBeCloseTo(0.7, 1);
  });

  it('rises in 0.18 s and comes down slower, in about half a second altogether', () => {
    for (const dt of [1 / 120, ...FRAMES]) {
      const { up, long } = hopOnce('worker', DEFAULT_SETTINGS, dt);
      expect(Math.abs(up - 0.18)).toBeLessThan(dt + 0.005);
      expect(long).toBeGreaterThan(0.45);
      expect(long).toBeLessThan(0.6 + dt);
    }
  });

  it('takes as long as it is set to, without going any higher or farther', () => {
    const slow = settings({ hopUp: 0.5, hopDown: 1.2 });
    const h = hopOnce('worker', slow, 1 / 60, 1);
    expect(h.long).toBeGreaterThan(1.6);
    expect(h.long).toBeLessThan(1.8);
    expect(h.high / L).toBeCloseTo(1.5, 1);
    expect(h.far / L).toBeLessThan(12.8);
  });

  it('carries her on, but never more than a dozen body lengths', () => {
    for (const kind of ['worker', 'soldier'] as const) {
      const length = bodyLength(kind, DEFAULT_SETTINGS);
      for (const dt of FRAMES) {
        const { far } = hopOnce(kind, DEFAULT_SETTINGS, dt, 1);
        expect(far / length).toBeGreaterThan(9);
        expect(far / length).toBeLessThan(13.2);
      }
    }
    // At precision speed the air doesn't slow her at all.
    const easy = hopOnce('worker', DEFAULT_SETTINGS, 1 / 60, 1, 0, 0.5);
    expect(easy.far / easy.long).toBeGreaterThan(8.8);
  });

  it('is never the quick or the cheap way to travel', () => {
    const go = (hopping: boolean, sprint: boolean, gear: number): { speed: number; perCm: number } => {
      const body = newBody('worker', world(OX, OZ), 0), { surface } = place([]);
      let used = 0;
      for (let i = 0; i < 12 * 60; i++) {
        body.stamina = 1;
        stepAnt(body, push(0, 1, { sprint, gear, jump: hopping }), surface, DEFAULT_SETTINGS, 1 / 60);
        used += 1 - body.stamina;
      }
      const far = body.at.wz - OZ;
      return { speed: far / 12, perCm: used / far };
    };
    for (const gear of [1, 0.5]) {
      const sprint = go(false, true, gear), hops = go(true, true, gear);
      expect(hops.speed).toBeLessThanOrEqual(sprint.speed * 1.005);
      expect(hops.perCm).toBeGreaterThan(1.5 * sprint.perCm);
    }
    // At full speed it is slower even than running without sprinting.
    expect(go(true, true, 1).speed).toBeLessThan(go(false, false, 1).speed);
  });

  it('off a sprint goes on costing what a sprint costs', () => {
    const still = hopOnce('worker', DEFAULT_SETTINGS, 1 / 60).used, sprinting = hopOnce('worker', DEFAULT_SETTINGS, 1 / 60, 1).used;
    expect(still).toBeCloseTo(0.05, 2);
    expect(sprinting).toBeGreaterThan(0.085);
    expect(sprinting).toBeLessThan(0.11);
  });

  it('lands her still running', () => {
    const w = new Walker(place([])).run(push(0, 1, { sprint: true }), 0.5, 1 / 60);
    w.step(push(0, 1, { sprint: true, ...jump }), 1 / 60);
    while (w.body.mode === 'air') w.step(push(0, 1, { sprint: true }), 1 / 60);
    expect(w.body.speed).toBeGreaterThan(5);
    w.run(push(0, 1, { sprint: true }), 0.15, 1 / 60);
    expect(w.body.speed).toBeGreaterThan(0.9 * sprintSpeedOf('worker', DEFAULT_SETTINGS));
  });

  it('off the edge of a leaf turns into an ordinary fall, without a jolt', () => {
    const w = new Walker(place([slab(0, 8, 0, 2, 0.05, 2)]), 'worker', 0, 8.05, 1.5);
    w.step(push(0, 1, { sprint: true, ...jump }), 1 / 120);
    let last = w.y, sinking = 0, fastest = 0, most = 0;
    while (w.body.mode === 'air') {
      w.step(push(0, 1, { sprint: true }), 1 / 120);
      const now = (last - w.y) * 120;
      if (w.body.mode === 'air') most = Math.max(most, now - sinking);
      sinking = now;
      fastest = Math.max(fastest, now);
      last = w.y;
    }
    expect(w.y).toBeCloseTo(0, 2);
    expect(fastest).toBeGreaterThan(80);
    // Never faster than her weight could pull her on in one step.
    expect(most).toBeLessThan((981 / 120) * 1.3);
  });

  it('goes over a pebble in her way instead of ending on it at once', () => {
    const w = new Walker(place([pebble(0, 0, 1.3, 0.35, 0.3, 0.35)])).run(push(0, 1, { sprint: true }), 0.04, 1 / 60);
    w.step(push(0, 1, { sprint: true, ...jump }), 1 / 60);
    let t = 0;
    while (w.body.mode === 'air' && t < 2) {
      w.step(push(0, 1, { sprint: true }), 1 / 60);
      t += 1 / 60;
    }
    expect(t).toBeGreaterThan(0.2);
  });

  it('isn’t for an ant with wings: she takes off instead', () => {
    const w = new Walker(place([]), 'flyer');
    w.step(push(0, 0, jump), 1 / 60);
    expect(w.body.mode).toBe('surface');
    expect(w.body.stamina).toBe(1);
  });

  it('is letting go, on a wall or under a leaf: a push away from it and a real fall, not a slow hop', () => {
    // A wall in front of her, and she on it four centimetres up.
    const wall = place([slab(0, 10, 3, 5, 10, 0.5)]);
    const on = new Walker(wall, 'worker', 0, 4, 2.5);
    Object.assign(on.body.up, v3(0, 0, -1));
    Object.assign(on.body.forward, v3(0, 1, 0));
    on.run(push(0, 0), 0.2, 1 / 60);
    expect(on.body.mode).toBe('surface');
    on.step(push(0, 0, jump), 1 / 60);
    // Four centimetres in a quarter of a second. A hop would still be on its way.
    on.run(push(0, 0), 0.25, 1 / 60);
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
