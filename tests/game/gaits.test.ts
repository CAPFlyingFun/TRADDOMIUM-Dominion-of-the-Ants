/** How fast those who aren't played go. */
import { describe, expect, it } from 'vitest';
import { levelOf, speedAt } from '../../src/game/ants/paces';
import { ALERT, DAILY, dailyOf, eased, FASTEST, HASTE, hastes, isWinded, URGENT } from '../../src/game/colony/gaits';
import { DEFAULT_SETTINGS } from '../../src/game/settings';

describe('the five paces, for those who aren’t played', () => {
  it('are hers: Forage for a day in the colony, and the faster ones only for a reason', () => {
    expect([DAILY, ALERT, URGENT, FASTEST]).toEqual([levelOf('forage'), levelOf('scout'), levelOf('march'), levelOf('rush')]);
    for (let n = 0; n < 12; n += 1) {
      expect(dailyOf(n)).toBeGreaterThan(1.75);
      expect(dailyOf(n)).toBeLessThan(2.25);
    }
    // By her kind, and slower while she is young.
    expect(speedAt('soldier', DAILY, DEFAULT_SETTINGS)).not.toBe(speedAt('worker', DAILY, DEFAULT_SETTINGS));
    expect(speedAt({ kind: 'worker', growth: 0.2 }, DAILY, DEFAULT_SETTINGS)).toBeLessThan(speedAt('worker', DAILY, DEFAULT_SETTINGS));
  });

  it('she runs while help is needed far off, and walks up to it', () => {
    expect([HASTE.runs + 20, HASTE.runs - 5, HASTE.walks - 1].map((far) => hastes(far, false))).toEqual([FASTEST, URGENT, ALERT]);
    expect([200, 20, 2].map((far) => hastes(far, true))).toEqual([ALERT, ALERT, ALERT]);
  });

  it('she takes it easy when she is short of breath, until much of it is back', () => {
    expect([0.9, 0.31, 0.29].map((s) => isWinded(s, false))).toEqual([false, false, true]);
    expect([0.3, 0.6, 0.7].map((s) => isWinded(s, true))).toEqual([true, true, false]);
  });

  it('nobody is at once as fast as she wants to be, nor stands at once', () => {
    let now = 0, t = 0;
    for (; now < FASTEST && t < 5; t += 1 / 60) now = eased(now, FASTEST, t === 0, 1 / 60);
    expect(t).toBeGreaterThan(0.6);
    expect(t).toBeLessThan(1.4);
    expect(eased(5, 2, false, 1 / 60)).toBeGreaterThan(4.5);
    // Whoever has stood since begins afresh.
    expect(eased(5, 5, true, 1 / 60)).toBeLessThan(1.2);
  });
});
