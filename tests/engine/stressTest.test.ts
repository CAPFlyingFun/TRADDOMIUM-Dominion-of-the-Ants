/**
 * The stress test's arithmetic, played out under node against a
 * pretend phone: a rolling average over TIME, a warm-up nothing is
 * recorded during, a seeded draw arriving at a RAMPING rate, each
 * threshold recorded once at the count that reached it — with the rate
 * that count is good to — and a run that ends on the hold below the last
 * threshold rather than on one bad frame.
 *
 * The phone is a function from creature count to frame rate, so a whole
 * six-minute run is a few thousand loop iterations here.
 *
 * Since 2026-09-10 the pretend phone also has a pretend RENDERER: a
 * `StressSample` per frame saying how many bodies it drew as rigs and how
 * many as impostors, and what the drawing and the sim cost. `drive` hands
 * one in only when a test gives it a sampler, because the OTHER half of
 * the census contract is that a run nobody measured prints no census at
 * all rather than a column of zeroes.
 *
 * Since the rate began to ramp (2026-09-10) a frame may owe SEVERAL
 * creatures, so `drive` collects an array from every frame rather than a
 * species or a null — and a test that only ever read the first would
 * quietly measure a slower run than the one that ran.
 */
import { describe, expect, it } from 'vitest';
import type { CreatureId } from '../../src/engine/creatures/species';
import {
  BREAK_HOLD_S, MAX_CREATURES, MAX_RUN_S, RAMP_EVERY_S, RECOVERY_S, RollingFps, SETTLE_S, SPAWN_EVERY_S, STRESS_SEED,
  StressTest, THRESHOLDS, WINDOW_S, crossingSlack, stressOwedBy, stressRatePerS,
  type StressSample,
} from '../../src/engine/lab/stressTest';

const FIVE: readonly CreatureId[] = ['queen', 'worker', 'earthworm', 'aphid', 'housefly'] as CreatureId[];


/** What the pretend renderer reports for a bench holding `creatures` bodies. */
type Sampler = (creatures: number) => StressSample;

/**
 * Run frames until `until` says stop, at whatever frame rate the pretend
 * phone gives for the creatures now alive. Every species handed back is
 * counted, as the scene must place every one it is given.
 *
 * With no `sampler` the run is driven exactly as it was before the census
 * existed — `frame` is called with one argument — which is the case the
 * null half of the contract is about.
 */
function drive(
  test: StressTest,
  phone: (creatures: number) => number,
  until: (seconds: number) => boolean,
  sampler?: Sampler,
): { spawned: CreatureId[]; seconds: number } {
  const spawned: CreatureId[] = [];
  let seconds = 0;
  for (let i = 0; i < 200_000 && !until(seconds); i += 1) {
    const dt = 1 / Math.max(0.5, phone(spawned.length));
    // The sample is read BEFORE the frame, from the bench as it stands:
    // a threshold is recorded against the count that reached it, and the
    // creature this frame places has not been drawn yet.
    const owed = sampler === undefined ? test.frame(dt) : test.frame(dt, sampler(spawned.length));
    seconds += dt;
    // Every one of them, not the first: the caller's half of the contract.
    for (const species of owed) spawned.push(species);
  }
  return { spawned, seconds };
}

/**
 * A pretend renderer with a rig pool of `cap`: everything past it draws
 * as an impostor, at a fixed cost, and every body is drawn one way or
 * the other — `notDrawn` is zero because this renderer hides nothing.
 * The one that does is `hidingSamplerOf`, below.
 */
function samplerOf(cap: number, drawMs = 4, aiMs = 2): Sampler {
  return (n) => census({ rigs: Math.min(n, cap), impostors: Math.max(0, n - cap), drawMs, aiMs, rigBudget: cap, withinFull: n });
}

