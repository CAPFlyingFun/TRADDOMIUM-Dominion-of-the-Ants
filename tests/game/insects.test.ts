import { afterEach, describe, expect, it } from 'vitest';
import { speciesProblems, type WildCreatureId } from '../../src/engine/creatures/species';
import type { CreatureState } from '../../src/engine/creatures/state';
import { distance, world, type WorldPoint } from '../../src/engine/world/coords';
import type { Habitat } from '../../src/engine/world/habitat';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin } from '../../src/engine/world/origin';
import { SolidIndex } from '../../src/game/ground/SolidIndex';
import { CombinedSurface, newHit, type Solid } from '../../src/game/ground/surface';
import { SolidList } from '../../src/game/ground/solidBox';
import type { ThingStore } from '../../src/game/ground/thingStore';
import { Insects, type InsectsOptions } from '../../src/game/insects/Insects';
import { Seats } from '../../src/game/insects/seats';
import { awayFromNest, disturbanceOf, onNest, WILD, WILD_IDS } from '../../src/game/insects/wild';
import { v3 } from '../../src/game/vec';

const NEST = { at: world(120_000, -80_000), radius: 30 };
const BESIDE = world(NEST.at.wx + 60, NEST.at.wz);
const GROUND = 500;
const meadow = { kind: 'shrubland', lake: 0, channel: false, slopeDegrees: 4 } as unknown as Habitat;
const NOTHING: Solid[] = [];

const made: Insects[] = [];
afterEach(() => made.splice(0).forEach((i) => i.dispose()));

const live = async (more: Partial<InsectsOptions> = {}): Promise<{ insects: Insects; bumped: (SolidList | null)[] }> => {
  setOrigin(BESIDE);
  const bumped: (SolidList | null)[] = [];
  const insects = new Insects({
    seed: WORLD_SEED, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }),
    groundAt: () => GROUND, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, plantsOf: () => [], weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }),
    still: new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => NOTHING }), lying: new CombinedSurface({ heightAt: () => -1e9 }, { solidsNear: () => NOTHING }), nest: () => NEST, dotsAt: () => 100, bump: (solids) => bumped.push(solids), ...more,
  });
  await insects.ready();
  made.push(insects);
  return { insects, bumped };
};
const her = (at: WorldPoint, speed = 0) => ({ at, height: GROUND, length: 0.25, speed });
const pass = (insects: Insects, seconds: number, at = BESIDE, speed = 0): void => {
  for (let i = 0; i < seconds * 30; i += 1) insects.update({ passers: [her(at, speed)], eye: at, eyeHeight: GROUND + 2, dt: 1 / 30 });
};
const of = (insects: Insects, species: WildCreatureId): CreatureState[] => insects.about.filter((c) => c.species === species);

/** A fly that has just sat down, and for a while. */
const sitting = (insects: Insects): CreatureState => {
  for (let i = 0; i < 4000; i += 1) {
    pass(insects, 0.1);
    const fly = of(insects, 'housefly').find((c) => c.behaviour === 'idle' && c.behaviourUntilS > 5 && c.behaviourS < 2 && distance(c.at, BESIDE) < 390);
    if (fly !== undefined) return fly;
  }
  throw new Error('no fly sat down');
};

describe('the wild ones as they are set', () => {
  it('are whole and sound', () => {
    for (const id of WILD_IDS) expect(speciesProblems(WILD[id])).toEqual([]);
  });

  it('keep their real sizes and paces', () => {
    expect(WILD.housefly.lengthMm).toBe(6.5);
    expect(WILD.aphid.lengthMm).toBeLessThan(2);
    expect(WILD.earthworm.pace.wanderMmS).toBe(15);
  });

  it('see an ant that comes on fast from farther off', () => {
    const slow = disturbanceOf(her(BESIDE)), fast = disturbanceOf(her(BESIDE, 15));
    expect(fast.radius).toBeCloseTo(slow.radius * 2, 9);
    expect(slow.radius).toBeCloseTo(0.125, 9);
  });

  it('are turned back from the nest', () => {
    const near = world(NEST.at.wx + 20, NEST.at.wz + 5);
    expect(onNest(NEST, near)).toBe(true);
    expect(onNest(NEST, awayFromNest(NEST, near))).toBe(false);
    expect(onNest(NEST, awayFromNest(NEST, NEST.at))).toBe(false);
  });
});

