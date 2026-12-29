/** What the insects near her eat, where they sit for it, and that each of them is as hungry as the clockwork says (`insects/Meals.ts`, `wildlife/larder.ts`). */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { unitsOfMm, type WildCreatureId } from '../../src/engine/creatures/species';
import type { CreatureState } from '../../src/engine/creatures/state';
import { distance, world, type WorldPoint } from '../../src/engine/world/coords';
import type { PlantSource } from '../../src/engine/world/ecology/resources';
import type { Habitat } from '../../src/engine/world/habitat';
import { cellAt } from '../../src/engine/world/objects/cells';
import { PLANT_FAMILIES, plantSourcesOf } from '../../src/engine/world/objects/plants';
import { populateCell } from '../../src/engine/world/objects/populate';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin } from '../../src/engine/world/origin';
import { smallWords } from '../../src/game/dev/doingWords';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { CombinedSurface, newHit, type Solid } from '../../src/game/ground/surface';
import { Insects, type InsectsOptions } from '../../src/game/insects/Insects';
import { FINDS, SITTING, WILD, WILD_IDS } from '../../src/game/insects/wild';
import { v3 } from '../../src/game/vec';
import type { Told } from '../../src/game/wildlife/clock';
import { habitsFor, isFood, type FoodWord } from '../../src/game/wildlife/habits';
import { Larder, pieceAt, placeAt, type Dead, type Place } from '../../src/game/wildlife/larder';
import { PLACES, testIsland, type TestIsland } from './groundIsland';

const NEST = { at: world(120_000, -80_000), radius: 30 }, BESIDE = world(NEST.at.wx + 60, NEST.at.wz), GROUND = 500;
const meadow = { kind: 'shrubland', lake: 0, channel: false, slopeDegrees: 4 } as unknown as Habitat, NOTHING: Solid[] = [];
const FLY = habitsFor('housefly')!, WORM = habitsFor('earthworm')!, NAME = 'i:earthworm:75.-50.3';
const spot = (x: number, z = 0): WorldPoint => world(BESIDE.wx + x, BESIDE.wz + z);

/** One that lies straight along x, so many cm from her, with a place to bite every three quarters of a centimetre. */
const deadWorm = (x = 60, high = 0.55, n = 20): Dead => ({ name: NAME, bites: Array.from({ length: n }, (_, i) => ({ at: v3(BESIDE.wx + x + i * 0.75, GROUND + high, BESIDE.wz), out: v3(0, 1, 0), along: i / 19 })) });

const made: Insects[] = [];
afterEach(() => made.splice(0).forEach((i) => i.dispose()));
const live = async (more: Partial<InsectsOptions> = {}): Promise<Insects> => {
  // Whoever runs the tests wants to hear of them now and then.
  await new Promise((goOn) => { setTimeout(goOn, 0); });
  setOrigin(BESIDE);
  const insects = new Insects({
    seed: WORLD_SEED, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }),
    groundAt: () => GROUND, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, plantsOf: () => [], weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }),
    still: new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => NOTHING }), lying: new CombinedSurface({ heightAt: () => -1e9 }, { solidsNear: () => NOTHING }), nest: () => NEST, dotsAt: () => 100, bump: () => undefined, ...more,
  });
  await insects.ready();
  made.push(insects);
  return insects;
};
const her = (at: WorldPoint, speed = 0) => ({ at, height: GROUND, length: 0.25, speed });
/** So many seconds go by, and something is looked at after each frame. Where a long time goes by there are fewer of those. */
const LONG = 60, frameIn = (seconds: number): number => (seconds > LONG ? 1 / 12 : 1 / 30);
const pass = (insects: Insects, seconds: number, at = BESIDE, each: (dt: number) => void = () => undefined, speed = 0): void => {
  const dt = frameIn(seconds);
  for (let i = 0; i < seconds / dt - 1e-6; i += 1) {
    insects.update({ passers: [her(at, speed)], eye: at, eyeHeight: GROUND + 2, dt });
    each(dt);
  }
};
const of = (insects: Insects, species: WildCreatureId): CreatureState[] => insects.about.filter((c) => c.species === species);
const eatsAt = (insects: Insects, name: string): CreatureState[] => of(insects, 'housefly').filter((c) => c.behaviour === 'feed' && insects.mealOf(c).of === name);
const drawn = (insects: Insects, id: string): CreatureState => (insects as unknown as { shown: CreatureState[] }).shown.find((c) => c.id === id)!;
/** The clockwork says this of all flies, and of worms that they are full. */
const says = (doing: Told['doing'], hunger: number, on: string | null = null): InsectsOptions['who'] => ({
  changes: 0, generationOf: () => 0, isIn: () => true, told: (name) => ({ name, doing: name.includes('housefly') ? doing : 'about', on, at: BESIDE, hunger: name.includes('housefly') ? hunger : 0 }),
});

