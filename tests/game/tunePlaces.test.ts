// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { looseShelf } from '../../src/game/app/shelf';
import { cockpit } from '../../src/game/controls/cockpit';
import { PRESETS } from '../../src/game/graphics';
import { MineBox, MY_DEFAULTS, readMine, type MySettings } from '../../src/game/mine';
import { SHARPER_INSIDE } from '../../src/game/settings';
import { AutoBench } from '../../src/game/tune/AutoBench';
import { AutoRun, fpsShort, higher, reachOf, triedOf, TUNED, tuneHeadline, wordOf, type Tried, type TuneId, type TuneResult } from '../../src/game/tune/autoRun';
import { inUse, sharperIn, spotOf, tableText, tunedTable, tunedWords, UNSEEN, UNTUNED, withMeasured, type Measured, type Spot, type Tuned, type TunePlace } from '../../src/game/tune/places';
import { Sharper } from '../../src/game/tune/Sharper';
import { TuneBook } from '../../src/game/tune/TuneBook';
import { TunedPanel } from '../../src/game/tune/TunedPanel';

const HIGH: Tried = { ...PRESETS.high, sharpness: '2x', textureReach: 100, materialReach: 100 };
const MEDIUM: Tried = { ...PRESETS.medium, sharpness: '1.5x', textureReach: 100, materialReach: 100 };
const LOWEST: Tried = { ...PRESETS.low, sharpness: '1x', textureReach: 50, materialReach: 50 };
const SHARP: Record<string, number> = { '3x': 9, '2x': 4, '1.5x': 2.25, '1x': 1, auto: 4 };
/** ms a picture takes. Deep in the nest nothing outside is drawn. */
const outside = (s: Tried): number => 14 + SHARP[s.sharpness] * 6 + { off: 0, low: 0.6, medium: 1.6, high: 2.3 }[s.shadows] + (s.depth ? 1.5 : 0) + { low: 0, medium: 1.2, high: 2.2 }[s.foliage] + { low: 0, medium: 0.8, high: 1.7 }[s.view];
const nest = (s: Tried): number => 6 + SHARP[s.sharpness] * 5 + (s.depth ? 1 : 0);
const COST = { nest, outside };

/** The same numbers every time, one after another, 0..1. */
const chance = (seed: number) => (): number => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const bell = (r: () => number): number => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

interface Phone {
  readonly place: TunePlace;
  /** So many times as strong as his. */
  readonly strong?: number;
  /** Every frame is another by so much, the whole of it wanders by so much, and so many hitches a second. */
  readonly noise?: number;
  readonly drift?: number;
  readonly hitches?: number;
  readonly seed?: number;
}

function measure({ place, strong = 1, noise = 0, drift = 0, hitches = 0, seed = 1 }: Phone, start: Tried, goal: number, keep: readonly TuneId[] = []): { result: TuneResult; seconds: number; worn: Tried[] } {
  const run = new AutoRun({ start, goal, keep, unseen: UNSEEN[place], most: 3 }), r = chance(seed * 7919), worn: Tried[] = [];
  let t = 0, off = 0;
  while (run.ask !== null && t < 600) {
    const { set } = run.ask;
    if (worn.at(-1) !== set) worn.push(set);
    let s = (COST[place](set) / strong / 1000) * (1 + off) * (1 + (noise === 0 ? 0 : noise * bell(r)));
    off += (-off * s) / 4 + (drift === 0 ? 0 : drift * Math.sqrt(s / 2) * bell(r));
    if (r() < s * hitches) s += 0.06 + 0.2 * r();
    t += s = Math.max(0.002, s);
    run.frame(s, true);
  }
  expect(run.result).not.toBeNull();
  return { result: run.result as TuneResult, seconds: t, worn };
}
const measured = (settings: Tried, more: Partial<Measured> = {}): Measured => ({ goal: 30, fps: 34, low: 32, reach: 'yes', lowest: false, settings, when: 1_800_000_000_000, version: 'v3.0.51', ...more });

