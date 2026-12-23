/**
 * How sharp the picture is, how Auto holds a frame rate with it, and how fast it says it goes.
 */
import { describe, expect, it } from 'vitest';
import { MY_DEFAULTS, readMine } from '../../src/game/mine';
import { FrameCount } from '../../src/game/scene/frameCount';
import { HoldFps } from '../../src/game/scene/holdFps';
import { dotsFor, mostDots, sharpnessWords } from '../../src/game/scene/sharpness';

describe('how many dots are drawn', () => {
  it('is what was chosen, and for Auto what it has come to', () => {
    expect([dotsFor('1x', 3, 2.2), dotsFor('1.5x', 3, 2.2), dotsFor('2x', 3, 2.2), dotsFor('3x', 3, 2.2), dotsFor('auto', 3, 2.2)]).toEqual([1, 1.5, 2, 3, 2.2]);
    expect(sharpnessWords('auto', 1.35, 30)).toBe('Auto for 30 FPS, 1.35x');
    expect(sharpnessWords('1.5x', 1.5, 30)).toBe('1.5x');
  });

  it('is never more than the screen has, nor than three', () => {
    expect([dotsFor('3x', 2, 1), dotsFor('auto', 2, 2.6), dotsFor('1.5x', 1, 1), mostDots(4), mostDots(NaN)]).toEqual([2, 2, 1, 3, 1]);
  });

  it('a kept choice comes back unless it is rubbish or was “by distance”', () => {
    expect(readMine({ sharpness: '1.5x', holdFps: 45 })).toMatchObject({ sharpness: '1.5x', holdFps: 45 });
    expect(readMine({ sharpness: 'distance', holdFps: 900 })).toMatchObject({ sharpness: 'auto', holdFps: 60 });
    expect(MY_DEFAULTS).toMatchObject({ sharpness: 'auto', holdFps: 60 });
  });
});

/** A phone: so many ms a frame whatever the sharpness, and so many more for each dot of a point. */
interface Phone {
  readonly base: number;
  readonly dot: number;
  /** Does it show a frame only on the beat of its screen? */
  readonly beat?: boolean;
  /** The most frames it shows, as when it saves its battery. */
  readonly cap?: number;
}