/**
 * A CENSUS WITH EVERY FIELD, from the few a test cares about. The
 * renderer reports the ladder's CAPS and its DEMAND beside the counts
 * now, and a test that only says "four rigs" still has to hand over a
 * whole sample — so the defaults are the honest ones for a pretend
 * renderer: nothing on the middle tier, nothing hidden, and a cap the
 * caller names when the point is that the cap bit.
 */
function census(over: Partial<StressSample> = {}): StressSample {
  return {
    rigs: 0, reduced: 0, impostors: 0, notDrawn: 0, aiMs: 2, drawMs: 4,
    rigBudget: 0, reducedBudget: 0, withinFull: 0, withinReduced: 0,
    hidden: 0, pastCap: 0, farTier: 0,
    ...over,
  };
}

/** A phone that holds 60 fps until `knee` creatures, then falls off linearly to 5 fps at `floor`. */
function phoneOf(knee: number, floor: number): (n: number) => number {
  return (n) => {
    if (n <= knee) return 60;
    if (n >= floor) return 5;
    return 60 - ((n - knee) / (floor - knee)) * 55;
  };
}

describe('RollingFps: frames over the seconds they took', () => {
  it('is not full until the window holds its seconds, and then reads frames ÷ time', () => {
    const w = new RollingFps(5);
    expect(w.full()).toBe(false);
    expect(w.fps()).toBe(0);
    for (let i = 0; i < 60 * 4; i += 1) w.add(1 / 60);
    expect(w.full()).toBe(false);
    for (let i = 0; i < 60; i += 1) w.add(1 / 60);
    expect(w.full()).toBe(true);
    expect(w.fps()).toBeCloseTo(60, 6);
    expect(w.frameMs()).toBeCloseTo(1000 / 60, 6);
    // Three hundred sixtieths sum to 4.999999999999988, which is why `full`
    // carries an epsilon: the window covers its seconds and at most one frame more.
    expect(w.seconds()).toBeGreaterThan(5 - 1e-9);
    expect(w.seconds()).toBeLessThan(5 + 1 / 60 + 1e-9);
  });

  it('holds SECONDS and not a frame count: a slow phone does not get a longer window', () => {
    const w = new RollingFps(5);
    for (let i = 0; i < 500; i += 1) w.add(1 / 10);
    expect(w.frames()).toBeLessThanOrEqual(51);
    expect(w.fps()).toBeCloseTo(10, 6);
  });

  it('forgets the old rate: five seconds after a drop, the average IS the new rate', () => {
    const w = new RollingFps(5);
    for (let i = 0; i < 600; i += 1) w.add(1 / 60);
    // One window's worth of the new rate still holds the oldest fast frame — the
    // window covers AT LEAST five seconds, so it reads a shade high.
    for (let i = 0; i < 50; i += 1) w.add(1 / 10);
    expect(w.fps()).toBeCloseTo(10, 0);
    // A second window later nothing of the old rate is left.
    for (let i = 0; i < 50; i += 1) w.add(1 / 10);
    expect(w.fps()).toBeCloseTo(10, 6);
  });

  it('lets one stall be the whole window rather than dropping it', () => {
    const w = new RollingFps(5);
    for (let i = 0; i < 600; i += 1) w.add(1 / 60);
    w.add(9);
    expect(w.frames()).toBe(1);
    expect(w.fps()).toBeCloseTo(1 / 9, 9);
  });

  it('is not moved by a frame time that is not one', () => {
    const w = new RollingFps(5);
    w.add(0);
    w.add(-1);
    w.add(Number.NaN);
    w.add(Number.POSITIVE_INFINITY);
    expect(w.frames()).toBe(0);
    expect(w.fps()).toBe(0);
  });
});