describe('what each of them eats', () => {
  it('is what its habits say, and it finds all of it from some way off. An aphid sits on it', () => {
    for (const id of WILD_IDS) if (id !== 'aphid') expect(Object.keys(FINDS[id]).sort()).toEqual(Object.keys(habitsFor(id)!.eats).filter(isFood).sort());
    expect(FINDS.aphid).toEqual({});
    // And the engine is told the same.
    expect([...WILD.housefly.needs.eats].sort()).toEqual(['carrion', 'litter', 'nectar', 'sap']);
    expect(WILD.housefly.flight?.drawnTo).toEqual(WILD.housefly.needs.eats);
    expect(unitsOfMm(WILD.housefly.senses.sightMm)).toBe(Math.max(...Object.values(FINDS.housefly)));
    // Something dead it smells from farther off than anything else.
    expect(FINDS.housefly.carrion).toBeGreaterThan(2 * Math.max(...Object.entries(FINDS.housefly).filter(([what]) => what !== 'carrion').map(([, cm]) => cm)));
  });
});

describe('something dead', () => {
  it('draws flies from all round. Several of them eat there, sitting on its back and not all in one place, but never all there are', async () => {
    const insects = await live({ dead: () => [deadWorm()], who: says('about', 0.25) }), at: number[] = [];
    let most = 0, near = Infinity;
    pass(insects, 300, BESIDE, () => {
      const flies = eatsAt(insects, NAME);
      at.push(flies.length);
      most = Math.max(most, flies.length);
      for (const c of flies) {
        expect(c.height).toBeCloseTo(GROUND + 0.55, 9);
        expect(drawn(insects, c.id)).toMatchObject({ height: c.height, up: { x: 0, y: 1, z: 0 } });
        for (const o of flies) if (o !== c) near = Math.min(near, distance(o.at, c.at));
      }
    });
    expect(of(insects, 'housefly')).toHaveLength(5);
    expect(most).toBe(3);
    expect(near).toBeGreaterThanOrEqual(1.5);
    // Most of the time somebody is there.
    expect(at.filter((n) => n >= 1).length / at.length).toBeGreaterThan(0.7);
    expect(insects.mealOf(eatsAt(insects, NAME)[0])).toMatchObject({ what: 'carrion', of: NAME });
  }, 60_000);

  it('has them sit lengthwise, for on something so thin their legs would stand in the air', async () => {
    const insects = await live({ dead: () => [deadWorm()], who: says('eats', 0.2, 'carrion') });
    pass(insects, 30);
    // Those that have been sitting there for a moment.
    const flies = eatsAt(insects, NAME).filter((c) => c.behaviourS > 0.5);
    expect(flies.length).toBeGreaterThan(0);
    // Along x, the one way or the other.
    for (const c of flies) expect(Math.abs(Math.sin(c.heading))).toBeGreaterThan(0.99);
  });

  it('is left to an ant who stands there, and nobody comes down right beside her', async () => {
    const insects = await live({ dead: () => [deadWorm(0)] }), at = spot(7, 0.6);
    let near = Infinity, seen = 0;
    pass(insects, 300, at, () => {
      for (const c of eatsAt(insects, NAME)) if (c.behaviourS < 0.1) {
        near = Math.min(near, Math.hypot(c.at.wx - at.wx, c.height - GROUND, c.at.wz - at.wz));
        seen += 1;
      }
    });
    expect(seen).toBeGreaterThan(5);
    expect(near).toBeGreaterThan(1.5);
  }, 60_000);

  it('has them back in a few seconds when an ant shoos them off', async () => {
    // Only two of them are hungry, so nobody takes its place meanwhile.
    const hungry = new Set<string>(), insects = await live({ dead: () => [deadWorm()], who: { ...says('eats', 0)!, told: (name) => {
      const isFly = name.includes('housefly');
      if (isFly && hungry.size < 2) hungry.add(name);
      return { name, doing: hungry.has(name) ? 'eats' : 'about', on: null, at: BESIDE, hunger: hungry.has(name) ? 0.25 : 0 };
    } } });
    pass(insects, 5);
    const [fly] = eatsAt(insects, NAME);
    // She comes running wherever it sits just then, and once it is off she is gone.
    for (let i = 0; i < 600 && fly.alarm === 0; i += 1) pass(insects, 1 / 30, world(fly.at.wx + Math.max(0.5, 2 - (i % 60) * 0.05), fly.at.wz + 0.2), undefined, 20);
    const from = fly.at;
    expect([fly.alarm > 0, SITTING.has(fly.behaviour)]).toEqual([true, false]);
    expect(insects.mealOf(fly).hunger).toBeGreaterThan(0.1);
    let far = 0, back = Infinity;
    for (let s = 0; s < 60 && back === Infinity; s += 1) {
      pass(insects, 1, BESIDE, () => { far = Math.max(far, distance(fly.at, from)); });
      if (fly.behaviour === 'feed' && insects.mealOf(fly).of === NAME) back = s;
    }
    // It was no farther off than it has to be, and sat there a moment.
    expect(far).toBeGreaterThan(30);
    expect(far).toBeLessThan(140);
    expect(back).toBeGreaterThan(2);
    expect(back).toBeLessThan(20);
  }, 60_000);

  it('may be gone from under them: then they are off and look for something else', async () => {
    let lies: readonly Dead[] = [deadWorm(120)];
    const insects = await live({ dead: () => lies, who: says('eats', 0.25, 'carrion') });
    pass(insects, 0.5);
    const flies = eatsAt(insects, NAME);
    expect(flies.length).toBeGreaterThan(1);
    // Somebody has eaten of it, and it gives way under them.
    lies = [deadWorm(120, 0.4)];
    pass(insects, 0.2);
    for (const c of eatsAt(insects, NAME)) expect(c.height).toBeCloseTo(GROUND + 0.4, 9);
    lies = [];
    pass(insects, 1 / 30);
    for (const c of flies) expect([c.hostId, c.behaviour]).not.toContain('feed');
    pass(insects, 2);
    expect(eatsAt(insects, NAME)).toHaveLength(0);
    for (const c of of(insects, 'housefly')) if (SITTING.has(c.behaviour)) expect(c.height).toBeCloseTo(GROUND, 1);
  });

  it('may be a piece of meat that somebody has put down, and they sit on top of that', async () => {
    const meat: Solid = { shape: 'ellipsoid', kind: 'soil', x: BESIDE.wx + 80, y: GROUND + 0.2, z: BESIDE.wz, rx: 0.4, ry: 0.3, rz: 0.4, up: v3(0, 1, 0), side: v3(1, 0, 0) };
    const insects = await live({ dead: () => [pieceAt('m:7', { wx: BESIDE.wx + 80, height: GROUND + 0.2, wz: BESIDE.wz })], who: says('about', 0.4), still: new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => [meat] }) });
    let most = 0, high = 0;
    pass(insects, 120, BESIDE, () => {
      const flies = eatsAt(insects, 'm:7');
      most = Math.max(most, flies.length);
      for (const c of flies) high = c.height;
    });
    // There is room for one.
    expect(most).toBe(1);
    expect(high).toBeCloseTo(GROUND + 0.5, 1);
  }, 60_000);
});

