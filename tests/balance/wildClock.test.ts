/** Where nobody is: that nobody gets rare and hardly anybody starves, and that what was measured is what the game goes by. */
import { describe, expect, it } from 'vitest';
import study from '../../balance/results/wild-clock.json';
import { CREATURES } from '../../src/game/wild/species';
import { CLOCK } from '../../src/game/wildlife/clock';
import { habitsFor } from '../../src/game/wildlife/habits';
import { LIVE } from '../../src/game/wildlife/kinds';

const { eaten, supply, hunger } = study.tables;

/** Those who hunt with a web, by the names the study knows them by. */
const WEBS = new Set(LIVE.filter(({ game }) => habitsFor(game!)?.hunts === 'web').map(({ game }) => CREATURES[game!].name));

describe('where nobody is', () => {
  it('goes by the numbers the study was made with', () => {
    // Fails when `data/clock.json` or what somebody eats in `data/habits.json` was changed: run `balance/studies/wild-clock.ts` again and look at what it says.
    expect(study.clock).toEqual(CLOCK);
    for (const { game } of LIVE) expect(study.habits[game as keyof typeof study.habits], `${game}`).toEqual({ ...habitsFor(game!)?.hunger, ...habitsFor(game!)?.eats });
  });

  it('nobody gets rare: of every kind more than nine of ten are there at any time, in any land and region', () => {
    expect(eaten.length).toBeGreaterThan(20);
    for (const { land, region, kind, missingAtATimePercent } of eaten) expect(missingAtATimePercent, `${kind}, ${region} ${land}`).toBeLessThan(10);
  });

  it('whoever hunts finds enough while it is about, wherever there is grass, shrubs or forest', () => {
    const there = supply.filter(({ land }) => ['grassland', 'shrubland', 'forest'].includes(land)), hunters = LIVE.filter(({ game }) => habitsFor(game!)?.hunts != null);
    expect(hunters.length).toBeGreaterThan(4);
    expect(there).toHaveLength(9 * hunters.length);
    for (const { land, region, hunter, findsNothingWhileAboutPercent, eatsWhileAboutPercent, starvingPercent } of there) {
      // Whoever has a web sits in it and waits until somebody comes into it. That takes long, and she needs little.
      expect(findsNothingWhileAboutPercent, `${hunter}, ${region} ${land}`).toBeLessThan(WEBS.has(hunter) ? 50 : 35);
      expect(eatsWhileAboutPercent, `${hunter}, ${region} ${land}`).toBeGreaterThan(10);
      expect(starvingPercent, `${hunter}, ${region} ${land}`).toBeLessThan(5);
    }
  });

  it('whoever is about by night eats by night, and the other way round', () => {
    const at = (hunter: string, hour: number): number => hunger.find((r) => r.hunter === hunter && Math.abs(r.hour - hour) < 0.7)!.eatingPercent;
    for (const byDay of ['Jumping spider', 'Ant mimic']) for (const byNight of ['Stag beetle', 'Wolf spider', 'Cane spider']) {
      for (const hour of [21, 1, 5]) expect([at(byDay, hour), at(byNight, hour) > 5], `${byDay}, ${byNight}, ${hour}`).toEqual([0, true]);
      for (const hour of [9, 13, 17]) expect([at(byDay, hour) > 0, at(byNight, hour)], `${byDay}, ${byNight}, ${hour}`).toEqual([true, 0]);
    }
  });
});
