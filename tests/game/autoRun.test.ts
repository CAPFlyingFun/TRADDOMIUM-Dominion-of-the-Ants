// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cockpit } from '../../src/game/controls/cockpit';
import { PRESETS } from '../../src/game/graphics';
import { MineBox, MY_DEFAULTS, readMine } from '../../src/game/mine';
import { AutoBench } from '../../src/game/tune/AutoBench';
import { AutoRun, DOWN, SPARE, steadyMean, stepped, tuneHeadline, tuneWords, UP, wordOf, type Tried, type TuneId, type TuneResult } from '../../src/game/tune/autoRun';

/** As Joshua has it. */
const HIS: Tried = { ...PRESETS.high, sharpness: '2x', textureReach: 200, materialReach: 200 };

interface Phone {
  /** ms a picture takes with these, once the phone is slow. */
  readonly cost: (s: Tried) => number;
  /** It is quick for so many seconds, and by how much. */
  readonly quickFor?: number;
  readonly quick?: number;
  /** Seconds a new texture takes to load. */
  readonly loads?: number;
  /** It only shows whole sixtieths. */
  readonly stepsOf?: number;
}
const SHARP: Record<string, number> = { '3x': 9, '2x': 4, '1.5x': 2.25, '1x': 1, auto: 4 };
/** Near what his report of 2026-12-25 says: 46 ms at 2x and 28 at 1x, shadows 2.3, depth 1.5, and no sea in sight. */
const his = (s: Tried): number => 16 + SHARP[s.sharpness] * 6 + { off: 0, low: 0.6, medium: 1.6, high: 2.3 }[s.shadows] + (s.depth ? 1.5 : 0) + { low: 0, medium: 1.2, high: 2.2 }[s.foliage] + { low: 0, medium: 0.8, high: 1.7 }[s.view];

function play(phone: Phone, start: Tried, goal: number, keep: readonly TuneId[] = [], most = 3): { result: TuneResult; seconds: number; run: AutoRun; worn: Tried[] } {
  const run = new AutoRun({ start, goal, keep, most }), worn: Tried[] = [];
  let t = 0, loading = 0, was = start, owed = 0;
  while (run.ask !== null && t < 600) {
    const { set } = run.ask;
    if (set !== was) {
      if (set.textures !== was.textures) loading = phone.loads ?? 0;
      was = set;
      worn.push(set);
    }
    let ms = phone.cost(set) / (t < (phone.quickFor ?? 0) ? (phone.quick ?? 2.5) : 1);
    if (phone.stepsOf !== undefined) {
      const steps = Math.max(1, Math.floor((ms + owed) / phone.stepsOf));
      owed = ms + owed - steps * phone.stepsOf;
      ms = steps * phone.stepsOf;
    }
    t += ms / 1000;
    loading -= ms / 1000;
    run.frame(ms / 1000, loading <= 0);
  }
  expect(run.result).not.toBeNull();
  return { result: run.result as TuneResult, seconds: t, run, worn };
}