describe('the run: warm-up, one a second, and a seeded draw', () => {
  it('spawns nothing until the settle has passed AND the window is full, then one a second', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    // The settle plus all but a tenth of the window: nothing is placed yet.
    const early = drive(test, () => 60, (s) => s >= SETTLE_S + WINDOW_S - 0.1);
    expect(early.spawned).toEqual([]);
    expect(test.readout().phase).toBe('warmup');
    // Ten more seconds: one a second, give or take the frame the clock lands on.
    const later = drive(test, () => 60, (s) => s >= 10);
    expect(test.readout().phase).toBe('spawning');
    expect(later.spawned.length).toBeGreaterThanOrEqual(9);
    expect(later.spawned.length).toBeLessThanOrEqual(11);
    expect(test.readout().creatures).toBe(later.spawned.length);
  });

  it('draws the same species in the same order every run: RUN AGAIN is the same test', () => {
    const runOne = new StressTest({ species: FIVE });
    runOne.start();
    const one = drive(runOne, phoneOf(20, 60), () => runOne.finished);

    const runTwo = new StressTest({ species: FIVE });
    runTwo.start();
    const two = drive(runTwo, phoneOf(20, 60), () => runTwo.finished);

    expect(two.spawned).toEqual(one.spawned);
    expect(runTwo.result().crossings).toEqual(runOne.result().crossings);
    expect(one.spawned.length).toBeGreaterThan(20);
    // And every species was drawn: a "random insect" that only ever picked one would not be a mix.
    expect(new Set(one.spawned).size).toBe(FIVE.length);
  });

  it('a different seed is a different sequence', () => {
    const a = new StressTest({ species: FIVE, seed: STRESS_SEED });
    const b = new StressTest({ species: FIVE, seed: STRESS_SEED + 1 });
    a.start();
    b.start();
    const one = drive(a, () => 60, (s) => s >= 40);
    const two = drive(b, () => 60, (s) => s >= 40);
    expect(two.spawned).not.toEqual(one.spawned);
  });

  it('counts by species, and the counts add up to the total', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    const run = drive(test, phoneOf(15, 50), () => test.finished);
    const result = test.result();
    const summed = Object.values(result.bySpecies).reduce((a, b) => a + b, 0);
    expect(summed).toBe(result.creatures);
    expect(result.creatures).toBe(run.spawned.length);
  });
});

/** Seconds this run has spent SPAWNING: its own clock, less the window it filled first. */
function spawningSeconds(test: StressTest): number {
  return Math.max(0, test.readout().elapsedS - WINDOW_S);
}

