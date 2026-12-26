/** The nest stands on the ground there is, however late the finer survey of it came. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin } from '../../src/engine/world/origin';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { Nest } from '../../src/game/nest/Nest';
import { HOME, HOME_FACES, HOME_SEED } from '../../src/game/nest/site';
import { testIsland, type TestIsland } from './groundIsland';

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

describe('the ground of the nest', () => {
  it('is looked at again when she comes home, for the finer piece came while she was far off', () => {
    let fine = false;
    // The finer survey of the nest's own square lies a bit lower, and where she was nothing changes.
    const baseHeight = (at: WorldPoint): number => island.baseHeight(at) + (!fine && Math.hypot(at.wx - HOME.wx, at.wz - HOME.wz) < 80_000 ? 1.7 : 0);
    const detail = new GroundDetail({ baseHeight, habitatAt: island.habitatAt, look: new GroundLook() }), nest = new Nest(HOME, 1, HOME_SEED, HOME_FACES);
    const go = (at: WorldPoint): void => {
      setOrigin(at);
      for (let i = 0; i < 6; i += 1) detail.update(at, detail.heightAt(at), 1 / 60, 0.8);
    };
    detail.setNest(nest);
    const coarse = nest.base;
    go(world(HOME.wx + 300_000, HOME.wz));
    fine = true;
    go(world(HOME.wx + 300_000, HOME.wz));
    // Far from it nothing is dug anew for that.
    expect(nest.base).toBe(coarse);
    go(world(HOME.wx + 24, HOME.wz + 30));
    expect(nest.base).toBeCloseTo(baseHeight(nest.at), 6);
    expect(coarse - nest.base).toBeCloseTo(1.7, 6);
    detail.dispose();
  }, 60_000);
});