describe('Auto sharpness', () => {
  let seed = 7;
  const chance = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  /** Play for `secs`; hands back what it was in the last `late` of them. */
  const play = (hold: HoldFps, phone: Phone, target: number, secs: number, late = secs / 2, most = 3): { fps: number; low: number; high: number; changes: number; biggest: number } => {
    let t = 0, frames = 0, time = 0, low = 9, high = 0, changes = 0, biggest = 0, was = hold.now;
    while (t < secs) {
      const best = 1000 / (phone.cap ?? 60);
      let ms = (phone.base + phone.dot * was * was) * (0.93 + chance() * 0.14);
      ms = phone.beat === true ? Math.ceil(ms / best) * best : Math.max(best, ms);
      // Now and then something else has to be done.
      if (chance() < 0.004) ms += 60;
      t += ms / 1000;
      const now = hold.add(ms / 1000, target, most);
      if (now !== was) biggest = Math.max(biggest, Math.abs(now - was));
      if (t > secs - late) {
        frames += 1;
        time += ms / 1000;
        low = Math.min(low, now);
        high = Math.max(high, now);
        if (now !== was) changes += 1;
      }
      was = now;
    }
    return { fps: frames / time, low, high, changes, biggest };
  };
  // His phone, about: 13 frames a second by the water at 2x and 30 at 1x.
  const beach: Phone = { base: 18, dot: 15 }, inland: Phone = { base: 8, dot: 4 };

  it('gets softer by the water until the frames are there, and no softer than that', () => {
    const hold = new HoldFps(2), got = play(hold, beach, 30, 60);
    expect(got.fps).toBeGreaterThan(27.5);
    expect(hold.now).toBeLessThan(1.15);
    const inn = play(new HoldFps(3), inland, 30, 60);
    expect(inn.fps).toBeGreaterThan(28);
    // 8 + 4 x² = 33.3 ms is 2.5x.
    expect(inn.low).toBeGreaterThan(2.25);
    expect(inn.high).toBeLessThan(2.7);
  });

  it('comes back when there is room, a little at a time', () => {
    const hold = new HoldFps(2);
    play(hold, beach, 30, 30);
    const soft = hold.now, back = play(hold, inland, 30, 40, 5);
    expect(soft).toBeLessThan(1.15);
    expect(back.low).toBeGreaterThan(2.2);
    expect(back.biggest).toBeLessThanOrEqual(0.101);
  });

  it('is quick enough to follow her to the water', () => {
    const hold = new HoldFps(2.5);
    play(hold, inland, 30, 20);
    play(hold, beach, 30, 12);
    expect(hold.now).toBeLessThanOrEqual(1.2);
  });

  it('does not go up and down for ever', () => {
    for (const phone of [beach, inland, { ...inland, beat: true }, { base: 5, dot: 9, beat: true }, { base: 3, dot: 1.2 }]) {
      for (const target of [30, 45, 60]) {
        const { changes, biggest } = play(new HoldFps(), phone, target, 240, 120);
        // In two minutes: a try and its taking back every so often, each too small to see.
        expect(changes).toBeLessThan(30);
        expect(biggest).toBeLessThanOrEqual(0.101);
      }
    }
  });

  it('finds what a screen that never shows more than she asked for leaves room for', () => {
    // 4 + 3 x² = 16.7 ms is 2.05x.
    const sixty = play(new HoldFps(1), { base: 4, dot: 3 }, 60, 120);
    expect(sixty.fps).toBeGreaterThan(56);
    expect(sixty.low).toBeGreaterThan(1.8);
    const saving = play(new HoldFps(1), { ...inland, cap: 30 }, 30, 120);
    expect(saving.fps).toBeGreaterThan(28);
    expect(saving.low).toBeGreaterThan(2.2);
  });

  it('stays within what the screen has and what is worth drawing', () => {
    expect(play(new HoldFps(), { base: 2, dot: 0.5 }, 30, 60).high).toBe(3);
    expect(play(new HoldFps(3), { base: 2, dot: 0.5 }, 30, 60, 50, 2).high).toBe(2);
    expect(play(new HoldFps(), { base: 200, dot: 20 }, 60, 60).low).toBe(1);
    expect(play(new HoldFps(), { base: 2, dot: 0.5 }, 30, 20, 10, 1).high).toBe(1);
  });

  it('is not put off by a hitch, or by the game having been put away', () => {
    const hold = new HoldFps(2);
    for (let i = 0; i < 600; i += 1) hold.add(i % 100 === 50 ? 0.3 : 1 / 31, 30, 3);
    expect(hold.now).toBeGreaterThanOrEqual(2);
    const before = hold.now;
    hold.add(90, 30, 3);
    hold.add(0, 30, 3);
    expect(hold.now).toBe(before);
    // One after another they are no hitches: that is how slow it is.
    for (let i = 0; i < 60; i += 1) hold.add(0.7, 30, 3);
    expect(hold.now).toBe(1);
  });
});

describe('frames a second', () => {
  const run = (count: FrameCount, ms: number, secs: number): void => {
    for (let t = 0; t < secs * 1000; t += ms) count.add(ms / 1000);
  };

  it('follows a change within a second', () => {
    const count = new FrameCount();
    run(count, 1000 / 35, 5);
    expect(count.now).toBeCloseTo(35, 0);
    run(count, 1000 / 12, 1.1);
    expect(count.now).toBeCloseTo(12, 0);
    run(count, 1000 / 35, 1.1);
    expect(count.now).toBeCloseTo(35, 0);
  });

  it('counts pictures, not hopes: three quick ones and a slow one are thirteen a second, not twenty-three', () => {
    const count = new FrameCount();
    for (let i = 0; i < 80; i += 1) count.add(i % 4 === 3 ? 0.2 : 0.033);
    expect(count.now).toBeGreaterThan(9);
    expect(count.now).toBeLessThan(17);
    expect(count.slowest).toBeCloseTo(5, 0);
  });

  it('remembers a hitch for three seconds, and doesn’t take the game being put away for one', () => {
    const count = new FrameCount();
    run(count, 20, 1);
    count.add(0.4);
    run(count, 20, 1);
    expect(count.slowest).toBeCloseTo(2.5, 1);
    run(count, 20, 3.5);
    expect(count.slowest).toBeCloseTo(50, 0);
    count.add(40);
    run(count, 20, 1);
    expect(count.slowest).toBeCloseTo(50, 0);
  });
});