describe('the ramp: one more a second every ten seconds of SPAWNING', () => {
  it('is one a second for the first ten, two for the next ten, and 5k(k+1) after k brackets', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    drive(test, () => 60, () => test.readout().phase === 'spawning');
    for (const k of [1, 2, 3, 4]) {
      drive(test, () => 60, () => spawningSeconds(test) >= k * RAMP_EVERY_S);
      expect(test.rate()).toBe(k + 1);
      // Joshua's arithmetic, 10 × (1 + 2 + … + k), give or take the frame
      // the drive's own clock stops on.
      const owed = 5 * k * (k + 1);
      expect(stressOwedBy(k * RAMP_EVERY_S)).toBe(owed);
      expect(test.readout().creatures).toBeGreaterThanOrEqual(owed - 1);
      expect(test.readout().creatures).toBeLessThanOrEqual(owed + 1);
    }
  });

  it('reads the ramp off the SPAWNING clock, so the settle and the window fill cost nothing', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    // A rebuild frame, the settle, and the whole window fill first: by the
    // time the first body is placed the run's clock already reads five.
    test.frame(0.9);
    drive(test, () => 60, () => test.readout().phase === 'spawning');
    // Five seconds of window fill, to a float's precision.
    expect(test.readout().elapsedS).toBeGreaterThan(WINDOW_S - 0.1);
    expect(test.rate()).toBe(1);
    // Nine more seconds of spawning. The run's clock now reads fourteen,
    // which IS the second bracket if the ramp is read off the wrong one.
    drive(test, () => 60, () => spawningSeconds(test) >= 9);
    expect(test.readout().elapsedS).toBeGreaterThan(RAMP_EVERY_S + 3);
    expect(test.rate()).toBe(1);
    expect(test.readout().creatures).toBeLessThanOrEqual(11);
    // And the step lands on the spawning clock's ten, not the run's.
    drive(test, () => 60, () => spawningSeconds(test) >= RAMP_EVERY_S + 0.5);
    expect(test.rate()).toBe(2);
  });

  it("carries the clock's remainder across a rate change: no spawn dropped, none doubled", () => {
    // The frame a bracket turns on is the risk: a clock set back to zero
    // there loses whatever was already owed, and one restarted at the new
    // interval pays it twice.
    const test = new StressTest({ species: FIVE });
    test.start();
    drive(test, () => 60, () => test.readout().phase === 'spawning');
    drive(test, () => 60, () => spawningSeconds(test) >= RAMP_EVERY_S - 0.5);
    const before = test.readout().creatures;
    drive(test, () => 60, () => spawningSeconds(test) >= RAMP_EVERY_S + 0.5);
    // Half a second at one a second and half at two: one body, or the two
    // the boundary itself can land on — never none, never three.
    expect(test.readout().creatures - before).toBeGreaterThanOrEqual(1);
    expect(test.readout().creatures - before).toBeLessThanOrEqual(2);
  });

  it('owes SEVERAL creatures in one call when a frame is long and the rate is high', () => {
    // Eleven frames a second — above the last threshold, so the run keeps
    // going — for the whole of the thirty-ninth bracket.
    const test = new StressTest({ species: FIVE });
    test.start();
    drive(test, () => 11, () => spawningSeconds(test) >= 39 * RAMP_EVERY_S + 1);
    expect(test.rate()).toBe(40);
    const before = test.readout().creatures;
    // A 200 ms hitch at forty a second owes eight — nine when the clock's
    // remainder was nearly due — and the caller is handed all of them.
    const owed = test.frame(0.2);
    expect(owed.length).toBeGreaterThanOrEqual(8);
    expect(owed.length).toBeLessThanOrEqual(9);
    expect(test.readout().creatures).toBe(before + owed.length);
  });

  it('hands back ONE array, emptied by the next frame: place them now', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    drive(test, () => 60, () => test.readout().phase === 'spawning');
    const owed = test.frame(3);
    expect(owed.length).toBe(3);
    const kept = owed;
    test.frame(1 / 60);
    // The same array, not a copy: a caller that stashed it would be
    // holding a window onto the next frame's answer instead of its own.
    expect(kept).toBe(owed);
    expect(kept.length).toBeLessThan(3);
  });

  it('owes the integral of the rate, so a bracket\'s turn costs nothing', () => {
    // The clock-and-remainder shape this replaced paid one extra creature
    // every time a bracket turned, always in the same direction.
    for (const k of [0, 1, 2, 5, 39]) expect(stressOwedBy(k * RAMP_EVERY_S)).toBe(5 * k * (k + 1));
    // Half-way through the third bracket: two whole brackets, then 3/s.
    expect(stressOwedBy(2 * RAMP_EVERY_S + 5)).toBe(30 + 15);
    // A slower base run owes proportionally fewer, and nothing is owed
    // before the clock starts or off a clock that is not one.
    expect(stressOwedBy(RAMP_EVERY_S, 2)).toBe(5);
    expect(stressOwedBy(0)).toBe(0);
    expect(stressOwedBy(-1)).toBe(0);
    expect(stressOwedBy(Number.NaN)).toBe(0);
  });

  it('a rate is a rate whatever base a caller asked for', () => {
    expect(stressRatePerS(0)).toBe(1);
    expect(stressRatePerS(RAMP_EVERY_S - 0.001)).toBe(1);
    expect(stressRatePerS(RAMP_EVERY_S)).toBe(2);
    expect(stressRatePerS(39 * RAMP_EVERY_S)).toBe(40);
    // A run driven at one every two seconds ramps to one a second, not two.
    expect(stressRatePerS(RAMP_EVERY_S, 2)).toBe(1);
    // Nothing is a rate before the clock has started, or off a clock that is not one.
    expect(stressRatePerS(-5)).toBe(1);
    expect(stressRatePerS(Number.NaN)).toBe(1);
    expect(crossingSlack(0)).toBe(0);
    expect(crossingSlack(40)).toBe(200);
  });
});

