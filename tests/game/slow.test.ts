// @vitest-environment jsdom
/** The test that finds what takes the time in a picture. */
import { afterEach, describe, expect, it } from 'vitest';
import { ShaderLib } from 'three';
import { cockpit } from '../../src/game/controls/cockpit';
import { GroundPaint } from '../../src/game/ground/paint';
import { GROUND_PIECES } from '../../src/game/ground/paintFast';
import { GroundShape } from '../../src/game/ground/shape';
import { SlowBench } from '../../src/game/dev/SlowBench';
import { COUNTS, ROUNDS, SETTLES, slowHeadline, SlowRun, slowWords } from '../../src/game/dev/slowRun';
import { SteadyRun, WAITS } from '../../src/game/dev/steadyRun';

const COST = [30, 8, 0];
const LABELS = ['Ground', 'Sea', 'Sky'];

/** A phone where a picture takes 70 ms, less what is left out, times how fast it feels like running just then. */
function play(run: SlowRun, mood: (t: number) => number, floor = 0): number {
  let t = 0;
  while (!run.over) {
    const ms = Math.max(floor, (70 - (run.part === null ? 0 : COST[run.part])) * mood(t));
    run.frame(ms / 1000, 6);
    t += ms / 1000;
  }
  return t;
}

describe('what’s slow', () => {
  it('finds what each part takes, in about as long as it says', () => {
    const run = new SlowRun(LABELS), t = play(run, () => 1);
    run.results.forEach((r, i) => {
      expect(r.took).toHaveLength(ROUNDS);
      for (const ms of r.took) expect(ms).toBeCloseTo(COST[i], 5);
      expect(r.orMore).toBe(false);
    });
    expect(run.whole.usual).toBeCloseTo(70, 5);
    const steps = 1 + 2 * ROUNDS * LABELS.length;
    expect(t).toBeGreaterThan(steps * (SETTLES + COUNTS));
    expect(t).toBeLessThan(steps * (SETTLES + COUNTS) * 1.15);
    expect(slowHeadline(run, new Set(LABELS))).toBe('Ground: 30 of 70 ms');
  });

  it('is not fooled by a phone that slows down as it gets warm, nor by one frame that hangs', () => {
    const run = new SlowRun(LABELS);
    let n = 0, t = 0;
    while (!run.over) {
      n += 1;
      const ms = (70 - (run.part === null ? 0 : COST[run.part])) * (1 + t / 100) + (n % 9 === 0 ? 300 : 0);
      run.frame(ms / 1000, 6);
      t += ms / 1000;
    }
    const [ground, sea, sky] = run.results.map((r) => (r.took[0] + r.took[1]) / 2);
    expect(ground).toBeGreaterThan(30);
    expect(ground).toBeLessThan(48);
    expect(sea).toBeGreaterThan(5);
    expect(sea).toBeLessThan(16);
    expect(Math.abs(sky)).toBeLessThan(3);
  });

  it('says so when a part may take more than the screen can show', () => {
    const run = new SlowRun(LABELS);
    play(run, () => 0.6, 16.7);
    expect(run.results.map((r) => r.orMore)).toEqual([false, false, false]);
    const quick = new SlowRun(LABELS);
    play(quick, () => 0.4, 16.7);
    expect(quick.results.map((r) => r.orMore)).toEqual([true, false, false]);
    expect(slowWords(quick, [])).toMatch(/Ground .* ms or more/);
  });

  it('says how much quicker or slower another way of drawing is, apart from the rest', () => {
    const run = new SlowRun([...LABELS, 'With the original ground shader']);
    while (!run.over) run.frame((run.part === 3 ? 82 : 70 - (run.part === null ? 0 : COST[run.part])) / 1000, 6);
    const words = slowWords(run, [], new Set(['With the original ground shader']));
    expect(words).toMatch(/DRAWN ANOTHER WAY, A PICTURE IS\n  With the original ground shader +12\.0 ms slower {3}\(\+12 and \+12\)/);
    for (const line of words.split('\n')) expect(line.length).toBeLessThanOrEqual(75);
  });

  it('fits a phone held sideways, and has something to say when it is stopped early', () => {
    const run = new SlowRun(LABELS);
    expect(slowWords(run, [])).toMatch(/before anything/);
    play(run, () => 1);
    const words = slowWords(run, [['Where', 'BJ22-b5, 9:05 AM, 0 cm up']]);
    for (const line of words.split('\n')) expect(line.length).toBeLessThanOrEqual(75);
    expect(words).toContain('BJ22-b5');
  });
});

