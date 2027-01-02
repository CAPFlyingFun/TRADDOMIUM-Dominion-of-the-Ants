/** Going about as a housefly in a room, over real wires and through the real host: everybody sees it where she has it, smoothly, and the host has the last word on who may. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CREATURE_SPECIES } from '../../src/engine/creatures/species';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { FLIERS } from '../../src/game/ants/flight';
import { isFlying } from '../../src/game/ants/motion';
import { smallOnes, Theirs } from '../../src/game/companions/Theirs';
import { newAboard, Passenger, type Sits } from '../../src/game/control/Passenger';
import { seatsOn } from '../../src/game/hunters/climbs';
import { perchAt, perchIn } from '../../src/game/hunters/perches';
import { FLY as FLY_BODY, FlyParts } from '../../src/game/insects/fly/parts';
import { Flown } from '../../src/game/control/Flown';
import { RIDE } from '../../src/game/control/ride';
import type { Recruited } from '../../src/game/life/recruited';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { START } from '../../src/game/world/start';
import { clearInsects, live } from './insectRig';
import { groundHeight } from './netRig';
import { beside, makeBodies, Wilderness, type Field } from './roomBeastsRig';

const FIELD = world(START.wx + 700, START.wz + 700), LONG = 240_000, FLY = FLIERS.housefly;
beforeAll(makeBodies, 120_000);
afterEach(clearInsects);

type Inner = { tamer: { wins(her: unknown, it: unknown, well: number, ms: number): void; of(p: string): Recruited[]; tell(p: string, all: readonly Recruited[], ms: number): void; find(id: string): Recruited | null; struck(id: string, points: number, ms: number): unknown }; wild: { who(n: string, s: unknown): unknown }; settings: Record<string, number>; reins: { of(id: string): { on: string; sits?: Sits | null } | null }; herd: { placeOf(n: string): { x: number; y: number; z: number } | null }; stats: { refused: number } };
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const push = (turn: number, more: Partial<AntIntent> = {}): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace: 5, ...more });
const off = (a: { at: { wx: number; wz: number }; height: number }, b: { at: { wx: number; wz: number }; height: number }): number => Math.hypot(a.at.wx - b.at.wx, a.height - b.height, a.at.wz - b.at.wz);

/** Two players, and a fly of the first one's beside her. */
async function two() {
  const w = new Wilderness(), all = [w.field('p-player0'), w.field('p-player1')] as const, settings = { ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 };
  await w.goes(600);
  for (const [i, f] of all.entries()) {
    w.puts(f, beside(FIELD, i * 4));
    f.keeps(await live({ settings: () => settings }));
    f.also = () => [...smallOnes(f.companions!.small, f.companions!.lying, (id) => (f.saddle!.mount instanceof Flown && f.saddle!.mount.name === id ? f.saddle!.mount.body.speed : null))];
  }
  await w.goes(1500);
  const i = inner(w), it = i.wild.who('i:housefly:12.-7.3', i.settings);
  expect(it).not.toBeNull();
  i.tamer.wins(w.member(all[0]), it, 1, 0);
  const own = i.tamer.of('p-player0').at(-1)!;
  own.at = v3(FIELD.wx - 3, groundHeight(beside(FIELD, -3)), FIELD.wz);
  i.tamer.tell('p-player0', [own], 0);
  await w.goes(2500);
  const theirs = new Theirs(all[1].phone.link), seen = () => {
    theirs.update();
    return theirs.small.find((c) => c.id === own.id) ?? null;
  };
  return { w, anna: all[0], ben: all[1], id: own.id, seen };
}
/** Fly, or Land. By itself it may have been up already. */
const press = async (w: Wilderness, f: Field, wish: AntIntent, does: 'fly' | 'land'): Promise<void> => {
  if (isFlying((f.saddle!.mount as Flown).body) === (does === 'fly')) return;
  f.wish = { ...wish, fly: true };
  await w.goes(60, () => void (f.wish = { ...wish, fly: false }));
};

