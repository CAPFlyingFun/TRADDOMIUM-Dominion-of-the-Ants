/** A saved world knows a moved pebble by its name, so the ground may not quietly be laid out another way. */
import { expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { GroundShape } from '../../src/game/ground/shape';
import { AT_LOOK, BITS, CLASSES, CRUMBS, GRAINS, LAY, STRIDE, ThingMaker } from '../../src/game/ground/things';
import { PLACES, testIsland } from './groundIsland';

it('things lie as they did when LAY was last raised', () => {
  const island = testIsland(), shape = new GroundShape(island.habitatAt);
  const maker = new ThingMaker(shape, (wx, wz) => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz));
  let sum = 0, things = 0;
  for (const at of Object.values(PLACES)) {
    for (const size of [GRAINS, CRUMBS, BITS]) {
      const span = CLASSES[size].pitch * CLASSES[size].places, square = maker.square(size, Math.floor(at.wx / span), Math.floor(at.wz / span));
      things += square.count;
      // Which sort each is and what it looks like, in order: that is what a name stands on.
      for (let i = 0; i < square.count; i += 1) sum = (Math.imul(sum, 31) + square.form[i] * 64 + square.data[i * STRIDE + AT_LOOK]) >>> 0;
    }
  }
  expect(things).toBeGreaterThan(200);
  // If this fails, the ground is laid out anew: raise LAY by one in `ground/things.ts`, and then put the new number here.
  expect([LAY, sum]).toEqual([1, 3_138_600_024]);
}, 60_000);
