import { describe, expect, it } from 'vitest';
import { compactWords, folded, framesWords, UNKNOWN } from '../../src/game/controls/frameWords';
import { FrameCount } from '../../src/game/scene/frameCount';
import { FrameWindow, WINDOW } from '../../src/game/scene/frameWindow';

const run = (into: { add(s: number): void }, ms: number, frames: number): void => {
  for (let i = 0; i < frames; i += 1) into.add(ms / 1000);
};

describe('the last two seconds of frames', () => {
  it('are frames by the time they took, and not an average of rates', () => {
    const w = new FrameWindow();
    // A second at 60 and a second at 10: 70 frames in two seconds. The rates' own average would be 53.
    run(w, 1000 / 60, 60);
    run(w, 100, 10);
    expect(w.average).toBeCloseTo(35, 0);
    expect(w.lowest).toBeCloseTo(10, 5);
  });

  it('forget what is longer ago', () => {
    const w = new FrameWindow();
    w.add(0.4);
    run(w, 20, 60);
    expect(w.lowest).toBeCloseTo(2.5, 5);
    run(w, 20, 60);
    expect([w.average, w.lowest].map(Math.round)).toEqual([50, 50]);
    expect(w.filled).toBeLessThan(WINDOW + 0.05);
  });

  it('have no time in them that the page was out of sight, however short that was', () => {
    for (const gone of [0.6, 40]) {
      const w = new FrameWindow(), count = new FrameCount();
      const both = { add: (s: number): void => [w, count].forEach((c) => c.add(s)) };
      run(both, 20, 150);
      // It goes, and it comes back, and the first frame reaches over that.
      for (let i = 0; i < 2; i += 1) [w, count].forEach((c) => c.away());
      both.add(gone);
      expect([w.average, w.lowest]).toEqual([0, 0]);
      run(both, 20, 150);
      expect([w.average, w.lowest, count.now, count.slowest].map(Math.round)).toEqual([50, 50, 50, 50]);
    }
  });

  it('count a hitch in the middle of the game as one', () => {
    const w = new FrameWindow();
    run(w, 20, 100);
    w.add(0.5);
    expect(w.lowest).toBeCloseTo(2, 5);
    expect(w.average).toBeLessThan(45);
  });
});

describe('how fast it runs, in words', () => {
  it('is one short line, or that and more', () => {
    const lately = { average: 48.8, lowest: 31.25 };
    expect(compactWords(52.4, lately)).toBe('52 FPS · avg 49 · low 31');
    expect(framesWords(52.4, 20, lately).split('\n')).toEqual(['52 FPS · avg 49 · low 31', 'Slowest moment 20', 'Frame 20.5 ms, worst 32.0']);
    expect(compactWords(0, UNKNOWN)).toBe('– FPS · avg – · low –');
  });

  it('goes on in the next line where one is too long, at its last comma that isn’t in a number', () => {
    expect(folded('Sharpness: 2x')).toBe('Sharpness: 2x');
    expect(folded('Triangles: 457,000 seen, 39,000 in shadows')).toBe('Triangles: 457,000 seen,\n39,000 in shadows');
  });
});
