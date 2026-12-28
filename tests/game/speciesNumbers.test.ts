/** What a species' modifiers do, with some that are far from 1, so that none can be missed: the real ones are small (`species.test.ts`). */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/game/data/species.json', async (original) => {
  const { default: data } = structuredClone(await original<{ default: typeof import('../../src/game/data/species.json') }>());
  for (const species of Object.values(data.species)) for (const what of Object.keys(species.modifiers)) Object.assign(species.modifiers, { [what]: 1 });
  Object.assign(data.species['solenopsis-geminata'].modifiers, { health: 2, bite: 1.5, speed: 1.25, stamina: 2, carry: 3, foodUse: 0.5, waterUse: 2 });
  Object.assign(data.species['solenopsis-richteri'].abilities.natural, { lacks: ['call'] });
  return { default: data };
});

const { isHers } = await import('../../src/game/abilities/table');
const { newBody } = await import('../../src/game/ants/body');
const { flightSpeedOf, sprintSpeedOf, topSpeedOf } = await import('../../src/game/ants/kinds');
const { rateOf, spend } = await import('../../src/game/ants/stamina');
const { mostFor } = await import('../../src/game/carry/weight');
const { biteOf } = await import('../../src/game/fight/prey');
const { grownLife } = await import('../../src/game/life/life');
const { live } = await import('../../src/game/life/needs');
const { mostOf, statsOf } = await import('../../src/game/life/stats');
const { DEFAULT_SETTINGS } = await import('../../src/game/settings');
const { world } = await import('../../src/engine/world/coords');

const PLAIN = 'solenopsis-invicta', STRONG = 'solenopsis-geminata';

describe('a species’ modifiers', () => {
  it('go on top of what her caste has at her stage, and her level points on top of both', () => {
    for (const kind of ['worker', 'soldier', 'flyer'] as const) {
      for (const growth of [0, 0.3, 0.8, 1]) {
        for (const points of [{}, { health: 6, bite: 4, carry: 3, stamina: 5 }]) {
          const of = (speciesId: typeof PLAIN | typeof STRONG) => statsOf({ ...grownLife('a1', kind, null, null, speciesId), growth, points }), plain = of(PLAIN), strong = of(STRONG);
          expect([strong.health / plain.health, strong.bite / plain.bite, strong.carry / plain.carry, strong.stamina / plain.stamina, strong.food / plain.food].map((v) => Number(v.toFixed(6))), `${kind} ${growth}`).toEqual([2, 1.5, 3, 2, 1]);
        }
      }
    }
  });

  it('reach the game itself: how fast she is, how hard she bites, what she lifts', () => {
    const plain = { kind: 'flyer', growth: 1, speciesId: PLAIN } as const, strong = { ...plain, speciesId: STRONG } as const;
    for (const speed of [sprintSpeedOf, flightSpeedOf, topSpeedOf]) expect(speed(strong, DEFAULT_SETTINGS) / speed(plain, DEFAULT_SETTINGS)).toBeCloseTo(1.25, 6);
    expect(biteOf(strong) / biteOf(plain)).toBeCloseTo(1.5, 6);
    expect(mostFor(strong, DEFAULT_SETTINGS) / mostFor(plain, DEFAULT_SETTINGS)).toBeCloseTo(3, 6);
    // Whoever nobody has said it of is as she always was.
    expect(sprintSpeedOf('worker', DEFAULT_SETTINGS)).toBe(sprintSpeedOf({ kind: 'worker', growth: 1, speciesId: PLAIN }, DEFAULT_SETTINGS));
  });

  it('with twice the stamina let everything take half as much of the bar', () => {
    const ant = (speciesId: typeof PLAIN | typeof STRONG) => Object.assign(newBody('flyer', world(0, 0), 0), { speciesId });
    for (const effort of [0, 1, 'fly', 'climb'] as const) expect(rateOf(ant(STRONG), effort, DEFAULT_SETTINGS) / rateOf(ant(PLAIN), effort, DEFAULT_SETTINGS), String(effort)).toBeCloseTo(0.5, 6);
    const her = ant(STRONG);
    spend(her, 0.2);
    expect(her.stamina).toBeCloseTo(0.9, 6);
  });

  it('say how fast she uses up food, and water by itself', () => {
    const used = (speciesId: typeof PLAIN | typeof STRONG): { food: number; water: number } => {
      const life = grownLife('a1', 'worker', null, null, speciesId);
      live(life, 60);
      return { food: 1 - life.food, water: 1 - life.water };
    };
    const plain = used(PLAIN), strong = used(STRONG);
    expect([strong.food / plain.food, strong.water / plain.water]).toEqual([expect.closeTo(0.5, 6), expect.closeTo(2, 6)]);
    expect(mostOf(grownLife('a1', 'worker', null, null, STRONG), 'food')).toBe(mostOf(grownLife('a1', 'worker'), 'food'));
  });

  it('can take away what her caste can do', () => {
    const her = { kind: 'worker', growth: 1 } as const;
    expect([isHers({ ...her, speciesId: PLAIN }, 'call'), isHers({ ...her, speciesId: 'solenopsis-richteri' }, 'call'), isHers({ ...her, speciesId: 'solenopsis-richteri' }, 'bite')]).toEqual([true, false, true]);
  });
});
