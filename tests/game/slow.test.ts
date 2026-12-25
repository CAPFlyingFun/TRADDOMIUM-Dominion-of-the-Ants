// @vitest-environment jsdom
/** The test that finds what takes the time in a picture. */
import { afterEach, describe, expect, it } from 'vitest';
import { cockpit } from '../../src/game/controls/cockpit';
import { SlowBench } from '../../src/game/dev/SlowBench';
import { COUNTS, ROUNDS, SETTLES, slowHeadline, SlowRun, slowWords } from '../../src/game/dev/slowRun';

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

describe('from the button to the report', () => {
  afterEach(() => { document.body.replaceChildren(); cockpit.testing = false; });
  it('puts back everything it left out, however it ends', () => {
    const ui = document.createElement('div'), out = new Set<string>();
    let most = 0;
    document.body.append(ui);
    const bench = new SlowBench({
      ui, version: 'v0 · test', conditions: () => [],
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
    bench.frame(60, 5);
    expect([bench.on, out.size]).toEqual([false, 0]);
    bench.dispose();
    expect(cockpit.testing).toBe(false);
    expect(ui.children).toHaveLength(0);
  });
});
