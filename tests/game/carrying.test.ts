/** Her own ant in the jaws of the animal the player goes about as, on her own phone (`control/Saddle.ts`): taken up, carried, and put down where there is room, whatever happens meanwhile. The host is a stand-in that says yes. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { bodyLength } from '../../src/game/ants/kinds';
import { OnFoot } from '../../src/game/companions/OnFoot';
import { antWeighs, canHold, leftBy, loadRatio } from '../../src/game/control/hold';
import { RIDE, type Rides } from '../../src/game/control/ride';
import { Saddle } from '../../src/game/control/Saddle';
import { newSeat } from '../../src/game/fight/quarry';
import { CombinedSurface } from '../../src/game/ground/surface';
import { HUNTER_KEYS } from '../../src/game/hunters/acts';
import type { HunterKey } from '../../src/game/hunters/contract';
import { longOf } from '../../src/game/hunters/kinds';
import type { Ask } from '../../src/game/life/happenings';
import { v3 } from '../../src/game/vec';
import { clearInsects, DT, GROUND, makeBodies, ME, pasture, spot, type Pasture } from './companionsRig';

beforeAll(makeBodies, 120_000);
afterEach(clearInsects);
const LONG = 120_000, HOLDERS = HUNTER_KEYS.filter((key) => canHold(key));
const push = (turn: number, pace = 5, more: Partial<AntIntent> = {}): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace, ...more });

interface Carry {
  readonly p: Pasture;
  readonly saddle: Saddle;
  readonly animal: OnFoot;
  readonly asked: Ask[];
  /** What she is told. */
  readonly said: string[];
  now: Rides | null;
  /** The host's answer: false, he hasn't any yet. */
  answers: boolean;
  readonly life: { food: number; water: number; health: number };
  kept: string;
  /** Her own ant by herself: what it was told, and whether it is at it. */
  readonly guard: { wanted: unknown; isOn: boolean };
  goes(seconds: number, wish?: AntIntent, each?: () => void): void;
}

