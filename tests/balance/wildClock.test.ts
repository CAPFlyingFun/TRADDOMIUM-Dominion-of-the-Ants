/** Where nobody is: that nobody gets rare and hardly anybody starves, and that what was measured is what the game goes by. */
import { describe, expect, it } from 'vitest';
import study from '../../balance/results/wild-clock.json';
import { CLOCK } from '../../src/game/wildlife/clock';
import { habitsFor } from '../../src/game/wildlife/habits';
import { LIVE } from '../../src/game/wildlife/kinds';

const { eaten, supply, hunger } = study.tables;

describe('where nobody is', () => {
  it('goes by the numbers the study was made with', () => {
    // Fails when `data/clock.json` or what somebody eats in `data/habits.json` was changed: run `balance/studies/wild-clock.ts` again and look at what it says.
    expect(study.clock).toEqual(CLOCK);
    for (const { game } of LIVE) expect(study.habits[game as keyof typeof study.habits], `${game}`).toEqual({ ...habitsFor(game!)?.hunger, ...habitsFor(game!)?.eats });
  });

  it('nobody gets rare: of every kind next to nobody is missing at a time, in any land and region', () => {
    expect(eaten.length).toBeGreaterThan(20);
    for (const { land, region, kind, missingAtATimePercent } of eaten) expect(missingAtATimePercent, `${kind}, ${region} ${land}`).toBeLessThan(3);
  });

  it('whoever hunts finds enough by day, wherever there is grass, shrubs or forest', () => {
    const there = supply.filter(({ land }) => ['grassland', 'shrubland', 'forest'].includes(land));
    expect(there).toHaveLength(9);
    for (const { land, region, hunter, findsNothingWhileAboutPercent, eatsWhileAboutPercent } of there) {
      expect(findsNothingWhileAboutPercent, `${hunter}, ${region} ${land}`).toBeLessThan(35);
      expect(eatsWhileAboutPercent).toBeGreaterThan(15);
    }
  });

  it('whoever is about by night eats by night, and the other way round', () => {
    const at = (hunter: string, hour: number): number => hunger.find((r) => r.hunter === hunter && Math.abs(r.hour - hour) < 0.7)!.eatingPercent;
    for (const hour of [21, 1, 5]) expect([at('Jumping spider', hour), at('Stag beetle', hour) > 5]).toEqual([0, true]);
    for (const hour of [9, 13, 17]) expect([at('Jumping spider', hour) > 5, at('Stag beetle', hour)]).toEqual([true, 0]);
  });
});
