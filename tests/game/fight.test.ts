/** Her first fight: the worm that is bitten, the tunnel it gets away through, and what there is to it once it is down. */
import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { biteOf, BITES, isPrey, Prey, PREY, TEMPO } from '../../src/game/fight/prey';
import { planBurrow, WIDE, type BurrowGround } from '../../src/game/fight/tunnel';
import { FOODS, foodOf, placeOf } from '../../src/game/forage/foods';
import { Stock } from '../../src/game/forage/Stock';
import { Crawl } from '../../src/game/insects/worm/crawl';
import { readAsk, readHappened, type Happened } from '../../src/game/life/happenings';
import { Keeper } from '../../src/game/life/Keeper';
import { newLife } from '../../src/game/life/life';
import { insectName, insectParts } from '../../src/game/life/names';
import { Nest } from '../../src/game/nest/Nest';
import { WORM } from '../../src/game/settings';

const { earthworm } = PREY, SHUT = { open: false, there: false }, OPEN = { open: true, there: false };
const go = (prey: Prey, seconds: number, way = SHUT): void => {
  for (let i = 0; i < seconds * 30; i += 1) prey.step(1 / 30, way);
};

describe('what a bite does', () => {
  it('goes by her jaws and by how grown she is', () => {
    const [flyer, worker, soldier] = (['flyer', 'worker', 'soldier'] as const).map((kind) => biteOf({ kind, growth: 1 }));
    expect(soldier).toBeGreaterThan(worker);
    expect(soldier).toBeGreaterThan(flyer);
    expect(biteOf({ kind: 'worker', growth: 0 })).toBeLessThan(worker * 0.6);
    // Even a hatchling can bring one down before she is out of breath more than twice.
    const bites = earthworm.health / biteOf({ kind: 'flyer', growth: 0 });
    expect(bites * BITES.tires).toBeLessThan(2.5);
    expect(earthworm.health / soldier).toBeGreaterThan(4);
  });
});

describe('a worm that is bitten', () => {
  it('throws itself about, longer with every bite, and then gets away as soon as there is a way', () => {
    const calm = new Prey(earthworm, 1, 0.5), hurt = new Prey(earthworm, 1, 0.5);
    for (let i = 0; i < 4; i += 1) hurt.bite(1);
    // Everything it does takes it so much longer.
    go(calm, 3.2 / TEMPO, OPEN);
    go(hurt, 3.2 / TEMPO, OPEN);
    expect([calm.mood, hurt.mood]).toEqual(['flees', 'thrashes']);
    expect(hurt.wild).toBe(1);
    // Never longer than so.
    for (let i = 0; i < 40; i += 1) hurt.bite(0.1);
    go(hurt, earthworm.most / TEMPO, OPEN);
    expect(hurt.mood).toBe('flees');
    // With no way into the ground yet it goes on.
    const stuck = new Prey(earthworm, 1, 0.5);
    go(stuck, 30);
    expect(stuck.mood).toBe('thrashes');
  });

  it('rests at the end of its tunnel, gets its strength back there, and is gone if it is left alone', () => {
    const prey = new Prey(earthworm, 1, 0);
    prey.bite(60);
    go(prey, 8 / TEMPO, OPEN);
    go(prey, 0.2, { open: true, there: true });
    expect([prey.mood, Math.round(prey.health)]).toEqual(['rests', earthworm.health - 60]);
    go(prey, 13, { open: true, there: true });
    expect(prey.health).toBeGreaterThan(earthworm.health - 60);
    prey.bite(5);
    expect(prey.mood).toBe('rests');
    go(prey, earthworm.rests - 1, { open: true, there: true });
    expect(prey.mood).toBe('rests');
    go(prey, 2, { open: true, there: true });
    expect(prey.mood).toBe('away');
  });

  it('is brought down once, wherever it is, and what is dead feels nothing', () => {
    const prey = new Prey(earthworm, 1.5, 0);
    expect(prey.most).toBe(Math.round(earthworm.health * 1.5));
    prey.bite(1e4);
    expect([prey.mood, prey.health, prey.wild]).toEqual(['dead', 0, 0]);
    prey.bite(5);
    go(prey, 200, { open: true, there: true });
    expect(prey.mood).toBe('dead');
  });
});

