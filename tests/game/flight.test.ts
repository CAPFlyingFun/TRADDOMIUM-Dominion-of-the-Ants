/** ONE FLIGHT FOR ALL (`ants/air.ts`, `data/flight.json`): the Flyer ant flies to the last digit as she did before, a housefly is quicker and nimbler by its numbers alone, and what the table can say of somebody else counts too. */
import { describe, expect, it } from 'vitest';
import { CREATURE_SPECIES } from '../../src/engine/creatures/species';
import { mulberry32 } from '../../src/engine/world/random';
import { FLIERS, FLYER, type Flier, type Mover } from '../../src/game/ants/flight';
import { topSpeedOf } from '../../src/game/ants/kinds';
import { isFlying, stepAnt } from '../../src/game/ants/motion';
import { tossed } from '../../src/game/ants/notes';
import type { AntBody, AntIntent } from '../../src/game/ants/body';
import { newBody } from '../../src/game/ants/body';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { world } from '../../src/engine/world/coords';
import { camera, FRAMES, pebble, place, push, rod, slab, Walker, type Place } from './antsWorlds';
import { stepBefore } from './fixtures/flyerBefore';

const open = (): Place => place([]);
/** Somewhere with all there is to fly into: lumps, a stem, a wall, a ceiling and a pond. */
const full = (): Place => place([pebble(6, 1, 9, 3, 2, 3), rod(-8, 0, 12, -7, 30, 13, 0.6), slab(0, 20, 40, 30, 20, 1), slab(20, 14, 5, 12, 0.5, 12)], (x, z) => 0.6 * Math.sin(x / 7) + 0.4 * Math.cos(z / 5), (x) => (x < -30 ? 0.5 : null));
const fly = FLIERS.housefly, FLY: Mover = { length: 0.65, flight: fly };
const numbers = (b: AntBody): number[] => [b.at.wx, b.at.wz, b.height, b.up.x, b.up.y, b.up.z, b.forward.x, b.forward.y, b.forward.z, b.velocity.x, b.velocity.y, b.velocity.z, b.speed, b.stamina, b.travelled];

describe('the Flyer ant flies as she always has', () => {
  /** What a thumb might do: pushes, looks, climbs, dives, tilts the phone, folds her wings and opens them again. */
  function thumb(seed: number, dt: number): () => AntIntent {
    const roll = mulberry32(seed);
    let now = push(0, 0, { fly: true }), left = 0.2, yaw = 0, turns = 0;
    return () => {
      yaw += turns * dt;
      const wish = { ...now, ...camera(yaw, 0.35) };
      now = { ...now, fly: false, jump: false };
      if ((left -= dt) > 0) return wish;
      left = 0.1 + roll() * 1.2;
      turns = roll() < 0.5 ? 0 : (roll() - 0.5) * 6;
      const a = roll() * Math.PI * 2, far = roll() < 0.2 ? 0 : 0.3 + 0.7 * roll();
      now = push(Math.cos(a) * far, Math.sin(a) * far, { lift: roll() < 0.4 ? 0 : roll() * 2 - 1, yoke: roll() < 0.2, fly: roll() < 0.18, jump: roll() < 0.05, pace: 1 + roll() * 4 });
      return wish;
    };
  }

  for (const dt of FRAMES) it(`the same numbers in every frame, in ${Math.round(1 / dt)} of them a second`, () => {
    let aloft = 0, down = 0, turned = 0;
    for (const [seed, growth, stamina, burden] of [[1, 1, 1, 0], [2, 1, 0.05, 0], [3, 0.7, 1, 0.4], [4, 1, 0.6, 0], [5, 0.85, 0.02, 0.8], [6, 1, 1, 0]] as const) {
      const of = (): AntBody => Object.assign(newBody('flyer', world(2_000_000, 1_000_000), 0.6), { growth, stamina, burden }), now = of(), was = of(), wishes = thumb(seed, dt), a = full(), b = full();
      for (let t = 0; t < 40; t += dt) {
        const wish = wishes();
        stepAnt(now, wish, a.surface, DEFAULT_SETTINGS, dt);
        stepBefore(was, wish, b.surface, DEFAULT_SETTINGS, dt);
        // Not nearly: the very same.
        if (now.mode !== was.mode || now.spent !== was.spent || numbers(now).some((n, i) => n !== numbers(was)[i])) expect.fail(`seed ${seed} at ${t.toFixed(2)} s: ${numbers(now).join(' ')} and not ${numbers(was).join(' ')}`);
        if (isFlying(now)) aloft += dt;
        else if (now.mode !== 'air') down += dt;
        turned = Math.max(turned, now.speed);
      }
    }
    // She really did all of it.
    expect(aloft).toBeGreaterThan(60);
    expect(down).toBeGreaterThan(20);
    expect(turned).toBeGreaterThan(DEFAULT_SETTINGS.flightSpeed);
  });
});