describe('how hungry one of them is', () => {
  it('goes by its habits: so many minutes to get hungry, so many seconds over a full meal, and then it is full for a while', async () => {
    const insects = await live({ dead: () => [deadWorm()], who: says('about', 0.31) }), { lasts, takes, seeks } = FLY.hunger;
    pass(insects, 0.1);
    const flies = of(insects, 'housefly'), eaten = new Map(flies.map((c) => [c.id, 0]));
    for (const c of flies) expect(insects.mealOf(c).hunger).toBeCloseTo(0.31, 3);
    pass(insects, 200, BESIDE, (dt) => {
      for (const c of of(insects, 'housefly')) if (c.behaviour === 'feed' && eaten.has(c.id)) eaten.set(c.id, eaten.get(c.id)! + dt);
    });
    // Whoever fell asleep meanwhile and is awake again has got hungrier all the same.
    const awake = flies.filter((c) => insects.about.includes(c));
    expect(awake.length).toBeGreaterThan(1);
    for (const { id } of awake) {
      const ate = eaten.get(id)!, hunger = 0.31 - ate / takes + (200 - ate) / (lasts * 60);
      expect(Math.abs(insects.mealOf(flies.find((c) => c.id === id)!).hunger - hunger)).toBeLessThan(0.01);
    }
    expect(Math.max(...eaten.values())).toBeGreaterThan(60);
    // They eat until they are full, and then for a good while go for nothing.
    const full = new Map<string, number>(), again: number[] = [];
    let now = 0;
    pass(insects, 800, BESIDE, (dt) => {
      now += dt;
      for (const c of of(insects, 'housefly')) {
        if (insects.mealOf(c).hunger < seeks * 0.11 && !full.has(c.id)) full.set(c.id, now);
        else if (c.behaviour === 'feed' && insects.mealOf(c).hunger > seeks * 0.2 && full.has(c.id)) again.push(now - full.get(c.id)!);
      }
    });
    expect(full.size).toBeGreaterThan(1);
    for (const s of again) expect(s).toBeGreaterThan(300);
  }, 120_000);

  it('is what the clockwork says when it wakes up, and an aphid and a worm are asked after by the same measure', async () => {
    const insects = await live({ who: { ...says('about', 0.12)!, told: (name) => ({ name, doing: 'about', on: null, at: BESIDE, hunger: 0.12 }) } });
    pass(insects, 0.1);
    for (const c of insects.about) expect(insects.mealOf(c).hunger).toBeCloseTo(0.12, 3);
    // Not hungry by its habits is not hungry for the engine, and the other way round.
    for (const c of insects.about) expect(c.hunger).toBe(0);
    const hungry = await live({ who: { ...says('about', 0)!, told: (name) => ({ name, doing: 'about', on: null, at: BESIDE, hunger: 0.35 }) } });
    pass(hungry, 0.1);
    for (const c of hungry.about) expect(c.hunger).toBe(1);
  });

  it('makes it restless as long as it finds nothing, and content once it isn’t', async () => {
    const hops = async (hunger: number): Promise<number> => {
      const insects = await live({ who: says('about', hunger) });
      let n = 0;
      const was = new Map<string, string>();
      pass(insects, 120, BESIDE, () => {
        for (const c of of(insects, 'housefly')) {
          if (c.behaviour === 'takeoff' && was.get(c.id) !== 'takeoff') n += 1;
          was.set(c.id, c.behaviour);
        }
      });
      return n;
    };
    expect(await hops(0.5)).toBeGreaterThan(2 * (await hops(0)));
  }, 60_000);
});

