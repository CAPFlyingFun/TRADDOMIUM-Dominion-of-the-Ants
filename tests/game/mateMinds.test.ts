/** What her own ant takes on by herself while the player goes about as an animal (`control/threat.ts`), and what the player is told of her (`control/help.ts`). */
import { describe, expect, it } from 'vitest';
import { farWords, helpOf } from '../../src/game/control/help';
import { RIDE } from '../../src/game/control/ride';
import { costs, dares, type Odds } from '../../src/game/control/threat';

const odds = (more: Partial<Odds> = {}): Odds => ({ points: 100, isHurt: false, worst: 40, left: 1, onHer: true, helpers: 0, far: 20, isFaster: false, ...more });

describe('is the fight worth it?', () => {
  it('two of its worst blows she has to be able to take, as before', () => {
    expect([dares(odds({ worst: 49 })), dares(odds({ worst: 50 })), dares(odds({ worst: 200 }))]).toEqual(['goes', 'strong', 'strong']);
  });
  it('she dares more for the animal, with others beside her, and against one that is nearly done for', () => {
    expect(dares(odds({ worst: 60 }))).toBe('strong');
    expect(dares(odds({ worst: 60, onHer: false }))).toBe('goes');
    expect(dares(odds({ worst: 60, helpers: 1 }))).toBe('goes');
    expect(dares(odds({ worst: 60, left: 0.3 }))).toBe('goes');
    // But nobody throws her life away: one blow that kills her is too much, whoever helps.
    for (const helpers of [0, 1, 2]) for (const onHer of [true, false]) for (const left of [1, 0.6]) expect(dares(odds({ worst: 220, helpers, onHer, left }))).toBe('strong');
  });
  it('badly hurt she begins with nobody, and would again once she has mended', () => {
    expect(dares(odds({ worst: 5, isHurt: true, points: 29 }))).toBe('hurt');
    expect(RIDE.guards.hurt).toEqual([0.3, 0.5]);
  });
  it('with somebody faster right upon her she bites, for there is no getting away', () => {
    const upon = { worst: 200, far: 2, isFaster: true };
    expect([dares(odds(upon)), dares(odds({ ...upon, isFaster: false })), dares(odds({ ...upon, far: 10 })), dares(odds({ ...upon, onHer: false }))]).toEqual(['goes', 'strong', 'strong', 'strong']);
  });
  it('what a fight costs her goes up with the blow, and never below nothing', () => {
    expect(costs(odds({ worst: 0 }))).toBe(0);
    expect(costs(odds({ worst: 20 }))).toBeLessThan(costs(odds({ worst: 21 })));
  });
});

describe('what the player is told', () => {
  const of = (health: number, isStuck = false, far = 240, was: ReturnType<typeof helpOf> = null): ReturnType<typeof helpOf> => helpOf({ health, isStuck, far }, was);
  it('that she is stuck, in Joshua’s words, and how far off', () => {
    expect(of(1, true)).toEqual({ need: 'stuck', title: 'Your ant needs assistance!', words: 'Your ant is 2.4 m away and struggling to follow.' });
    expect([farWords(88), farWords(1_540), farWords(12_300), farWords(123_000)]).toEqual(['88 cm', '15.4 m', '123 m', '1.2 km']);
  });
  it('below 15 % that she is in danger, and that comes first. It is over when she has mended a little more than that', () => {
    expect([of(0.16), of(0.14)?.need, of(0.14, true)?.need]).toEqual([null, 'danger', 'danger']);
    const was = of(0.14);
    expect([of(0.18, false, 240, was)?.need, of(0.21, false, 240, was)]).toEqual(['danger', null]);
    expect(was?.words).toBe('14% health left, 2.4 m away');
  });
  it('the same one as long as nothing in it is different', () => {
    const was = of(1, true);
    expect(of(1, true, 241, was)).toBe(was);
    expect(of(1, true, 260, was)).not.toBe(was);
  });
});