/** In the air over flat ground, standing there. */
function up(as: Mover | undefined, where = open(), dt = 1 / 60): Walker {
  const w = new Walker(where, as === undefined ? 'flyer' : 'worker', 0, 0, 0, DEFAULT_SETTINGS, as);
  w.step(push(0, 0, { fly: true }), dt);
  return w.run(push(0, 0, { lift: 0.5 }), 1, dt).run(push(0, 0), 1.5, dt);
}
/** s until it goes at that share of its flying speed. */
function soon(w: Walker, share: number, top: number, dt = 1 / 60): number {
  let t = 0;
  for (; w.body.speed < share * top && t < 9; t += dt) w.step(push(0, 1), dt);
  return t;
}

describe('a housefly', () => {
  it('has real numbers as its basis, and is slower than a real one', () => {
    const { flight, massMg } = CREATURE_SPECIES.housefly;
    expect(fly.weighs).toBe(massMg);
    expect(fly.speed).toBeLessThan((flight?.cruiseMmS ?? 0) / 10);
    expect(fly.speed * fly.climbs).toBeCloseTo((flight?.climbMmS ?? 0) / 10, 6);
    expect(fly.whirls).toBeLessThan(flight?.turnRadSAir ?? 0);
    // Faster than her own fastest wings, or going about as one would be no fun.
    expect(fly.speed).toBeGreaterThan(DEFAULT_SETTINGS.flightSpeed);
  });

  for (const dt of FRAMES) it(`is off at once, darts, stops and turns on the spot, in ${Math.round(1 / dt)} frames a second`, () => {
    const w = new Walker(open(), 'worker', 0, 0, 0, DEFAULT_SETTINGS, FLY);
    w.step(push(0, 0, { fly: true }), dt);
    w.run(push(0, 0), 0.2, dt);
    expect(isFlying(w.body)).toBe(true);
    expect(w.y).toBeGreaterThan(2);
    // Hands off it stands in the air.
    w.run(push(0, 0), 1, dt);
    const high = w.y;
    w.run(push(0, 0), 2, dt);
    expect(Math.abs(w.y - high)).toBeLessThan(0.3);
    expect(w.body.speed).toBeLessThan(0.5);
    const quick = soon(w, 0.9, fly.speed, dt);
    expect(quick).toBeLessThan(0.4);
    expect(quick).toBeLessThan(0.45 * soon(up(undefined, open(), dt), 0.9, DEFAULT_SETTINGS.flightSpeed, dt));
    // The other way.
    let round = 0;
    for (; w.body.forward.z > -0.9 && round < 3; round += dt) w.step(push(0, -1), dt);
    expect(round).toBeLessThan(0.36);
    w.run(push(0, 0), 0.8, dt);
    expect(w.body.speed).toBeLessThan(3);
    expect(w.seen.overspeed).toBeLessThan(1);
  });

  it('climbs, comes down by itself when told to land, and sits on whatever is there: the ground, a stem, a wall, and a ceiling', () => {
    const dt = 1 / 60, w = up(FLY), from = w.y;
    w.run(push(0, 0, { lift: 1 }), 1, dt);
    expect(w.y - from).toBeGreaterThan(45);
    expect(w.y - from).toBeLessThan(61);
    w.step(push(0, 0, { fly: true }), dt);
    w.run(push(0, 0), 0.5, dt);
    // On its wings, and not in a fall.
    expect(isFlying(w.body)).toBe(true);
    w.run(push(0, 0), 2, dt);
    expect(w.body.mode).toBe('surface');
    expect(w.y).toBeCloseTo(0, 1);
    // Up again on the way down: it has changed its mind.
    const other = up(FLY);
    other.step(push(0, 0, { fly: true }), dt);
    other.run(push(0, 0, { lift: 1 }), 0.3, dt).run(push(0, 0), 3, dt);
    expect(isFlying(other.body)).toBe(true);
    const wall = place([slab(0, 30, 40, 40, 40, 1)]), at = up(FLY, wall);
    at.run(push(0, 1), 2, dt).run(push(0, 0), 0.5, dt);
    expect(at.body.mode).toBe('surface');
    expect(at.body.up.z).toBeLessThan(-0.95);
    const under = up(FLY, place([slab(0, 60, 0, 40, 1, 40)]));
    under.run(push(0, 0, { lift: 1 }), 2, dt).run(push(0, 0), 0.6, dt);
    expect(under.body.mode).toBe('surface');
    expect(under.body.up.y).toBeLessThan(-0.95);
    const stem = up(FLY, place([rod(0, 0, 30, 0, 80, 30, 0.8)]));
    stem.run(push(0, 1), 1, dt).run(push(0, 0), 0.5, dt);
    expect(stem.body.mode).toBe('surface');
    expect(Math.abs(stem.body.up.y)).toBeLessThan(0.3);
  });

  it('walks when it has landed, at its own pace, and rests as it does', () => {
    const dt = 1 / 60, w = new Walker(open(), 'worker', 0, 0, 0, DEFAULT_SETTINGS, FLY);
    w.body.stamina = 0.2;
    w.run(push(0, 1, { pace: 5 }), 3, dt);
    expect(w.body.speed).toBeCloseTo(fly.walks, 1);
    expect(w.z).toBeGreaterThan(fly.walks * 2.7);
    expect(w.body.stamina).toBeGreaterThan(0.2);
    expect(w.seen.gap).toBeLessThan(0.05);
    // And hops for nobody.
    w.step(push(0, 0, { jump: true }), dt);
    expect(w.body.mode).toBe('surface');
  });

  it('gets out of breath as the table says, glides down then, and is up again only with its second wind', () => {
    const dt = 1 / 30, w = up(FLY, open(), dt), before = w.body.stamina;
    w.run(push(0, 1), 3, dt);
    expect(before - w.body.stamina).toBeCloseTo(3 / fly.lasts, 3);
    w.run(push(0, 1, { lift: 1 }), 3, dt);
    w.body.stamina = 0.01;
    w.run(push(0, 1), 1.5, dt);
    expect(w.body.spent).toBe(true);
    const high = w.y;
    w.run(push(0, 1, { lift: 1 }), 1, dt);
    expect(w.y).toBeLessThan(high - 0.5 * fly.glideSinks * fly.speed);
    expect(w.body.speed).toBeLessThan(0.7 * fly.speed);
    w.run(push(0, 0), 12, dt);
    expect(w.body.mode).toBe('surface');
    w.body.stamina = 0.01;
    w.step(push(0, 0, { fly: true }), dt);
    expect(w.body.mode).toBe('surface');
    w.run(push(0, 0), 20, dt);
    w.step(push(0, 0, { fly: true }), dt);
    expect(isFlying(w.body)).toBe(true);
  });

  it('thrown or struck down in the air it falls like the light thing it is, and its wings catch it', () => {
    const dt = 1 / 60, w = up(FLY);
    w.run(push(0, 0, { lift: 1 }), 3, dt);
    tossed(w.body);
    w.run(push(0, 0), 0.5, dt);
    expect(isFlying(w.body)).toBe(false);
    expect(-w.body.velocity.y).toBeGreaterThan(100);
    expect(-w.body.velocity.y).toBeLessThan(600);
    w.step(push(0, 0, { fly: true }), dt);
    expect(isFlying(w.body)).toBe(true);
  });
});

