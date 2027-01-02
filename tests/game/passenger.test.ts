/** Her own ant goes along on the animal the player takes over, if she stood on it already, on her own phone (`control/Saddle.ts`). The host is a stand-in that says yes. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { OnFoot } from '../../src/game/companions/OnFoot';
import { Afoot } from '../../src/game/control/Afoot';
import { antWeighs, riddenLight } from '../../src/game/control/hold';
import { RIDE, type Rides } from '../../src/game/control/ride';
import { Saddle, type Other } from '../../src/game/control/Saddle';
import { Holds } from '../../src/game/fight/Holds';
import { CombinedSurface } from '../../src/game/ground/surface';
import { HUNTER_KEYS } from '../../src/game/hunters/acts';
import type { HunterKey } from '../../src/game/hunters/contract';
import { KINDS } from '../../src/game/hunters/kinds';
import { intoFrame, perchAt, perchIn, perchOn, type Perch } from '../../src/game/hunters/perches';
import { BARS } from '../../src/game/hunters/places';
import type { Ask } from '../../src/game/life/happenings';
import { v3 } from '../../src/game/vec';
import { Slips } from './climbRig';
import { clearInsects, DT, GROUND, makeBodies, ME, pasture, spot, type Pasture } from './companionsRig';

beforeAll(makeBodies, 120_000);
afterEach(clearInsects);
const LONG = 120_000;
const push = (turn: number, pace = 5, more: Partial<AntIntent> = {}): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace, ...more });

interface Ride {
  readonly p: Pasture;
  readonly saddle: Saddle;
  readonly animal: OnFoot;
  readonly asked: Ask[];
  readonly said: string[];
  now: Rides | null;
  /** What she has stood on for a while. */
  on: string | null;
  answers: boolean;
  readonly life: { food: number; water: number; health: number };
  readonly others: Other[];
  readonly guard: { isOn: boolean };
  goes(seconds: number, wish?: AntIntent, each?: () => void): void;
}
/** She stands on this spot of one of hers, by her own feet. */
async function on(species: HunterKey, from: Perch | null, kind: AntKindId = 'worker', weights = false): Promise<Ride> {
  const p = await pasture(), seat = `i:${species}:12.-7.1`;
  if (weights) p.settings = { ...p.settings, transportWeights: 1 };
  p.her.kind = kind;
  p.brings(seat, spot(4, 0), { eager: true });
  p.pass(0.2);
  p.wins(seat);
  p.pass(1);
  const animal = p.of();
  if (!(animal instanceof OnFoot)) throw new Error('it has no feet');
  const asked: Ask[] = [], said: string[] = [], still = new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => p.solids }), guard = { isOn: false };
  const r: Ride = {
    p, animal, asked, said, now: null, on: null, answers: true, life: { food: 1, water: 1, health: 1 }, others: [], guard,
    saddle: new Saddle({
      link: {
        me: ME, settings: { now: p.settings } as never, beasts: { rideOf: () => r.now }, worldMs: () => p.t * 1000,
        ask: (a: Ask) => {
          asked.push(a);
          if (!r.answers) return;
          if (a.ask === 'rides') r.now = a.on === null ? null : { on: a.on, how: a.how, ...(a.sits === undefined ? {} : { sits: { ...a.sits, since: p.t * 1000 } }) };
          if (a.ask === 'slips' && r.now !== null) r.now = { on: r.now.on, how: r.now.how };
        },
      },
      body: p.her, companions: p.companions, seatOf: () => false, still, jawsOf: (name, long, out) => p.beasts.quarry.jawsOf(name, long, out),
      weighs: () => antWeighs(p.her, p.her.bag ?? 0, 0, p.settings), kept: () => '', guarding: { begins: () => { guard.isOn = true; }, ends: () => { guard.isOn = false; }, calls: () => undefined },
      standsOn: () => r.on, jointsOf: (name) => p.beasts.quarry.jointsOf(name), others: () => r.others,
    }),
    goes(seconds, wish = STILL, each) {
      p.pass(seconds, () => {
        r.saddle.follows(DT);
        each?.();
        r.saddle.update(DT, r.life.health <= 0, r.life);
        r.saddle.mount?.step(wish);
        const words = r.saddle.news();
        if (words !== '') said.push(words);
      });
    },
  };
  if (from !== null) stands(r, from);
  return r;
}
const joints = (r: Ride) => r.p.beasts.quarry.jointsOf(r.animal.name)!;
function stands(r: Ride, from: Perch): void {
  const { her } = r.p, at = perchIn(joints(r), from, v3());
  her.at = world(at.x, at.z);
  her.height = at.y;
  her.mode = 'surface';
  r.on = r.animal.name;
}
/** In the middle of the shin of its left front leg. */
const shin = (key: HunterKey): Perch => perchAt(KINDS[key].eggs.length + 2, 0, 0, KINDS[key].legs[0].long[2] * 0.5);
const isAt = ({ p: { her } }: Ride, [x, y, z]: readonly number[]): number => Math.hypot(her.at.wx - x, her.height - y, her.at.wz - z);
const placeOf = ({ p: { her } }: Ride): readonly number[] => [her.at.wx, her.height, her.at.wz];
/** How far she is from her seat on it. */
const fromSeat = (r: Ride): number => {
  const { to } = r.now!.sits!, at = perchIn(joints(r), to!, v3());
  return isAt(r, [at.x, at.y, at.z]);
};