describe('the tunnel it gets away through', () => {
  const HEAD = world(120_000, -80_000), LONG = 41;
  const lands: Readonly<Record<string, (at: WorldPoint) => number>> = {
    level: () => 500,
    uphill: ({ wz }) => 500 + (wz + 80_000) * 0.45,
    downhill: ({ wz }) => 500 - (wz + 80_000) * 0.45,
    aslope: ({ wx }) => 500 + (wx - 120_000) * 0.4,
    lumpy: ({ wx, wz }) => 500 + 0.4 * Math.sin(wx * 0.9) * Math.cos(wz * 0.7),
  };
  const ground = (heightAt: (at: WorldPoint) => number, more: Partial<BurrowGround> = {}): BurrowGround => ({ baseHeight: heightAt, heightAt, roomAt: () => true, taken: () => false, ...more });

  for (const [name, heightAt] of Object.entries(lands)) it(`is under the ground but at its hole, has a floor all along and room for her, ${name}`, () => {
    for (let seed = 0; seed < 6; seed += 1) {
      const made = planBurrow({ at: HEAD, heading: seed }, LONG, seed, ground(heightAt));
      expect(made).not.toBeNull();
      const { at, plan } = made!, nest = new Nest(at, 0, 0, 0, plan), [{ points }] = plan.tunnels;
      nest.base = heightAt(at);
      expect(Math.hypot(at.wx - HEAD.wx, at.wz - HEAD.wz)).toBeLessThan(11);
      let far = 0;
      points.forEach((p, i) => {
        if (i < 2) return;
        far += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y, p.z - points[i - 1].z);
        const here = world(at.wx + p.x, at.wz + p.z), under = heightAt(here) - (nest.base + p.y);
        // Past its slanting mouth there is soil over it.
        if (far > 7) expect(under, `${name} ${seed} ${far}`).toBeGreaterThan(WIDE + 0.4);
        const floor = nest.floorUnder(here.wx, nest.base + p.y, here.wz, heightAt(here));
        expect(floor, `${name} ${seed} ${far}`).not.toBeNull();
        // Straight down it is a little farther on a slope.
        if (far > 7) expect(Math.abs(nest.base + p.y - floor! - WIDE - 0.3)).toBeLessThan(0.8);
      });
      expect(far).toBeGreaterThan(LONG * 0.8);
      expect(plan.rooms.map((r) => r.name)).toEqual(['lair']);
    }
  });

  it('is the same for the same worm, keeps out of a nest, and looks elsewhere when something stands there', () => {
    const plain = planBurrow({ at: HEAD, heading: 0 }, LONG, 3, ground(lands.level))!;
    expect(planBurrow({ at: HEAD, heading: 0 }, LONG, 3, ground(lands.level))).toEqual(plain);
    const nest = (p: WorldPoint): boolean => Math.hypot(p.wx - HEAD.wx, p.wz - (HEAD.wz + 22)) < 12, round = planBurrow({ at: HEAD, heading: 0 }, LONG, 3, ground(lands.level, { taken: nest }))!;
    for (const p of round.plan.tunnels[0].points) expect(nest(world(round.at.wx + p.x, round.at.wz + p.z))).toBe(false);
    const stone = (p: WorldPoint): boolean => Math.hypot(p.wx - plain.at.wx, p.wz - plain.at.wz) > 2, beside = planBurrow({ at: HEAD, heading: 0 }, LONG, 3, ground(lands.level, { roomAt: stone }))!;
    expect(stone(beside.at)).toBe(true);
    expect(planBurrow({ at: HEAD, heading: 0 }, LONG, 3, ground(lands.level, { roomAt: () => false }))).toBeNull();
  });
});