/**
 * Joshua's phone on 2026-12-24: rested, it draws anything in about 28 ms, and once it has drawn for `patience` seconds
 * without a rest it takes `slow` ms, less what is left out. A second of next to nothing gives it its speed back.
 */
function hisPhone(run: SteadyRun, costs: readonly number[], patience: number, slow = 77): { readonly seconds: number; readonly slowFrom: number } {
  let t = 0, busy = 0, idle = 0, slowFrom = -1;
  while (!run.over && t < 600) {
    const heavy = slow - (run.part === null ? 0 : costs[run.part]), quick = busy < patience, ms = heavy < 20 ? 17 : quick ? 28 : heavy;
    if (!quick && slowFrom < 0) slowFrom = t;
    run.frame(ms / 1000, 6);
    t += ms / 1000;
    busy += ms / 1000;
    idle = ms < 20 ? idle + ms / 1000 : 0;
    if (idle > 1) busy = 0;
  }
  return { seconds: t, slowFrom };
}
const PIECES = ['Depth', 'Bumps', 'Grain', 'Shadows', 'All of it'], TAKES = [14, 3, 9, 0, 47];

describe('what’s slow in the ground', () => {
  it('waits until the phone has settled, and finds every piece to the millisecond', () => {
    const run = new SteadyRun(PIECES), { seconds, slowFrom } = hisPhone(run, TAKES, 12);
    expect(slowFrom).toBeCloseTo(12, 0);
    run.results.forEach((r, i) => {
      expect(r.took).toHaveLength(ROUNDS);
      for (const ms of r.took) expect(ms).toBeCloseTo(TAKES[i], 5);
    });
    expect(run.whole.usual).toBeCloseTo(77, 5);
    expect(run.whole.best).toBeCloseTo(28, 5);
    expect(seconds).toBeLessThan(WAITS + 2 * ROUNDS * PIECES.length * (SETTLES + COUNTS) * 1.15);
    expect(slowHeadline(run, new Set(PIECES.slice(0, 4)))).toBe('Depth: 14 of 77 ms');
  });

  it('does a part over when the phone changed its speed in the middle of it', () => {
    // The third is so light that the phone gets its rest.
    const costs = [14, 3, 60, 0, 47], run = new SteadyRun(PIECES);
    hisPhone(run, costs, 12);
    expect(run.over).toBe(true);
    for (const i of [0, 1, 3, 4]) for (const ms of run.results[i].took) expect(ms).toBeCloseTo(costs[i], 5);
    // And what it can't time at one speed it doesn't make up.
    expect(run.results[2].took).toEqual([]);
    expect(slowWords(run, []).split('THE WHOLE PICTURE\n')[0]).toMatch(/EVERY TIME DURING\n  Grain\n\n$/);
  });

  it('begins again when the phone settles later than it was waited for', () => {
    const run = new SteadyRun(PIECES);
    hisPhone(run, TAKES, WAITS + 15);
    run.results.forEach((r, i) => { for (const ms of r.took) expect(ms).toBeCloseTo(TAKES[i], 5); });
    expect(run.results.every((r) => r.took.length === ROUNDS)).toBe(true);
  });

  it('gets there on a phone that always runs at one speed, and says while it waits', () => {
    const run = new SteadyRun(PIECES);
    expect(run.waiting).toBe(true);
    const { seconds } = hisPhone(run, TAKES, 0);
    run.results.forEach((r, i) => { for (const ms of r.took) expect(ms).toBeCloseTo(TAKES[i], 5); });
    expect([run.waiting, run.done]).toEqual([false, 1]);
    expect(seconds).toBeLessThan(WAITS + 2 + 2 * ROUNDS * PIECES.length * (SETTLES + COUNTS) * 1.15);
    for (const line of slowWords(run, []).split('\n')) expect(line.length).toBeLessThanOrEqual(75);
  });
});