describe('one that wakes up', () => {
  it('over a meal is at something to eat from the start, and if there is nothing it sits about', async () => {
    const insects = await live({ dead: () => [deadWorm(120)], who: says('eats', 0.1, 'nectar') });
    pass(insects, 0.1);
    expect(eatsAt(insects, NAME)).toHaveLength(3);
    // With no room left there, and nothing else to eat, the other two sit about once it is known that there is nothing.
    pass(insects, 1);
    const rest = of(insects, 'housefly').filter((c) => !eatsAt(insects, NAME).includes(c));
    expect(rest).toHaveLength(2);
    for (const c of rest) expect([c.hostId, c.behaviour]).toEqual([null, 'idle']);
    // Where a scrap of a dead leaf lies it eats of that, one to each. Farther from her than about three metres nobody looks what lies there.
    const leaves = await live({ who: says('eats', 0.1, 'litter'), leaves: (at) => [1, 2, 3].map((n) => ({ name: `2.1.1.${n}`, at: world(Math.round(at.wx / 40) * 40 + n * 4, Math.round(at.wz / 40) * 40), long: 2 })) });
    pass(leaves, 1);
    const ate = of(leaves, 'housefly').filter((c) => c.behaviour === 'feed');
    expect(ate.length).toBeGreaterThan(1);
    for (const c of ate) expect(smallWords('housefly', c.behaviour, leaves.mealOf(c))).toBe('eats rotting leaves');
    expect(new Set(ate.map((c) => c.hostId)).size).toBe(ate.length);
  });

  it('near something dead is at it already if it would have come to it, for of that the clockwork knows nothing. But nobody comes out of nowhere before her eyes', async () => {
    const [far, near, full, night] = [await live({ dead: () => [deadWorm(150)], who: says('about', 0.2) }), await live({ dead: () => [deadWorm(4)], who: says('about', 0.2) }), await live({ dead: () => [deadWorm(150)], who: says('about', 0.05) }), await live({ dead: () => [deadWorm(150)], who: says('rests', 0.2) })];
    for (const insects of [far, near, full, night]) pass(insects, 0.1);
    expect([far, near, full, night].map((insects) => eatsAt(insects, NAME).length)).toEqual([3, 0, 0, 0]);
    // To the one before her they come flying.
    pass(near, 200);
    expect(eatsAt(near, NAME).length).toBeGreaterThan(0);
  }, 60_000);

  it('a few minutes after it fell asleep is as hungry as it was then, and a little more, whatever the clockwork says', async () => {
    // Far off everybody is forgotten, and is made anew when she comes back. Who it is goes by its name.
    const insects = await live({ dead: () => [deadWorm()], who: says('about', 0.31) }), away = spot(4000), hungers = (): Map<string, number> => new Map(of(insects, 'housefly').map((c) => [c.id, insects.mealOf(c).hunger]));
    pass(insects, 400);
    const had = hungers();
    expect(Math.min(...had.values())).toBeLessThan(0.25);
    /** Those that were about then and are now: so hungry they were, and so hungry they are. */
    const both = (): (readonly [number, number])[] => [...hungers()].flatMap(([id, now]) => (had.has(id) ? [[had.get(id)!, now] as const] : []));
    pass(insects, 300, away);
    expect(both()).toHaveLength(0);
    pass(insects, 0.1);
    expect(both().length).toBeGreaterThan(1);
    for (const [was, now] of both()) expect(now).toBeCloseTo(was + 300 / (FLY.hunger.lasts * 60), 2);
    // After more than ten minutes that is forgotten, and what the clockwork says counts.
    pass(insects, 700, away);
    pass(insects, 0.1);
    expect(both().length).toBeGreaterThan(1);
    for (const [, now] of both()) expect(now).toBeCloseTo(0.31, 2);
  }, 120_000);
});