describe('the worm throwing itself about', () => {
  const START = world(120_000, -80_000);
  const lengths = (c: Crawl): number[] => Array.from({ length: WORM.joints - 1 }, (_, i) => Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i]));
  const crawl = (wild: number, seconds: number, each: (c: Crawl) => void = () => undefined): Crawl => {
    const c = new Crawl(1, 0.4, () => 500);
    for (let i = 0; i < seconds * 60; i += 1) {
      c.step({ at: START, height: 500, heading: 0, alarmed: false, here: true, wild: i < 60 ? 0 : wild }, 1 / 60);
      if (i > 90) each(c);
    }
    return c;
  };

  it('whips far to either side and off the ground, and never gets longer, shorter or into the ground', () => {
    let aside = 0, up = 0, most = 0, least = Infinity, lowest = Infinity;
    crawl(1, 5, (c) => {
      const sum = lengths(c).reduce((s, l) => s + l, 0);
      most = Math.max(most, sum);
      least = Math.min(least, sum);
      for (let i = 0; i < WORM.joints; i += 1) {
        aside = Math.max(aside, Math.abs(c.x[i] - START.wx));
        up = Math.max(up, c.y[i] - 500);
        lowest = Math.min(lowest, c.y[i] - 500);
      }
    });
    expect(aside).toBeGreaterThan(2);
    expect(up).toBeGreaterThan(1.2);
    expect(lowest).toBeGreaterThan(-0.05);
    expect(most / least).toBeLessThan(1.25);
  });

  it('lies as it lay when it is calm again', () => {
    const calm = crawl(0, 5), was = crawl(0, 5);
    expect([...was.x]).toEqual([...calm.x]);
  });
});

describe('what comes of it', () => {
  const NAME = insectName('earthworm', 9, -4, 1);
  const kept = () => ({ id: 'p1', life: newLife('Her', 'worker'), ateAt: -Infinity });
  const keeper = () => {
    const heard: Happened[] = [], all = new Keeper({ happened: (h: Happened) => heard.push(h), source: () => undefined, tell: () => undefined } as unknown as ConstructorParameters<typeof Keeper>[0]);
    return { all, heard };
  };

  it('is learning, once for each, and something to eat that spoils', () => {
    const { all, heard } = keeper(), her = kept();
    all.fell(her as never, NAME, 1.2, 1000);
    expect(heard).toContainEqual({ what: 'felled', who: 'p1', prey: NAME, xp: Math.round(earthworm.xp * 1.2) });
    const xp = her.life.xp + her.life.level * 1000, many = heard.length;
    all.fell(her as never, NAME, 1.2, 2000);
    expect([heard.length, her.life.xp + her.life.level * 1000]).toEqual([many, xp]);
    expect(all.stock.left(NAME, 3000)).toBe(FOODS.meat.holds);
    her.life.food = 0.4;
    all.serve(her as never, { ask: 'eat', from: NAME }, 5000, 5000, () => true);
    expect(her.life.food).toBeGreaterThan(0.5);
    expect(all.stock.left(NAME, 5000)).toBeLessThan(FOODS.meat.holds);
    expect(all.stock.left(NAME, 5000 + (FOODS.meat.lastsMinutes! + 1) * 60_000)).toBe(0);
    // Only what can be fought.
    all.fell(her as never, insectName('fly', 1, 1, 0), 1, 1000);
    expect(all.stock.left(insectName('fly', 1, 1, 0), 1000)).toBe(0);
  });

  it('is there only once it has been brought down, and is forgotten when it is eaten up', () => {
    const stock = new Stock();
    expect([foodOf(NAME), stock.has(NAME, 0), stock.list(0)]).toEqual(['meat', false, []]);
    stock.add(NAME, 500, 0);
    expect([stock.has(NAME, 1000), stock.list(1000).length]).toEqual([true, 1]);
    stock.take(NAME, 500, 2000);
    expect([stock.has(NAME, 2000), stock.list(2000)]).toEqual([false, []]);
  });

  it('is known by the square it hatched in, and only sound words of it pass', () => {
    expect(insectParts(NAME)).toEqual({ species: 'earthworm', cx: 9, cz: -4 });
    expect(insectParts('s:dew:1.2.0')).toBeNull();
    const place = placeOf(NAME, 1)!;
    expect(Math.hypot(place.wx - 9.5 * 1600, place.wz + 3.5 * 1600)).toBe(0);
    expect(readAsk({ ask: 'fell', prey: NAME, size: 1.1 })).toEqual({ ask: 'fell', prey: NAME, size: 1.1 });
    for (const bad of [{ prey: NAME, size: 0 }, { prey: NAME, size: 1e6 }, { prey: 'n:0', size: 1 }, { prey: NAME }]) expect(readAsk({ ask: 'fell', ...bad })).toBeNull();
    expect(readAsk({ ask: 'eat', from: NAME })).toEqual({ ask: 'eat', from: NAME });
    expect(readHappened({ what: 'felled', who: 'p1', prey: NAME, xp: 96 })).not.toBeNull();
    expect([isPrey('earthworm'), isPrey('toString')]).toEqual([true, false]);
  });
});