describe('automatic settings', () => {
  it('leave what is locked alone, whatever they find', () => {
    for (const goal of [20, 25, 30, 60]) {
      for (const start of [HIS, { ...HIS, ...PRESETS.low, sharpness: '1x' as const }]) {
        const { result, worn } = play({ cost: his }, start, goal, ['sharpness', 'depth']);
        // The last looks, to say what unlocking would do, are all it ever draws them otherwise for.
        const others = worn.filter((s) => s.sharpness !== start.sharpness || s.depth !== start.depth);
        expect(result.settings).toMatchObject({ sharpness: start.sharpness, depth: start.depth });
        expect(others.length).toBe(result.reached ? 0 : others.length);
        expect(result.changes.some((c) => c.id === 'sharpness' || c.id === 'depth')).toBe(false);
      }
    }
  });

  it('give up what is noticed least, and no more than it takes', () => {
    const { result } = play({ cost: his }, HIS, 21);
    expect(his(HIS)).toBeGreaterThan(1000 / (21 * SPARE));
    expect(result.reached).toBe(true);
    expect(result.changes.map((c) => c.id).sort()).toEqual(['foliage', 'shadows', 'view']);
    expect(result.settings).toMatchObject({ sharpness: '2x', depth: true, textures: 'high' });
    expect(result.after).toBeCloseTo(his(result.settings), 0);
  });

  it('put back what won nothing, and say so', () => {
    const { result } = play({ cost: his }, HIS, 21);
    // There is no sea to be seen, and the distances cost next to nothing now that the ground is painted once.
    expect(result.settings).toMatchObject({ water: 'high', textureReach: 200, materialReach: 200 });
    expect(result.idle).toContain('water');
    expect(result.idle).toContain('reach');
  });

  it('give back what a bigger step has made room for', () => {
    // Only sharpness makes a difference to speak of, and it makes all of it.
    const cost = (s: Tried): number => 8 + SHARP[s.sharpness] * 9 + (s.view === 'high' ? 1.4 : 0) + (s.shadows === 'high' ? 1.4 : 0);
    const { result } = play({ cost }, HIS, 30);
    expect(result.settings.sharpness).toBe('1.5x');
    expect(result.settings).toMatchObject({ shadows: 'high' });
    expect(result.reached).toBe(true);
  });

  it('say so when it can’t be done, with what unlocking would win', () => {
    const { result } = play({ cost: his }, HIS, 40, ['sharpness', 'depth']);
    expect(result.reached).toBe(false);
    expect(result.locked.map((l) => `${l.id} ${l.to}`)).toEqual(['sharpness 1.5x', 'sharpness 1x', 'depth off']);
    expect(result.locked[1].ms).toBeCloseTo(his({ ...result.settings, sharpness: '1x' }), 0);
    const words = tuneWords(result, [['Where', 'BJ22']]);
    expect(words).toContain('IF YOU UNLOCK');
    expect(words).toMatch(/Sharpness +1x: about 4\d FPS/);
    expect(words).toMatch(/Locked +Sharpness 2x, Depth maps on/);
    expect(tuneHeadline(result)).toMatch(/^Got to 2\d FPS, not 40$/);
  });

  it('make it look better where there is room, for as long as it holds', () => {
    const start: Tried = { ...PRESETS.low, sharpness: '1x', textureReach: 100, materialReach: 100 };
    const quick = play({ cost: (s) => his(s) / 4 }, start, 60);
    expect(quick.result.reached).toBe(true);
    expect(quick.result.settings).toMatchObject({ sharpness: '2x', textures: 'high', depth: true, shadows: 'high', water: 'high' });
    const some = play({ cost: his }, start, 30);
    expect(some.result.reached).toBe(true);
    expect(some.result.settings.textures).toBe('high');
    expect(his(some.result.settings)).toBeLessThanOrEqual(1000 / (30 * SPARE));
    // Never more dots than the screen has.
    expect(play({ cost: (s) => his(s) / 4 }, start, 60, [], 1).result.settings.sharpness).toBe('1x');
  });

  it('aren’t taken in by a phone that is quick at first', () => {
    const slow = play({ cost: his }, HIS, 25, ['sharpness', 'depth']).result;
    // His slows down after 11 to 15 seconds, while it settles. Here also as the first step is tried, and in the last look.
    for (const quickFor of [8, 13, 19, 21, 24, 27]) {
      const { result, seconds } = play({ cost: his, quickFor }, HIS, 25, ['sharpness', 'depth']);
      expect([quickFor, result.settings]).toEqual([quickFor, slow.settings]);
      expect(result.after).toBeCloseTo(slow.after, 0);
      expect(seconds).toBeLessThan(150);
    }
  });

  it('begin again when it slows down in the middle of the steps', () => {
    // Quick, it is only a little too slow, so it is trying steps when the phone changes over.
    const start: Tried = { ...HIS }, slow = play({ cost: his }, start, 50, ['sharpness']).result;
    for (const quickFor of [22, 25, 30, 34]) {
      const { result } = play({ cost: his, quickFor, quick: 2.2 }, start, 50, ['sharpness']);
      expect([quickFor, result.settings, result.reached]).toEqual([quickFor, slow.settings, false]);
      expect(result.before).toBeCloseTo(his(start), 0);
    }
  });

  it('take about a minute, wait for pictures to load, and can read a screen that only shows sixtieths', () => {
    const { result, seconds } = play({ cost: his, loads: 3, stepsOf: 1000 / 60 }, HIS, 21);
    expect(result.settings).toMatchObject({ sharpness: '2x', depth: true });
    expect(result.reached).toBe(true);
    expect(seconds).toBeLessThan(75);
    // One that never comes doesn't hold it up for good.
    const run = new AutoRun({ start: HIS, goal: 30, keep: [], most: 3 }), first = run.ask;
    for (let i = 0; i < 40 * 16; i += 1) run.frame(1 / 40, false);
    expect(run.ask).not.toBe(first);
    expect(steadyMean([17, 17, 33, 33, 17, 33, 17, 33, 17, 900])).toBeCloseTo(25, 0);
  });

  it('take over from Auto sharpness, unless that is to stay', () => {
    const auto: Tried = { ...HIS, sharpness: 'auto' };
    expect(play({ cost: his }, auto, 30).result.changes.find((c) => c.id === 'sharpness')).toMatchObject({ from: 'Auto', to: '1.5x' });
    const kept = play({ cost: his }, auto, 30, ['sharpness']);
    expect(kept.worn.every((s) => s.sharpness === 'auto')).toBe(true);
    expect(kept.result.settings.sharpness).toBe('auto');
  });

  it('have nothing but real steps in their lists', () => {
    const top: Tried = { ...HIS, sharpness: '3x', textures: 'ultra' }, low: Tried = { ...PRESETS.low, textures: 'original', sharpness: '1x', textureReach: 10, materialReach: 10 };
    let now = top;
    for (const step of DOWN) {
      const next = stepped(now, step, true, 3);
      expect([step, next === null]).toEqual([step, false]);
      now = next as Tried;
    }
    expect(now).toEqual({ ...PRESETS.low, sharpness: '1x', textureReach: 50, materialReach: 50 });
    now = low;
    for (const step of UP) {
      const next = stepped(now, step, false, 3);
      expect([step, next === null]).toEqual([step, false]);
      now = next as Tried;
    }
    expect(now).toEqual({ ...PRESETS.high, sharpness: '2x', textureReach: 100, materialReach: 100 });
    expect([wordOf('reach', { ...HIS, materialReach: 50 }), wordOf('depth', HIS), wordOf('shadows', HIS)]).toEqual(['200% and 50%', 'on', 'High']);
  });
});

