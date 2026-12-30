import { afterEach, describe, expect, it } from 'vitest';
import type { CreatureSim } from '../../src/engine/creatures/CreatureSim';
import { sizeRatio, speciesProblems, type WildCreatureId } from '../../src/engine/creatures/species';
import type { CreatureState } from '../../src/engine/creatures/state';
import type { Disturbance } from '../../src/engine/creatures/world';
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
import { awayFromNest, beginningOf, disturbanceOf, hasPrey, manyOf, nameOf, onNest, seemsTo, SITTING, WILD, WILD_IDS, wildOf, type HowMany, type InJaws, type Wild } from '../../src/game/insects/wild';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { beingOf } from '../../src/game/wild/being';
import { Budget } from '../../src/game/wildlife/budget';
import type { Told } from '../../src/game/wildlife/clock';
import { kindFor } from '../../src/game/wildlife/kinds';
import { Wildlife } from '../../src/game/wildlife/Wildlife';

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

/** The worm or aphid the engine has in this seat, near enough to be about or not. */
const seated = (insects: Insects, id: string): CreatureState | null => (insects as unknown as { sims: readonly CreatureSim[] }).sims[0].creature(id);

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

describe('how many there are', () => {
  const many = (more: Partial<HowMany> = {}): Wild => wildOf({ ...DEFAULT_SETTINGS, ...more });

  it('is what it always was as long as nobody says anything else', () => {
    expect(many()).toEqual(WILD);
    expect([WILD.aphid.population.caps.medium, WILD.earthworm.population.caps.medium, WILD.housefly.population.caps.medium]).toEqual([14, 3, 5]);
    expect(WILD_IDS.map((id) => manyOf(id, DEFAULT_SETTINGS))).toEqual([1, 1, 1]);
  });

  it('that move at once goes up and down with the world’s settings, all of them and each kind by itself, and each is still a sound species', () => {
    const [half, none, worms] = [many({ wildMany: 0.5 }), many({ wildMany: 0 }), many({ wildMany: 2, wildWorms: 1.5 })];
    expect([half.earthworm.population.caps.medium, none.aphid.population.caps.medium, worms.earthworm.population.caps.medium]).toEqual([2, 0, 9]);
    for (const w of [half, none, worms, many({ wildMany: 2, wildAphids: 2, wildWorms: 2, wildFlies: 2 })]) for (const id of WILD_IDS) {
      expect(speciesProblems(w[id])).toEqual([]);
      // Nothing else about them changes, least of all what everybody was laid out by: how many live in a square `wildlife/` says.
      const { caps, ...rest } = w[id].population, { caps: usual, ...was } = WILD[id].population;
      expect(Object.keys(caps)).toEqual(Object.keys(usual));
      expect({ ...w[id], population: rest }).toEqual({ ...WILD[id], population: was });
    }
    // A few are a few, and not none, and none is none: quests go by it (`hasPrey`).
    for (const few of [{ wildWorms: 0.1 }, { wildMany: 0.1 }, { wildMany: 0.1, wildWorms: 0.1 }]) expect([many(few).earthworm.population.caps.medium, hasPrey({ ...DEFAULT_SETTINGS, ...few })]).toEqual([1, true]);
    for (const no of [{ wildWorms: 0 }, { wildMany: 0 }]) expect([many(no).earthworm.population.caps.medium, hasPrey({ ...DEFAULT_SETTINGS, ...no })]).toEqual([0, false]);
    // Aphids and flies are nothing to hunt.
    expect(hasPrey({ ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0 })).toBe(true);
  });

  it('one worm where there are to be a tenth as many is there to be met', async () => {
    const few = { ...DEFAULT_SETTINGS, wildWorms: 0.1 }, { insects } = await live({ settings: () => few });
    pass(insects, 0.2);
    expect(of(insects, 'earthworm')).toHaveLength(1);
  });

  it('changes round her while she is there: more are more seats, and nobody becomes somebody else', async () => {
    let settings: HowMany = DEFAULT_SETTINGS;
    const { insects } = await live({ settings: () => settings, wildlife: new Wildlife({ seed: WORLD_SEED, habitatAt: () => meadow, settings: () => settings }) }), ids = (): string[] => of(insects, 'earthworm').map((c) => c.id);
    pass(insects, 0.2);
    const usual = of(insects, 'earthworm').map(({ id, lengthMm, phase, at }) => ({ id, lengthMm, phase, generation: 0, at: { ...at } }));
    expect([usual.length, of(insects, 'housefly').length]).toEqual([3, 5]);
    settings = { ...DEFAULT_SETTINGS, wildWorms: 2, wildFlies: 0 };
    pass(insects, 0.2);
    expect([ids().length, of(insects, 'housefly').length]).toEqual([6, 0]);
    // The three from before are the same three, each where it was: a worm crawls less than a centimeter in that time.
    for (const { at, ...was } of usual) {
      expect(seated(insects, was.id)).toMatchObject(was);
      expect(distance(seated(insects, was.id)!.at, at)).toBeLessThan(1);
    }
    settings = { ...DEFAULT_SETTINGS, wildMany: 0 };
    pass(insects, 0.2);
    expect(insects.about).toHaveLength(0);
    // One that is in a fight stays till it is over.
    settings = DEFAULT_SETTINGS;
    pass(insects, 0.2);
    const [worm] = of(insects, 'earthworm');
    insects.lead(worm.id, { at: worm.at, height: worm.height, heading: 0, wild: 1, limp: false, tunnel: false, here: true });
    settings = { ...DEFAULT_SETTINGS, wildWorms: 0 };
    pass(insects, 0.2);
    expect(ids()).toContain(worm.id);
    insects.lead(worm.id, null);
    pass(insects, 0.2);
    expect(ids()).toEqual([]);
  }, 60_000);
});