describe('the wild ones round her', () => {
  it('are a few of each, within reach, and the same on every phone', async () => {
    const [a, b] = [await live(), await live()];
    pass(a.insects, 0.1);
    pass(b.insects, 0.1);
    const flies = of(a.insects, 'housefly'), worms = of(a.insects, 'earthworm');
    expect(flies).toHaveLength(5);
    expect(worms).toHaveLength(3);
    expect(Math.min(...worms.map((c) => distance(c.at, BESIDE)))).toBeLessThan(200);
    expect(a.insects.about.map((c) => c.id)).toEqual(b.insects.about.map((c) => c.id));
  });

  it('never live or go on the mound, and time stands still for them while nobody sees them', async () => {
    const { insects } = await live();
    for (let i = 0; i < 60; i += 1) {
      pass(insects, 1);
      for (const c of insects.about) if (c.behaviour !== 'fly' && c.behaviour !== 'land' && c.behaviour !== 'hover') expect(onNest({ ...NEST, radius: NEST.radius - 3 }, c.at)).toBe(false);
    }
    insects.rest();
    expect(insects.group.visible).toBe(false);
    pass(insects, 0.1);
    expect(insects.group.visible).toBe(true);
  }, 60_000);

  it('crawl about once they are up, at the pace of a worm', async () => {
    const { insects } = await live({ weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: true }) });
    pass(insects, 5);
    const worm = of(insects, 'earthworm')[0], from = worm.at;
    let way = 0, was = worm.at;
    for (let i = 0; i < 60; i += 1) {
      pass(insects, 1);
      way += distance(was, worm.at);
      was = worm.at;
    }
    expect(worm.behaviour).toBe('surface');
    // 1.5 cm a second for one of 15 cm, less its rests, and quicker for a while should it meet her.
    expect(way).toBeGreaterThan(25);
    expect(way).toBeLessThan(60 * 1.5 * (worm.lengthMm / 150) * 1.3);
    expect(distance(from, worm.at)).toBeGreaterThan(5);
  }, 60_000);

  it('go round what is too high to crawl over, and come up under nothing', async () => {
    // A stone of a centimetre and a half every six centimetres, all over.
    const stone = (i: number, k: number): Solid => ({ shape: 'ellipsoid', kind: 'rock', x: i * 6, y: GROUND, z: k * 6, rx: 0.8, ry: 1.5, rz: 0.8, up: v3(0, 1, 0), side: v3(1, 0, 0) });
    const lying = new CombinedSurface({ heightAt: () => -1e9 }, { solidsNear: (at) => {
      const i = Math.floor(at.wx / 6), k = Math.floor(at.wz / 6);
      return [stone(i, k), stone(i + 1, k), stone(i, k + 1), stone(i + 1, k + 1)];
    } });
    const { insects } = await live({ lying, weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: true }) }), hit = newHit();
    let up = 0, near = 0;
    const was = new Map<string, WorldPoint>();
    let way = 0;
    for (let i = 0; i < 900; i += 1) {
      pass(insects, 0.2);
      for (const c of of(insects, 'earthworm')) {
        if (c.behaviour !== 'surface' || c.height < GROUND - 0.05) continue;
        up += 1;
        way += distance(was.get(c.id) ?? c.at, c.at);
        was.set(c.id, c.at);
        if (lying.nearest(c.at, GROUND + 0.8, hit).distance < 0.3 * (c.lengthMm / 150) * 0.9) near += 1;
      }
    }
    expect(up).toBeGreaterThan(600);
    expect(way).toBeGreaterThan(200);
    expect(near / up).toBeLessThan(0.02);
  }, 60_000);

  it('come up now and then by day, and a fly lets her come close but not fast', async () => {
    const { insects } = await live();
    let up = false;
    for (let i = 0; i < 180 && !up; i += 1) {
      pass(insects, 1);
      up = of(insects, 'earthworm').some((c) => c.height > GROUND - 0.1);
    }
    expect(up).toBe(true);
    const calm = sitting(insects);
    pass(insects, 1, world(calm.at.wx + 1.1, calm.at.wz));
    expect(calm.alarm).toBe(0);
    pass(insects, 0.5, world(calm.at.wx + 1.1, calm.at.wz), 40);
    expect(calm.alarm).toBeGreaterThan(0);
  }, 60_000);
});