describe('the player takes over the animal she stands on', () => {
  it.each(HUNTER_KEYS)('%s: from its shin she crawls to her seat while it walks, lies there, and nothing of it is taken up', async (species) => {
    const r = await on(species, shin(species)), { saddle, animal, p: { her }, guard, asked } = r, began = placeOf(r);
    saddle.asks(animal.name, 'steer');
    expect(asked.at(-1)).toMatchObject({ ask: 'rides', on: animal.name, how: 'steer', sits: { to: { at: expect.any(Array) } } });
    r.goes(DT);
    expect([saddle.how, saddle.isAboard, saddle.isSettled, guard.isOn, saddle.holds, saddle.hold]).toEqual(['steer', true, false, false, false, 'never']);
    r.goes(DT);
    expect(isAt(r, began)).toBeLessThan(0.3);
    const at = animal.at, slips = new Slips();
    let jump = 0;
    r.goes(9, push(0.7, 3), () => {
      jump = Math.max(jump, slips.of(joints(r), intoFrame(joints(r), v3(her.at.wx, her.height, her.at.wz), v3())));
    });
    expect([saddle.isAboard, saddle.isSettled, fromSeat(r) < 0.06, her.mode, saddle.before]).toEqual([true, true, true, 'surface', null]);
    expect(Math.hypot(animal.at.wx - at.wx, animal.at.wz - at.wz)).toBeGreaterThan(8);
    // A leg takes her along however it swings. On it, or on the trunk, she never gets anywhere at once.
    expect(jump).toBeLessThan(0.3);
    // It is as fast as ever with her.
    expect([animal.light, animal.most]).toEqual([1, animal.fastest]);
    expect(asked.some(({ ask }) => ask === 'holds' || ask === 'slips')).toBe(false);
  }, LONG);

  it('beside it she follows, and having only touched it as well', async () => {
    const r = await on('wolf-spider', null), { saddle, animal, guard, asked } = r;
    saddle.asks(animal.name, 'steer');
    r.goes(0.2);
    expect([(asked.at(-1) as { sits?: unknown }).sits, saddle.isAboard, guard.isOn]).toEqual([undefined, false, true]);
    const a = new Afoot();
    a.sees('o:1', 0.5);
    a.sees('o:1', 0.3);
    expect(a.on).toBeNull();
    a.sees(null, 0.1);
    a.sees('o:1', 0.4);
    expect(a.on).toBe('o:1');
    a.sees('o:2', 0.1);
    expect(a.on).toBeNull();
    a.sees('o:2', RIDE.rides.stands);
    a.sees(null, 0.15);
    a.sees(null, 0.15);
    expect(a.on).toBeNull();
  }, LONG);

  it('standing on one of hers and taking over another she follows that', async () => {
    const r = await on('wolf-spider', shin('wolf-spider'));
    r.on = 'o:99';
    r.saddle.asks(r.animal.name, 'steer');
    r.goes(0.2);
    expect([r.saddle.isAboard, r.guard.isOn]).toEqual([false, true]);
  }, LONG);

  it('a Flyer never rides: she gets down by herself and follows', async () => {
    const back = perchAt(0, 0, 0.64, 0.67), r = await on('wolf-spider', back, 'flyer'), { saddle, animal, guard, p: { her } } = r, high = her.height;
    saddle.asks(animal.name, 'steer');
    expect(r.asked.at(-1)).toMatchObject({ sits: { to: null } });
    r.goes(0.3);
    expect([saddle.isAboard, her.height > high - 0.3]).toEqual([true, true]);
    r.goes(6, push(0, 1));
    expect([saddle.isAboard, saddle.how, guard.isOn, r.now!.sits]).toEqual([false, 'steer', true, undefined]);
    expect(r.asked.at(-1)).toEqual({ ask: 'slips', on: animal.name });
  }, LONG);

  it('another one lies on the best place already: she lies beside that one, and with everything taken she is refused nothing', async () => {
    const r = await on('cane-spider', shin('cane-spider')), { saddle, animal } = r;
    saddle.asks(animal.name, 'steer');
    const first = r.now!.sits!.to!;
    saddle.ends();
    r.now = null;
    r.goes(0.5);
    stands(r, shin('cane-spider'));
    const at = perchIn(joints(r), first, v3());
    r.others.push({ id: 'a2', at: { wx: at.x, wz: at.z }, height: at.y, weighs: () => 2 });
    saddle.asks(animal.name, 'steer');
    const second = r.now!.sits!.to!, there = perchIn(joints(r), second, v3());
    expect(Math.hypot(there.x - at.x, there.y - at.y, there.z - at.z)).toBeGreaterThan(RIDE.rides.room * 0.45);
    r.others.length = 0;
    for (let i = 0; i < 400; i += 1) r.others.push({ id: `a${i + 2}`, weighs: () => 2, at: { wx: at.x + ((i % 20) - 10) * 0.2, wz: at.z + (Math.floor(i / 20) - 10) * 0.2 }, height: at.y });
    r.now = null;
    saddle.asks(animal.name, 'steer');
    expect(r.now!.sits!.to).not.toBeNull();
  }, LONG);
});