describe('how many of them are awake', () => {
  it('goes by the room there is for all wild animals together, the nearest first', async () => {
    // Nothing grows on this land, so there are no aphids: three worms and five flies.
    const budget = new Budget(6), { insects } = await live({ settings: () => DEFAULT_SETTINGS, budget }), awake = (): number[] => WILD_IDS.map((id) => budget.awake(kindFor(id)));
    pass(insects, 2);
    expect(insects.about).toHaveLength(6);
    expect(WILD_IDS.map((id) => of(insects, id).length)).toEqual(awake());
    expect(budget.all).toBe(6);
    // With room for everybody there are as many of each as there may be.
    const roomy = new Budget(), { insects: all } = await live({ settings: () => DEFAULT_SETTINGS, budget: roomy }), spider = kindFor('jumping-spider'), near = Array.from({ length: 60 }, () => 0);
    pass(all, 2);
    expect(WILD_IDS.map((id) => roomy.awake(kindFor(id)))).toEqual([0, 3, 5]);
    // Somebody else of whom many are nearer leaves them less: first those lie down for whom there is no room any more, and then the others get up.
    expect(roomy.room(spider, near)).toBe(56);
    pass(all, 1);
    expect(roomy.room(spider, near)).toBe(60);
    expect([roomy.all, all.about.length]).toEqual([64, 4]);
  });
});

describe('who sits where', () => {
  it('is the host’s to say: whoever is dead or under isn’t about, and somebody new is somebody else', async () => {
    const out = new Set<string>(), generations = new Map<string, number>(), who = { changes: 0, generationOf: (name: string) => generations.get(name) ?? 0, isIn: (name: string) => !out.has(name) };
    const { insects } = await live({ who });
    pass(insects, 0.2);
    const [worm] = of(insects, 'earthworm'), name = nameOf(worm.id)!, rest = of(insects, 'earthworm').slice(1).map((c) => c.id);
    expect(name).toBe(`i:earthworm:${worm.id.split(':')[1].replace(',', '.')}.${worm.id.split(':')[2]}`);
    out.add(name);
    pass(insects, 0.2);
    expect(insects.find(worm.id)).toBeNull();
    // It keeps its place among the nearest, so that nobody comes up instead of it.
    expect(of(insects, 'earthworm').map((c) => c.id)).toEqual(rest);
    out.delete(name);
    pass(insects, 0.2);
    expect(insects.find(worm.id)).toMatchObject({ generation: 0, lengthMm: worm.lengthMm });
    // Somebody new: at once, and in every square there is.
    generations.set(name, 1);
    who.changes += 1;
    pass(insects, 0.2);
    const next = seated(insects, worm.id)!;
    expect(next.generation).toBe(1);
    expect(next.lengthMm).not.toBe(worm.lengthMm);
    for (const id of rest) expect(seated(insects, id)).toMatchObject({ generation: 0 });
  }, 60_000);

  it('is as long as its name says, for every one that is about', async () => {
    const { insects } = await live();
    pass(insects, 0.2);
    expect(insects.about.length).toBeGreaterThan(5);
    for (const c of insects.about) expect(beingOf(WORLD_SEED, nameOf(c.id)!, c.generation, DEFAULT_SETTINGS)!.size).toBeCloseTo(sizeRatio(c, WILD[c.species as WildCreatureId]), 12);
  });

  it('of one that is let go of as dead nobody sees anything more, even before the host has said so', async () => {
    let said = false;
    const { insects } = await live({ who: { changes: 0, generationOf: () => 0, isIn: () => !said } });
    pass(insects, 0.2);
    const [worm] = of(insects, 'earthworm');
    insects.lead(worm.id, { at: worm.at, height: worm.height, heading: 0, wild: 0, limp: true, tunnel: false, here: true });
    // While it lies there dying it is there, whatever the host has said meanwhile.
    said = true;
    pass(insects, 0.1);
    expect(insects.find(worm.id)).not.toBeNull();
    said = false;
    insects.away(worm.id);
    pass(insects, 0.1);
    expect(insects.find(worm.id)).toBeNull();
    // The host has heard of it, and from then on its word is all that counts.
    said = true;
    pass(insects, 0.1);
    said = false;
    pass(insects, 0.1);
    expect(insects.find(worm.id)).not.toBeNull();
  });
});

