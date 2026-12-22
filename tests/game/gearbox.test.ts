/** Adaptive, Slow and Normal: how fast she may go. And the blur, which goes by her real speed in all three. */
import { beforeEach, describe, expect, it } from 'vitest';
import { newBody } from '../../src/game/ants/body';
import { stepAnt } from '../../src/game/ants/motion';
import { BACK, Gearbox, GRACE } from '../../src/game/controls/gearbox';
import { MineBox, MY_DEFAULTS, MY_DIALS, readMine, type MySettings } from '../../src/game/mine';
import { blurAt } from '../../src/game/scene/SpeedBlur';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { world } from '../../src/engine/world/coords';
import { OX, OZ, place, push } from './antsWorlds';

const DT = 1 / 60;
const mine = (more: Partial<MySettings> = {}): MySettings => readMine(more);
/** Hold one state for some seconds; hands back the share at the end and every step of the way. */
function hold(box: Gearbox, settings: MySettings, travelling: boolean, seconds: number, dt = DT): { share: number; jump: number } {
  let last = box.update(settings, travelling, 0), jump = 0;
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    const now = box.update(settings, travelling, dt);
    jump = Math.max(jump, Math.abs(now - last));
    last = now;
  }
  return { share: last, jump };
}

describe('Adaptive', () => {
  it('is what everyone starts with, at half speed', () => {
    expect(MY_DEFAULTS).toMatchObject({ mode: 'adaptive', precision: 50, travel: 100, delay: 5, change: 2, blur: true, blurFrom: 6, blurFull: 12, blurStrength: 100 });
    expect(new Gearbox().update(mine(), false, DT)).toBe(0.5);
  });

  it('stays at half for five seconds of sprinting, then takes two to reach full speed, without a jump', () => {
    for (const dt of [1 / 60, 1 / 30, 1 / 20]) {
      const box = new Gearbox();
      expect(hold(box, mine(), true, 4.9, dt).share).toBe(0.5);
      const half = hold(box, mine(), true, 1.1, dt).share;
      expect(half).toBeGreaterThan(0.65);
      expect(half).toBeLessThan(0.85);
      const top = hold(box, mine(), true, 1.2, dt);
      expect(top.share).toBe(1);
      expect(top.jump).toBeLessThan(0.05);
    }
  });

  it('never speeds up for ordinary walking and running', () => {
    expect(hold(new Gearbox(), mine(), false, 60).share).toBe(0.5);
  });

  it('forgives a slip of the thumb, and starts the clock again after a real stop', () => {
    const slip = new Gearbox();
    hold(slip, mine(), true, 4);
    hold(slip, mine(), false, GRACE - 0.05);
    expect(hold(slip, mine(), true, 3.1).share).toBe(1);

    const stop = new Gearbox();
    hold(stop, mine(), true, 4);
    hold(stop, mine(), false, GRACE + 0.1);
    expect(hold(stop, mine(), true, 4.8).share).toBe(0.5);
  });

  it('comes back down smoothly, quicker than it went up', () => {
    const box = new Gearbox();
    hold(box, mine(), true, 8);
    const down = hold(box, mine(), false, GRACE + 2 * BACK + 0.1);
    expect(down.share).toBe(0.5);
    expect(down.jump).toBeLessThan(0.06);
  });

  it('comes all the way down even if she sets off again half way', () => {
    const box = new Gearbox();
    hold(box, mine(), true, 8);
    expect(hold(box, mine(), false, GRACE + 0.2).share).toBeGreaterThan(0.7);
    expect(hold(box, mine(), true, 1).share).toBe(0.5);
  });

  it('uses her own timing and speeds, and never goes past the world’s', () => {
    const quick = mine({ delay: 1, change: 0.5, precision: 40, travel: 80 });
    const box = new Gearbox();
    expect(hold(box, quick, true, 0.9).share).toBeCloseTo(0.4, 6);
    expect(hold(box, quick, true, 0.8).share).toBeCloseTo(0.8, 6);
    // No wait at all still comes back down.
    const eager = new Gearbox();
    expect(hold(eager, mine({ delay: 0 }), true, 2.1).share).toBe(1);
    expect(hold(eager, mine({ delay: 0 }), false, 2).share).toBe(0.5);
    // A travel speed under the precision speed isn't a way to slow down by sprinting.
    expect(hold(new Gearbox(), mine({ precision: 90, travel: 50 }), true, 10).share).toBeCloseTo(0.9, 6);
    const greedy = readMine({ precision: 500, travel: 900, slow: 400 });
    expect(hold(new Gearbox(), greedy, true, 10).share).toBeLessThanOrEqual(1);
    expect(new Gearbox().update({ ...greedy, mode: 'slow' }, true, DT)).toBeLessThan(1);
  });

  it('covers the ground it should: 5 s at half, 2 s climbing, then the original top speed', () => {
    const { surface } = place([]);
    const body = newBody('worker', world(OX, OZ), 0), box = new Gearbox();
    let before = 0;
    for (let i = 0; i < 9 * 60; i++) {
      if (i === 8 * 60) before = body.at.wz;
      stepAnt(body, push(0, 1, { sprint: true, gear: box.update(mine(), true, DT) }), surface, DEFAULT_SETTINGS, DT);
    }
    expect(body.at.wz - before).toBeCloseTo(18, 1);
  });
});