describe('what the table can say of whoever comes next', () => {
  const as = (more: Partial<Flier>): Mover => ({ length: 1, flight: { ...fly, ...more } }), dt = 1 / 60;

  it('speed and nimbleness are two things', () => {
    const slow = up(as({ speed: 40 })), calm = up(as({ turns: 2 }));
    expect(slow.run(push(0, 1), 2, dt).body.speed).toBeCloseTo(40, 0);
    expect(calm.run(push(0, 1), 2, dt).body.speed).toBeCloseTo(fly.speed, 0);
    const round = (w: Walker): number => {
      let t = 0;
      for (; w.body.forward.z > -0.9 && t < 5; t += dt) w.step(push(0, -1), dt);
      return t;
    };
    const a = round(slow), b = round(calm);
    expect(a).toBeLessThan(0.36);
    expect(b).toBeGreaterThan(4 * a);
  });

  it('one that can’t hover goes on, and one that can fly backward keeps its face to the front', () => {
    const on = up(as({ hovers: false, drifts: 0.3 }));
    on.run(push(0, 1), 1, dt).run(push(0, 0), 3, dt);
    expect(Math.hypot(on.body.velocity.x, on.body.velocity.z)).toBeCloseTo(0.3 * fly.speed, 0);
    const back = up(as({ backs: true })), from = back.z;
    back.run(push(0, -1), 1, dt);
    expect(back.z).toBeLessThan(from - 50);
    expect(back.body.forward.z).toBeGreaterThan(0.8);
  });

  it('the host’s measure of how fast somebody can be goes by it', () => {
    expect(topSpeedOf({ kind: 'worker', growth: 1, as: FLY }, DEFAULT_SETTINGS)).toBeCloseTo(fly.speed * fly.dives, 6);
    expect(topSpeedOf('flyer', DEFAULT_SETTINGS)).toBeCloseTo(DEFAULT_SETTINGS.flightSpeed * FLYER.dives, 6);
  });
});