describe('a worm', () => {
  const leaf = { name: '2.1.1.1', at: spot(0), long: 2.4 }, night = { rainMmHr: 0, windX: 0, windZ: 0, night: true }, hungry: InsectsOptions['who'] = { ...says('about', 0)!, told: (name) => ({ name, doing: 'about', on: null, at: BESIDE, hunger: 0.4 }) };
  /** A scrap of leaf lies ten cm before every place somebody asks about. */
  const leaves: InsectsOptions['leaves'] = (at, within) => (within >= 10 ? [{ ...leaf, at: world(at.wx + 10, at.wz) }] : []);

  it('crawls to a dead leaf at night when it is hungry, and lies there with its head at the rim', async () => {
    const insects = await live({ who: hungry, weather: () => night, leaves });
    let ate = 0;
    pass(insects, 400, BESIDE, (dt) => {
      for (const c of of(insects, 'earthworm')) if (c.behaviour === 'feed' && insects.mealOf(c).of === leaf.name) {
        ate += dt;
        expect(c.height).toBeLessThanOrEqual(GROUND);
      }
    });
    expect(ate).toBeGreaterThan(60);
    expect(Math.min(...of(insects, 'earthworm').map((c) => insects.mealOf(c).hunger))).toBeLessThan(0.4);
    expect(WORM.hunger.takes).toBeLessThan(1000);
  }, 60_000);

  it('eats of no leaf by day', async () => {
    const insects = await live({ who: hungry, leaves });
    pass(insects, 200, BESIDE, () => {
      for (const c of of(insects, 'earthworm')) expect(insects.mealOf(c).of).toBeNull();
    });
  }, 60_000);
});