describe('the test itself', () => {
  let bench: AutoBench | null = null;
  const said = vi.fn(), kept = (): Record<string, unknown> => JSON.parse(localStorage.getItem('dominion.mine') ?? '{}') as Record<string, unknown>;
  const button = (name: string): HTMLElement => document.querySelector(`.stress-${name}`) as HTMLElement;
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    said.mockClear();
    cockpit.testing = false;
  });
  afterEach(() => {
    bench?.dispose();
    bench = null;
  });
  const begin = (mine: MineBox): AutoBench => {
    bench = new AutoBench({ ui: document.body, version: 'v3.0.36', mine, most: () => 3, ready: () => true, spot: () => ({ place: 'outside', why: '' }), conditions: () => [['Where', 'BJ22']], say: said });
    bench.start();
    return bench;
  };
  /** Draws as his phone would with what it wears. */
  const draw = (b: AutoBench, mine: MineBox, seconds: number): void => {
    for (let t = 0; t < seconds && b.on; ) {
      const ms = his(mine.now);
      t += ms / 1000;
      b.frame(ms / 1000);
    }
  };
  const hers = (): MineBox => {
    const mine = new MineBox();
    mine.change({ ...HIS, holdFps: 25, maxFps: '30', autoLocks: ['sharpness', 'depth'], fov: 70 });
    return mine;
  };

  it('writes nothing down until she keeps it, and what she had can still be put back then', () => {
    const mine = hers(), was = kept(), b = begin(mine);
    expect([b.on, cockpit.testing]).toEqual([true, true]);
    draw(b, mine, 45);
    // Something else is worn, and a game that is shut now comes back as it was.
    expect(mine.now).not.toMatchObject(HIS);
    expect(kept()).toEqual(was);
    draw(b, mine, 200);
    expect([b.on, cockpit.testing]).toEqual([false, true]);
    expect(document.querySelector('h2')?.textContent).toMatch(/FPS/);
    expect(kept()).toEqual(was);
    button('done').click();
    expect(cockpit.testing).toBe(false);
    const now = new MineBox().now;
    expect(now).toMatchObject({ sharpness: '2x', depth: true, fov: 70, maxFps: '30', autoLocks: ['sharpness', 'depth'] });
    expect(now.shadows).not.toBe('high');
    expect(mine.canPutBack).toBe(true);
    mine.putBack();
    expect(new MineBox().now).toEqual(readMine({ ...HIS, holdFps: 25, maxFps: '30', autoLocks: ['sharpness', 'depth'], fov: 70 }));
    expect(mine.canPutBack).toBe(false);
  });

  it('puts back what she had when she says so, stops it, puts the game away or leaves', () => {
    const ways: [string, (b: AutoBench) => void][] = [
      ['Put back', () => button('again').click()], ['Stop', () => (document.querySelector('.stress-live button') as HTMLElement).click()],
      ['away', () => document.dispatchEvent(new Event('visibilitychange'))], ['a long frame', (b) => b.frame(5)], ['leaving', (b) => b.dispose()],
    ];
    for (const [name, end] of ways) {
      localStorage.clear();
      const mine = hers(), b = begin(mine);
      draw(b, mine, name === 'Put back' ? 300 : 45);
      expect(mine.now).not.toMatchObject(HIS);
      end(b);
      expect([name, b.on, cockpit.testing]).toEqual([name, false, false]);
      expect(mine.now).toMatchObject({ ...HIS, holdFps: 25 });
      expect(document.querySelector('.stress')).toBeNull();
      b.dispose();
    }
    expect(said).toHaveBeenCalledTimes(3);
  });

  it('lifts a limit on the frames that is lower than what she asked for', () => {
    const mine = hers();
    mine.change({ holdFps: 40, autoLocks: [] });
    const b = begin(mine);
    draw(b, mine, 300);
    button('done').click();
    expect(new MineBox().now.maxFps).toBe('none');
    expect(readMine({ autoLocks: ['depth', 'the moon', 'depth', 3] }).autoLocks).toEqual(['depth']);
    expect(readMine({ autoLocks: [] }).autoLocks).toBe(MY_DEFAULTS.autoLocks);
  });
});