describe('what a phone can do', () => {
  it('is said as it is when it can’t reach what she wants even at its lowest', () => {
    for (const place of ['nest', 'outside'] as const) for (const strong of [0.5, 0.8, 1]) {
      const { result } = measure({ place, strong }, HIGH, 60), best = 1000 / (COST[place](LOWEST) / strong);
      if (best > 60) continue;
      expect([place, strong, result.reached, result.reach, result.lowest]).toEqual([place, strong, false, 'no', true]);
      expect(1000 / result.after).toBeCloseTo(best, 0);
      expect(tuneHeadline(result)).toBe(`This phone reaches about ${best.toFixed(0)} FPS here, even at the lowest quality. 60 isn’t possible.`);
      // Everything that makes a difference there is at its lowest.
      expect(COST[place](result.settings)).toBeCloseTo(COST[place](LOWEST), 5);
    }
    // Never the number that was wanted, however near.
    expect([fpsShort(19.6, 20), fpsShort(41.2, 60)]).toEqual(['19', '41']);
  });

  it('has been drawn with everything at its lowest before that is said', () => {
    const { result, worn } = measure({ place: 'outside' }, HIGH, 60);
    // Water and the distances win nothing by themselves, and are seen at their lowest all the same.
    expect(worn).toContainEqual(LOWEST);
    expect(result.idle).toContain('water');
    // Too little each to be told, and enough together: then it is taken.
    const steps = (s: Tried): number => TUNED.filter(({ id }) => wordOf(id, s) === wordOf(id, LOWEST)).length;
    const run = new AutoRun({ start: HIGH, goal: 30, keep: ['sharpness'], most: 3 });
    while (run.ask !== null) run.frame((35.2 - steps(run.ask.set) * 0.38) / 1000, true);
    expect(run.result).toMatchObject({ reached: true });
    expect(run.result?.settings.sharpness).toBe('2x');
  });

  it('doesn’t call it impossible while something is locked', () => {
    const { result } = measure({ place: 'outside' }, HIGH, 60, ['sharpness']);
    expect([result.reached, result.lowest]).toEqual([false, false]);
    expect(tuneHeadline(result)).toMatch(/^Got to \d\d FPS, not 60$/);
    // What is locked at its lowest already hides nothing.
    expect(measure({ place: 'outside' }, { ...HIGH, sharpness: '1x' }, 60, ['sharpness']).result.lowest).toBe(true);
  });

  it('is only just enough without room to spare, or with two seconds that fell short', () => {
    const at = (fps: number, low = fps): ReturnType<typeof reachOf> => reachOf({ ms: 1000 / fps, real: 1000 / fps, low }, 30);
    expect([at(33), at(30.5), at(33, 27), at(29)]).toEqual(['yes', 'just', 'just', 'no']);
    // A screen shows no more than sixty, so there is nothing to spare to be seen.
    expect([reachOf({ ms: 16.67, real: 16.7, low: 59 }, 60), reachOf({ ms: 16.67, real: 17.4, low: 50 }, 60), reachOf({ ms: 16.67, real: 19, low: 40 }, 60)]).toEqual(['yes', 'just', 'no']);
  });

  it('is what the frames really took: hitches count for the answer, and not for what is tried', () => {
    const run = new AutoRun({ start: MEDIUM, goal: 30, keep: TUNED.map((t) => t.id), most: 3 });
    for (let i = 0; run.ask !== null; i += 1) run.frame(i % 100 === 0 ? 0.25 : 0.029, true);
    const r = run.result as TuneResult;
    // A hundred frames with a hitch in them take 3.121 s.
    expect(1000 / r.after).toBeGreaterThan(31);
    expect(1000 / r.after).toBeLessThan(33.5);
    expect(r.low).toBeLessThan(32);
    expect([r.reached, r.changes]).toEqual([true, []]);
  });

  it('comes out nearly the same each time, on a phone that never runs quite evenly', () => {
    for (const place of ['nest', 'outside'] as const) for (const [goal, strong] of [[30, 1], [60, 1], [60, 3]] as const) {
      const list = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => measure({ place, strong, noise: 0.08, drift: 0.01, hitches: 0.1, seed }, HIGH, goal));
      const still = measure({ place, strong }, HIGH, goal).result;
      for (const { result, seconds } of list) {
        expect([place, goal, strong, result.reached]).toEqual([place, goal, strong, still.reached]);
        const really = 1000 / (COST[place](result.settings) / strong);
        // What it says is what the phone does with them.
        expect(Math.abs(1000 / result.after / really - 1)).toBeLessThan(0.06);
        if (result.reached) expect(really).toBeGreaterThan(goal);
        expect(seconds).toBeLessThan(170);
      }
    }
  });

  it('is found in the nest without a look at what isn’t drawn there', () => {
    const { result, worn } = measure({ place: 'nest', strong: 2 }, MEDIUM, 30);
    expect(result).toMatchObject({ reached: true, settings: { sharpness: '2x', textures: 'high' } });
    for (const s of worn) expect([s.shadows, s.foliage, s.view, s.water]).toEqual(['medium', 'medium', 'medium', 'medium']);
    // Nor is she told that they could be unlocked.
    expect(measure({ place: 'nest', strong: 0.5 }, HIGH, 60, ['shadows', 'sharpness']).result.locked.map((l) => l.id)).not.toContain('shadows');
  });
});