describe('the settle: the rebuild frame is not part of the measurement', () => {
  it('throws away the first second, so a 900 ms rebuild frame cannot reach the window', () => {
    // What RUN AGAIN actually looks like on a phone: one long frame while the
    // bench is cleared and the rigs re-sized, then sixty a second. Without the
    // settle those 900 ms sit inside the first five-second window, drag it to
    // about 51 fps, and the run records "below 45" at ZERO creatures.
    const test = new StressTest({ species: FIVE, maxCreatures: 8 });
    test.start();
    test.frame(0.9);
    drive(test, () => 60, () => test.finished);
    const result = test.result();
    expect(result.crossings).toEqual([]);
    expect(result.averageFps).toBeCloseTo(60, 1);
    // The long frame is not the run's worst frame, because it is not the run's.
    expect(result.worstFrameMs).toBeLessThan(100);
  });

  it('does not put the settle on the run\'s clock', () => {
    const test = new StressTest({ species: FIVE, maxCreatures: 4 });
    test.start();
    // Two seconds of settling frames — more than SETTLE_S, so some are measured.
    drive(test, () => 60, (s) => s >= 2);
    expect(test.readout().elapsedS).toBeGreaterThan(2 - SETTLE_S - 0.1);
    expect(test.readout().elapsedS).toBeLessThan(2 - SETTLE_S + 0.1);
  });

  it('a run STOPPED inside its own settle still reaches its report', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    test.frame(0.2);
    test.stop();
    expect(test.readout().phase).toBe('recovery');
    drive(test, () => 60, () => test.finished);
    expect(test.result().ending).toBe('stopped');
    expect(test.result().creatures).toBe(0);
  });
});

describe('the thresholds', () => {
  it('records each one once, in order, at the count that first fell through it', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    drive(test, phoneOf(10, 60), () => test.finished);
    const crossings = test.result().crossings;
    expect(crossings.map((c) => c.fps)).toEqual([...THRESHOLDS]);
    // Falling monotonically, each threshold is reached at a higher count than the last.
    for (let i = 1; i < crossings.length; i += 1) {
      expect(crossings[i].creatures).toBeGreaterThanOrEqual(crossings[i - 1].creatures);
      expect(crossings[i].atS).toBeGreaterThanOrEqual(crossings[i - 1].atS);
    }
    // The 30 fps count is the number Joshua asked for; on this phone it is around the knee.
    const thirty = crossings.find((c) => c.fps === 30);
    expect(thirty?.creatures).toBeGreaterThan(10);
  });

  it('records every threshold a cliff falls past, within a few creatures of each other', () => {
    // 60 fps to 6 fps the moment the twentieth creature lands.
    const test = new StressTest({ species: FIVE });
    test.start();
    drive(test, (n) => (n < 20 ? 60 : 6), () => test.finished);
    const crossings = test.result().crossings;
    expect(crossings.map((c) => c.fps)).toEqual([...THRESHOLDS]);
    for (const c of crossings) expect(c.creatures).toBeGreaterThanOrEqual(20);
    // A cliff in the frame RATE is a ramp in the five-second AVERAGE — which is
    // the whole reason Joshua asked for an average — so the four counts cluster
    // within the handful of creatures that land while the window is emptying,
    // rather than landing on one number. A gradual phone spreads them much wider.
    const counts = crossings.map((c) => c.creatures);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(8);
  });

});

