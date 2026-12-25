/** What she carries inside her for later: one capacity, filled after her own bars, and nothing out of nowhere. */
import { describe, expect, it } from 'vitest';
import { cropRoom, cropSpace, give, inCrop, putIn, readCrop, takeOut, wants } from '../../src/game/life/crop';
import { grownLife, newLife, readLife, type Life } from '../../src/game/life/life';
import { die, fromCrop, takeIn, wake } from '../../src/game/life/needs';

const grown = (more: Partial<Life> = {}): Life => Object.assign(grownLife('a1', 'flyer'), more);

describe('her second stomach', () => {
  it('holds as much again as her own stomach, so less for a young one', () => {
    expect(cropSpace(grown())).toBe(250);
    expect(cropSpace(newLife('a1', 'worker'))).toBe(50);
    let was = 0;
    for (let growth = 0; growth <= 1; growth += 0.01) {
      const now = cropSpace({ ...newLife('a1', 'worker'), growth });
      expect(now).toBeGreaterThan(was);
      was = now;
    }
  });

  it('is filled only when her own bar is full, and then by what is over', () => {
    const her = grown({ food: 0.9, water: 0.2 });
    expect(takeIn(her, 'food', 50, 'honeydew')).toBeCloseTo(50);
    expect(her.food).toBeCloseTo(1);
    expect(inCrop(her, 'honeydew')).toBeCloseTo(25);
    // Water still goes to her thirst, not past it.
    expect(takeIn(her, 'water', 50, 'water')).toBeCloseTo(50);
    expect([her.water, inCrop(her, 'water')]).toEqual([expect.closeTo(0.4), 0]);
    // What doesn't keep in there goes no farther than her own bar.
    const other = grown({ food: 0.95 });
    expect(takeIn(other, 'food', 50, null)).toBeCloseTo(12.5);
    expect(other.crop).toEqual([]);
  });

  it('shares its one capacity between all kinds, and never takes more than there is room for', () => {
    const her = grown();
    expect(putIn(her, 'honeydew', 175)).toBeCloseTo(175);
    expect(putIn(her, 'water', 175)).toBeCloseTo(75);
    expect(cropRoom(her)).toBeCloseTo(0);
    expect(takeIn(her, 'water', 50, 'water')).toBeCloseTo(0);
    expect(putIn(her, 'water', -5)).toBe(0);
    expect(putIn(her, 'water', NaN)).toBe(0);
    expect(inCrop(her)).toBeCloseTo(250);
  });

  it('gives her what she is shorter of and has, and only as much as she can use', () => {
    const her = grown({ food: 0.5, water: 0.3 });
    expect(wants(her)).toBeNull();
    putIn(her, 'honeydew', 100);
    expect(wants(her)).toBe('honeydew');
    putIn(her, 'water', 25);
    expect(wants(her)).toBe('water');
    expect(fromCrop(her, 'water', 50)).toBeCloseTo(25);
    expect([her.water, wants(her), her.crop.length]).toEqual([expect.closeTo(0.4), 'honeydew', 1]);
    her.food = 0.95;
    expect(fromCrop(her, 'honeydew', 50)).toBeCloseTo(12.5);
    expect(her.food).toBe(1);
    expect(inCrop(her)).toBeCloseTo(87.5);
    expect(wants(her)).toBeNull();
    expect(fromCrop(her, 'water', 1)).toBe(0);
  });

  it('can be given on: what one has and the other has room for, and not a drop more in all', () => {
    const a = grown(), b = newLife('a2', 'worker');
    putIn(a, 'honeydew', 200);
    putIn(b, 'water', 15);
    expect(give(a, b, 'honeydew', 125)).toBeCloseTo(35);
    expect([inCrop(a), inCrop(b, 'honeydew'), cropRoom(b)]).toEqual([expect.closeTo(165), expect.closeTo(35), expect.closeTo(0)]);
    expect(give(b, a, 'water', 900)).toBeCloseTo(15);
    expect(give(b, a, 'water', 1)).toBe(0);
    expect(give(a, b, 'honeydew', -1)).toBe(0);
    expect(inCrop(a) + inCrop(b)).toBeCloseTo(215);
  });

  it('is empty once she has died', () => {
    const her = grown({ xp: 50 });
    putIn(her, 'honeydew', 125);
    die(her);
    wake(her);
    expect([her.crop, her.food, her.water, her.health]).toEqual([[], 0.5, 0.5, 1]);
  });

  it('comes out of a save as it was, empty from before there was one, and never more than she can hold', () => {
    const her = grown();
    putIn(her, 'water', 60);
    putIn(her, 'honeydew', 125);
    expect(readLife(JSON.parse(JSON.stringify(her)))).toEqual(her);
    const { crop: _, ...old } = her;
    expect(readLife(old)?.crop).toEqual([]);
    expect(readCrop([{ kind: 'water', amount: 5000 }, { kind: 'honeydew', amount: 1 }], her)).toEqual([{ kind: 'water', amount: 250 }]);
    expect(readCrop([{ kind: 'gold', amount: 0.1 }, { kind: 'water', amount: -1 }, { kind: 'water', amount: 'x' }, null, 7], her)).toEqual([]);
    expect(readCrop([{ kind: 'water', amount: 10 }, { kind: 'water', amount: 10 }], newLife('a1', 'worker'))).toEqual([{ kind: 'water', amount: expect.closeTo(20) }]);
    for (const no of [null, 'x', 3, {}]) expect(readCrop(no, her)).toEqual([]);
    expect(takeOut({ crop: [] }, 'water', 1)).toBe(0);
  });
});
