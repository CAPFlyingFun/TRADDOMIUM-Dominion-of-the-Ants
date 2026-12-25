// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Motion } from '../../src/game/controls/motion';
import { shareOf, Tilt, upOf, type TiltMode } from '../../src/game/controls/tilt';
import { TILT } from '../../src/game/settings';

const RAD = Math.PI / 180, DT = 1 / 30;
/** A phone held sideways at `back` degrees from flat (90 is upright), its right end `side` lower and its far edge `ahead` tipped away. */
const held = (back: number, side = 0, ahead = 0) => {
  const a = (back - ahead) * RAD, s = side * RAD;
  return { right: -Math.sin(s), top: Math.sin(a) * Math.cos(s), out: Math.cos(a) * Math.cos(s) };
};
/** Long enough to have settled, added up. */
const run = (t: Tilt, up: ReturnType<typeof held>, mode: TiltMode, flying: boolean, seconds = 1, sense = 1, still = false) => {
  const sum = { turn: 0, pitch: 0, steer: 0, lift: 0 };
  for (let s = 0; s < seconds; s += DT) {
    t.feel(up);
    const o = t.read(mode, flying, still, sense, sense, DT);
    sum.turn += o.turn;
    sum.pitch += o.pitch;
    sum.steer = o.steer;
    sum.lift = o.lift;
  }
  return sum;
};

describe('which way is up, from what the phone says', () => {
  const close = (up: ReturnType<typeof upOf>, right: number, top: number, out: number) => {
    expect(up.right).toBeCloseTo(right, 5);
    expect(up.top).toBeCloseTo(top, 5);
    expect(up.out).toBeCloseTo(out, 5);
  };

  it('is out of the glass on a table, and to the top of the picture held up, sideways either way round', () => {
    for (const turned of [0, 90, 180, 270]) close(upOf(0, 0, turned), 0, 0, 1);
    close(upOf(90, 0, 0), 0, 1, 0);
    // Its top to the left: the phone's own right side is up. To the right: its left.
    close(upOf(0, -90, 90), 0, 1, 0);
    close(upOf(0, 90, 270), 0, 1, 0);
    close(upOf(0, 90, -90), 0, 1, 0);
  });

  it('knows the right end of the picture going down, sideways either way round', () => {
    // Sideways with the top of the phone to the left, the right end is its bottom, and that going down is `beta` going up.
    expect(upOf(20, 0, 90).right).toBeLessThan(-0.3);
    expect(upOf(-20, 0, 270).right).toBeLessThan(-0.3);
    expect(upOf(0, 20, 0).right).toBeLessThan(-0.3);
  });
});

describe('tilting in flight', () => {
  it('turns her the way it leans, dives tipped away and climbs tipped back, however flat it is held', () => {
    for (const back of [5, 35, 60, 90, 110]) {
      const t = new Tilt();
      run(t, held(back), 'flight', true);
      const right = run(t, held(back, 15), 'flight', true), left = run(t, held(back, -15), 'flight', true);
      expect(right.steer).toBeGreaterThan(0.3);
      expect(left.steer).toBeCloseTo(-right.steer, 2);
      expect(Math.abs(right.lift)).toBeLessThan(0.02);
      const away = run(t, held(back, 0, 15), 'flight', true), toward = run(t, held(back, 0, -15), 'flight', true);
      expect(away.lift).toBeLessThan(-0.3);
      expect(toward.lift).toBeCloseTo(-away.lift, 2);
      expect(Math.abs(away.steer)).toBeLessThan(0.02);
    }
  });

  it('does nothing near level, is all there at a full tilt, and gets there sooner with more sensitivity', () => {
    expect(shareOf(2.9 * RAD, 1)).toBe(0);
    expect(shareOf(-TILT.side.full * RAD, 1)).toBeCloseTo(-1);
    expect(shareOf(80 * RAD, 1)).toBe(1);
    expect(shareOf(12 * RAD, 2)).toBeCloseTo(1);
    expect(shareOf(12 * RAD, 1)).toBeLessThan(0.5);
    let was = 0;
    for (let a = 0; a <= 30; a += 0.5) {
      const now = shareOf(a * RAD, 1);
      expect(now).toBeGreaterThanOrEqual(was);
      expect(now - was).toBeLessThan(0.05);
      was = now;
    }
  });

  it('has a sensitivity for each, and tipping takes less than turning', () => {
    const lean = (yaw: number, pitch: number): { steer: number; lift: number } => {
      const t = new Tilt();
      let out = { steer: 0, lift: 0 };
      for (let i = 0; i < 60; i++) {
        t.feel(i < 20 ? held(40) : held(40, 10, -10));
        const { steer, lift } = t.read('flight', true, false, yaw, pitch, DT);
        out = { steer, lift };
      }
      return out;
    };
    const both = lean(1, 1), yaw = lean(2, 1), pitch = lean(1, 2);
    expect(both.lift).toBeGreaterThan(1.7 * both.steer);
    expect(yaw.steer).toBeGreaterThan(1.9 * both.steer);
    expect(yaw.lift).toBeCloseTo(both.lift, 6);
    expect(pitch.lift).toBe(1);
    expect(pitch.steer).toBeCloseTo(both.steer, 6);
  });

  it('takes off level, however the phone is held then, and Center makes it level again', () => {
    const t = new Tilt();
    run(t, held(20), 'flight', false);
    expect(run(t, held(70, 12), 'flight', true)).toMatchObject({ lift: 0, steer: 0 });
    expect(run(t, held(50, 12), 'flight', true).lift).toBeLessThan(-0.5);
    t.center();
    const now = run(t, held(50, 12), 'flight', true);
    expect([Math.abs(now.lift), now.steer]).toEqual([0, 0]);
  });

  it('leaves her alone on her feet, unless it is on always, and while a menu is up', () => {
    const t = new Tilt(), nothing = { turn: 0, pitch: 0, steer: 0, lift: 0 };
    run(t, held(40), 'flight', false);
    expect(run(t, held(20, 20), 'flight', false)).toEqual(nothing);
    run(t, held(40), 'always', true);
    const still = run(t, held(20, 20), 'always', true, 1, 1, true);
    expect([still.steer, still.lift]).toEqual([0, 0]);
    expect(run(t, held(20, 20), 'off', true)).toEqual(nothing);
  });
});