describe('the ending', () => {
  it('stops spawning only after the average has held under the last threshold for the hold', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    let brokeAt = -1;
    let creaturesWhenBroke = -1;
    const spawned: CreatureId[] = [];
    let seconds = 0;
    const phone = phoneOf(10, 45);
    for (let i = 0; i < 200_000 && !test.finished; i += 1) {
      const dt = 1 / Math.max(0.5, phone(spawned.length));
      for (const species of test.frame(dt)) spawned.push(species);
      seconds += dt;
      const r = test.readout();
      if (r.phase === 'recovery' && brokeAt < 0) {
        brokeAt = seconds;
        creaturesWhenBroke = r.creatures;
      }
    }
    expect(test.result().ending).toBe('broke');
    // Nothing was spawned after the break, and the recovery ran its ten seconds.
    expect(spawned.length).toBe(creaturesWhenBroke);
    expect(seconds - brokeAt).toBeGreaterThanOrEqual(RECOVERY_S - 1);
    // The final reading is below the last threshold; the run's low is at or under it.
    const result = test.result();
    expect(result.finalFps).toBeLessThan(THRESHOLDS[THRESHOLDS.length - 1]);
    expect(result.lowestFps).toBeLessThanOrEqual(result.finalFps + 1e-9);
  });

  it('a periodic hitch does not end a run: the AVERAGE decides, not a frame', () => {
    // Sits at 12 fps — under 20, over 10 — with a 200 ms hitch every thirtieth
    // frame. That is 30 frames in 2.62 s, an average of 11.5: over the last
    // threshold, so the run goes on to the ceiling instead of "breaking".
    const test = new StressTest({ species: FIVE, maxCreatures: 40 });
    test.start();
    let i = 0;
    drive(test, () => (i++ % 30 === 0 ? 5 : 12), () => test.finished);
    expect(test.result().ending).toBe('ceiling');
    expect(test.result().crossings.map((c) => c.fps)).toEqual([45, 30, 20]);
    // And the hitch IS reported, as the worst single frame rather than as the rate.
    expect(test.result().worstFrameMs).toBeCloseTo(200, 0);
  });

  it('STOP goes straight to the recovery and the report, and says it was stopped', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    drive(test, () => 60, (s) => s >= 12);
    test.stop();
    expect(test.readout().phase).toBe('recovery');
    drive(test, () => 60, () => test.finished);
    expect(test.result().ending).toBe('stopped');
  });

  it('the default ceiling is the one the header names, and the ramp reaches it inside the run', () => {
    expect(MAX_CREATURES).toBe(10_000);
    expect(SPAWN_EVERY_S).toBe(1);
    expect(RAMP_EVERY_S).toBe(10);
    expect(BREAK_HOLD_S).toBe(5);
    expect(RECOVERY_S).toBe(10);
    // The arithmetic the header states: 5k(k+1) after k brackets, so 44
    // whole brackets is 9,900 at 440 s of spawning and the forty-fifth
    // rate clears the last hundred in a couple of seconds. That, plus the
    // window fill, is what has to fit inside MAX_RUN_S — otherwise the
    // ceiling would be unreachable and the guard would be the clock's.
    const brackets = 44;
    expect(5 * brackets * (brackets + 1)).toBe(9_900);
    const toCeilingS = brackets * RAMP_EVERY_S + (MAX_CREATURES - 9_900) / (brackets + 1);
    expect(toCeilingS).toBeLessThan(MAX_RUN_S - WINDOW_S);
  });
});