describe('where she stands', () => {
  const her = { down: false, inTunnel: false, onGround: true, within: false, alone: false };
  it('is a nest, outside, or nowhere to measure', () => {
    expect(spotOf(her)).toEqual({ place: 'outside', why: '' });
    expect(spotOf({ ...her, within: true, alone: true })).toEqual({ place: 'nest', why: '' });
    for (const odd of [{ within: true }, { alone: true }, { down: true }, { inTunnel: true }, { onGround: false }]) {
      const { place, why } = spotOf({ ...her, ...odd });
      expect(place).toBeNull();
      expect(why).not.toBe('');
    }
  });
});

describe('the nest and outside together', () => {
  const S = { ...MEDIUM, shadows: 'low' as const };
  it('are the lower of the two, setting by setting, in whichever order they came', () => {
    const N: Tried = { ...HIGH, depth: false, materialReach: 75 };
    const one = withMeasured(withMeasured(UNTUNED, 'nest', measured(N), HIGH, []), 'outside', measured(S), HIGH, []);
    const two = withMeasured(withMeasured(UNTUNED, 'outside', measured(S), HIGH, []), 'nest', measured(N), HIGH, []);
    expect(one.used).toEqual({ ...S, depth: false, materialReach: 75 });
    expect(two.used).toEqual(one.used);
    for (const { id } of TUNED) expect([id, higher(id, one.used as Tried, S)]).toEqual([id, false]);
    // What isn't drawn in the nest says nothing about shadows.
    expect(withMeasured(one, 'nest', measured({ ...N, shadows: 'off', view: 'low' }), HIGH, []).used).toMatchObject({ shadows: 'low', view: 'medium' });
  });

  it('turn nothing up while only the nest is known, and take outside as it is', () => {
    expect(withMeasured(UNTUNED, 'nest', measured(HIGH), MEDIUM, []).used).toEqual(MEDIUM);
    expect(withMeasured(UNTUNED, 'nest', measured({ ...MEDIUM, sharpness: '1x', textures: 'low' }), HIGH, []).used).toEqual({ ...HIGH, sharpness: '1x', textures: 'low' });
    // Auto sees to the frames by itself, outside as well.
    expect(withMeasured(UNTUNED, 'nest', measured({ ...HIGH, sharpness: '1x' }), { ...HIGH, sharpness: 'auto' }, []).used?.sharpness).toBe('auto');
    expect(withMeasured(UNTUNED, 'outside', measured(HIGH), MEDIUM, []).used).toEqual(HIGH);
  });

  it('leave what is locked, and don’t count what was measured for something else', () => {
    const had: Tried = { ...HIGH, textures: 'ultra' }, known = withMeasured(UNTUNED, 'outside', measured(S), HIGH, []);
    // Outside was never measured with textures as large as she has locked now.
    expect(withMeasured(known, 'nest', measured({ ...had, sharpness: '1.5x' }), had, ['textures']).used).toEqual({ ...had, sharpness: '1.5x' });
    expect(withMeasured(known, 'nest', measured({ ...HIGH, textures: 'medium' }), { ...HIGH, textures: 'medium' }, ['textures']).used).toEqual({ ...S, textures: 'medium' });
    // Nor for these frames a second.
    expect(withMeasured(known, 'nest', measured(HIGH, { goal: 60 }), MEDIUM, []).used).toEqual(MEDIUM);
  });

  it('are said in plain words, and never as reached where they aren’t', () => {
    const of = (n: Partial<Measured> | null, o: Partial<Measured> | null): string => tunedWords({ nest: n && measured(HIGH, n), outside: o && measured(S, o), used: S }, 30);
    const no = { reach: 'no', fps: 24, lowest: true } as const, just = { reach: 'just', fps: 30.4 } as const;
    expect(of(null, null)).toMatch(/^Nothing measured yet/);
    expect(of({}, {})).toBe('30 FPS works in the nest and outside.');
    expect(of({}, just)).toBe('30 FPS works in the nest and only just works outside.');
    expect(of(just, just)).toBe('30 FPS only just works in the nest and outside.');
    expect(of({ ...just, fps: 28.9 }, {})).toBe('30 FPS nearly works (about 29) in the nest and works outside.');
    expect(of({}, no)).toBe('30 FPS works in the nest, but not outside. There you get about 24.');
    expect(of(no, {})).toBe('30 FPS works outside, but not in the nest. There you get about 24.');
    expect(of({ ...no, fps: 27 }, no)).toBe('30 FPS isn’t possible on this phone, even at the lowest quality: you get about 27 in the nest and about 24 outside.');
    expect(of({ ...no, fps: 27 }, { ...no, lowest: false })).toBe('30 FPS isn’t reached: you get about 27 in the nest and about 24 outside.');
    expect(of({}, null)).toContain('Until then nothing is turned up.');
    expect(of(null, no)).toBe('Outside you get about 24 FPS, not 30. The nest isn’t measured yet.');
    expect(tunedWords({ nest: measured(HIGH), outside: null, used: S }, 60)).toBe('This was measured for 30 FPS. You want 60 now, so measure again.');
  });

  it('fit in one short table', () => {
    const rows = tunedTable(withMeasured(withMeasured(UNTUNED, 'nest', measured(HIGH), HIGH, []), 'outside', measured(S, { fps: 24.4, reach: 'no' }), HIGH, []), '2x');
    expect(rows).toHaveLength(4 + TUNED.length);
    expect(rows.every((r) => r.length === 4)).toBe(true);
    expect(rows.find((r) => r[0] === 'FPS')).toEqual(['FPS', '34, wanted 30', '24, wanted 30', '']);
    expect(rows.find((r) => r[0] === 'Sharpness')).toEqual(['Sharpness', '2x', '1.5x', '1.5x, nest 2x']);
    expect(rows.find((r) => r[0] === 'Shadows')).toEqual(['Shadows', '–', 'Low', 'Low']);
    // The card is some seventy letters wide.
    for (const line of tableText(rows).split('\n')) expect(line.length).toBeLessThan(76);
  });
});

