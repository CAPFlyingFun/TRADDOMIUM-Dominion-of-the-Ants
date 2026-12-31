/** What a load costs, played out (`balance/studies/load-kit.ts`): that what the animals lift is the workbook's, and what that comes to. */
import { describe, expect, it } from 'vitest';
import { antHauls, beastHauls } from '../../balance/studies/load-kit';
import { WORKBOOK } from '../../balance/sim/master';
import { BAG } from '../../src/game/bag/bag';
import { CARRY } from '../../src/game/settings';
import type { CreatureKey } from '../../src/game/wild/species';

const ALL = Object.keys(BAG.creatures) as CreatureKey[], FAR = 1000;

describe('hauling', () => {
  it('goes by the workbook’s Carry, in mg by the Worker', () => {
    const { groups, castes, species } = WORKBOOK, mg = CARRY.most / (groups.ant.stats.carry * castes.worker.times.carry);
    const theirs = { 'wolf-spider': groups.spider.stats.carry, 'jumping-spider': groups.spider.stats.carry, 'orb-weaver': groups.spider.stats.carry, 'stag-beetle': groups.beetle.stats.carry * species['beetle.stag'].times.carry, housefly: groups.fly.stats.carry };
    for (const [key, carry] of Object.entries(theirs)) expect((BAG.creatures[key] as number) / (carry * mg), key).toBeCloseTo(1, 1);
  });

  it('a full load costs everybody something and cripples nobody', () => {
    for (const key of ALL) {
      const none = beastHauls(key, 0, FAR), half = beastHauls(key, 0.5, FAR), full = beastHauls(key, 1, FAR);
      expect(none.breath, key).toBe(0);
      // A worm has no stamina. It pays with its pace: as fast as it can it gets on more slowly.
      if (key === 'earthworm') expect(beastHauls(key, 1, FAR, { wants: Infinity }).pace).toBeLessThan(0.8 * beastHauls(key, 0, FAR, { wants: Infinity }).pace);
      else {
        expect(full.breath, key).toBeGreaterThan(half.breath);
        expect(half.breath, key).toBeGreaterThan(0);
      }
      expect(full.pace / none.pace, key).toBeGreaterThan(0.5);
      expect(full.aMinute, key).toBeGreaterThan(half.aMinute);
    }
  });

  it('no animal of the mean size brings home a quarter more than a Worker, and with nine of the ten beside her a Worker is still the best to haul with', () => {
    const [worker, soldier, flyer] = (['worker', 'soldier', 'flyer'] as const).map((kind) => antHauls(kind, 1, FAR));
    for (const key of ALL) {
      const its = beastHauls(key, 1, FAR), pair = (her: typeof worker): number => (her.mg + its.mg) * Math.min(her.aMinute / her.mg, its.aMinute / its.mg);
      expect(its.aMinute, key).toBeLessThan(1.25 * worker.aMinute);
      // For the slowest of them everybody has to wait, and then whoever has more on her is ahead.
      if (key !== 'cellar-spider') expect(pair(worker), key).toBeGreaterThan(Math.max(pair(soldier), pair(flyer)));
    }
  });

  it('points in carrying save breath, points in the inventory bring more home, and with both there is more of it for the same breath', () => {
    for (const key of ['wolf-spider', 'stag-beetle', 'housefly'] as const) {
      const [none, carry, pack, both] = [{}, { carry: 30 }, { pack: 30 }, { carry: 15, pack: 15 }].map((points) => beastHauls(key, 1, FAR, { points }));
      expect(carry.breath, key).toBeLessThan(none.breath * 0.9);
      expect(pack.aMinute, key).toBeGreaterThan(none.aMinute * 1.2);
      expect(both.aMinute, key).toBeGreaterThan(none.aMinute * 1.2);
      expect(both.breath / both.mg, key).toBeLessThan(pack.breath / pack.mg);
    }
  });
});
