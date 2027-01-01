/** Is her ant stuck, or only slow (`control/Stuck.ts`)? She is a point here that goes where a test wants her, so many cm/s, and the animal is another. Twice a second it is told how things stand, as in the game. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { RIDE } from '../../src/game/control/ride';
import { Stuck, type Sample } from '../../src/game/control/Stuck';

const { stuck: S } = RIDE, LONG = 0.5, FAST = 8;
type Spot = readonly [x: number, height: number, z: number];

/** For so many seconds she is at `her(t)` and the animal at `it(t)`. When the alert was there, as [from, until] in s. */
function told(seconds: number, her: (t: number) => Spot, it: (t: number) => Spot, more: Partial<Sample> | ((t: number) => Partial<Sample>) = {}, stuck = new Stuck()): { readonly alerts: readonly (readonly [number, number])[]; readonly stuck: Stuck } {
  const alerts: [number, number][] = [];
  let was = stuck.isOn;
  for (let t = S.every; t <= seconds; t += S.every) {
    const [x, height, z] = her(t), [tx, th, tz] = it(t);
    stuck.hears({ at: world(x, z), height, to: { at: world(tx, tz), height: th }, left: null, along: null, speed: FAST, long: LONG, busy: false, ...(typeof more === 'function' ? more(t) : more) }, S.every);
    if (stuck.isOn && !was) alerts.push([t, Infinity]);
    if (!stuck.isOn && was) alerts[alerts.length - 1][1] = t;
    was = stuck.isOn;
  }
  return { alerts, stuck };
}
const still = (at: Spot) => (): Spot => at;

describe('not stuck', () => {
  it('far behind something much faster, and farther all the time, but coming: nothing is ever said, for ten minutes', () => {
    const { alerts, stuck } = told(600, (t) => [FAST * 0.8 * t, 0, 0], (t) => [200 + 20 * t, 0, 0]);
    expect(alerts).toEqual([]);
    expect(stuck.since).toBeGreaterThan(590);
  });

  it('slow because she is young, or carries a lot: it goes by her own speed', () => {
    expect(told(300, (t) => [0.4 * t, 0, 0], (t) => [400 + t, 0, 0], { speed: 0.6 }).alerts).toEqual([]);
    expect(told(300, (t) => [0.4 * t, 0, 0], (t) => [400 + t, 0, 0], { speed: 8 }).alerts.length).toBe(1);
  });

  it('up a trunk, away from it in a straight line', () => {
    const { alerts, stuck } = told(55, (t) => [0, 3 * t, 0], still([180, 0, 0]));
    expect(alerts).toEqual([]);
    expect([stuck.flat, stuck.rise]).toEqual([0, 3]);
  });

  it('the long way round a boulder, farther off for most of a minute, with the animal waiting for her', () => {
    // First 200 cm away to the side, then along it, then back.
    const way = (t: number): Spot => { const s = 6 * t; return s < 200 ? [0, 0, s] : s < 500 ? [s - 200, 0, 200] : [300, 0, Math.max(0, 700 - s)]; };
    const { alerts } = told(118, way, still([300, 0, 0]), (t) => ({ left: Math.max(0, 700 - 6 * t) }));
    expect(alerts).toEqual([]);
  });

  it('back along the very way she came, when the animal has turned round and run past her', () => {
    const { alerts } = told(160, (t) => (t < 60 ? [5 * t, 0, 0] : [300 - 5 * (t - 60), 0, 0]), (t) => (t < 60 ? [400 + 15 * t, 0, 0] : [-15 * (t - 60) - 200, 0, 0]), (t) => ({ along: { piece: 1, at: 5 * t } }));
    expect(alerts).toEqual([]);
  });

  it('less than half a minute too far behind, over and over', () => {
    const { alerts } = told(300, still([0, 0, 0]), (t) => [t % 29 < 25 ? 200 : 60, 0, 0]);
    expect(alerts).toEqual([]);
  });

  it('while she fights, or something has hold of her, no time goes by', () => {
    expect(told(200, still([0, 0, 0]), still([300, 0, 0]), { busy: true }).alerts).toEqual([]);
  });
});

describe('stuck', () => {
  it.each([
    ['pushing against a stone', (t: number): Spot => [Math.sin(t * 9) * 0.15, 0, Math.cos(t * 7) * 0.15]],
    ['round and round', (t: number): Spot => [20 * Math.cos(t * 0.35), 0, 20 * Math.sin(t * 0.35)]],
    ['to and fro', (t: number): Spot => [30 * Math.abs(((t / 9) % 2) - 1), 0, 0]],
    ['up a stem and down again', (t: number): Spot => [0, 25 * Math.abs(((t / 7) % 2) - 1), 0]],
  ])('%s, however fast her legs go: one alert, and no second one', (_, her) => {
    const { alerts } = told(400, her, (t) => [250 + 2 * t, 0, 0]);
    expect(alerts.length).toBe(1);
    expect(alerts[0][0]).toBeGreaterThanOrEqual(S.after);
    expect(alerts[0][0]).toBeLessThan(75);
    expect(alerts[0][1]).toBe(Infinity);
  });

  it('standing there, after exactly half a minute', () => {
    expect(told(60, still([0, 0, 0]), still([160, 0, 0])).alerts[0][0]).toBe(S.after);
  });

  it('wandering about over new ground without ever coming nearer, while the animal waits for her', () => {
    const { alerts } = told(200, (t) => [-3 * t, 0, 0], still([250, 0, 0]));
    expect(alerts.length).toBe(1);
    expect(alerts[0][0]).toBeGreaterThanOrEqual(S.stays);
  });

  it('free again the alert is taken back after some seconds, and when she has caught up at once', () => {
    const freed = told(200, (t) => [t < 50 ? 0 : 7 * (t - 50), 0, 0], (t) => [300 + 10 * t, 0, 0]);
    expect(freed.alerts.length).toBe(1);
    expect(freed.alerts[0][1]).toBeGreaterThan(50 + S.frees);
    expect(freed.alerts[0][1]).toBeLessThan(65);
    const reached = told(80, still([0, 0, 0]), (t) => [t < 50 ? 200 : 100, 0, 0]);
    expect(reached.alerts).toEqual([[S.after, 50]]);
    expect(reached.stuck.since).toBe(0);
  });

  it('at the border nothing flickers: between 120 and 150 cm it stays what it was', () => {
    const { alerts } = told(300, still([0, 0, 0]), (t) => [t < 2 ? 155 : 135 + 14 * Math.sin(t), 0, 0]);
    expect(alerts).toEqual([[expect.closeTo(S.after, 0), Infinity]]);
    expect(told(300, still([0, 0, 0]), (t) => [135 + 14 * Math.sin(t), 0, 0]).alerts).toEqual([]);
  });

  it('stuck again right after: not before a minute is over since the last alert', () => {
    // Free for 15 s in between, and then held again.
    const { alerts } = told(200, (t) => [t < 32 ? 0 : 7 * (Math.min(t, 47) - 32), 0, 0], (t) => [300 + 10 * t, 0, 0]);
    expect(alerts.length).toBe(2);
    expect(alerts[1][0] - alerts[0][0]).toBeGreaterThanOrEqual(S.again);
  });
});

it('costs next to nothing, twice a second', () => {
  const stuck = new Stuck(), began = performance.now();
  told(3600, (t) => [3 * t, 0, 20 * Math.sin(t)], (t) => [300 + 10 * t, 0, 0], {}, stuck);
  expect((performance.now() - began) / 7200).toBeLessThan(0.1);
});