describe('tilting on foot', () => {
  it('turns the view with the phone and back with it, and never round and round', () => {
    const t = new Tilt();
    run(t, held(45), 'always', false);
    const there = run(t, held(45, 11.5, 6.5), 'always', false, 2);
    expect(there.turn / RAD).toBeCloseTo(10, 0);
    expect(there.pitch / RAD).toBeCloseTo(5, 0);
    // Held so for a minute: not a hair more.
    expect(Math.abs(run(t, held(45, 11.5, 6.5), 'always', false, 60).turn)).toBeLessThan(1e-4);
    expect(run(t, held(45), 'always', false, 2).turn / RAD).toBeCloseTo(-10, 0);
    expect(Math.abs(run(t, held(45, 1, 1), 'always', false, 2).turn)).toBeLessThan(1e-9);
    // Laid flat on the table it stops at the most.
    expect(run(t, held(-60), 'always', false, 3).pitch / RAD).toBeCloseTo(TILT.look, 0);
  });

  it('doesn’t make up for what happened behind a menu', () => {
    const t = new Tilt();
    run(t, held(45), 'always', false);
    run(t, held(45, 20), 'always', false, 2, 1, true);
    expect(Math.abs(run(t, held(45, 20), 'always', false, 2).turn)).toBeLessThan(1e-3);
  });
});

describe('asking an iPhone', () => {
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  const say = (beta: number | null, gamma: number | null): void => {
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma }));
  };
  const phone = (requestPermission?: () => Promise<string>): void => {
    vi.stubGlobal('DeviceOrientationEvent', Object.assign(class {}, requestPermission === undefined ? {} : { requestPermission }));
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('is done at the next tap when it wasn’t one, and once it was allowed never again', async () => {
    let tap = false;
    const ask = vi.fn(() => (tap ? Promise.resolve('granted') : Promise.reject(new Error('NotAllowedError'))));
    phone(ask);
    const m = new Motion();
    m.want(true);
    await settle();
    expect(m.state).toBe('asking');
    tap = true;
    window.dispatchEvent(new Event('touchend'));
    await settle();
    expect(m.state).toBe('waiting');
    say(30, 5);
    expect([m.state, m.tilt.known]).toEqual(['on', true]);
    window.dispatchEvent(new Event('touchend'));
    expect(ask).toHaveBeenCalledTimes(2);
    m.want(false);
    expect([m.state, m.tilt.known]).toEqual(['off', false]);
    say(30, 5);
    expect(m.tilt.known).toBe(false);
  });

  it('is told when the answer is no, and doesn’t pester', async () => {
    const ask = vi.fn(() => Promise.resolve('denied'));
    phone(ask);
    const m = new Motion();
    m.want(true);
    await settle();
    expect(m.state).toBe('denied');
    window.dispatchEvent(new Event('click'));
    await settle();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('isn’t done where nobody asks, and a computer without a sensor is found out', () => {
    vi.useFakeTimers();
    phone();
    const m = new Motion();
    m.want(true);
    expect(m.state).toBe('waiting');
    say(null, null);
    vi.advanceTimersByTime(3000);
    expect(m.state).toBe('none');
    m.want(false);
  });
});