describe('who wakes up when she comes near', () => {
  const told = (doing: Told['doing'], hunger = 0.2) => (name: string): Told => ({ name, doing, on: null, at: BESIDE, hunger });

  it('isn’t there if it was eaten meanwhile, but nobody vanishes who is awake already', async () => {
    const eaten = new Set<string>(), who = { changes: 0, generationOf: () => 0, isIn: () => true, wakes: (name: string) => !eaten.has(name) };
    const { insects: twin } = await live(), { insects } = await live({ who }), ids = (i: Insects): string[] => i.about.map((c) => c.id);
    pass(twin, 0.1);
    const now = ids(twin);
    pass(twin, 1);
    // Two that are among the nearest all the while.
    const [first, second] = now.filter((id) => ids(twin).includes(id));
    eaten.add(nameOf(first)!);
    pass(insects, 0.1);
    expect(ids(insects)).toEqual(now.filter((id) => id !== first));
    // It is that one's turn while she looks at it.
    eaten.add(nameOf(second)!);
    pass(insects, 1);
    expect(ids(insects)).toContain(second);
    // Its time has come again.
    eaten.delete(nameOf(first)!);
    pass(insects, 0.1);
    expect(ids(insects)).toContain(first);
    // She was down in her nest, and nobody was awake.
    insects.rest();
    pass(insects, 0.1);
    expect(ids(insects)).not.toContain(second);
  });

  it('is at what it was at while nobody looked, and goes on with that', async () => {
    const at = async (doing: Told['doing'], hunger?: number): Promise<Insects> => {
      const { insects } = await live({ who: { changes: 0, generationOf: () => 0, isIn: () => true, told: told(doing, hunger) } });
      insects.update({ passers: [her(BESIDE)], eye: BESIDE, eyeHeight: GROUND + 2, dt: 1 / 30 });
      return insects;
    };
    const [rests, about, eats] = [await at('rests'), await at('about'), await at('eats')], words = (i: Insects, id: WildCreatureId): string[] => [...new Set(of(i, id).map((c) => c.behaviour))];
    expect([rests, about, eats].map((i) => words(i, 'housefly'))).toEqual([['rest'], ['idle'], ['feed']]);
    // A worm is down in the soil, whatever it is at, and comes up as soon as it always has.
    expect([rests, about, eats].map((i) => words(i, 'earthworm'))).toEqual([['burrow'], ['burrow'], ['burrow']]);
    for (const c of of(rests, 'earthworm')) expect(c.height).toBeLessThan(GROUND - 0.5);
    // Those that sit there don't all get up at the same moment.
    expect(new Set(of(about, 'housefly').map((c) => c.behaviourUntilS)).size).toBe(5);
    // Whoever is hungry by the clockwork is so by the engine.
    const [hungry, full] = [await at('about', 0.9), await at('about', 0.05)];
    for (const c of of(hungry, 'housefly')) expect(c.hunger).toBeGreaterThanOrEqual(WILD.housefly.needs.feedAt);
    for (const c of of(full, 'housefly')) expect(c.hunger).toBeLessThan(WILD.housefly.needs.feedAt);
  });

  it('is as she left it when she comes back at once', () => {
    const fly = { species: 'housefly', phase: 0.4 } as const;
    expect(beginningOf({ doing: 'rests', hunger: 0 }, fly, 20)).toBeNull();
    expect(beginningOf({ doing: 'rests', hunger: 0 }, fly, 600)).toMatchObject({ behaviour: 'rest' });
    expect(beginningOf({ doing: 'rests', hunger: 0 }, fly, Infinity)).toMatchObject({ behaviour: 'rest' });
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

describe('a fly that is hunted', () => {
  /** What a spider 0.9 cm long is to it that comes so fast, so far off. */
  const spider = (fly: CreatureState, far: number, speed: number): Disturbance => ({ at: world(fly.at.wx + far, fly.at.wz), height: GROUND + 0.2, radius: seemsTo({ length: 0.9, speed }) });
  const isOff = (c: CreatureState): boolean => !SITTING.has(c.behaviour);

  it('lets a spider creep up to a few centimetres, and is off when she comes nearer or leaps', async () => {
    for (const [far, speed, goes] of [[4, 2.6, false], [1.2, 2.6, true], [4, 60, true]] as const) {
      const { insects } = await live(), fly = sitting(insects);
      let off = false;
      for (let i = 0; i < 30 && !off; i += 1) {
        insects.update({ passers: [her(BESIDE)], stirs: [spider(fly, far, speed)], eye: BESIDE, eyeHeight: GROUND + 2, dt: 1 / 30 });
        off = isOff(fly);
      }
      expect(off, `${far} cm at ${speed} cm/s`).toBe(goes);
    }
  });
});

describe('a dead one in somebody’s jaws', () => {
  it('is drawn where those are, and nobody meets it: it isn’t about, nor in anybody’s way', async () => {
    const { insects, bumped } = await live(), dead: InJaws = { id: 'housefly:1,1:1', species: 'housefly', lengthMm: 6.5, at: world(BESIDE.wx + 1, BESIDE.wz), height: GROUND + 0.4, heading: 0.3, up: v3(1, 0, 0) };
    // Only it, for none of the others is near her here.
    insects.update({ passers: [her(BESIDE)], carried: [dead], eye: BESIDE, eyeHeight: GROUND + 2, dt: 1 / 30 });
    const { drawn, shown } = insects as unknown as { drawn: CreatureState[]; shown: CreatureState[] };
    expect(drawn.find((c) => c.id === dead.id)).toMatchObject({ at: dead.at, height: dead.height, heading: 0.3, lengthMm: 6.5, tier: 'full' });
    expect(drawn.find((c) => c.id === dead.id)?.up).toEqual({ x: 1, y: 0, z: 0 });
    expect([...shown, ...insects.about].some((c) => c.id === dead.id)).toBe(false);
    expect(insects.find(dead.id)).toBeNull();
    expect(bumped.filter((solids) => solids !== null)).toHaveLength(0);
    insects.update({ passers: [her(BESIDE)], eye: BESIDE, eyeHeight: GROUND + 2, dt: 1 / 30 });
    expect(drawn.some((c) => c.id === dead.id)).toBe(false);
  });
});

describe('one that a spider’s web holds', () => {
  it('is where that has it, for whoever looks and whoever hunts, however near and fast somebody comes, and is off when nothing holds it any more', async () => {
    const { insects } = await live(), fly = sitting(insects), to: InJaws = { id: fly.id, species: 'housefly', lengthMm: fly.lengthMm, at: world(fly.at.wx + 2, fly.at.wz), height: GROUND + 5, heading: 0.7, up: v3(0.6, 0.8, 0) }, by = world(to.at.wx + 3, to.at.wz);
    const { drawn, shown } = insects as unknown as { drawn: CreatureState[]; shown: CreatureState[] }, comes = { passers: [her(by, 30)], eye: by, eyeHeight: GROUND + 2, dt: 1 / 30 }, held = new Map([[fly.id, to]]);
    for (let i = 0; i < 60; i += 1) {
      insects.update({ ...comes, held });
      expect([fly.at, fly.height, SITTING.has(fly.behaviour)]).toEqual([to.at, to.height, true]);
    }
    expect([insects.about.includes(fly), shown.some(({ id }) => id === fly.id)]).toEqual([true, false]);
    expect(drawn.filter(({ id }) => id === fly.id)).toEqual([expect.objectContaining({ at: to.at, height: to.height, up: to.up, behaviour: 'fly', tier: 'full' })]);
    for (let i = 0; i < 30; i += 1) insects.update(comes);
    expect(SITTING.has(fly.behaviour)).toBe(false);
    expect(distance(fly.at, to.at)).toBeGreaterThan(1);
    expect(drawn.filter(({ id }) => id === fly.id)).toHaveLength(1);
  });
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