describe('the drawn census: rigs, impostors, and where the frame went', () => {
  it('records the census at the moment each threshold was crossed, not the run\'s latest', () => {
    // A rig pool of forty against a phone whose four thresholds fall at
    // roughly 22, 37, 47 and 57 creatures: the first two are crossed while
    // the pool is still filling and read no impostors at all, the last two
    // after it is full. If a crossing carried the run's LATEST sample
    // instead of its own, all four would read the same pair.
    const test = new StressTest({ species: FIVE });
    test.start();
    drive(test, phoneOf(4, 60), () => test.finished, samplerOf(40));
    const crossings = test.result().crossings;
    expect(crossings.length).toBe(THRESHOLDS.length);
    for (const c of crossings) {
      expect(c.rigs).toBe(Math.min(c.creatures, 40));
      expect(c.impostors).toBe(Math.max(0, c.creatures - 40));
    }
    expect(crossings[0].impostors).toBe(0);
    expect(crossings[crossings.length - 1].impostors).toBeGreaterThan(0);
    // They are not all the same number, which is what "at that moment" buys.
    expect(new Set(crossings.map((c) => c.impostors)).size).toBeGreaterThan(1);
    expect(crossings[0].rigs).toBeLessThan(crossings[crossings.length - 1].rigs!);
  });

  it('discards the settle\'s samples with the settle\'s frames', () => {
    // The rebuild frame draws a bench being torn down. Counting its census
    // would put a 900 ms drawing cost in the mean of a run it is not part of.
    const test = new StressTest({ species: FIVE, maxCreatures: 5 });
    test.start();
    test.frame(0.9, census({ rigs: 999, reduced: 999, impostors: 999, notDrawn: 999, aiMs: 900, drawMs: 900 }));
    drive(test, () => 60, () => test.finished, samplerOf(8, 4, 2));
    const result = test.result();
    expect(result.peakRigs).toBeLessThanOrEqual(8);
    expect(result.meanDrawMs).toBeCloseTo(4, 9);
    expect(result.meanAiMs).toBeCloseTo(2, 9);
  });

  it('ignores a sample that is not a measurement rather than putting a NaN through every mean', () => {
    const test = new StressTest({ species: FIVE, maxCreatures: 5 });
    test.start();
    let n = 0;
    drive(test, () => 60, () => test.finished, () => {
      n += 1;
      return n % 3 === 0
        ? census({ rigs: Number.NaN, impostors: -1, notDrawn: -2, aiMs: Number.NaN, drawMs: Number.POSITIVE_INFINITY })
        : census({ rigs: 4, impostors: 1 });
    });
    const result = test.result();
    expect(result.meanDrawMs).toBeCloseTo(4, 9);
    expect(result.finalRigs).toBe(4);
    expect(result.peakImpostors).toBe(1);
  });
});

describe('the species pool: one animal at a time', () => {
  it('refuses a change mid-run, because the report has to describe the sequence that ran', () => {
    const test = new StressTest({ species: FIVE });
    test.start();
    drive(test, () => 60, (s) => s >= 12);
    const before = test.readout().creatures;
    expect(before).toBeGreaterThan(0);
    test.setPool(['queen'] as CreatureId[]);
    expect(test.pool).toEqual(FIVE);
    expect(test.readout().creatures).toBe(before);
    expect(test.readout().phase).toBe('spawning');
  });

  it('replaces the pool and RESETS when idle: a different pool is a different test', () => {
    const test = new StressTest({ species: FIVE, maxCreatures: 6 });
    test.start();
    drive(test, () => 60, () => test.finished);
    expect(test.result().creatures).toBe(6);
    test.setPool(['queen', 'worker'] as CreatureId[]);
    expect(test.pool).toEqual(['queen', 'worker']);
    const r = test.readout();
    expect(r.phase).toBe('idle');
    expect(r.creatures).toBe(0);
    expect(r.crossings).toEqual([]);
    expect(r.ending).toBeNull();
  });

  it('refuses an empty pool: a run with nothing to spawn never reaches a threshold', () => {
    const test = new StressTest({ species: FIVE });
    test.setPool([]);
    expect(test.pool).toEqual(FIVE);
    test.start();
    const run = drive(test, () => 60, (s) => s >= 20);
    expect(run.spawned.length).toBeGreaterThan(0);
  });

  it('a species-only run spawns only that species', () => {
    const test = new StressTest({ species: FIVE, maxCreatures: 20 });
    test.setPool(['queen'] as CreatureId[]);
    test.start();
    const run = drive(test, () => 60, () => test.finished);
    expect(run.spawned.length).toBe(20);
    expect(new Set(run.spawned)).toEqual(new Set(['queen']));
    expect(test.result().bySpecies).toEqual({ queen: 20 });
  });
});

