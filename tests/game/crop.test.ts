/** What she carries inside her for later: one capacity, filled after her own bars, and nothing out of nowhere. */
import { describe, expect, it } from 'vitest';
import { cropRoom, cropSpace, give, inCrop, putIn, readCrop, takeOut, wants } from '../../src/game/life/crop';
import { grownLife, newLife, readLife, type Life } from '../../src/game/life/life';
import { die, fromCrop, takeIn, wake } from '../../src/game/life/needs';

const grown = (more: Partial<Life> = {}): Life => Object.assign(grownLife('a1', 'flyer'), more);

describe('her second stomach', () => {
  it('holds one full bar in all for a grown ant, and less for a young one', () => {
    expect(cropSpace(grown())).toBe(1);
    expect(cropSpace(newLife('a1', 'worker'))).toBeCloseTo(0.3);
    let was = 0;
    for (let growth = 0; growth <= 1; growth += 0.01) {
      expect(cropSpace({ growth })).toBeGreaterThan(was);
      was = cropSpace({ growth });
    }
  });

  it('is filled only when her own bar is full, and then by what is over', () => {
    const her = grown({ food: 0.9, water: 0.2 });
    expect(takeIn(her, 'food', 0.2, 'honeydew')).toBeCloseTo(0.2);
    expect(her.food).toBeCloseTo(1);
    expect(inCrop(her, 'honeydew')).toBeCloseTo(0.1);
    // Water still goes to her thirst, not past it.
    expect(takeIn(her, 'water', 0.2, 'water')).toBeCloseTo(0.2);
    expect([her.water, inCrop(her, 'water')]).toEqual([expect.closeTo(0.4), 0]);
    // What doesn't keep in there goes no farther than her own bar.
    const other = grown({ food: 0.95 });
    expect(takeIn(other, 'food', 0.2, null)).toBeCloseTo(0.05);
    expect(other.crop).toEqual([]);
  });

  it('shares its one capacity between all kinds, and never takes more than there is room for', () => {
    const her = grown();
    expect(putIn(her, 'honeydew', 0.7)).toBeCloseTo(0.7);
    expect(putIn(her, 'water', 0.7)).toBeCloseTo(0.3);
    expect(cropRoom(her)).toBeCloseTo(0);
    expect(takeIn(her, 'water', 0.2, 'water')).toBeCloseTo(0);
    expect(putIn(her, 'water', -5)).toBe(0);
    expect(putIn(her, 'water', NaN)).toBe(0);
    expect(inCrop(her)).toBeCloseTo(1);
  });

  it('gives her what she is shorter of and has, and only as much as she can use', () => {
    const her = grown({ food: 0.5, water: 0.3 });
    expect(wants(her)).toBeNull();
    putIn(her, 'honeydew', 0.4);
    expect(wants(her)).toBe('honeydew');
    putIn(her, 'water', 0.1);
    expect(wants(her)).toBe('water');
    expect(fromCrop(her, 'water', 0.2)).toBeCloseTo(0.1);
    expect([her.water, wants(her), her.crop.length]).toEqual([expect.closeTo(0.4), 'honeydew', 1]);
    her.food = 0.95;
    expect(fromCrop(her, 'honeydew', 0.2)).toBeCloseTo(0.05);
    expect(her.food).toBe(1);
    expect(inCrop(her)).toBeCloseTo(0.35);
    expect(wants(her)).toBeNull();
    expect(fromCrop(her, 'water', 1)).toBe(0);
  });

  it('can be given on: what one has and the other has room for, and not a drop more in all', () => {
    const a = grown(), b = newLife('a2', 'worker');
    putIn(a, 'honeydew', 0.8);
    putIn(b, 'water', 0.1);
    expect(give(a, b, 'honeydew', 0.5)).toBeCloseTo(0.2);
    expect([inCrop(a), inCrop(b, 'honeydew'), cropRoom(b)]).toEqual([expect.closeTo(0.6), expect.closeTo(0.2), expect.closeTo(0)]);
    expect(give(b, a, 'water', 9)).toBeCloseTo(0.1);
    expect(give(b, a, 'water', 1)).toBe(0);
    expect(give(a, b, 'honeydew', -1)).toBe(0);
    expect(inCrop(a) + inCrop(b)).toBeCloseTo(0.9);
  });

  it('is empty once she has died', () => {
    const her = grown({ xp: 50 });
    putIn(her, 'honeydew', 0.5);
    die(her);
    wake(her);
    expect([her.crop, her.food, her.water, her.health]).toEqual([[], 0.5, 0.5, 1]);
  });

  it('comes out of a save as it was, empty from before there was one, and never more than she can hold', () => {
    const her = grown();
    putIn(her, 'water', 0.25);
    putIn(her, 'honeydew', 0.5);
    expect(readLife(JSON.parse(JSON.stringify(her)))).toEqual(her);
    const { crop: _, ...old } = her;
    expect(readLife(old)?.crop).toEqual([]);
    expect(readCrop([{ kind: 'water', amount: 5 }, { kind: 'honeydew', amount: 1 }], 1)).toEqual([{ kind: 'water', amount: 1 }]);
    expect(readCrop([{ kind: 'gold', amount: 0.1 }, { kind: 'water', amount: -1 }, { kind: 'water', amount: 'x' }, null, 7], 1)).toEqual([]);
    expect(readCrop([{ kind: 'water', amount: 0.1 }, { kind: 'water', amount: 0.1 }], 0)).toEqual([{ kind: 'water', amount: expect.closeTo(0.2) }]);
    for (const no of [null, 'x', 3, {}]) expect(readCrop(no, 1)).toEqual([]);
    expect(takeOut({ crop: [] }, 'water', 1)).toBe(0);
  });
});
