/** Her first fight: the worm that is bitten, the tunnel it gets away through, and what there is to it once it is down. */
import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { newBody, STILL } from '../../src/game/ants/body';
import { ANT_KIND_IDS, bodyLength } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { MARCH } from '../../src/game/ants/paces';
import { Bore, stretchesOf } from '../../src/game/fight/bore';
import { ABILITIES } from '../../src/game/abilities/table';
import { biteOf, isPrey, Prey, PREY } from '../../src/game/fight/prey';
import { BEYOND, burrowFrom, planBurrow, readTunnel, tunnelOf, wideFor, type BurrowGround, type BurrowPlan } from '../../src/game/fight/tunnel';
import { FOODS, foodOf, placeOf } from '../../src/game/forage/foods';
import { Stock } from '../../src/game/forage/Stock';
import { mostIn } from '../../src/game/harvest/carcass';
import { Crawl } from '../../src/game/insects/worm/crawl';
import { readAsk, readHappened, type Happened } from '../../src/game/life/happenings';
import { Keeper } from '../../src/game/life/Keeper';
import { newLife } from '../../src/game/life/life';
import { insectName, insectParts } from '../../src/game/life/names';
import { Nest } from '../../src/game/nest/Nest';
import { CombinedSurface } from '../../src/game/ground/surface';
import { skinning, type Skin, type Stretch } from '../../src/game/nest/skin';
import { BURROW, DEFAULT_SETTINGS, WORM, WORM_THICKEST } from '../../src/game/settings';
import { cross, normalize, v3, type Vec3 } from '../../src/game/vec';
import { beingOf } from '../../src/game/wild/being';
import { xpOf } from '../../src/game/wild/numbers';

const { wormReaction: TEMPO } = DEFAULT_SETTINGS;
const { earthworm } = PREY, SHUT = { open: false, there: false, reacts: TEMPO }, OPEN = { ...SHUT, open: true }, THERE = { ...OPEN, there: true };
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
    expect(bites * ABILITIES.bite.stamina!).toBeLessThan(2.5);
    expect(earthworm.health / soldier).toBeGreaterThan(4);
  });
});

describe('a worm that is bitten', () => {
  it('throws itself about, longer with every bite, and then gets away as soon as there is a way', () => {
    const calm = new Prey(earthworm, 1, 0.5), hurt = new Prey(earthworm, 1, 0.5);
    for (let i = 0; i < 4; i += 1) hurt.bite(1, 20);
    // Everything it does takes it so much longer.
    go(calm, 3.2 / TEMPO, OPEN);
    go(hurt, 3.2 / TEMPO, OPEN);
    expect([calm.mood, hurt.mood]).toEqual(['flees', 'thrashes']);
    expect(hurt.wild).toBe(1);
    // Never longer than so.
    for (let i = 0; i < 40; i += 1) hurt.bite(0.1, 20);
    go(hurt, earthworm.most / TEMPO, OPEN);
    expect(hurt.mood).toBe('flees');
    // With no way into the ground yet it goes on.
    const stuck = new Prey(earthworm, 1, 0.5);
    go(stuck, 30);
    expect(stuck.mood).toBe('thrashes');
    // As fast as the world has it.
    const quick = new Prey(earthworm, 1, 0.5);
    go(quick, 3.2, { ...OPEN, reacts: 1 });
    expect(quick.mood).toBe('flees');
  });

  it('rests at the end of its tunnel, gets its strength back there, and is gone if it is left alone', () => {
    const prey = new Prey(earthworm, 1, 0);
    prey.bite(60, 20);
    go(prey, 8 / TEMPO, OPEN);
    go(prey, 0.2, THERE);
    expect([prey.mood, Math.round(prey.health)]).toEqual(['rests', earthworm.health - 60]);
    go(prey, 13, THERE);
    expect(prey.health).toBeGreaterThan(earthworm.health - 60);
    prey.bite(5, 20);
    expect(prey.mood).toBe('rests');
    go(prey, earthworm.rests - 1, THERE);
    expect(prey.mood).toBe('rests');
    go(prey, 2, THERE);
    expect(prey.mood).toBe('away');
  });

  it('is brought down once, wherever it is, and what is dead feels nothing', () => {
    const prey = new Prey(earthworm, 1.5, 0);
    expect(prey.most).toBe(Math.round(earthworm.health * 1.5));
    prey.bite(1e4, 20);
    expect([prey.mood, prey.health, prey.wild]).toEqual(['dead', 0, 0]);
    prey.bite(5, 20);
    go(prey, 200, THERE);
    expect(prey.mood).toBe('dead');
  });
});

