/** The small hop, and what the five paces cost. */
import { describe, expect, it } from 'vitest';
import { newBody } from '../../src/game/ants/body';
import { bodyLength, hopHeightOf, sprintSpeedOf, type AntKindId } from '../../src/game/ants/kinds';
import { allowedSpeed, easyPace, levelAt, levelOf, MARCH, RUSH, speedAt } from '../../src/game/ants/paces';
import { isFlying, stepAnt } from '../../src/game/ants/motion';
import { DEFAULT_SETTINGS, readSettings, type WorldSettings } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { world } from '../../src/engine/world/coords';
import { FRAMES, OX, OZ, pebble, place, push, slab, Walker } from './antsWorlds';

const L = bodyLength('worker', DEFAULT_SETTINGS);
const jump = { jump: true };
const settings = (more: Partial<WorldSettings>): WorldSettings => ({ ...DEFAULT_SETTINGS, ...more });

/** One hop from standing or running on flat ground at `y`: how high, how long up and in all, and how far. */
function hopOnce(kind: AntKindId, s: WorldSettings, dt: number, run = 0, y = 0, pace = RUSH): { high: number; up: number; long: number; far: number; used: number } {
  const w = new Walker(place([], () => y), kind, 0, y, 0, s);
  const go = { pace };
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
    // At a scout's pace the air doesn't slow her at all.
    const easy = hopOnce('worker', DEFAULT_SETTINGS, 1 / 60, 1, 0, 3);
    expect(easy.far / easy.long).toBeGreaterThan(4.9);
  });

  it('is never the quick or the cheap way to travel', () => {
    const go = (hopping: boolean, pace: number): { speed: number; perCm: number } => {
      const body = newBody('worker', world(OX, OZ), 0), { surface } = place([]);
      let used = 0;
      for (let i = 0; i < 12 * 60; i++) {
        body.stamina = 1;
        stepAnt(body, push(0, 1, { pace, jump: hopping }), surface, DEFAULT_SETTINGS, 1 / 60);
        used += 1 - body.stamina;
      }
      const far = body.at.wz - OZ;
      return { speed: far / 12, perCm: used / far };
    };
    for (const pace of [RUSH, 4.5, MARCH, 3]) {
      const run = go(false, pace), hops = go(true, pace);
      expect(hops.speed).toBeLessThanOrEqual(run.speed * 1.005);
      expect(hops.perCm).toBeGreaterThan(1.5 * Math.max(0, run.perCm));
    }
  });

  it('off a sprint goes on costing what a sprint costs', () => {
    const still = hopOnce('worker', DEFAULT_SETTINGS, 1 / 60).used, sprinting = hopOnce('worker', DEFAULT_SETTINGS, 1 / 60, 1).used;
    expect(still).toBeCloseTo(0.05, 2);
    // So long as she was in the air, at what a rush takes from her bar.
    expect(sprinting - still).toBeGreaterThan(0.4 * 0.0065);
    expect(sprinting - still).toBeLessThan(0.7 * 0.0065);
  });

  it('lands her still running', () => {
    const w = new Walker(place([])).run(push(0, 1, { pace: RUSH }), 0.5, 1 / 60);
    w.step(push(0, 1, { pace: RUSH, ...jump }), 1 / 60);
    while (w.body.mode === 'air') w.step(push(0, 1, { pace: RUSH }), 1 / 60);
    expect(w.body.speed).toBeGreaterThan(5);
    w.run(push(0, 1, { pace: RUSH }), 0.15, 1 / 60);
    expect(w.body.speed).toBeGreaterThan(0.9 * sprintSpeedOf('worker', DEFAULT_SETTINGS));
  });

  it('off the edge of a leaf turns into an ordinary fall, without a jolt', () => {
    const w = new Walker(place([slab(0, 8, 0, 2, 0.05, 2)]), 'worker', 0, 8.05, 1.5);
    w.step(push(0, 1, { pace: RUSH, ...jump }), 1 / 120);
    let last = w.y, sinking = 0, fastest = 0, most = 0;
    while (w.body.mode === 'air') {
      w.step(push(0, 1, { pace: RUSH }), 1 / 120);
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
    const w = new Walker(place([pebble(0, 0, 1.3, 0.35, 0.3, 0.35)])).run(push(0, 1, { pace: RUSH }), 0.04, 1 / 60);
    w.step(push(0, 1, { pace: RUSH, ...jump }), 1 / 60);
    let t = 0;
    while (w.body.mode === 'air' && t < 2) {
      w.step(push(0, 1, { pace: RUSH }), 1 / 60);
      t += 1 / 60;
    }
    expect(t).toBeGreaterThan(0.2);
  });

  it('is for an ant with wings too: up and down on her legs, without them', () => {
    const w = new Walker(place([]), 'flyer'), length = bodyLength('flyer', DEFAULT_SETTINGS);
    w.step(push(0, 0, jump), 1 / 60);
    let top = 0, winged = false;
    w.run(push(0, 0), 1, 1 / 60, () => {
      top = Math.max(top, w.y);
      winged ||= isFlying(w.body);
    });
    expect(winged).toBe(false);
    expect(top / length).toBeGreaterThan(1.4);
    expect(top / length).toBeLessThan(1.6);
    expect(w.body.mode).toBe('surface');
    expect(w.body.stamina).toBeLessThan(1);
  });

  it('can turn into flying half way up, and there is none to be had in the air', () => {
    const w = new Walker(place([]), 'flyer');
    w.step(push(0, 0, jump), 1 / 60);
    w.run(push(0, 0), 0.1, 1 / 60);
    w.step(push(0, 0, { fly: true }), 1 / 60);
    expect(isFlying(w.body)).toBe(true);
    w.run(push(0, 0, { lift: 1 }), 1, 1 / 60);
    expect(w.y).toBeGreaterThan(3);
    w.step(push(0, 0, jump), 1 / 60);
    expect(isFlying(w.body)).toBe(true);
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

describe('the five paces', () => {
  const run = (kind: AntKindId, pace: number, seconds: number, push01 = 1, spent = false): { speed: number; used: number } => {
    const body = newBody(kind, world(OX, OZ), 0), { surface } = place([]);
    if (spent) Object.assign(body, { stamina: 0, spent });
    const had = body.stamina;
    for (let i = 0; i < seconds * 60; i++) stepAnt(body, push(0, push01, { pace }), surface, DEFAULT_SETTINGS, 1 / 60);
    return { speed: body.speed, used: had - body.stamina };
  };

  it('are the speeds they were asked for, and each ant keeps her own measure', () => {
    for (const [kind, share] of [['worker', 1], ['soldier', 0.8], ['flyer', 0.7]] as const) {
      [0.5, 2, 5, 10, 16].forEach((speed, i) => {
        expect(speedAt(kind, i + 1, DEFAULT_SETTINGS)).toBeCloseTo(speed * share, 6);
        expect(run(kind, i + 1, 2).speed).toBeCloseTo(speed * share, 1);
        expect(levelAt(kind, speed * share, DEFAULT_SETTINGS)).toBeCloseTo(i + 1, 6);
      });
    }
    // Between two of them, and standing.
    expect(speedAt('worker', 3.5, DEFAULT_SETTINGS)).toBeCloseTo(7.5, 6);
    expect(speedAt('worker', 0, DEFAULT_SETTINGS)).toBe(0);
    for (let level = 0; level <= 5; level += 0.1) expect(levelAt('worker', speedAt('worker', level, DEFAULT_SETTINGS), DEFAULT_SETTINGS)).toBeCloseTo(level, 6);
  });

  it('cost nothing up to a Scout’s, a quarter of the most at March, and all of it at Rush', () => {
    for (const pace of [1, 2, levelOf('scout')]) expect(run('worker', pace, 4).used).toBeLessThanOrEqual(0);
    // Rush takes 0.65 of her 100 points a second. March is five eighths of that speed: a quarter of the way from the middle to it.
    expect(run('worker', RUSH, 60).used).toBeCloseTo(0.39, 2);
    expect(run('worker', MARCH, 60).used).toBeCloseTo(0.0975, 2);
  });

  it('can’t be had without the breath for them, whatever asks', () => {
    for (const kind of ['worker', 'soldier', 'flyer'] as const) {
      const scout = speedAt(kind, levelOf('scout'), DEFAULT_SETTINGS);
      expect(allowedSpeed(kind, RUSH, true, DEFAULT_SETTINGS)).toBeCloseTo(scout, 9);
      expect(run(kind, RUSH, 3, 1, true).speed).toBeCloseTo(scout, 1);
      expect(run(kind, RUSH, 3, 1, true).used).toBeLessThan(0);
      expect(run(kind, 99, 3).speed).toBeLessThan(speedAt(kind, RUSH, DEFAULT_SETTINGS) + 0.01);
    }
  });

  it('leave her one she can keep up, wherever the middle is put', () => {
    for (const [neutral, pace] of [[10, 1], [25, 2], [50, 3], [90, 4]] as const) expect(easyPace('worker', settings({ staminaNeutral: neutral }))).toBe(pace);
  });

  it('never go past her top speed, however the sliders are set', () => {
    const odd = readSettings({ marchSpeed: 40, sprintSpeed: 8 });
    expect(speedAt('worker', MARCH, odd)).toBe(8);
    expect(speedAt('soldier', MARCH, odd)).toBeLessThanOrEqual(odd.soldierSpeed);
    expect(allowedSpeed('worker', RUSH, false, odd)).toBe(8);
  });
});