describe('the places there are', () => {
  let island: TestIsland;
  beforeAll(() => { island = testIsland(); }, 60_000);
  const plantsIn = (cx: number, cz: number): readonly PlantSource[] => plantSourcesOf(populateCell({ cx, cz }, { seed: WORLD_SEED, habitatAt: island.habitatAt, families: PLANT_FAMILIES }), PLANT_FAMILIES);
  const larderAt = (p: WorldPoint, isLaid = true): { readonly larder: Larder; readonly still: CombinedSurface } => {
    setOrigin(p);
    const detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
    detail.update(p, detail.heightAt(p), 1 / 60, 0.4);
    const still = new CombinedSurface(detail, detail.still);
    return { still, larder: new Larder({ plantsOf: plantsIn, rootsAt: island.baseHeight, normalAt: (at) => island.field.normalAt(at), surfaceAt: () => (isLaid ? still : null) }) };
  };
  const all = (larder: Larder, what: FoodWord, at: WorldPoint, within: number): Place[] => {
    const out: Place[] = [];
    larder.nearest(what, at, within, (p) => {
      out.push(p);
      return false;
    });
    return out;
  };

  it('are on what is really drawn on the island, and on the upper side of it', () => {
    const seen = new Map<string, number>(), hit = newHit();
    for (const p of [PLACES.start, PLACES.forest, PLACES.grass]) {
      const { larder, still } = larderAt(p);
      while (!larder.knows(p, 400)) larder.nears(p);
      for (const what of ['nectar', 'sap'] as const) for (const { of: name, at, on } of all(larder, what, p, 400).slice(0, 40)) {
        const { distance: off, normal } = still.nearest(at, on!.height, hit), family = name.split(':')[0];
        expect(Math.abs(off), `${name} is ${off.toFixed(2)} cm off`).toBeLessThan(0.25);
        expect(normal.x * on!.up.x + normal.y * on!.up.y + normal.z * on!.up.z, name).toBeGreaterThan(0.6);
        seen.set(family, (seen.get(family) ?? 0) + 1);
      }
      // A dead leaf lies curled, and one sits on top of that and not under it.
      const leaves = all(larder, 'litter', p, 300), kinds = leaves.map(({ at, on }) => still.nearest(at, on!.height, hit).distance < 0.02 && hit.kind === 'leaf');
      for (const { of: name, on, round } of leaves) {
        expect(name.split(':')[0]).toBe('leaf');
        expect(on!.up.y).toBeGreaterThan(0.55);
        expect(round).toBeGreaterThan(0.8);
        seen.set('leaf', (seen.get('leaf') ?? 0) + 1);
      }
      expect(kinds.filter(Boolean).length).toBeGreaterThanOrEqual(leaves.length * 0.8);
    }
    expect([...seen.keys()].sort()).toEqual(['broadleaf', 'flower', 'leaf', 'shrub', 'tree']);
  }, 60_000);

  it('are the same for everybody, the nearest first, and only what is within reach', () => {
    const p = PLACES.grass, [a, b] = [larderAt(p).larder, larderAt(p).larder];
    for (const l of [a, b]) while (!l.knows(p, 300)) l.nears(l === a ? p : world(p.wx + 120, p.wz - 60));
    const [one, other] = [a, b].map((l) => all(l, 'nectar', p, 300));
    expect(one.length).toBeGreaterThan(2);
    expect(one).toEqual(other);
    expect(all(a, 'nectar', p, distance(p, one[1].at)).length).toBeLessThan(one.length);
  }, 60_000);

  it('are worked out one sort in one square at a call, and never because somebody asks', () => {
    const p = PLACES.start, { larder } = larderAt(p);
    expect(all(larder, 'nectar', p, 400)).toEqual([]);
    expect(larder.made).toBe(0);
    let calls = 0;
    for (; !larder.knows(p, 700); calls += 1) {
      larder.nears(p);
      expect(larder.made).toBe(calls + 1);
      if (calls > 100) throw new Error('it never ends');
    }
    larder.nears(p);
    expect(larder.made).toBe(calls);
    // Where nothing has been laid out yet it waits.
    let isLaid = false;
    const waits = new Larder({ plantsOf: () => (isLaid ? [] : null), rootsAt: () => 0, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), surfaceAt: () => null });
    waits.nears(p);
    expect([waits.made, waits.knows(p, 10)]).toEqual([0, false]);
    isLaid = true;
    waits.nears(p);
    expect(waits.made).toBe(1);
  }, 60_000);

  it('are none on a bark or a leaf as long as nobody can say what stands there', () => {
    const p = PLACES.forest, { larder } = larderAt(p, false);
    while (!larder.knows(p, 400)) larder.nears(p);
    expect(all(larder, 'sap', p, 400).every(({ of: name }) => name.startsWith('broadleaf'))).toBe(true);
    expect(all(larder, 'litter', p, 400)).toEqual([]);
  }, 60_000);

  it('of something dead are its bites, as long as there is something left there', () => {
    let lies: Dead[] = [{ ...deadWorm(200), name: 'i:earthworm:1.1.1' }, deadWorm()];
    const larder = new Larder({ plantsOf: () => [], rootsAt: () => 0, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), surfaceAt: () => null, dead: () => lies });
    expect(larder.dead(BESIDE, 400).map(({ name }) => name)).toEqual([NAME, 'i:earthworm:1.1.1']);
    expect(larder.dead(BESIDE, 100).map(({ name }) => name)).toEqual([NAME]);
    const place = placeAt(lies[1], 15);
    expect(larder.again(place)).toBe(place);
    // It gets less from its end: this place is gone, and one before it is lower.
    const before = placeAt(lies[1], 4);
    lies = [deadWorm(60, 0.3, 12)];
    larder.nears(BESIDE);
    expect(larder.again(place)).toBeNull();
    expect(larder.again(before)).toMatchObject({ id: before.id, on: { height: GROUND + 0.3 } });
    // A piece that was carried off is another place.
    lies = [pieceAt('m:7', { wx: 10, height: 0, wz: 10 })];
    larder.nears(BESIDE);
    const piece = placeAt(lies[0], 0);
    lies = [pieceAt('m:7', { wx: 10, height: 0, wz: 10 })];
    larder.nears(BESIDE);
    expect(larder.again(piece)?.at).toBe(piece.at);
    lies = [pieceAt('m:7', { wx: 14, height: 0, wz: 10 })];
    larder.nears(BESIDE);
    expect(larder.again(piece)).toBeNull();
  });
});