describe('where it was bitten', () => {
  it('is kept with every bite, and one that can’t have been is taken back', () => {
    const prey = new Prey(earthworm, 1, 0);
    prey.bite(12, 5);
    prey.bite(4, 5);
    prey.bite(9, 40);
    expect([...prey.wounds]).toEqual([[5, 16], [40, 9]]);
    prey.unbite(9, 40);
    expect([prey.wounds.get(40), prey.health]).toEqual([0, prey.most - 16]);
  });
});

describe('the tunnel it gets away through', () => {
  const HEAD = world(120_000, -80_000), LONG = 29, SIZES = [0.8, 1, 1.67], WIDE = wideFor(1);
  const lands: Readonly<Record<string, (at: WorldPoint) => number>> = {
    level: () => 500,
    uphill: ({ wz }) => 500 + (wz + 80_000) * 0.45,
    downhill: ({ wz }) => 500 - (wz + 80_000) * 0.45,
    aslope: ({ wx }) => 500 + (wx - 120_000) * 0.4,
    lumpy: ({ wx, wz }) => 500 + 0.4 * Math.sin(wx * 0.9) * Math.cos(wz * 0.7),
  };
  const ground = (heightAt: (at: WorldPoint) => number, more: Partial<BurrowGround> = {}): BurrowGround => ({ baseHeight: heightAt, heightAt, roomAt: () => true, taken: () => false, ...more });
  const nestOf = ({ at, plan }: BurrowPlan, heightAt: (at: WorldPoint) => number): Nest => {
    const nest = new Nest(at, 0, 0, 0, plan);
    nest.base = heightAt(at);
    return nest;
  };

  it('is as wide as the worm at its thickest and a little more, and far narrower than it was', () => {
    for (const size of SIZES) expect(wideFor(size) - WORM_THICKEST * size).toBeCloseTo(BURROW.spare, 9);
    // 1.15 cm up to v3.0.51, for every worm.
    expect(WIDE).toBeLessThan(1.15 / 2);
    expect(wideFor(1.67)).toBeLessThan(0.8);
  });

  for (const [name, heightAt] of Object.entries(lands)) it(`is under the ground but at its hole, right before its head, and has a floor all along, ${name}`, () => {
    for (let seed = 0; seed < 6; seed += 1) {
      const made = planBurrow({ at: HEAD, heading: seed }, LONG, BURROW.most, WIDE, seed, ground(heightAt))!, { at, plan } = made, nest = nestOf(made, heightAt), [{ points }] = plan.tunnels;
      expect(Math.hypot(at.wx - HEAD.wx, at.wz - HEAD.wz)).toBeLessThan(2);
      let far = 0;
      points.forEach((p, i) => {
        if (i < 2) return;
        far += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y, p.z - points[i - 1].z);
        const here = world(at.wx + p.x, at.wz + p.z), under = heightAt(here) - (nest.base + p.y);
        // Past its slanting mouth there is soil over it.
        if (far > 6) expect(under, `${name} ${seed} ${far}`).toBeGreaterThan(WIDE + 0.4);
        const floor = nest.floorUnder(here.wx, nest.base + p.y, here.wz, heightAt(here));
        expect(floor, `${name} ${seed} ${far}`).not.toBeNull();
        if (far > 7) expect(Math.abs(nest.base + p.y - floor! - WIDE)).toBeLessThan(0.45);
      });
      expect(far).toBeGreaterThan(LONG * 0.8);
      // Nothing but the tunnel: no hollow at its end.
      expect(plan.rooms).toEqual([]);
    }
  });

  it('is the same for the same worm, keeps out of a nest, and looks elsewhere when something stands there', () => {
    const at = (more: Partial<BurrowGround> = {}): BurrowPlan | null => planBurrow({ at: HEAD, heading: 0 }, LONG, BURROW.most, WIDE, 3, ground(lands.level, more)), plain = at()!;
    expect(at()).toEqual(plain);
    const nest = (p: WorldPoint): boolean => Math.hypot(p.wx - HEAD.wx, p.wz - (HEAD.wz + 22)) < 12, round = at({ taken: nest })!;
    for (const p of round.plan.tunnels[0].points) expect(nest(world(round.at.wx + p.x, round.at.wz + p.z))).toBe(false);
    const stone = (p: WorldPoint): boolean => Math.hypot(p.wx - plain.at.wx, p.wz - plain.at.wz) > 2;
    expect(stone(at({ roomAt: stone })!.at)).toBe(true);
    expect(at({ roomAt: () => false })).toBeNull();
  });

  it('is there no farther than it is dug, and ends there in the round', () => {
    const made = planBurrow({ at: HEAD, heading: 0 }, LONG, BURROW.most, WIDE, 3, ground(lands.level))!, nest = nestOf(made, lands.level), [{ points }] = made.plan.tunnels, dug = 9;
    nest.hollow.openTo(BEYOND + dug);
    let far = 0, last = 0;
    for (let i = 2; i < points.length; i += 1) {
      far += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y, points[i].z - points[i - 1].z);
      const { x, y, z } = points[i], out = nest.outside(nest.at.wx + x, nest.base + y, nest.at.wz + z);
      if (far < dug) expect(out).toBeLessThan(0);
      // Past its head by no more than it is wide.
      if (far > dug + WIDE + 0.1) expect(out, `${far}`).toBeGreaterThan(0);
      if (out < 0) last = far;
    }
    expect(last).toBeGreaterThan(dug - 1);
    nest.hollow.openTo(Infinity);
    expect(nest.outside(nest.at.wx + points[points.length - 1].x, nest.base + points[points.length - 1].y, nest.at.wz + points[points.length - 1].z)).toBeLessThan(0);
  });

  const all = <T,>(work: Generator<undefined, T>, step: () => void = () => {}): T => {
    for (;;) {
      const { done, value } = work.next();
      step();
      if (done === true) return value;
    }
  };
  const wallsOf = (made: BurrowPlan, heightAt: (at: WorldPoint) => number, only?: Stretch): Skin => {
    const nest = nestOf(made, heightAt);
    return all(skinning(nest.hollow, (x, z) => heightAt(world(made.at.wx + x, made.at.wz + z)) - nest.base, nest.plan.mouths[0].radius * BURROW.dots, only));
  };

  it('has walls that grow with it, stretch by stretch: what is drawn is where the hollow is, however far that goes', () => {
    const made = planBurrow({ at: HEAD, heading: 0 }, LONG, BURROW.most, WIDE, 3, ground(lands.lumpy))!, nest = nestOf(made, lands.lumpy), step = WIDE * BURROW.dots, [{ points, radii }] = made.plan.tunnels, stretches = stretchesOf(points, radii, BURROW.stretch);
    expect(stretches.length).toBeGreaterThan(4);
    const skins = stretches.map(({ only }) => wallsOf(made, lands.lumpy, only)), bores = skins.map((skin) => all(Bore.making(skin, points, radii))), long = stretches.at(-1)!.to;
    for (const { lumps } of skins) expect(lumps.reduce((n, l) => n + l.index.length / 3, 0)).toBeLessThan(5_000);
    for (const dug of [0, 0.5, 4, 4.3, 12, BURROW.stretch - BEYOND, 20, 47, long - 3 * WIDE - BEYOND]) {
      nest.hollow.openTo(BEYOND + dug);
      let worst = 0, checked = 0, moved = 0;
      for (const bore of bores) {
        const { shown, to, from } = bore.cut(BEYOND + dug, step), { position, normal, lumps } = bore.skin, n = v3();
        moved += to - from;
        lumps.forEach(({ index }, k) => {
          for (let i = 0; i < shown[k]; i += 7) {
            const o = index[i] * 3, x = position[o], y = position[o + 1], z = position[o + 2];
            // Round the hole the ground itself is part of it.
            if (y > -2) continue;
            checked += 1;
            worst = Math.max(worst, Math.abs(nest.hollow.distance(x, y, z, n)));
            expect(Math.hypot(normal[o], normal[o + 1], normal[o + 2])).toBeGreaterThan(0.5);
          }
        });
      }
      if (dug === 4.3) expect(moved).toBeLessThan(500);
      expect(worst, `dug ${dug}`).toBeLessThan(0.2);
      if (dug >= 12) expect(checked).toBeGreaterThan(100);
    }
    // All of it, exactly as it was laid out.
    bores.forEach((bore, i) => {
      bore.cut(Infinity, step);
      expect([...bore.skin.position].reduce((s, v) => s + v, 0)).toBeCloseTo([...skins[i].position].reduce((s, v) => s + v, 0), 1);
    });
  }, 60_000);

  it('has no gap where one stretch of its walls meets the next, and nothing twice', () => {
    for (const seed of [3, 8]) {
      const made = planBurrow({ at: HEAD, heading: 0 }, LONG, BURROW.most, WIDE, seed, ground(lands.lumpy))!, [{ points, radii }] = made.plan.tunnels, name = (p: Float32Array, c: number): string => [0, 1, 2].map((k) => p[c * 3 + k].toFixed(4)).join();
      const facesOf = ({ position, lumps }: Skin): string[] => lumps.flatMap(({ index }) => Array.from({ length: index.length / 3 }, (_, t) => [0, 1, 2].map((k) => name(position, index[t * 3 + k])).sort().join('|')));
      const whole = facesOf(wallsOf(made, lands.lumpy)).sort(), pieces = stretchesOf(points, radii, BURROW.stretch).flatMap(({ only }) => facesOf(wallsOf(made, lands.lumpy, only))).sort();
      expect(pieces.length).toBe(whole.length);
      expect(pieces).toEqual(whole);
    }
  });

  it('goes a long way, by one heading after another, and never through itself, too near the ground or round a corner it can’t bend round', () => {
    const plans = Array.from({ length: 12 }, (_, seed) => planBurrow({ at: HEAD, heading: seed }, LONG, BURROW.most, WIDE, seed, ground(lands.aslope))!), longs: number[] = [];
    for (const made of plans) {
      const [{ points }] = made.plan.tunnels, nest = nestOf(made, lands.aslope), on: { p: Vec3; far: number }[] = [];
      let far = 0;
      points.slice(1).forEach((p, i, line) => {
        if (i > 0) far += Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y, p.z - line[i - 1].z);
        on.push({ p, far });
      });
      longs.push(far);
      for (const { p, far: a } of on) for (const { p: q, far: b } of on) if (b - a > 4 * WIDE + 8) expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), `${a} ${b}`).toBeGreaterThan(2 * WIDE + 0.8);
      for (let i = 2; i + 1 < on.length; i += 1) {
        const [a, b, c] = [on[i - 1], on[i], on[i + 1]], turn = Math.abs(Math.atan2(c.p.x - b.p.x, c.p.z - b.p.z) - Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z)), turned = Math.min(turn, Math.PI * 2 - turn);
        expect((c.far - a.far) / 2 / Math.max(1e-6, turned), `${b.far}`).toBeGreaterThan(6);
        if (b.far > 14) expect(Math.abs(c.p.y - b.p.y) / (c.far - b.far)).toBeLessThan(0.75);
      }
      expect(nest.plan.rooms).toEqual([]);
    }
    // It is four or five times as long as the worm, and no two are alike.
    expect(longs.filter((l) => l > 110).length).toBeGreaterThan(9);
    const ends = plans.map(({ plan }) => plan.tunnels[0].points.at(-1)!);
    expect(new Set(ends.map((p) => `${Math.round(p.x / 10)},${Math.round(p.z / 10)}`)).size).toBeGreaterThan(8);
  });

  it('feels what it can’t dig through before it is there, turns off, and ends where there is no way on', () => {
    const lay = (more: Partial<BurrowGround>, seed = 3): Vec3[] | null => {
      const made = planBurrow({ at: HEAD, heading: 0 }, LONG, BURROW.most, WIDE, seed, ground(lands.level, more));
      return made === null ? null : made.plan.tunnels[0].points.map((p) => v3(p.x + made.at.wx, p.y + lands.level(made.at), p.z + made.at.wz));
    }, free = lay({})!, inWay = free[Math.floor(free.length * 0.5)];
    // A boulder right on its way.
    const boulder = (at: WorldPoint, height: number, near: number): boolean => Math.hypot(at.wx - inWay.x, height - inWay.y, at.wz - inWay.z) - 5 < near, round = lay({ solid: boulder })!;
    expect(round).not.toEqual(free);
    for (const p of round.slice(12)) expect(Math.hypot(p.x - inWay.x, p.y - inWay.y, p.z - inWay.z)).toBeGreaterThan(5 + WIDE);
    expect(round.length).toBeGreaterThan(30);
    // The beach on one side of it: it stays off the wet sand, and over it.
    const beach = ({ wx }: WorldPoint): number => 8 - Math.max(0, wx - HEAD.wx) * 0.12;
    for (let seed = 0; seed < 8; seed += 1) {
      const made = planBurrow({ at: HEAD, heading: 1.2 }, LONG, BURROW.most, WIDE, seed, { ...ground(beach), wet: 1.4 });
      for (const p of made?.plan.tunnels[0].points.slice(1) ?? []) expect(p.y + beach(made!.at) - WIDE).toBeGreaterThan(1.39);
    }
    // Shut in on all sides, it has room for itself or digs none at all.
    const pen = (r: number) => (p: WorldPoint): boolean => Math.hypot(p.wx - HEAD.wx, p.wz - HEAD.wz) > r;
    expect(lay({ taken: pen(9) })).toBeNull();
    const short = lay({ taken: pen(26) });
    if (short !== null) for (const p of short.slice(1)) expect(pen(26)(world(p.x, p.z))).toBe(false);
  });

  it('lets every ant in and through, a grown flyer too, to its end and out again', () => {
    for (const kind of ANT_KIND_IDS) for (const size of SIZES) {
      const wide = wideFor(size), made = planBurrow({ at: HEAD, heading: 0.4 }, LONG, BURROW.most, wide, 5, ground(lands.lumpy))!, nest = nestOf(made, lands.lumpy), surface = new CombinedSurface({ heightAt: lands.lumpy, burrow: nest }, null), [{ points }] = made.plan.tunnels;
      const line = points.slice(2).map((p) => v3(made.at.wx + p.x, nest.base + p.y - wide, made.at.wz + p.z)), outside = points[0], from = world(made.at.wx + outside.x, made.at.wz + outside.z), body = newBody(kind, from, lands.lumpy(from));
      const walk = (way: readonly { x: number; y: number; z: number }[]): number => {
        let seconds = 0;
        for (const to of way) {
          for (let i = 0; Math.hypot(to.x - body.at.wx, to.z - body.at.wz, to.y - body.height) > wide * 1.2; i += 1) {
            if (i > 600) return Infinity;
            seconds += 1 / 60;
            const look = normalize(v3(to.x - body.at.wx, to.y - body.height, to.z - body.at.wz)), right = normalize(cross(v3(), look, body.up));
            stepAnt(body, { ...STILL, moveY: 1, look, right, pace: MARCH }, surface, DEFAULT_SETTINGS, 1 / 60);
          }
        }
        return seconds;
      };
      expect(walk(line), `${kind} into ${size}`).toBeLessThan(25);
      expect(nest.holds(body.at.wx, body.height + 0.1, body.at.wz, lands.lumpy(body.at)), `${kind} ${size}`).toBe(true);
      expect(walk([...line].reverse()), `${kind} out of ${size}`).toBeLessThan(25);
      expect(bodyLength(kind, DEFAULT_SETTINGS)).toBeLessThan(2 * wide + 0.1);
    }
  });

  it('is kept by the host as a line, and dug again the same', () => {
    const made = planBurrow({ at: HEAD, heading: 0 }, LONG, BURROW.most, WIDE, 3, ground(lands.lumpy))!, base = lands.lumpy(made.at), state = readTunnel(JSON.parse(JSON.stringify(tunnelOf(made, base, 21))))!, again = burrowFrom(state, lands.lumpy);
    expect(state.dug).toBe(21);
    expect(again.plan.mouths[0].radius).toBeCloseTo(WIDE, 2);
    made.plan.tunnels[0].points.forEach((p, i) => {
      const q = again.plan.tunnels[0].points[i];
      expect(Math.hypot(p.x + made.at.wx - q.x - again.at.wx, p.y - q.y, p.z + made.at.wz - q.z - again.at.wz)).toBeLessThan(0.15);
    });
    expect(JSON.stringify(state).length).toBeLessThan(1500);
    for (const bad of [null, {}, { ...state, wide: 0 }, { ...state, line: [1, 2] }, { ...state, line: [...state.line.slice(0, 3), 1e6, 0, 0, 0, 0, 0] }, { ...state, dug: -1 }]) expect(readTunnel(bad)).toBeNull();
  });

  it('is as wide as what goes on in it: however the worm squirms, it stays between its walls', () => {
    for (const size of SIZES) {
      const wide = wideFor(size), crawl = new Crawl(size, 0.3, () => 500), deep = 8, floor = 500 - deep - wide;
      let aside = 0, high = 0, low = Infinity, moved = 0;
      const was = new Float64Array(WORM.joints);
      for (let i = 0; i < 900; i += 1) {
        const z = HEAD.wz + Math.min(40, i * 0.06), hurt = i > 720;
        crawl.step({ at: world(HEAD.wx, z), height: floor, heading: 0, alarmed: false, here: true, tunnel: true, wide, wild: hurt ? 0.32 : 0, tempo: 0.4 }, 1 / 60);
        if (i <= 760) continue;
        for (let k = 3; k < WORM.joints - 3; k += 1) {
          aside = Math.max(aside, Math.abs(crawl.x[k] - HEAD.wx) + crawl.r[k]);
          high = Math.max(high, crawl.y[k] + crawl.r[k]);
          low = Math.min(low, crawl.y[k] - crawl.r[k]);
          moved = Math.max(moved, Math.abs(crawl.x[k] - was[k]));
          was[k] = crawl.x[k];
        }
      }
      expect(aside, `size ${size}`).toBeLessThan(wide + 0.02);
      expect(aside).toBeGreaterThan(wide - 0.12);
      expect(high).toBeLessThan(floor + 2 * wide + 0.02);
      // Its belly gives a little.
      expect(low).toBeGreaterThan(floor - 0.12 * wide);
      expect(moved).toBeGreaterThan(0.001);
    }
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
  const NAME = insectName('earthworm', 9, -4, 1), who = beingOf(WORLD_SEED, NAME, 0, DEFAULT_SETTINGS)!, meat = mostIn(NAME, who.size);
  const kept = () => ({ id: 'p1', life: newLife('Her', 'worker'), ateAt: -Infinity });
  const keeper = () => {
    const heard: Happened[] = [], all = new Keeper({ happened: (h: Happened) => heard.push(h), source: () => undefined, tell: () => undefined } as unknown as ConstructorParameters<typeof Keeper>[0]);
    return { all, heard };
  };

  it('is what there is to learn from it, once for each, and something to eat that spoils', () => {
    const { all } = keeper(), her = kept();
    expect(all.fell(her as never, who, 1000)).toBeCloseTo(xpOf(who));
    expect(all.fell(her as never, who, 2000)).toBeNull();
    expect(all.stock.left(NAME, 3000)).toBeCloseTo(meat, 1);
    her.life.food = 0.4;
    all.serve(her as never, { ask: 'eat', from: NAME }, 5000, 5000, () => true);
    expect(her.life.food).toBeGreaterThan(0.5);
    expect(all.stock.left(NAME, 5000)).toBeLessThan(meat - 1);
    expect(all.stock.left(NAME, 5000 + (FOODS.meat.lastsMinutes! + 1) * 60_000)).toBe(0);
    // Only what can be fought.
    const fly = insectName('housefly', 1, 1, 0);
    expect(all.fell(her as never, beingOf(WORLD_SEED, fly, 0, DEFAULT_SETTINGS)!, 1000)).toBeNull();
    expect(all.stock.left(fly, 1000)).toBe(0);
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
    expect(insectParts(NAME)).toEqual({ species: 'earthworm', cx: 9, cz: -4, n: 1 });
    expect(insectParts('s:dew:1.2.0')).toBeNull();
    const place = placeOf(NAME, 1)!;
    expect(Math.hypot(place.wx - 9.5 * 1600, place.wz + 3.5 * 1600)).toBe(0);
    // Which one it was, and never how strong or how big: what a phone says of that isn't even read.
    expect(readAsk({ ask: 'fell', prey: NAME, generation: 2, size: 19, level: 150 })).toEqual({ ask: 'fell', prey: NAME, generation: 2 });
    expect(readAsk({ ask: 'fell', prey: NAME })).toEqual({ ask: 'fell', prey: NAME, generation: 0 });
    for (const bad of [{ prey: NAME, generation: -1 }, { prey: NAME, generation: 1.5 }, { prey: 'n:0' }, {}]) expect(readAsk({ ask: 'fell', ...bad })).toBeNull();
    const lives = { ask: 'lives', prey: NAME, generation: 1, left: 0.4, gone: true };
    expect(readAsk(lives)).toEqual(lives);
    for (const bad of [{ left: -0.1 }, { left: 2 }, { left: 'x' }, { prey: 'n:0' }, { generation: 'x' }]) expect(readAsk({ ...lives, ...bad })).toBeNull();
    expect(readAsk({ ask: 'eat', from: NAME })).toEqual({ ask: 'eat', from: NAME });
    expect(readHappened({ what: 'felled', who: 'p1', prey: NAME, xp: 96 })).not.toBeNull();
    expect([isPrey('earthworm'), isPrey('toString')]).toEqual([true, false]);
  });
});