describe('the pieces of the ground’s paint', () => {
  const lambert = (): { uniforms: Record<string, never>; vertexShader: string; fragmentShader: string } => ({ uniforms: {}, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader });
  it('are each really left out, by a shader of its own, and the big sheet keeps them all', () => {
    const paint = new GroundPaint(new GroundShape(() => ({ kind: 'grassland', slopeDegrees: 0 }) as never)), whole = lambert(), sheet = lambert(), key = paint.keyOf('each'), keys = new Set([key]);
    paint.patch(whole, 'each');
    paint.patch(sheet, null);
    for (const piece of GROUND_PIECES) {
      const less = lambert(), other = lambert();
      paint.leaveOut(piece);
      paint.patch(less, 'each');
      paint.patch(other, null);
      keys.add(paint.keyOf('each'));
      expect(other).toEqual(sheet);
      if (piece === 'corners') expect(less.vertexShader.length).toBeGreaterThan(whole.vertexShader.length);
      else if (piece === 'shadows') expect(less.fragmentShader).toContain('bool looks = false;');
      else expect(less.fragmentShader).toContain(`#define WITHOUT_${piece.toUpperCase()}`);
      // The nest's mouths are cut out by the mesh itself (`GroundMesh.ts`).
      if (!['corners', 'shadows', 'edges'].includes(piece)) expect(less.fragmentShader).toMatch(new RegExp(`#(ifn?def |elif !defined\\()WITHOUT_${piece.toUpperCase()}\\)?\\n`));
    }
    expect(keys.size).toBe(GROUND_PIECES.length + 1);
    paint.leaveOut(null);
    expect(paint.keyOf('each')).toBe(key);
    paint.dispose();
  });
});

describe('from the button to the report', () => {
  afterEach(() => { document.body.replaceChildren(); cockpit.testing = false; });
  it('puts back everything it left out, however it ends', () => {
    const ui = document.createElement('div'), out = new Set<string>();
    let most = 0;
    document.body.append(ui);
    const bench = new SlowBench({
      ui, version: 'v0 · test', name: 'What’s slow?', file: 'slow', steady: false, conditions: () => [],
      parts: () => LABELS.map((label) => ({ label, without: () => {
        out.add(label);
        most = Math.max(most, out.size);
        return () => { out.delete(label); };
      } })),
    });
    bench.start();
    expect(cockpit.testing).toBe(true);
    for (let i = 0; i < 4000 && bench.on; i += 1) bench.frame(0.05, 5);
    expect(bench.on).toBe(false);
    expect([most, out.size]).toEqual([1, 0]);
    expect(ui.querySelector('pre')?.textContent).toContain('WITHOUT IT');
    // In the middle of a part, by Stop.
    bench.start();
    while (out.size === 0) bench.frame(0.05, 5);
    (ui.querySelector('.stress-live button') as HTMLElement).click();
    expect([bench.on, out.size]).toEqual([false, 0]);
    // And by the game being put away.
    bench.start();
    while (out.size === 0) bench.frame(0.05, 5);
    document.dispatchEvent(new Event('visibilitychange'));
    expect([bench.on, out.size]).toEqual([false, 0]);
    bench.dispose();
    expect(cockpit.testing).toBe(false);
    expect(ui.children).toHaveLength(0);
  });

  it('gets every part ready first, one to a picture, and begins the first time however long the chip takes for that', () => {
    const ui = document.createElement('div'), built: string[] = [], says = (): string => ui.textContent ?? '';
    const bench = new SlowBench({
      ui, version: 'v0 · test', name: 'What’s slow in the ground?', file: 'slow-ground', steady: true, conditions: () => [],
      parts: () => LABELS.map((label) => ({ label, without: () => {
        built.push(label);
        return () => {};
      } })),
    });
    bench.start();
    LABELS.forEach((_, i) => {
      // Each is a shader the phone builds, and these take three seconds each.
      bench.frame(3, 5);
      expect(built).toEqual(LABELS.slice(0, i + 1));
      expect(says()).toContain('getting ready');
    });
    bench.frame(3, 5);
    expect(says()).not.toContain('getting ready');
    bench.frame(3, 5);
    expect(bench.on).toBe(true);
    for (let i = 0; i < 6000 && bench.on; i += 1) bench.frame(0.05, 5);
    expect(ui.querySelector('pre')?.textContent).toContain('Ground');
    bench.dispose();
  });
});
