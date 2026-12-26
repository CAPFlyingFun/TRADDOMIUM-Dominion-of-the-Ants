// @vitest-environment jsdom
/** A minute of play, written down second by second. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cockpit } from '../../src/game/controls/cockpit';
import { Recorder } from '../../src/game/dev/Recorder';
import { bearingOf, Recording, recordingFile, recordingHeadline, recordingWords, type Moment, type PartTriangles } from '../../src/game/dev/recording';

let lists = 0;
const moment = (more: Partial<Moment> = {}): Moment => ({
  place: 'BJ22-a5', clock: '9:43 AM', at: { x: 2_551_015.123, y: 812.3456, z: -914_692.5 }, aboveGround: 0.04, on: 'soil', land: { kind: 'forest', slope: 7.4 },
  ant: { mode: 'surface', flying: false, speed: 3.21, going: 359.7, climbing: -0.04, facing: 88.8, up: { x: 0.012, y: 0.9999, z: 0 }, stamina: 1 },
  stick: { right: 0.3333, ahead: 0.9, push: 0.9597, ring: 4, pace: 'march', locked: false, steer: 0 },
  camera: { at: { x: 2_551_012, y: 814, z: -914_690 }, facing: 91.7, tilt: 22.9, fromHer: 4.04, fov: 60, herOwnEyes: false },
  sharpness: 1.55, dots: 962_000, around: { groundThings: 1900, plants: { tree: 40 }, otherAnts: 0 }, now: { seeThrough: false, speedBlur: false, menuOpen: false, squaresLoading: 0, graphicsThere: 1, textureDistance: 50, materialComplexityDistance: 50, groundShader: 'new', groundOff: 'sheets' }, rewrites: { groundThings: lists }, ...more,
});
const parts = (seen = 400_000): Map<string, PartTriangles> => new Map([['ant', { seen: 34_000, shadows: 5_000, draws: 3 }], ['close ground', { seen, shadows: 0, draws: 8 }]]);
/** Play for `seconds` at `fps(t)`, as the world does it. */
const play = (r: Recording, seconds: number, fps: (t: number) => number, at: (t: number) => Partial<Moment> = () => ({})): void => {
  for (let t = 0; t < seconds && !r.over;) {
    const dt = 1 / fps(t);
    t += dt;
    lists += 1;
    if (r.frame(dt, 2, 5)) r.take(moment(at(t)));
    if (r.wantsTriangles) r.drawn(parts());
  }
};
const begun = (): Recording => {
  const r = new Recording();
  r.begin({ groundThings: lists });
  return r;
};

describe('a recording', () => {
  it('has a line for every second of a minute, at any frame rate, and then is over', () => {
    for (const fps of [59.94, 40, 19, 7.3]) {
      const r = begun();
      play(r, 100, () => fps);
      expect(r.over).toBe(true);
      expect(r.samples).toHaveLength(60);
      r.samples.forEach((s, i) => {
        expect(Math.abs(s.t - (i + 1))).toBeLessThan(0.6 / fps + 0.006);
        expect(s.fps).toBeCloseTo(fps, 0);
        // Every frame is in one line and no other.
        expect(s.frameMs.reduce((a, b) => a + b, 0) / 1000).toBeCloseTo(s.seconds, 1);
      });
      expect(r.samples.reduce((n, s) => n + s.seconds, 0)).toBeCloseTo(60, 0);
    }
  });

  it('says what the small map took in each second, by a clock that goes by whole milliseconds', () => {
    const r = new Recording();
    let draws = 40, ms = 7;
    r.begin({}, { draws, drawMs: ms, allMs: ms * 2 });
    play(r, 3.2, () => 20, () => ({ minimap: { draws: draws += 8, drawMs: ms += 1, allMs: ms * 2 } }));
    expect(r.samples.map((s) => s.minimap)).toEqual(Array.from({ length: 3 }, () => ({ draws: 8, msADraw: 0.13, msInAll: 2 })));
    expect(recordingWords(r)).toContain('Small map         2.0 ms a second, 0.13 ms for each of 8 draws');
    const none = begun();
    play(none, 1.2, () => 20);
    expect([none.samples[0].minimap, recordingWords(none).includes('Small map')]).toEqual([undefined, false]);
  });

  it('writes down where she was, where the camera looked and what was drawn, in round numbers', () => {
    const r = begun();
    play(r, 1.2, () => 20);
    const [s] = r.samples;
    expect(s).toMatchObject({
      t: 1, fps: 20, place: 'BJ22-a5', at: { x: 2_551_015.1, y: 812.3, z: -914_692.5 }, aboveGround: 0, on: 'soil', land: { kind: 'forest', slope: 7 }, ant: { facing: 89, speed: 3.2, going: 0, up: { x: 0.01, y: 1, z: 0 } }, stick: { right: 0.33, ahead: 0.9, push: 0.96, ring: 4, pace: 'march', locked: false },
      camera: { facing: 92, tilt: 23, fromHer: 4 }, sharpness: 1.55, codeMs: { update: 2, draw: 5 }, rewrites: { groundThings: 20 },
    });
    expect(s.triangles).toMatchObject({ total: 439_000, seen: 434_000, shadows: 5_000, draws: 11 });
    // The heaviest first.
    expect(Object.keys(s.triangles.by)).toEqual(['close ground', 'ant']);
  });

  it('makes one line of a hitch longer than a second, and goes on from there', () => {
    const r = begun();
    play(r, 100, (t) => (t > 4.2 && t < 5 ? 1 / 2.6 : 30));
    expect(r.samples.length).toBeLessThan(60);
    expect(r.samples.length).toBeGreaterThan(56);
    expect(Math.max(...r.samples.map((s) => s.seconds))).toBeGreaterThan(2.5);
    expect(r.samples[r.samples.length - 1].t).toBeCloseTo(60, 0);
    // Not a line of a frame or two to catch up with.
    expect(Math.min(...r.samples.map((s) => s.seconds))).toBeGreaterThan(0.45);
  });

  it('comes to a file that reads back as it was, with how everything was set, and no name in it', () => {
    const r = begun();
    play(r, 100, () => 25);
    const text = recordingFile(r, { version: 'v3.0.27 · test', graphics: 'high', screen: { width: 932 } }), back = JSON.parse(text);
    expect(back).toMatchObject({ version: 'v3.0.27 · test', graphics: 'high', screen: { width: 932 }, everySeconds: 1, lines: 60 });
    expect(back.samples).toEqual(r.samples);
    expect(back.note).toBeUndefined();
    // Light enough to send, and a line a second to read it by.
    expect(text.length).toBeLessThan(200_000);
    expect(text.split('\n').filter((l) => l.startsWith('  {"t":'))).toHaveLength(60);
    expect(Object.keys(back)).not.toContain('name');
  });

  it('says at a glance where it was slow', () => {
    const r = begun();
    play(r, 100, (t) => (t < 40 ? 20 : 40), (t) => (t <= 40.03 ? {} : { on: 'leaf', sharpness: 3 }));
    expect(recordingHeadline(r)).toBe('27 FPS on average over 60 seconds');
    const words = recordingWords(r);
    expect(words).toContain('Slowest second    20 FPS at 1 s, soil, 1.55x, 439K triangles');
    expect(words).toMatch(/soil +40 +20 +1\.55x +439K/);
    expect(words).toMatch(/leaf +20 +40 +3\.00x +439K/);
    expect(Math.max(...words.split('\n').map((l) => l.length))).toBeLessThanOrEqual(75);
  });

  it('knows north from east', () => {
    expect([[0, -1], [1, 0], [0, 1], [-1, 0]].map(([x, z]) => bearingOf(x, z))).toEqual([0, 90, 180, 270]);
  });
});

