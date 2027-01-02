/** GOING ABOUT AS A HOUSEFLY, on her own phone (`control/Flown.ts`, `companions/OnWings.ts`): off, along, up, down, onto whatever is there and on by foot; it eats what is right there; it gets out of breath; and it is its own fly again when she lets go. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Behaviour } from '../../src/engine/creatures/state';
import { world } from '../../src/engine/world/coords';
import { FLIERS } from '../../src/game/ants/flight';
import { isFlying } from '../../src/game/ants/motion';
import { asksFor, isRideable, lengthOf, RIDE, whyNotRide } from '../../src/game/control/ride';
import { SITTING } from '../../src/game/insects/wild';
import { rod } from './antsWorlds';
import { clearInsects, DT, GROUND, makeBodies } from './companionsRig';
import { apart, as, idle, push, type As } from './flownRig';

beforeAll(makeBodies, 120_000);
afterEach(clearInsects);
const LONG = 120_000, FLY = FLIERS.housefly;

const how = ({ fly }: As): Behaviour => fly.c.behaviour;

describe('which of them', () => {
  it('a housefly can be gone about as, and nobody sits on it yet, though it is written down that one day somebody will', () => {
    expect([isRideable('housefly', 'steer'), isRideable('housefly', 'ride'), isRideable('aphid', 'steer'), isRideable('earthworm', 'steer')]).toEqual([true, false, false, false]);
    expect(asksFor('housefly')).toContain('steer');
    expect(asksFor('housefly')).not.toContain('ride');
    expect(lengthOf('housefly', 1)).toBeCloseTo(0.65, 6);
    const ask = { how: 'steer' as const, kind: 'flyer' as const, species: 'housefly', size: 1, name: 'Zip', length: 0.8, far: 300, isDown: false, may: true, by: null, settings: { transportWeights: 0 } };
    expect(whyNotRide(ask)).toBe('');
    expect(whyNotRide({ ...ask, how: 'ride', kind: 'worker', far: 1 })).toBe('Zip can’t be ridden');
  });
});

describe('as a housefly', () => {
  it('takes off, flies where the thumb points, hovers, climbs and sinks, lands, and walks on', async () => {
    const r = await as(), { fly } = r, from = fly.at;
    expect([r.mount.body.mode, how(r)]).toEqual(['surface', 'idle']);
    r.goes(0.1, idle({ fly: true }));
    expect([isFlying(r.mount.body), how(r)]).toEqual([true, 'takeoff']);
    r.goes(0.6);
    expect(how(r)).toBe('fly');
    r.goes(1.5, push(1));
    expect(Math.atan2(fly.at.wx - from.wx, fly.at.wz - from.wz)).toBeCloseTo(1, 1);
    expect(apart(fly.at, from)).toBeGreaterThan(0.8 * 1.5 * FLY.speed);
    expect(r.mount.body.speed).toBeCloseTo(FLY.speed, 0);
    // What is drawn is what the camera goes by.
    expect([fly.c.at, fly.c.height]).toEqual([r.mount.body.at, r.mount.body.height]);
    expect(Math.cos(fly.c.heading - 1)).toBeGreaterThan(0.99);
    r.goes(1);
    const at = fly.at, high = fly.height;
    r.goes(4);
    expect([apart(fly.at, at) < 0.5, Math.abs(fly.height - high) < 0.3]).toEqual([true, true]);
    r.goes(1, idle({ lift: 1 }));
    expect(fly.height - high).toBeGreaterThan(40);
    r.goes(0.5, idle({ lift: -1 }));
    r.goes(0.5);
    const lower = fly.height;
    expect(lower).toBeLessThan(high + 45);
    r.goes(0.1, idle({ fly: true }));
    r.goes(2.5);
    expect([r.mount.body.mode, how(r)]).toEqual(['surface', 'idle']);
    expect(Math.abs(fly.height - GROUND)).toBeLessThan(0.05);
    const stood = fly.at;
    r.goes(2, push(2));
    expect(how(r)).toBe('wander');
    expect(apart(fly.at, stood)).toBeGreaterThan(1.7 * FLY.walks);
    expect(apart(fly.at, stood)).toBeLessThan(2.1 * FLY.walks);
  }, LONG);

  it('sits down on the side of a stem, and walks up it', async () => {
    const r = await as(), { fly, p } = r, x = fly.at.wx, z = fly.at.wz + 30;
    p.solids.push({ ...rod(0, 0, 0, 0, 60, 0, 0.7), ax: x, ay: GROUND, az: z, bx: x, by: GROUND + 60, bz: z } as never);
    r.goes(0.1, idle({ fly: true }));
    r.goes(0.4, idle({ lift: 1 }));
    r.goes(0.8, push(0), () => undefined);
    r.goes(0.4);
    expect(r.mount.body.mode).toBe('surface');
    expect(Math.abs(fly.c.up.y)).toBeLessThan(0.3);
    const high = fly.height;
    r.goes(1.5, push(0));
    expect(fly.height - high).toBeGreaterThan(4);
    expect(Math.hypot(fly.at.wx - x, fly.at.wz - z)).toBeLessThan(0.8);
  }, LONG);

  it('runs out of breath, comes down, and is off again with its second wind. Sitting it gets it back as any fly does', async () => {
    const r = await as(), { fly } = r;
    r.goes(0.1, idle({ fly: true }));
    r.goes(1, idle({ lift: 1 }));
    const before = fly.breath;
    r.goes(2, push(0));
    expect(before - fly.breath).toBeCloseTo(2 / FLY.lasts, 3);
    r.mount.body.stamina = 0.005;
    r.goes(8);
    expect([r.mount.body.mode, r.mount.body.spent]).toEqual(['surface', true]);
    r.goes(0.1, idle({ fly: true }));
    expect(r.mount.body.mode).toBe('surface');
    r.goes(12);
    expect(fly.breath).toBeGreaterThan(0.25);
    r.goes(0.2, idle({ fly: true }));
    expect(isFlying(r.mount.body)).toBe(true);
  }, LONG);

  it('feeds on what is right there when it is hungry: it goes there by itself, sits at it, and has had enough or is called away', async () => {
    // A scrap of a dead leaf lies here and there.
    const r = await as({ leaves: (at) => [1, 2, 3].map((n) => ({ name: `2.1.1.${n}`, at: world(Math.round(at.wx / 40) * 40 + n * 4, Math.round(at.wz / 40) * 40), long: 2 })) }), { fly, p } = r, { table } = p.insects;
    table.begins(fly.c, 0);
    r.goes(0.1);
    expect(fly.isFedHere).toBe(false);
    r.saddle.feeds();
    r.goes(0.1);
    expect(r.words.pop()).toMatch(/is full$/);
    table.begins(fly.c, 0.95);
    // From up in the air it goes down to it.
    r.goes(0.1, idle({ fly: true }));
    r.goes(0.3, idle({ lift: 1 }));
    r.goes(0.3);
    expect(fly.isFedHere).toBe(true);
    r.saddle.feeds();
    let took = 0;
    r.goes(9, idle(), () => void (took += how(r) === 'feed' ? 0 : DT));
    expect([how(r), fly.doing, r.mount.body.mode]).toEqual(['feed', 'eats', 'surface']);
    expect(took).toBeLessThan(6);
    expect(fly.hunger).toBeLessThan(0.95);
    expect(r.mount.body.at).toEqual(fly.c.at);
    // The stick is pushed, and it is hers again.
    r.goes(0.3, push(0));
    expect([how(r), r.mount.reins.feeds]).toEqual(['wander', false]);
  }, LONG);
});

describe('how it ends', () => {
  it('not by being far off: twenty metres up and sixty along it flies as it did, and is a housefly to be seen', async () => {
    const r = await as(), { fly } = r, { at } = r.p.her;
    r.goes(0.1, idle({ fly: true }));
    r.goes(26, idle({ lift: 1 }));
    expect(fly.height - GROUND).toBeGreaterThan(1_000);
    r.p.her.at = world(at.wx - 6_000, at.wz);
    const from = fly.at;
    r.goes(4, push(0));
    expect(apart(from, fly.at)).toBeGreaterThan(250);
    expect([r.asked.length, fly.isAwake, fly.c.tier, r.words.filter((w) => w !== '')]).toEqual([0, true, 'full', []]);
    r.p.her.at = world(fly.at.wx - RIDE.steer.far - 10, fly.at.wz);
    r.goes(0.1, idle());
    expect([r.asked.at(-1), r.words.some((w) => w.endsWith('was too far from your ant'))]).toEqual([{ ask: 'rides', on: null }, true]);
  }, LONG);

  it('let go of it is its own fly again: in the air it comes back to her, and sitting it stays sitting', async () => {
    const r = await as(), { fly, p } = r;
    r.goes(0.1, idle({ fly: true }));
    r.goes(1, push(0));
    r.saddle.ends();
    r.now = null;
    expect([r.saddle.mount, fly.reins]).toEqual([null, null]);
    p.pass(0.5);
    expect(SITTING.has(fly.c.behaviour)).toBe(false);
    p.pass(20, () => SITTING.has(fly.c.behaviour));
    expect(SITTING.has(fly.c.behaviour)).toBe(true);
    expect(apart(fly.at, p.her.at)).toBeLessThan(8);
    // And the other way.
    r.now = { on: fly.name, how: 'steer' };
    r.goes(0.3, push(0));
    r.goes(0.3);
    const at = fly.at;
    r.saddle.ends();
    r.now = null;
    p.pass(0.5);
    expect(SITTING.has(fly.c.behaviour)).toBe(true);
    expect(apart(fly.at, at)).toBeLessThan(0.3);
  }, LONG);

  it('one that has been struck down goes nowhere any more', async () => {
    const r = await as();
    r.goes(0.1, idle({ fly: true }));
    r.goes(0.5);
    r.fly.falls();
    r.goes(0.2);
    expect(r.saddle.mount).toBeNull();
    expect(r.words.at(-1)).toMatch(/can’t go on$/);
  }, LONG);
});