describe('sharper deep in the nest', () => {
  const known = (n: Partial<Measured> = {}): Tuned => withMeasured(withMeasured(UNTUNED, 'nest', measured(HIGH, n), HIGH, []), 'outside', measured(MEDIUM), HIGH, []);
  const mine = (more: Partial<MySettings> = {}): MySettings => readMine({ ...MEDIUM, holdFps: 30, ...more });

  it('is only allowed by what was measured, with what she still has', () => {
    expect(sharperIn(known(), mine())).toBe('2x');
    expect(inUse(known(), mine())).toBe(true);
    for (const [tuned, now] of [[known({ reach: 'just' }), mine()], [known({ goal: 60 }), mine()], [known(), mine({ holdFps: 60 })], [known(), mine({ shadows: 'high' })], [known(), mine({ autoLocks: ['sharpness'] })], [known({ settings: { ...HIGH, sharpness: '1.5x' } }), mine()], [UNTUNED, mine()]] as const) expect(sharperIn(tuned, now)).toBeNull();
  });

  it('comes slowly and late, and has gone before she is at the mouth', () => {
    const s = new Sharper(), now = mine(), tuned = known(), dt = 1 / 30, steps: number[] = [];
    const go = (seconds: number, deep: boolean): void => {
      for (let t = 0; t < seconds; t += dt) {
        const was = s.more;
        if (s.update(dt, deep, now, tuned)) steps.push(s.more - was);
      }
    };
    go(SHARPER_INSIDE.after - 0.5, true);
    expect(s.more).toBe(0);
    // In and out again and again: nothing at all.
    for (let i = 0; i < 10; i += 1) {
      go(1, false);
      go(SHARPER_INSIDE.after - 1, true);
    }
    expect(steps).toEqual([]);
    go(12, true);
    expect(s.more).toBe(0.5);
    expect(Math.max(...steps)).toBeLessThanOrEqual(SHARPER_INSIDE.up.step + 1e-9);
    go(1.5, false);
    expect(s.more).toBe(0);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(-SHARPER_INSIDE.back.step - 1e-9);
    // What she sets herself is there at once.
    go(20, true);
    s.update(dt, true, mine({ sharpness: '1x' }), tuned);
    expect(s.more).toBe(0);
  });
});