describe('a fly', () => {
  it('sits down on top of what lies there', async () => {
    const stone: Solid[] = [{ shape: 'ellipsoid', kind: 'rock', x: 0, y: GROUND, z: 0, rx: 4000, ry: 1.5, rz: 4000, up: v3(0, 1, 0), side: v3(1, 0, 0) }].map((s) => ({ ...s, x: BESIDE.wx, z: BESIDE.wz }) as Solid);
    const { insects } = await live({ still: new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => stone }) });
    expect(sitting(insects).height).toBeCloseTo(GROUND + 1.5, 1);
  }, 60_000);
});

describe('an aphid', () => {
  it('sits on the stem or leaf as it is drawn, and not beside it', () => {
    // A stem with three flat sides, where the engine goes by a round one (Joshua, 2026-12-27: they floated).
    const stem: Solid[] = [{ shape: 'slab', kind: 'plant', x: 0, y: 10, z: 0, hx: 0.5, hy: 10, hz: 0.3, up: v3(0, 1, 0), side: v3(1, 0, 0), round: 0 }], surface = new CombinedSurface({ heightAt: () => 0 }, { solidsNear: () => stem });
    const seats = new Seats(() => 0, (at, height, out) => {
      surface.nearest(at, height, out);
      return true;
    });
    const one = { id: 'a', species: 'aphid', hostId: 'flower:0,0:1', tier: 'full', behaviour: 'feed', at: world(0.1, 0.52), height: 8, up: { x: 0, y: 0, z: 1 }, heading: 0, lengthMm: 1.4 } as unknown as CreatureState, sits = seats.sit(one, 0.1);
    expect(sits.at.wz).toBeCloseTo(0.3, 2);
    expect([sits.at.wx, sits.height, sits.up.z]).toEqual([expect.closeTo(0.1, 5), expect.closeTo(8, 5), expect.closeTo(1, 5)]);
    // It is asked for once and not every frame, and again when it has moved.
    expect(seats.sit(one, 0.1).at).toBe(sits.at);
    expect(seats.sit({ ...one, height: 9 }, 0.1).height).toBeCloseTo(9, 5);
    // What is on nothing is left alone.
    expect(seats.sit({ ...one, id: 'b', at: world(5, 5) }, 0.1).at.wx).toBe(5);
  });
});

describe('what she bumps into', () => {
  it('is asked for afresh every time, and nothing for whoever goes by what stands still', () => {
    const index = new SolidIndex({ gather: () => undefined, gatherNatural: () => undefined } as unknown as ThingStore, null), at = world(10, 10), ground = { heightAt: () => 0 };
    const surface = new CombinedSurface(ground, index), still = new CombinedSurface(ground, { solidsNear: (p, h, r) => index.stillNear(p, h, r) });
    const ball = (x: number): SolidList => {
      const list = new SolidList();
      list.add({ shape: 'capsule', kind: 'plant', ax: x, ay: 0, az: 10, bx: x + 0.01, by: 0, bz: 10, ra: 0.5, rb: 0.5 });
      return list;
    };
    index.moving = ball(10);
    expect(surface.nearest(at, 0.6, newHit()).distance).toBeCloseTo(0.1, 6);
    index.moving = ball(10.3);
    expect(surface.nearest(at, 0.6, newHit()).distance).toBeCloseTo(Math.hypot(0.3, 0.6) - 0.5, 2);
    expect(still.nearest(at, 0.6, newHit()).distance).toBeCloseTo(0.6, 6);
    index.moving = null;
    expect(surface.nearest(at, 0.6, newHit()).distance).toBeCloseTo(0.6, 6);
  });

  it('is a fly that sits, near her only, and nothing once nobody sees them', async () => {
    const { insects, bumped } = await live(), fly = sitting(insects), { wx, wz } = fly.at;
    const there = (): boolean => bumped.at(-1)?.solids.some((s) => s.shape === 'ellipsoid' && Math.abs(s.x - wx) < 0.1 && Math.abs(s.z - wz) < 0.1) ?? false;
    pass(insects, 0.1, world(wx + 2, wz));
    expect(there()).toBe(true);
    pass(insects, 0.1, world(wx + 2, wz + 100));
    expect(there()).toBe(false);
    pass(insects, 0.1, world(wx + 2, wz));
    insects.rest();
    expect(bumped.at(-1)).toBeNull();
  }, 60_000);
});