describe('the recorder', () => {
  let recorder: Recorder | null = null;
  afterEach(() => recorder?.dispose());
  const start = (): HTMLElement => {
    const ui = document.createElement('div');
    recorder = new Recorder({ ui, version: 'v3.0.27 · abc', moment: () => moment(), setup: () => ({ graphics: 'high' }) });
    recorder.start();
    return ui;
  };
  const run = (seconds: number): void => {
    for (let i = 0; i < seconds * 30; i += 1) {
      recorder!.frame(1 / 30, 1, 2);
      if (recorder!.wantsTriangles) recorder!.drawn(parts());
    }
  };
  const live = (ui: HTMLElement): HTMLElement => ui.querySelector('.stress-live') as HTMLElement;

  it('counts down in a small line, and then hands over the file', async () => {
    const ui = start(), write = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    expect(live(ui).textContent).toContain('Recording · 60');
    run(20);
    expect(live(ui).textContent).toContain('Recording · 40');
    // She plays on all the while, and waits when it is over.
    expect(cockpit.testing).toBe(false);
    run(41);
    expect(cockpit.testing).toBe(true);
    expect(live(ui).hidden).toBe(true);
    expect(ui.querySelector('h2')?.textContent).toBe('30 FPS on average over 60 seconds');
    (ui.querySelector('.stress-copy') as HTMLElement).click();
    await Promise.resolve();
    const file = JSON.parse(write.mock.calls[0][0]);
    expect(file).toMatchObject({ version: 'v3.0.27 · abc', graphics: 'high', lines: 60 });
    (ui.querySelector('.stress-again') as HTMLElement).click();
    expect(cockpit.testing).toBe(false);
    expect(live(ui).textContent).toContain('Recording · 60');
    expect(live(ui).hidden).toBe(false);
  });

  it('keeps what it has when it is stopped, or the game is put away', () => {
    const ui = start();
    run(10);
    (live(ui).querySelector('button') as HTMLElement).click();
    run(0.1);
    expect(ui.querySelector('h2')?.textContent).toBe('30 FPS on average over 10 seconds');
    expect(ui.querySelector('pre')?.textContent).toContain('Stopped by hand.');
    (ui.querySelector('.stress-again') as HTMLElement).click();
    run(5);
    recorder!.frame(12, 1, 2);
    expect(ui.querySelector('h2')?.textContent).toBe('30 FPS on average over 5 seconds');
    expect(ui.querySelector('pre')?.textContent).toContain('put away');
    (ui.querySelector('.stress-done') as HTMLElement).click();
    expect(ui.children).toHaveLength(0);
    expect(cockpit.testing).toBe(false);
  });

  it('costs nothing while there is none', () => {
    const asked = vi.fn(() => moment());
    recorder = new Recorder({ ui: document.createElement('div'), version: 'v3.0.27 · abc', moment: asked, setup: () => ({}) });
    run(3);
    expect(asked).not.toHaveBeenCalled();
    expect(recorder.wantsTriangles).toBe(false);
  });
});
