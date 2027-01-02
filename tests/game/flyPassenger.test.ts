/** HER OWN ANT ON A HOUSEFLY THE PLAYER FLIES, on her own phone (Joshua, 2026-12-31 and 2027-01-01): she crawls to her seat, stays there in the air, nothing takes off with her on a wing, and it lands before the player is back in her. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { SITTING } from '../../src/game/insects/wild';
import { seatsOn } from '../../src/game/hunters/climbs';
import { intoFrame, partsOf, perchAt, perchIn, type Perch } from '../../src/game/hunters/perches';
import { FLY } from '../../src/game/insects/fly/parts';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { rod } from './antsWorlds';
import { clearInsects, GROUND, makeBodies } from './companionsRig';
import { as, idle, push, type As } from './flownRig';

beforeAll(makeBodies, 120_000);
afterEach(clearInsects);
const LONG = 120_000, KEY = 'housefly' as const, LEG = perchAt(FLY.eggs.length + 1, 0.012, 0, 0.08), WING = perchAt(partsOf(KEY) - 2, 0, FLY.pads[0].r[1], FLY.pads[0].at[2] * 1.5);

/** The player was in her, and she stands there on it. Then the player takes it over. */
async function boarded(on: Perch = LEG, kind: 'worker' | 'flyer' | 'soldier' = 'worker'): Promise<As> {
  const r = await as(), { p, fly } = r;
  r.now = null;
  p.standsOn = fly.name;
  r.goes(0.1);
  const at = perchIn(p.insects.jointsOf(fly.name)!, on, v3());
  Object.assign(p.her, { at: world(at.x, at.z), height: at.y, mode: 'surface', kind });
  r.on = fly.name;
  r.saddle.asks(fly.name, 'steer');
  r.on = p.standsOn = null;
  r.goes(0.04);
  return r;
}
/** Where she is on it, cm of the plan. */
const place = ({ p, fly }: As): readonly number[] => {
  const { x, y, z } = intoFrame(p.insects.jointsOf(fly.name)!, v3(p.her.at.wx, p.her.height, p.her.at.wz), v3());
  return [x, y, z];
};
const off = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((v, i) => v - b[i]));
const settles = (r: As): void => { for (let i = 0; i < 40 && !r.saddle.isSettled; i += 1) r.goes(0.1); };