describe('Slow and Normal', () => {
  it('are v3.0.1’s two speeds, however long she sprints', () => {
    expect(hold(new Gearbox(), mine({ mode: 'slow' }), true, 20)).toMatchObject({ share: 0.5, jump: 0 });
    expect(hold(new Gearbox(), mine({ mode: 'normal' }), true, 20)).toMatchObject({ share: 1, jump: 0 });
  });
});

describe('the blur', () => {
  it('starts at 6 cm/s and is all there by 12, the same in every mode', () => {
    for (const mode of ['adaptive', 'slow', 'normal'] as const) {
      const m = mine({ mode });
      for (const slow of [0, 3, 6]) expect(blurAt(slow, m)).toBe(0);
      expect(blurAt(9, m)).toBeCloseTo(0.5, 6);
      for (const fast of [12, 18, 70]) expect(blurAt(fast, m)).toBe(1);
    }
  });

  it('comes in smoothly and never backwards', () => {
    for (let v = 0; v < 20; v += 0.1) {
      const step = blurAt(v + 0.1, mine()) - blurAt(v, mine());
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThan(0.03);
    }
  });

  it('has a switch, speeds and a strength of its own', () => {
    expect(blurAt(18, mine({ blur: false }))).toBe(0);
    expect(blurAt(18, mine({ blurStrength: 40 }))).toBeCloseTo(0.4, 6);
    expect(blurAt(12, mine({ blurFrom: 10, blurFull: 20 }))).toBeLessThan(0.2);
    // Set the wrong way round it is a quick fade, not a fault.
    expect(blurAt(20, mine({ blurFrom: 15, blurFull: 5 }))).toBe(1);
    expect(blurAt(14, mine({ blurFrom: 15, blurFull: 5 }))).toBe(0);
  });
});

describe('her own settings', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) },
    });
  });

  it('are still there next time', () => {
    const box = new MineBox();
    box.change({ precision: 65, blur: false });
    box.nextMode();
    expect(new MineBox().now).toMatchObject({ precision: 65, blur: false, mode: 'slow' });
  });

  it('remember that Slow was on in v3.0.1', () => {
    kept.set('dominion.slow', '1');
    expect(new MineBox().now.mode).toBe('slow');
    kept.set('dominion.slow', '0');
    expect(new MineBox().now.mode).toBe('adaptive');
  });

  it('survive rubbish, and every default is inside its own range', () => {
    kept.set('dominion.mine', '{not json');
    expect(new MineBox().now).toEqual(MY_DEFAULTS);
    expect(readMine({ mode: 'warp', delay: NaN, blur: 'yes', precision: -5 })).toEqual({ ...MY_DEFAULTS, precision: 20 });
    for (const d of MY_DIALS) {
      expect(d.value).toBeGreaterThanOrEqual(d.min);
      expect(d.value).toBeLessThanOrEqual(d.max);
    }
  });

  it('go round the three speeds', () => {
    const box = new MineBox();
    const heard: string[] = [];
    box.onChange((s) => heard.push(s.mode));
    for (let i = 0; i < 3; i++) box.nextMode();
    expect(heard).toEqual(['slow', 'normal', 'adaptive']);
  });
});