describe('standing on it by her own feet', () => {
  it.each(['wolf-spider', 'stag-beetle', 'ant-mimic'] as const)('%s: anywhere on a leg, on its back or its head, and it takes her along with the part she stands on', async (species) => {
    const r = await on(species, null), { p: { her, beasts: { quarry } }, animal } = r, holds = new Holds(quarry), { eggs, legs } = KINDS[species], [head] = eggs;
    const spots = [0, 1, 2].flatMap((q) => [0.3, 0.5, 0.95].map((k) => perchAt(eggs.length + 6 + q, 0, BARS[species][q][0], legs[2].long[q] * k))).concat(perchAt(0, 0, head.at[1] + head.r[1], head.at[2]));
    for (const from of spots) {
      stands(r, from);
      // What is at its hip may be in the trunk.
      const on = perchOn(joints(r), v3(her.at.wx, her.height, her.at.wz), 0.1)!;
      holds.stand(ME, her);
      expect([from.part, holds.under(ME)]).toEqual([from.part, animal.name]);
      holds.ride(ME, her, 1 / 30);
      const there = perchIn(joints(r), on, v3());
      expect(isAt(r, [there.x, there.y, there.z])).toBeLessThan(0.05);
    }
    her.height += 1;
    holds.stand(ME, her);
    expect(holds.under(ME)).toBeNull();
  }, LONG);
});