describe('what was measured', () => {
  it('is kept on the phone, and rubbish isn’t believed', () => {
    const shelf = looseShelf(), read = (raw: unknown): Tried => triedOf(readMine(raw)), tuned = withMeasured(UNTUNED, 'nest', measured(HIGH), MEDIUM, []);
    expect(new TuneBook(read, shelf).now).toEqual(UNTUNED);
    new TuneBook(read, shelf).keep(tuned);
    expect(new TuneBook(read, shelf).now).toEqual(tuned);
    for (const bad of [7, 'x', [], { nest: 3, outside: { goal: 'a' } }, { nest: { ...measured(HIGH), fps: -1 }, outside: { ...measured(HIGH), reach: 'surely' } }]) {
      shelf.write('tuned', bad);
      expect(new TuneBook(read, shelf).now).toEqual(UNTUNED);
    }
    shelf.write('tuned', { nest: { ...measured(HIGH), settings: { sharpness: '9x', textures: 'high' } } });
    expect(new TuneBook(read, shelf).now.nest?.settings).toMatchObject({ sharpness: MY_DEFAULTS.sharpness, textures: 'high' });
  });
});

describe('a run in the nest and one outside', () => {
  let bench: AutoBench | null = null, spot: Spot, mine: MineBox;
  const said = vi.fn(), button = (name: string): HTMLElement => document.querySelector(`.stress-${name}`) as HTMLElement;
  const at = (place: TunePlace | null, why = ''): Spot => (spot = { place, why });
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    said.mockClear();
    cockpit.testing = cockpit.panelOpen = false;
    mine = new MineBox();
    mine.change({ ...HIGH, holdFps: 30 });
    bench = new AutoBench({ ui: document.body, version: 'v3.0.51 · abc', mine, most: () => 3, spot: () => spot, ready: () => true, conditions: () => [['Where', 'BJ22']], say: said });
  });
  afterEach(() => {
    bench?.dispose();
    bench = null;
    cockpit.panelOpen = false;
  });
  const draw = (seconds: number, strong = 1): void => {
    for (let t = 0; t < seconds && bench?.on === true; ) {
      const s = COST[spot.place ?? 'nest'](mine.now) / strong / 1000;
      t += s;
      bench.frame(s);
    }
  };
  const run = (place: TunePlace, strong = 1): void => {
    at(place);
    bench?.start();
    draw(400, strong);
  };

  it('gives one set of settings for both, and says what was measured where', () => {
    const panel = new TunedPanel(mine);
    run('nest');
    expect(document.querySelector('.stress-note')?.textContent).toMatch(/^30 FPS works in the nest\. Outside/);
    expect(new MineBox().tuned.now).toEqual(UNTUNED);
    button('done').click();
    expect(new MineBox().tuned.now).toMatchObject({ nest: { goal: 30, reach: 'yes', version: 'v3.0.51' }, outside: null });
    run('outside');
    button('done').click();
    const { nest: n, outside: o, used } = new MineBox().tuned.now, now = triedOf(new MineBox().now);
    expect(o?.reach).toBe('yes');
    expect(now).toEqual(used);
    // It holds in both.
    for (const place of ['nest', 'outside'] as const) expect(1000 / COST[place](now)).toBeGreaterThan(30);
    expect(higher('sharpness', now, n?.settings as Tried)).toBe(false);
    panel.show();
    expect(panel.element.querySelectorAll('tr')).toHaveLength(4 + TUNED.length);
    expect(panel.element.textContent).toContain('30 FPS works in the nest and outside.');
    mine.change({ shadows: 'off' });
    panel.show();
    expect(panel.element.textContent).toContain('You have changed some settings since');
  });

  it('says so on the card when it can’t be done, and sets the lowest', () => {
    mine.change({ holdFps: 60 });
    run('outside');
    expect(document.querySelector('h2')?.textContent).toBe(`This phone reaches about ${(1000 / outside(LOWEST)).toFixed(0)} FPS here, even at the lowest quality. 60 isn’t possible.`);
    expect(document.querySelector('.stress-over')?.textContent).not.toMatch(/works|already reach|Found settings/);
    button('done').click();
    // What made no difference on this phone may stay.
    expect(new MineBox().now).toMatchObject({ ...PRESETS.low, sharpness: '1x', water: expect.anything(), textures: expect.anything() });
    expect(new MineBox().tuned.now.outside).toMatchObject({ reach: 'no', lowest: true });
  });

  it('leaves everything as it was when it is broken off, whatever by', () => {
    const ways: [string, () => void][] = [
      ['out of the nest', () => void at('outside')], ['dead', () => void at(null, 'Not just now')], ['the menu', () => void (cockpit.panelOpen = true)],
      ['away', () => document.dispatchEvent(new Event('visibilitychange'))], ['a long frame', () => bench?.frame(5)], ['Stop', () => (document.querySelector('.stress-live button') as HTMLElement).click()],
    ];
    for (const [name, end] of ways) {
      cockpit.panelOpen = false;
      at('nest');
      bench?.start();
      draw(45, 0.4);
      expect([name, bench?.on, inUse({ ...UNTUNED, used: HIGH }, mine.now)]).toEqual([name, true, false]);
      end();
      bench?.frame(0.03);
      expect([name, bench?.on, cockpit.testing, triedOf(mine.now), document.querySelector('.stress')]).toEqual([name, false, false, HIGH, null]);
      expect(triedOf(new MineBox().now)).toEqual(HIGH);
      expect(new MineBox().tuned.now).toEqual(UNTUNED);
    }
    expect(said).toHaveBeenCalledTimes(ways.length);
  });

  it('doesn’t begin where nothing can be told, and keeps nothing that is put back', () => {
    at(null, 'Go deeper into the nest, or outside');
    bench?.start();
    expect([bench?.on, cockpit.testing]).toEqual([false, false]);
    expect(said).toHaveBeenCalledWith('Go deeper into the nest, or outside');
    run('nest', 0.4);
    button('again').click();
    expect([triedOf(new MineBox().now), new MineBox().tuned.now]).toEqual([HIGH, UNTUNED]);
  });
});