/** The animal stands 4 cm off, and she right before its jaws. `weights`: the world has them count, as it doesn't for now. A cellar spider smaller than usual can't carry a grown Worker then, so here it is as big as usual. */
async function beside(species: HunterKey, weights = false): Promise<Carry> {
  const p = await pasture(), seat = `i:${species}:12.-7.1`, size = species === 'cellar-spider' ? 1 : undefined;
  if (weights) p.settings = { ...p.settings, transportWeights: 1 };
  p.brings(seat, spot(4, 0), { eager: true });
  p.pass(0.2);
  p.wins(seat);
  if (size !== undefined) {
    Object.assign(p.last, { size });
    p.tamer.tellOf(p.owner.player, new Set([p.last.id]), p.t * 1000);
  }
  p.pass(0.5);
  const animal = p.of();
  if (!(animal instanceof OnFoot)) throw new Error('it has no feet');
  const asked: Ask[] = [], said: string[] = [], still = new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => p.solids }), guard = { wanted: null as unknown, isOn: false };
  const r: Carry = {
    p, animal, asked, said, now: { on: animal.name, how: 'steer' }, answers: true, life: { food: 1, water: 1, health: 1 }, kept: '', guard,
    saddle: new Saddle({
      link: {
        me: ME, settings: { now: p.settings } as never, beasts: { rideOf: () => r.now },
        ask: (a: Ask) => {
          asked.push(a);
          if (!r.answers) return;
          if (a.ask === 'holds' && r.now !== null) r.now = { on: r.now.on, how: r.now.how, ...(a.who === null ? {} : { jaws: a.who }) };
          if (a.ask === 'rides' && a.on === null) r.now = null;
        },
      },
      body: p.her, companions: p.companions, seatOf: () => false, still, jawsOf: (name, long, out) => p.beasts.quarry.jawsOf(name, long, out),
      weighs: () => antWeighs(p.her, 0, 0, p.settings), kept: () => r.kept,
      guarding: { begins: () => { guard.isOn = true; }, ends: () => { guard.isOn = false; }, calls: (x) => { guard.wanted = x; } },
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
  r.goes(0.3);
  before(r);
  r.goes(0.1);
  return r;
}
/** She stands right before it, so many cm from its jaws. */
function before({ p: { her, beasts }, animal }: Carry, far = 0.3): void {
  const seat = newSeat();
  beasts.quarry.jawsOf(animal.name, 0, seat);
  her.at = world(seat.at.x + animal.ahead.x * far, seat.at.z + animal.ahead.z * far);
  her.height = GROUND;
}
async function carried(species: HunterKey, weights = false): Promise<Carry> {
  const r = await beside(species, weights);
  r.saddle.takes();
  r.goes(0.8);
  expect(r.saddle.holds, r.said.join()).toBe(true);
  return r;
}
const apart = (r: Carry): number => Math.hypot(r.p.her.at.wx - r.animal.at.wx, r.p.her.at.wz - r.animal.at.wz);
const wall = (r: Carry, ahead: number): void => {
  const { at, heading } = r.animal, x = Math.sin(heading), z = Math.cos(heading);
  r.p.solids.push({ shape: 'slab', kind: 'stone', x: at.wx + x * (ahead + 1), y: GROUND + 2, z: at.wz + z * (ahead + 1), hx: 12, hy: 4, hz: 1, up: v3(0, 1, 0), side: v3(z, 0, -x), round: 0 } as never);
};
const HEAVY = new Set<HunterKey>(['ant-mimic', 'cellar-spider']);

describe('taking her up', () => {
  it.each(HOLDERS)('%s: a tap, and she hangs in its jaws as they are drawn, and goes with them without a jump', async (species) => {
    const r = await beside(species), { p: { her, beasts }, saddle, animal, asked, guard } = r, seat = newSeat(), long = bodyLength(her, r.p.settings);
    expect([saddle.hold, saddle.whyNot, guard.isOn]).toEqual(['near', '', true]);
    saddle.takes();
    let was = her.at, jumps = 0, off = 0;
    const each = (): void => {
      jumps = Math.max(jumps, Math.hypot(her.at.wx - was.wx, her.at.wz - was.wz));
      was = her.at;
    };
    r.goes(0.8, STILL, each);
    expect(asked.filter(({ ask }) => ask === 'holds')).toEqual([{ ask: 'holds', on: animal.name, who: ME }]);
    expect([saddle.hold, saddle.holds, guard.isOn, guard.wanted]).toEqual(['has', true, false, null]);
    const at = animal.at;
    r.goes(3, push(0.7), () => {
      each();
      beasts.quarry.jawsOf(animal.name, long, seat);
      off = Math.max(off, Math.hypot(her.at.wx - seat.at.x, her.height - seat.at.y, her.at.wz - seat.at.z));
    });
    expect(off).toBeLessThan(0.01);
    // At the height of its head, and before its middle.
    expect(her.height).toBeGreaterThan(GROUND - 0.2);
    expect(apart(r)).toBeGreaterThan(0.15 * longOf(species) * animal.r.size);
    expect(Math.hypot(animal.at.wx - at.wx, animal.at.wz - at.wz)).toBeGreaterThan(4);
    expect(jumps).toBeLessThan(0.5 + animal.fastest * DT * 3);
  }, LONG);

  it('not from too far off, nor behind its back, nor while something else has her: it says what is in the way', async () => {
    const r = await beside('wolf-spider'), { saddle, asked, said, p: { her }, animal: { ahead } } = r, { at } = her;
    her.at = world(at.wx + ahead.x * 20, at.wz + ahead.z * 20);
    r.goes(0.1);
    expect(saddle.hold).toBe('far');
    saddle.takes();
    r.goes(0.1);
    her.at = world(r.animal.at.wx - ahead.x * 3, r.animal.at.wz - ahead.z * 3);
    saddle.takes();
    r.goes(0.1);
    before(r);
    r.kept = 'A web holds your ant';
    saddle.takes();
    r.goes(0.1);
    expect(saddle.hold).toBe('far');
    const { name } = r.animal.r;
    expect(said).toEqual([`Get ${name} closer to your ant`, `Turn ${name} to your ant`, 'A web holds your ant']);
    expect(asked.some(({ ask }) => ask === 'holds')).toBe(false);
  }, LONG);

  it('from some cm off she is called to its jaws first. Stuck there she is fetched after a moment all the same', async () => {
    const r = await beside('wolf-spider'), { saddle, asked, guard } = r;
    before(r, 4);
    saddle.takes();
    r.goes(1);
    expect(asked.some(({ ask }) => ask === 'holds')).toBe(false);
    expect((guard.wanted as { to: unknown }).to).not.toBeNull();
    r.goes(1.6);
    expect(saddle.holds).toBe(true);
  }, LONG);

  it.each(['soldier', 'flyer'] as const)('a grown %s with a full inventory goes into the jaws of a cellar spider, and that is as fast as ever', async (kind) => {
    const r = await beside('cellar-spider'), top = r.animal.fastest;
    Object.assign(r.p.her, { kind });
    (r.animal.r as { bag?: unknown }).bag = [{ what: 'sand', look: 0, mg: 1 }];
    r.goes(0.1);
    r.saddle.takes();
    r.goes(0.8);
    expect([r.saddle.holds, r.animal.light, r.animal.most, r.animal.fastest]).toEqual([true, 1, top, top]);
  }, LONG);

  it('where weight counts a grown Soldier is too heavy for a cellar spider, and that is said', async () => {
    const r = await beside('cellar-spider', true);
    Object.assign(r.p.her, { kind: 'soldier' });
    r.goes(0.1);
    r.saddle.takes();
    r.goes(0.1);
    expect([r.saddle.hold, r.said]).toEqual(['far', [`Your ant is too heavy for ${r.animal.r.name}`]]);
  }, LONG);
});

describe('with her in its jaws', () => {
  it.each(HOLDERS)('%s: where weight counts its top speed is less by the share of its load, its slower paces are as ever, and with nobody in them it is as before', async (species) => {
    const r = await beside(species, true), { animal } = r;
    const fast = (pace: number): number => {
      let most = 0;
      r.goes(0.8, push(0.3, pace));
      r.goes(0.8, push(0.3, pace), () => { most = Math.max(most, animal.speed); });
      r.goes(0.6);
      return most;
    };
    const free = [fast(5), fast(1)], top = animal.most;
    expect(top).toBe(animal.fastest);
    before(r);
    r.goes(0.1);
    r.saddle.takes();
    r.goes(0.8);
    const left = leftBy(loadRatio(animal.r, { jaws: antWeighs(r.p.her, 0, 0, r.p.settings), bag: 0 }, r.p.settings)), laden = [fast(5), fast(1)];
    expect(animal.most / top).toBeCloseTo(left, 5);
    expect(laden[0]).toBeLessThan(Math.max(animal.most * 1.06, 0.25));
    if (!HEAVY.has(species)) {
      expect(laden[0]).toBeGreaterThan(free[0] * left * 0.85);
      expect(laden[1]).toBeCloseTo(free[1], 0);
    }
    r.saddle.takes();
    r.goes(1);
    expect([r.saddle.holds, animal.most]).toEqual([false, top]);
    expect(fast(5) / free[0]).toBeCloseTo(1, 1);
  }, LONG);

  it('it can’t bite, and says so, and bites again when she is down. The beetle shakes itself as ever, the jumping spider leaps, a little less far where weight counts', async () => {
    const r = await carried('stag-beetle'), { saddle, animal, said } = r;
    saddle.strikes('i:ant-mimic:12.-7.4');
    r.goes(DT);
    expect([saddle.before, animal.prey, said.at(-1)]).toEqual([null, null, 'Put your ant down first. Its jaws are full']);
    saddle.shakes();
    r.goes(DT);
    expect(said.at(-1)).toBe('Nobody is at its sides');
    const leap = async (holds: boolean, weights = false): Promise<number> => {
      const j = holds ? await carried('jumping-spider', weights) : await beside('jumping-spider', weights);
      if (!holds) j.p.her.at = world(j.p.her.at.wx + 300, j.p.her.at.wz);
      j.goes(3);
      const from = j.animal.at;
      j.goes(DT, push(0, 5, { jump: true }));
      j.goes(1.2);
      return Math.hypot(j.animal.at.wx - from.wx, j.animal.at.wz - from.wz);
    };
    const [free, laden, held] = [await leap(false), await leap(true, true), await leap(true)];
    expect(held / free).toBeCloseTo(1, 1);
    expect(laden).toBeGreaterThan(1.5);
    expect(laden / free).toBeLessThan(0.97);
    expect(laden / free).toBeGreaterThan(0.7);
  }, LONG);

  it.each(HOLDERS)('%s: as it is for now, it is as fast with her as without her', async (species) => {
    const r = await beside(species), fast = (): number => {
      let most = 0;
      r.goes(0.8, push(0.3));
      r.goes(0.8, push(0.3), () => { most = Math.max(most, r.animal.speed); });
      r.goes(0.6);
      return most;
    };
    const free = fast();
    before(r);
    r.goes(0.1);
    r.saddle.takes();
    r.goes(0.8);
    expect([r.saddle.holds, r.animal.light, r.animal.most]).toEqual([true, 1, r.animal.fastest]);
    expect(fast() / free).toBeCloseTo(1, 1);
  }, LONG);

  it('a blow doesn’t throw her out of them, and nothing keeps anybody from hurting her', async () => {
    const r = await carried('wolf-spider');
    r.saddle.struck(true);
    r.life.health = 0.6;
    r.goes(0.5, push(0));
    expect([r.saddle.holds, r.saddle.how]).toEqual([true, 'steer']);
  }, LONG);
});

describe('putting her down', () => {
  it.each(HOLDERS)('%s: on her feet, on free ground before it, and she guards it again', async (species) => {
    const r = await carried(species), { p: { her }, saddle, animal, asked, guard } = r, long = longOf(species) * animal.r.size;
    r.goes(1, push(0.9));
    r.goes(0.5);
    saddle.takes();
    const from = animal.at;
    // The thumb still pushes: it stands until she does.
    r.goes(0.25, push(0.9));
    expect(Math.hypot(animal.at.wx - from.wx, animal.at.wz - from.wz)).toBeLessThan(0.3);
    r.goes(0.5);
    expect([saddle.holds, guard.isOn, asked.at(-1)]).toEqual([false, true, { ask: 'holds', on: animal.name, who: null }]);
    expect([her.height, her.mode, her.repose]).toEqual([expect.closeTo(GROUND, 1), 'surface', 'up']);
    expect(apart(r)).toBeGreaterThan(0.5 * long);
    const ahead = (her.at.wx - animal.at.wx) * animal.ahead.x + (her.at.wz - animal.at.wz) * animal.ahead.z;
    expect(ahead / apart(r)).toBeGreaterThan(0.95);
  }, LONG);

  it('with a wall right before it, beside it or behind it, and never in the wall or beyond it', async () => {
    const r = await carried('wolf-spider'), { p, animal, saddle } = r;
    wall(r, 1.2);
    saddle.takes();
    r.goes(0.8);
    expect(saddle.holds).toBe(false);
    const ahead = (p.her.at.wx - animal.at.wx) * animal.ahead.x + (p.her.at.wz - animal.at.wz) * animal.ahead.z;
    expect(ahead).toBeLessThan(1.2 - 0.05);
    expect(p.her.height).toBeCloseTo(GROUND, 1);
  }, LONG);

  it('not at all where there is no room: she stays in them, it says so, and so does Back to ant', async () => {
    const r = await carried('wolf-spider'), { p, animal, saddle, said, asked } = r;
    p.solids.push({ shape: 'slab', kind: 'stone', x: animal.at.wx, y: GROUND + 1.6, z: animal.at.wz, hx: 12, hy: 0.8, hz: 12, up: v3(0, 1, 0), side: v3(1, 0, 0), round: 0 } as never);
    for (let i = 0; i < 12; i += 1) p.solids.push({ shape: 'ellipsoid', kind: 'pebble', x: animal.at.wx + Math.sin(i * 0.5236) * 2.4, y: GROUND + 0.5, z: animal.at.wz + Math.cos(i * 0.5236) * 2.4, rx: 1.2, ry: 1.2, rz: 1.2, up: v3(0, 1, 0), side: v3(1, 0, 0) } as never);
    saddle.takes();
    r.goes(0.5);
    expect([saddle.holds, said.at(-1)]).toEqual([true, 'There is no room here to put your ant down']);
    said.length = 0;
    saddle.ends();
    r.goes(0.5);
    expect([saddle.holds, saddle.how, said]).toEqual([true, 'steer', ['There is no room here to put your ant down']]);
    expect(asked.some((a) => a.ask === 'rides')).toBe(false);
  }, LONG);
});

describe('what ends it', () => {
  it('Back to ant puts her down first, and only then is the player in her', async () => {
    const r = await carried('wolf-spider'), { p: { her }, saddle, asked } = r, order: string[] = [];
    saddle.ends();
    expect(saddle.how).toBe('steer');
    r.goes(0.8);
    for (const a of asked) if (a.ask === 'holds' || a.ask === 'rides') order.push(`${a.ask} ${a.ask === 'holds' ? a.who : a.on}`);
    expect(order).toEqual([`holds ${ME}`, 'holds null', 'rides null']);
    expect([saddle.mount, saddle.holds, her.mode]).toEqual([null, false, 'surface']);
    expect(her.height).toBeCloseTo(GROUND, 1);
  }, LONG);

  it('about to die she is put down, and the player is back in her', async () => {
    const r = await carried('wolf-spider');
    r.life.health = RIDE.steer.dying - 0.01;
    r.goes(0.8);
    expect([r.saddle.mount, r.saddle.holds, r.said]).toEqual([null, false, ['Your ant is badly hurt', 'Your ant is dying'].filter((w) => r.said.includes(w))]);
    expect(r.said).toContain('Your ant is dying');
    expect(r.p.her.height).toBeCloseTo(GROUND, 1);
  }, LONG);

  it('with the animal down, or the host’s word that it is over, she is on the ground in the same moment', async () => {
    const down = await carried('wolf-spider');
    down.p.tamer.struck(down.animal.name, Infinity, down.p.t * 1000);
    down.goes(0.2);
    expect([down.saddle.mount, down.saddle.holds, down.p.her.mode]).toEqual([null, false, 'surface']);
    expect(down.p.her.height).toBeCloseTo(GROUND, 1);
    const told = await carried('stag-beetle');
    told.now = null;
    told.goes(DT);
    expect([told.saddle.mount, told.saddle.holds, told.p.her.mode]).toEqual([null, false, 'surface']);
    expect(told.p.her.height).toBeCloseTo(GROUND, 1);
  }, LONG);

  it('the host alone ends it: she is out of its jaws, and the player goes on as the animal', async () => {
    const r = await carried('wolf-spider');
    r.now = { on: r.animal.name, how: 'steer' };
    r.goes(0.3);
    expect([r.saddle.holds, r.saddle.how, r.guard.isOn, r.animal.most]).toEqual([false, 'steer', true, r.animal.fastest]);
  }, LONG);

  it('somebody else’s jaws tear her out of them, and she isn’t put anywhere', async () => {
    const r = await carried('wolf-spider'), { at } = r.p.her;
    r.saddle.torn();
    expect([r.saddle.holds, r.p.her.at, r.asked.at(-1)]).toEqual([false, at, { ask: 'holds', on: r.animal.name, who: null }]);
    r.goes(0.3);
    expect([r.saddle.holds, r.saddle.how]).toEqual([false, 'steer']);
  }, LONG);
});