describe('a housefly in a room', () => {
  it('goes where she flies it, and the other sees all of it a moment later, without a jump', async () => {
    const { w, anna, ben, id, seen } = await two();
    anna.saddle!.asks(id, 'steer');
    await w.goes(500);
    expect(ben.phone.link.beasts.rideOf(anna.phone.link.me)).toEqual({ on: id, how: 'steer' });
    const mount = anna.saddle!.mount as Flown, { refused } = inner(w).stats;
    expect(mount).toBeInstanceOf(Flown);
    await press(w, anna, STILL, 'fly');
    await w.goes(700);
    expect(isFlying(mount.body)).toBe(true);
    const begun = mount.body.at;
    anna.wish = push(1, { lift: 0.3 });
    let last = seen(), jump = 0, late = 0, missing = 0, frames = 0, flew = 0;
    await w.goes(2500, () => {
      const now = seen();
      frames += 1;
      if (now === null) missing += 1;
      else {
        if (last !== null) jump = Math.max(jump, off(now, last));
        if (now.behaviour === 'fly') flew += 1;
        late = Math.max(late, off(now, mount.body));
      }
      last = now === null ? null : { ...now };
    });
    expect([missing, flew / frames > 0.9]).toEqual([0, true]);
    expect(Math.hypot(mount.body.at.wx - begun.wx, mount.body.at.wz - begun.wz)).toBeGreaterThan(200);
    // In one frame never much more than it flies in one, and never farther behind than a third of a second.
    expect(jump).toBeLessThan((2.2 * FLY.speed * FLY.dives) / 60 + 0.5);
    expect(late).toBeLessThan(0.45 * FLY.speed);
    expect(seen()!.lengthMm).toBeCloseTo(CREATURE_SPECIES.housefly.lengthMm * mount.animal.r.size, 1);
    // The host has it where it is as well, and has put nobody back.
    const at = inner(w).herd.placeOf(id)!;
    expect(Math.hypot(at.x - mount.body.at.wx, at.y - mount.body.height, at.z - mount.body.at.wz)).toBeLessThan(0.4 * FLY.speed);
    expect(inner(w).stats.refused).toBe(refused);
    // It lands, and is seen to sit there and to walk.
    await press(w, anna, STILL, 'land');
    anna.wish = STILL;
    await w.goes(4500);
    expect(mount.body.mode).toBe('surface');
    expect([seen()!.behaviour, off(seen()!, mount.body) < 0.1]).toEqual(['idle', true]);
    anna.wish = push(2);
    await w.goes(1500);
    expect(seen()!.behaviour).toBe('wander');
    // And when she lets go, nobody has it any more, and it is still there for both.
    anna.saddle!.ends();
    await w.goes(600);
    expect([inner(w).reins.of(anna.phone.link.me), ben.phone.link.beasts.rideOf(anna.phone.link.me), seen() !== null]).toEqual([null, null, true]);
  }, LONG);

  it('somebody else may only if she is allowed to, and then as high and as far off as he likes. At the end of the land the host itself ends it', async () => {
    const { w, anna, ben, id, seen } = await two();
    ben.saddle!.asks(id, 'steer');
    await w.goes(400);
    expect([ben.saddle!.mount, ben.words.at(-1)]).toEqual([null, `You may not control ${inner(w).tamer.find(id)!.name}`]);
    anna.phone.link.ask({ ask: 'shares', who: id, what: 'steer', whom: [ben.phone.link.me] });
    await w.goes(700);
    ben.saddle!.asks(id, 'steer');
    await w.goes(1500);
    const mount = ben.saddle!.mount as Flown;
    expect(mount).toBeInstanceOf(Flown);
    expect(seen()).toBeNull();
    await press(w, ben, STILL, 'fly');
    await w.goes(600);
    ben.wish = { ...STILL, lift: 1 };
    await w.goes(15_000);
    const at = mount.body;
    expect(at.height - groundHeight(at.at)).toBeGreaterThan(700);
    expect([ben.saddle!.how, inner(w).reins.of(ben.phone.link.me)?.on]).toEqual(['steer', id]);
    // His phone says nothing of it: the host looks for itself.
    (ben.saddle as unknown as { minds(): void }).minds = () => undefined;
    w.puts(ben, beside(FIELD, RIDE.steer.far + 200));
    expect(await w.until(() => ben.saddle!.mount === null, 5_000)).toBe(true);
    expect(ben.words.some((words) => words.endsWith('was too far from your ant'))).toBe(true);
  }, LONG);

  it('with her ant on it: she keeps up with it at its fastest and is put back nowhere, and everybody has her on the same seat, whoever comes in later too', async () => {
    const { w, anna, ben, id, seen } = await two(), i = inner(w), { me } = anna.phone.link, leg = perchAt(FLY_BODY.eggs.length + 1, 0.012, 0, 0.08);
    const parts = (): FlyParts | null => {
      const c = seen();
      if (c === null) return null;
      const it = new FlyParts(id);
      it.stands(v3(c.at.wx, c.height, c.at.wz), c.up, c.heading, c.lengthMm / 6.5);
      return it;
    };
    await w.goes(1500);
    const own = anna.companions!.find(id)!, on = new FlyParts(id);
    on.stands(v3(own.at.wx, own.height, own.at.wz), v3(0, 1, 0), own.heading, 1);
    const at = perchIn(on, leg, v3());
    w.puts(anna, world(at.x, at.z));
    anna.body.height = at.y;
    w.member(anna).pose.height = Math.round(at.y * 512);
    // As it is told by her phone, which has looked where her feet are.
    const sits = { from: leg, to: seatsOn('housefly', 0.45, 1)[0] };
    anna.phone.link.ask({ ask: 'rides', on: id, how: 'steer', sits });
    await w.goes(500);
    expect([i.reins.of(me)?.sits?.to, anna.saddle!.isAboard, ben.phone.link.beasts.rideOf(me)?.sits?.to]).toEqual([sits.to, true, sits.to]);
    const mount = anna.saddle!.mount as Flown, { refused } = i.stats;
    await press(w, anna, STILL, 'fly');
    anna.wish = push(1, { lift: 0.4 });
    let apart = 0;
    await w.goes(4000, () => {
      const { pose } = w.member(anna);
      apart = Math.max(apart, Math.hypot(pose.x / 512 - anna.body.at.wx, pose.height / 512 - anna.body.height, pose.z / 512 - anna.body.at.wz));
    });
    expect([i.stats.refused, mount.body.speed > 80, anna.saddle!.isAboard]).toEqual([refused, true, true]);
    expect(apart).toBeLessThan(60);
    // Ben has her on the seat of the fly where he has that.
    const his = parts()!, rider = new Passenger(ben.phone.link.beasts.rideOf(me)!.sits!), is = newAboard(), seat = perchIn(his, sits.to, v3());
    rider.step(his, 0.45, ben.phone.link.worldMs(), 0.02, is);
    expect([is.isThere, Math.hypot(is.at.x - seat.x, is.at.y - seat.y, is.at.z - seat.z) < 0.05]).toEqual([true, true]);
    const cat = w.field('p-cat0001');
    await w.goes(900);
    expect(cat.phone.link.beasts.rideOf(me)).toEqual(ben.phone.link.beasts.rideOf(me));
    // Her line breaks up there. It is over for everybody, and nobody hangs in the air for good.
    anna.wish = STILL;
    anna.phone.breakWire();
    await w.goes(300);
    await w.until(() => anna.phone.link.status.state === 'online', 20_000);
    await w.goes(9000);
    expect([i.reins.of(me), anna.saddle!.isAboard]).toEqual([null, false]);
    const { pose } = w.member(anna), ground = groundHeight(world(pose.x / 512, pose.z / 512));
    expect(pose.height / 512 - ground).toBeLessThan(1);
  }, LONG);

  it('struck down in the air it is over for her, and for everybody it lies there', async () => {
    const { w, anna, id, seen } = await two();
    anna.saddle!.asks(id, 'steer');
    await w.goes(500);
    await press(w, anna, STILL, 'fly');
    await w.goes(800);
    const i = inner(w);
    i.tamer.struck(id, 1e6, 0);
    i.tamer.tell('p-player0', [i.tamer.find(id)!], 0);
    await w.goes(1500);
    expect([anna.saddle!.mount, i.reins.of(anna.phone.link.me)]).toEqual([null, null]);
    expect(anna.words.some((words) => words.endsWith('can’t go on'))).toBe(true);
    expect(seen()?.behaviour ?? 'idle').toBe('idle');
  }, LONG);
});