describe('while she is on it', () => {
  async function aboard(species: HunterKey = 'wolf-spider', seconds = 5, weights = false): Promise<Ride> {
    const r = await on(species, shin(species), 'worker', weights);
    r.saddle.asks(r.animal.name, 'steer');
    r.goes(seconds);
    expect(r.saddle.isAboard).toBe(true);
    return r;
  }

  it('Back to ant: it stops, and the player is in her where she is on it, standing there', async () => {
    for (const seconds of [0.7, 5]) {
      const r = await aboard('wolf-spider', seconds), { saddle, animal, p: { her } } = r;
      r.goes(0.6, push(1, 5));
      expect(animal.speed).toBeGreaterThan(5);
      saddle.ends();
      expect(saddle.how).toBe('steer');
      let fast = Infinity, at = placeOf(r), spot: Perch | null = null, long = 0;
      r.goes(3.5, push(1, 5), () => {
        if (saddle.mount === null) return;
        long += DT;
        fast = animal.speed;
        at = placeOf(r);
        spot = perchOn(joints(r), v3(her.at.wx, her.height, her.at.wz), 0.3);
      });
      expect([saddle.how, saddle.isAboard, r.now, long < 2, fast < 1.5]).toEqual([null, false, null, true, true]);
      expect(isAt(r, at)).toBeLessThan(0.01);
      expect([spot !== null, her.height > GROUND]).toEqual([true, true]);
      clearInsects();
    }
  }, LONG);

  it('with her on it after that it stands still, bites nobody and runs nowhere, and goes along again when she is off', async () => {
    const r = await aboard(), { saddle, animal, p } = r;
    saddle.ends();
    r.goes(0.5);
    expect(saddle.mount).toBeNull();
    p.standsOn = animal.name;
    const { at } = animal;
    p.pass(5);
    expect(Math.hypot(animal.at.wx - at.wx, animal.at.wz - at.wz)).toBeLessThan(0.5);
    p.standsOn = null;
    p.her.at = world(at.wx + 60, at.wz);
    p.her.height = GROUND;
    p.pass(6);
    expect(Math.hypot(animal.at.wx - at.wx, animal.at.wz - at.wz)).toBeGreaterThan(20);
  }, LONG);

  it('a blow that throws her ends it, and one that doesn’t leaves her there; other jaws end it as well', async () => {
    const r = await aboard(), { saddle, guard, animal } = r;
    saddle.struck(false);
    r.goes(0.2);
    expect(saddle.isAboard).toBe(true);
    saddle.struck(true);
    expect([saddle.isAboard, guard.isOn, saddle.how]).toEqual([false, true, 'steer']);
    r.goes(0.2);
    expect([saddle.isAboard, r.said.join(), r.asked.at(-1)]).toEqual([false, 'Your ant was thrown off', { ask: 'slips', on: animal.name }]);
    const s = await aboard();
    s.saddle.torn();
    expect([s.saddle.isAboard, s.guard.isOn, s.saddle.how]).toEqual([false, true, 'steer']);
  }, LONG);

  it('the host’s answer to that is late: she isn’t back on it meanwhile. And nobody waits for it to stop with one who isn’t on it any more', async () => {
    const r = await aboard(), { saddle } = r;
    r.answers = false;
    saddle.struck(true);
    r.goes(1);
    expect([r.now!.sits !== undefined, saddle.isAboard]).toEqual([true, false]);
    const s = await aboard();
    s.goes(0.5, push(0));
    s.saddle.ends();
    s.saddle.struck(true);
    s.goes(0.1, push(0));
    expect([s.saddle.mount, s.now]).toEqual([null, null]);
  }, LONG);

  it('hardly any health left, or none, or the animal goes down: at once, and she is where she was on it', async () => {
    const r = await aboard(), at = placeOf(r);
    r.life.health = RIDE.steer.dying * 0.9;
    r.goes(0.1);
    expect([r.saddle.mount, r.said.join(), isAt(r, at) < 0.1]).toEqual([null, 'Your ant is badly hurt,Your ant is dying'.split(',').slice(-1)[0], true]);
    const s = await aboard(), there = placeOf(s);
    s.animal.falls();
    s.goes(0.1);
    expect([s.saddle.mount, s.saddle.isAboard, isAt(s, there) < 0.2]).toEqual([null, false, true]);
  }, LONG);

  it('it doesn’t take her up into its jaws as well, and says why', async () => {
    const r = await aboard();
    r.saddle.takes();
    r.goes(3);
    expect([r.saddle.hold, r.saddle.holds, r.said.at(-1), r.asked.some(({ ask }) => ask === 'holds')]).toEqual(['never', false, `Your ant rides on ${r.animal.r.name} already`, false]);
  }, LONG);

  it('its leap takes her along, and it bites with her on it', async () => {
    const r = await aboard('jumping-spider', 3), { saddle } = r;
    let off = 0, high = 0;
    r.goes(DT, push(0, 5, { jump: true }));
    r.goes(2, STILL, () => {
      off = Math.max(off, fromSeat(r));
      high = Math.max(high, r.animal.height - GROUND);
    });
    expect([saddle.isAboard, high > 0.3, off < 0.15]).toEqual([true, true, true]);
    saddle.strikes(null);
    r.goes(0.1);
    expect(r.said.at(-1)).toBe('Nothing in reach');
  }, LONG);

  it('what all on it weigh is worked out when somebody gets on or off or weighs something else, and only where weight counts it costs any speed', async () => {
    const r = await aboard('ant-mimic', 2, true), { animal, p, saddle } = r, mg = antWeighs(p.her, 0, 0, p.settings), seat = perchIn(joints(r), r.now!.sits!.to!, v3()), { changes } = saddle.riders;
    expect([saddle.riders.many, saddle.riders.mg, animal.light]).toEqual([1, mg, riddenLight(animal.r, mg, p.settings)]);
    r.goes(3);
    expect(saddle.riders.changes).toBe(changes);
    // Ten others climb onto it: how heavy each is is asked once.
    let asked = 0;
    for (let i = 0; i < 10; i += 1) r.others.push({ id: `a${i + 2}`, at: { wx: seat.x, wz: seat.z }, height: seat.y, weighs: () => { asked += 1; return 3; } });
    r.goes(2);
    expect([saddle.riders.many, asked]).toEqual([11, 10]);
    expect(saddle.riders.mg).toBeCloseTo(mg + 30, 9);
    expect(animal.light).toBeCloseTo(riddenLight(animal.r, mg + 30, p.settings), 9);
    expect(animal.light).toBeLessThan(0.95);
    expect(animal.most).toBeCloseTo(animal.fastest * animal.light, 6);
    r.others.length = 4;
    p.her.bag = 5;
    r.goes(1);
    expect(saddle.riders.many).toBe(5);
    expect(saddle.riders.mg).toBeCloseTo(mg + 5 + 12, 9);
    const s = await aboard('ant-mimic', 2);
    for (let i = 0; i < 40; i += 1) s.others.push({ id: `a${i + 2}`, at: { wx: s.p.her.at.wx, wz: s.p.her.at.wz }, height: s.p.her.height, weighs: () => 3 });
    s.goes(1);
    expect([s.saddle.riders.many, s.animal.light, s.animal.most === s.animal.fastest]).toEqual([41, 1, true]);
  }, LONG);
});