describe('flies on the real island', () => {
  it('sit on what they eat, as it is drawn', async () => {
    const island = testIsland(), p = PLACES.grass;
    setOrigin(p);
    const detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
    detail.update(p, detail.heightAt(p), 1 / 60, 0.4);
    const still = new CombinedSurface(detail, detail.still), h = detail.heightAt(p), hit = newHit(), cells = new Map<string, readonly PlantSource[]>();
    const insects = await live({
      groundAt: (at) => detail.heightAt(at), rootsAt: island.baseHeight, normalAt: (at) => island.field.normalAt(at), habitatAt: island.habitatAt, nest: () => ({ at: world(p.wx + 3000, p.wz), radius: 30 }), still, isLaidOut: detail.isLaidOut, who: says('about', 0.32),
      plantsOf: (cx, cz) => {
        const key = `${cx},${cz}`, known = cells.get(key) ?? plantSourcesOf(populateCell({ cx, cz }, { seed: WORLD_SEED, habitatAt: island.habitatAt, families: PLANT_FAMILIES }), PLANT_FAMILIES);
        cells.set(key, known);
        return known;
      },
    });
    setOrigin(p);
    expect(cellAt(p)).toBeDefined();
    const eaten = new Set<FoodWord>();
    let high = 0, most = 0;
    for (let s = 0; s < 240; s += 1) {
      for (let i = 0; i < 15; i += 1) insects.update({ passers: [{ at: p, height: h, length: 0.25, speed: 0 }], eye: p, eyeHeight: h + 2, dt: 1 / 15 });
      for (const c of of(insects, 'housefly')) {
        const { what, of: name } = insects.mealOf(c);
        if (c.behaviour !== 'feed' || c.tier === 'far' || name === null || distance(c.at, p) > 280) continue;
        const { at, height } = drawn(insects, c.id);
        most = Math.max(most, Math.abs(still.nearest(at, height, hit).distance));
        high = Math.max(high, height - detail.heightAt(at));
        eaten.add(what!);
      }
    }
    expect([...eaten]).toContain('nectar');
    expect(high).toBeGreaterThan(5);
    expect(most).toBeLessThan(0.1);
  }, 120_000);
});