describe('on a housefly', () => {
  it('she goes along by herself from where she stood on it, to her seat, and is there through all it does in the air', async () => {
    const r = await boarded(), { p, fly } = r;
    expect([r.saddle.isAboard, r.now?.sits?.to]).toEqual([true, seatsOn(KEY, 0.45, p.insects.jointsOf(fly.name)!.frame.size)[0]]);
    settles(r);
    expect(r.saddle.isSettled).toBe(true);
    const seat = place(r);
    let most = 0;
    r.goes(0.5, idle({ fly: true, lift: 1 }));
    for (let i = 0; i < 8; i += 1) r.goes(0.5, push(i * 1.9, { lift: i % 2 === 0 ? 1 : -0.4 }), () => { most = Math.max(most, off(place(r), seat)); });
    expect(fly.height).toBeGreaterThan(GROUND + 15);
    expect(most).toBeLessThan(0.03);
    expect([r.saddle.isAboard, p.her.mode]).toEqual([true, 'surface']);
  }, LONG);

  it('comes down hard on a stem with her on it, and she stays', async () => {
    const r = await boarded(), { p, fly } = r;
    settles(r);
    const seat = place(r);
    const x = fly.at.wx + 40, z = fly.at.wz;
    p.solids.push({ ...rod(0, 0, 0, 0, 60, 0, 1.5), ax: x, ay: GROUND, az: z, bx: x, by: GROUND + 60, bz: z } as never);
    r.goes(0.3, idle({ fly: true, lift: 1 }));
    r.goes(1.2, push(Math.PI / 2));
    expect(r.mount.body.mode).toBe('surface');
    expect(Math.abs(r.mount.body.up.y)).toBeLessThan(0.5);
    r.goes(1);
    expect(off(place(r), seat)).toBeLessThan(0.05);
    // She lies there by it, and not by the sky.
    expect(Math.abs(p.her.up.y)).toBeLessThan(0.6);
  }, LONG);

  it('it doesn’t take off while she is on a wing, says so once, and does as soon as she is off it', async () => {
    const r = await boarded(WING), { fly } = r;
    r.goes(0.1, idle({ fly: true }));
    expect([r.mount.body.mode, SITTING.has(fly.c.behaviour), r.words]).toEqual(['surface', true, ['Your ant is on its wing']]);
    let waited = 0;
    for (; waited < 4 && r.mount.body.mode === 'surface'; waited += 0.05) {
      if (r.saddle.keepsDown === '') expect(waited).toBeGreaterThan(0.1);
      r.goes(0.05);
    }
    expect([r.mount.body.mode, r.saddle.isAboard, r.words.length]).toEqual(['air', true, 1]);
    expect(waited).toBeLessThan(2);
  }, LONG);

  it('a Flyer gets off it first, and then it goes without her', async () => {
    const r = await boarded(LEG, 'flyer'), { fly } = r;
    expect(r.now?.sits?.to).toBeNull();
    r.goes(0.05, idle({ fly: true }));
    expect(r.words).toEqual(['Your ant is getting off']);
    r.goes(3);
    expect([r.mount.body.mode, r.saddle.isAboard, fly.height > r.p.her.height + 0.3]).toEqual(['air', false, true]);
  }, LONG);

  it('back to her in the air: it lands first by itself and says so, and then the player is in her, on its back', async () => {
    const r = await boarded(), { p, fly } = r;
    settles(r);
    r.goes(1.5, idle({ fly: true, lift: 1 }));
    const high = fly.height;
    expect(high).toBeGreaterThan(GROUND + 30);
    r.saddle.ends();
    let air = 0, seconds = 0;
    for (; seconds < 20 && r.now !== null; seconds += 0.1) r.goes(0.1, push(1), () => { if (r.saddle.mount !== null && p.her.mode === 'air') air += 1; });
    // Nobody has told it yet that she stands there.
    p.pass(1);
    expect(r.words[0]).toBe(`${fly.r.name} lands first`);
    expect([r.saddle.mount, air, SITTING.has(fly.c.behaviour)]).toEqual([null, 0, true]);
    expect(seconds).toBeLessThan(8);
    expect(off(place(r), [0, 0.28, 0.1])).toBeLessThan(0.12);
  }, LONG);

  it('over water it doesn’t: she is told, and flies on until there is land', async () => {
    const r = await boarded(), { p, fly } = r;
    settles(r);
    r.goes(1, idle({ fly: true, lift: 1 }));
    p.dry = false;
    r.saddle.ends();
    r.goes(0.5);
    expect(r.words).toEqual([`${fly.r.name} lands first`, `There is no land near. Fly ${fly.r.name} there first`]);
    expect([r.saddle.how, r.saddle.isAboard, r.mount.body.mode]).toEqual(['steer', true, 'air']);
    const at = fly.at;
    r.goes(1, push(0));
    expect(Math.hypot(fly.at.wx - at.wx, fly.at.wz - at.wz)).toBeGreaterThan(50);
    // Hardly any health left is no reason to drop her there either.
    r.life.health = 0.05;
    r.goes(3);
    expect([r.saddle.how, r.saddle.isAboard]).toEqual(['steer', true]);
    p.dry = true;
    for (let i = 0; i < 200 && r.now !== null; i += 1) r.goes(0.1);
    expect([r.saddle.mount, SITTING.has(fly.c.behaviour)]).toEqual([null, true]);
  }, LONG);

  it('brought down in the air it lets her fall, as fast as it went', async () => {
    const r = await boarded(), { p, fly } = r;
    settles(r);
    r.goes(1, idle({ fly: true, lift: 1 }));
    r.goes(0.6, push(0));
    const high = p.her.height;
    fly.falls();
    r.saddle.update(0.03, false, r.life);
    expect([r.saddle.mount, p.her.mode, p.her.height]).toEqual([null, 'air', high]);
    expect(p.her.velocity.z).toBeGreaterThan(60);
  }, LONG);

  it('weight counts for nothing, and in a world where it does a Soldier is too much for it', async () => {
    const r = await boarded(LEG, 'soldier');
    settles(r);
    expect([r.mount.reins.light, r.mount.reins.rises]).toEqual([1, true]);
    expect(DEFAULT_SETTINGS.transportWeights).toBe(0);
    r.p.settings = { ...DEFAULT_SETTINGS, transportWeights: 1 };
    r.goes(0.2);
    expect([r.mount.reins.light, r.mount.reins.rises]).toEqual([0.4, false]);
    r.goes(0.3, idle({ fly: true }));
    expect([r.mount.body.mode, r.words]).toEqual(['surface', [`${r.fly.r.name} can’t take off with so much on it`]]);
  }, LONG);
});

describe('one that only comes along', () => {
  it('sits still while she climbs it and as long as she is on it, and is up again after that', async () => {
    const r = await as(), { p, fly } = r;
    r.now = null;
    r.goes(0.1);
    p.pass(20, () => SITTING.has(fly.c.behaviour));
    const { at } = fly;
    p.standsOn = fly.name;
    p.pass(30);
    expect([fly.at, SITTING.has(fly.c.behaviour), fly.doing === 'stays' || fly.doing === 'eats']).toEqual([at, true, true]);
    p.standsOn = null;
    let flew = false;
    p.pass(40, () => { flew ||= !SITTING.has(fly.c.behaviour); }, { speed: 3 });
    expect(flew).toBe(true);
  }, LONG);

  it('comes down with her if she is on it up there', async () => {
    const r = await as(), { p, fly } = r;
    r.goes(1, idle({ fly: true, lift: 1 }));
    const high = fly.height;
    r.now = null;
    r.goes(0.05);
    p.standsOn = fly.name;
    p.pass(8, () => SITTING.has(fly.c.behaviour));
    expect([SITTING.has(fly.c.behaviour), fly.height < high - 20]).toEqual([true, true]);
  }, LONG);
});
