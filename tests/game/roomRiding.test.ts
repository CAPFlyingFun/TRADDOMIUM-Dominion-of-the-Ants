/** Riding and going about as an animal in a room, over real wires and through the real host: one rider to an animal, everybody sees her on it, the host has the last word, and nobody is ever left on one she may not have. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { OnFoot } from '../../src/game/companions/OnFoot';
import type { Mount } from '../../src/game/control/Mount';
import type { How } from '../../src/game/control/ride';
import { newSeat } from '../../src/game/fight/quarry';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { Recruited } from '../../src/game/life/recruited';
import type { Insects } from '../../src/game/insects/Insects';
import type { Right } from '../../src/game/own/contract';
import type { Capability } from '../../src/game/tame/can';
import { START } from '../../src/game/world/start';
import { v3 } from '../../src/game/vec';
import { clearInsects, live } from './insectRig';
import { groundHeight } from './netRig';
import { beside, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';
import { DEFAULT_SETTINGS } from '../../src/game/settings';

// Nobody rides what goes on the ground (Joshua, 2026-12-31). All that sitting on somebody needs is kept for what flies, and is tried here on those that have a seat.
vi.mock('../../src/game/tame/can', async (original) => {
  const real = await original<typeof import('../../src/game/tame/can')>();
  return { ...real, canBe: (species: string, what: Capability) => (what === 'mounted' ? species.endsWith('spider') || species === 'black-widow' || species === 'orb-weaver' || species === 'stag-beetle' : real.canBe(species, what)) };
});

const FIELD = world(START.wx + 700, START.wz + 700), LONG = 240_000;
beforeAll(makeBodies, 120_000);
afterEach(clearInsects);

type Inner = { tamer: { wins(her: unknown, it: unknown, well: number, ms: number): void; of(p: string): Recruited[]; tell(p: string, all: readonly Recruited[], ms: number): void; find(id: string): Recruited | null; struck(id: string, points: number, ms: number): unknown }; wild: { who(n: string, s: unknown): unknown }; settings: Record<string, number>; reins: { of(id: string): { on: string; how: How } | null; list(): readonly unknown[] }; stats: { refused: number } };
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const push = (turn: number, pace = 5): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace });
const steered = (w: Wilderness, f: Field) => inner(w).reins.of(f.phone.link.me);

/** Some players, and an animal of the first one's beside her. */
async function some(n = 2, species: HunterKey = 'wolf-spider'): Promise<{ readonly w: Wilderness; readonly all: readonly Field[]; readonly id: string }> {
  const w = new Wilderness(), all = Array.from({ length: n }, (_, i) => w.field(`p-player${i}`)), settings = { ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 };
  await w.goes(600);
  const insects: Insects = await live({ settings: () => settings });
  all.forEach((f, i) => {
    w.puts(f, beside(FIELD, i * 2.5));
    f.keeps(insects);
  });
  await w.goes(1500);
  const { name } = seatAt(species, FIELD, 3), i = inner(w);
  i.tamer.wins(w.member(all[0]), i.wild.who(name, i.settings), 1, 0);
  const own = i.tamer.of('p-player0').at(-1)!;
  // It was won over right beside her.
  own.at = v3(FIELD.wx - 3, groundHeight(beside(FIELD, -3)), FIELD.wz);
  i.tamer.tell('p-player0', [own], 0);
  await w.goes(2500);
  return { w, all, id: own.id };
}
const asks = (f: Field, id: string, how: How = 'ride'): void => f.saddle!.asks(id, how);
const allows = (f: Field, id: string, what: Right, whom: readonly string[]): void => f.phone.link.ask({ ask: 'shares', who: id, what, whom });
const from = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

describe('an owner on her own', () => {
  it.each(['wolf-spider', 'stag-beetle', 'cane-spider'] as const)('%s: rides it as fast as it goes, is never put back, and others have her on its back all the while', async (species) => {
    const { w, all: [anna, ben], id } = await some(2, species), seat = newSeat(), begun = anna.body.at;
    asks(anna, id);
    await w.goes(500);
    expect(steered(w, anna)).toMatchObject({ on: id, how: 'ride' });
    expect(ben.phone.link.beasts.rideOf(anna.phone.link.me)).toEqual({ on: id, how: 'ride' });
    const refused = w.host.stats.refused, animal = anna.saddle!.mount!.animal;
    anna.wish = push(1);
    let most = 0, seen = 0, frames = 0;
    await w.goes(6000, () => {
      frames += 1;
      if (ben.beasts.quarry.saddleOf(id, seat)) seen += 1;
      const { x, z } = w.member(anna).pose;
      most = Math.max(most, Math.hypot(x / 512 - anna.body.at.wx, z / 512 - anna.body.at.wz));
    });
    expect(from(begun, animal.at)).toBeGreaterThan(species === 'stag-beetle' ? 25 : 60);
    expect(w.host.stats.refused).toBe(refused);
    expect(seen).toBe(frames);
    // The host has her where she is, but for the way of a few messages.
    expect(most).toBeLessThan(6);
    // And on the other phone it is a moment behind, on the same line.
    expect(from(ben.of(id)!.at, animal.at)).toBeLessThan(12);
    anna.wish = STILL;
    await w.goes(1200);
    expect(from(ben.of(id)!.at, animal.at)).toBeLessThan(0.2);
    // What an animal has carried her she hasn't walked.
    anna.saddle!.ends();
    await w.goes(600);
    expect([steered(w, anna), ben.phone.link.beasts.rideOf(anna.phone.link.me), anna.saddle!.mount]).toEqual([null, null, null]);
    expect(w.host.stats.refused).toBe(refused);
    expect(from(anna.body.at, animal.at)).toBeLessThan(6);
  }, LONG);

  it('goes about as it, and her ant is where she is for everybody. Whatever is told to it meanwhile it doesn’t hear', async () => {
    const { w, all: [anna, ben], id } = await some();
    asks(anna, id, 'steer');
    await w.goes(500);
    const lay = anna.body.at, animal = anna.saddle!.mount!.animal, start = animal.at;
    anna.wish = push(2);
    await w.goes(4000);
    expect(from(start, animal.at)).toBeGreaterThan(30);
    expect(anna.body.at).toEqual(lay);
    const seen = ben.phone.link.others().find((o) => o.id === anna.phone.link.me)!;
    expect([seen.pose.repose, from(seen.pose.at, lay) < 0.1]).toEqual(['up', true]);
    expect(inner(w).tamer.find(id)!.told?.duty).toBe('follow');
    anna.phone.link.order({ who: 'one', one: id, order: 'stay', far: 'normal' } as never);
    await w.goes(300);
    expect(inner(w).tamer.find(id)!.told?.duty).toBe('follow');
    // Farther than it once could be it goes on as it was (`roomFar.test.ts`).
    anna.wish = push(2);
    await w.until(() => from(animal.at, lay) > 700, 75_000);
    expect(from(animal.at, lay)).toBeGreaterThan(700);
    expect([steered(w, anna)?.how, anna.saddle!.how, anna.words]).toEqual(['steer', 'steer', []]);
    expect(anna.body.at).toEqual(lay);
  }, LONG);

  it('goes on when something hurts her ant, and is back in it when that has died', async () => {
    const { w, all: [anna, ben], id } = await some(2), hurts = (points: number): void => (w.host as unknown as { hurts(m: unknown, points: number, by: string): void }).hurts(w.member(anna), points, 'i:wolf-spider:1.1.1');
    asks(anna, id, 'steer');
    await w.goes(400);
    hurts(5);
    await w.goes(600);
    expect([steered(w, anna)?.how, anna.saddle!.how, ben.phone.link.beasts.rideOf(anna.phone.link.me)?.how]).toEqual(['steer', 'steer', 'steer']);
    hurts(1e6);
    await w.goes(1500);
    expect([steered(w, anna), anna.saddle!.mount]).toEqual([null, null]);
    expect(anna.words.some((words) => /^Your ant (has died|is dying)$/.test(words))).toBe(true);
  }, LONG);

  it('shakes off whoever is at the sides of her beetle: the host takes the blow, and everybody hears of it', async () => {
    const { w, all: [anna, ben], id } = await some(2, 'stag-beetle');
    asks(anna, id, 'steer');
    await w.goes(500);
    const { at, ahead } = (anna.saddle!.mount as Mount).animal, foe = seatAt('stag-beetle', world(at.wx + ahead.z * 0.75, at.wz - ahead.x * 0.75), 5);
    expect([anna.saddle!.mount!.animal instanceof OnFoot && anna.saddle!.mount!.animal.isBeset]).toEqual([false]);
    w.lives.push(foe);
    expect(await w.until(() => (anna.saddle!.mount as Mount).animal.isBeset, 4000)).toBe(true);
    anna.saddle!.shakes();
    let shook = false;
    await w.goes(1800, () => void (shook ||= ben.of(id)?.act === 'shakes'));
    expect(shook).toBe(true);
    expect(anna.leftOf(foe.name)).toBeLessThan(1);
    expect(ben.leftOf(foe.name)).toBeCloseTo(anna.leftOf(foe.name), 2);
  }, LONG);
});

describe('somebody else', () => {
  it('may not without the right, may with it, and is off as soon as that is taken back', async () => {
    const { w, all: [anna, ben], id } = await some();
    asks(ben, id);
    await w.goes(400);
    expect([steered(w, ben), ben.words.at(-1)]).toEqual([null, `You may not ride ${inner(w).tamer.find(id)!.name}`]);
    allows(anna, id, 'ride', [ben.phone.link.me]);
    await w.goes(700);
    // Only to ride: not to go about as it.
    asks(ben, id, 'steer');
    await w.goes(400);
    expect(steered(w, ben)).toBeNull();
    asks(ben, id);
    await w.goes(1500);
    expect([steered(w, ben)?.on, ben.saddle!.mount?.name]).toEqual([id, id]);
    ben.wish = push(-1);
    await w.goes(4000);
    // His phone walks it, and hers shows it where he has it.
    expect([ben.thinksFor(id), anna.thinksFor(id)]).toEqual([true, false]);
    expect(from(anna.of(id)!.at, ben.of(id)!.at)).toBeLessThan(12);
    allows(anna, id, 'ride', []);
    await w.goes(700);
    expect([steered(w, ben), ben.saddle!.mount]).toEqual([null, null]);
    expect(ben.words.some((words) => /any more$/.test(words))).toBe(true);
    // On the ground, beside where it was.
    expect(ben.body.mode).toBe('surface');
    ben.wish = STILL;
    await w.goes(2500);
    expect(anna.thinksFor(id)).toBe(true);
    expect(anna.companions!.find(id)).not.toBeNull();
  }, LONG);

  it('two at the same moment: one of them has it, whoever is heard first, and the other is told whose', async () => {
    for (const order of [[0, 1], [1, 0]]) {
      const { w, all, id } = await some();
      allows(all[0], id, 'ride', [all[1].phone.link.me]);
      await w.goes(700);
      for (const i of order) {
        asks(all[i], id);
        await w.goes(3);
      }
      await w.goes(700);
      expect(inner(w).reins.list()).toHaveLength(1);
      expect(steered(w, all[order[0]])?.on).toBe(id);
      expect(all[order[1]].words.at(-1)).toMatch(/ rides .* just now$/);
      clearInsects();
    }
  }, LONG);

  it('and nobody rides from afar, nor one that lies there', async () => {
    const { w, all: [anna], id } = await some(1);
    w.puts(anna, beside(FIELD, 80));
    asks(anna, id);
    await w.goes(100);
    expect(steered(w, anna)).toBeNull();
    const b = await some(1);
    asks(b.all[0], b.id);
    await b.w.goes(500);
    inner(b.w).tamer.struck(b.id, Infinity, 0);
    await b.w.goes(400);
    expect([steered(b.w, b.all[0]), b.all[0].saddle!.mount]).toEqual([null, null]);
  }, LONG);
});

describe('when a phone is gone', () => {
  it('nobody is on it any more, and she stands on the ground beside where it was', async () => {
    const { w, all: [anna, ben], id } = await some();
    asks(anna, id);
    anna.wish = push(0);
    await w.goes(2500);
    const me = anna.phone.link.me, animal = anna.saddle!.mount!.animal.at;
    anna.phone.breakWire();
    await w.goes(200);
    anna.phone.cutOff = true;
    await w.goes(700);
    expect(inner(w).reins.list()).toHaveLength(0);
    expect(ben.phone.link.beasts.rideOf(me)).toBeNull();
    const { x, z } = w.member(anna).pose;
    expect(Math.hypot(x / 512 - animal.wx, z / 512 - animal.wz)).toBeLessThan(8);
    // Back again: she is on her own feet, and can get on once more.
    anna.phone.cutOff = false;
    await w.until(() => anna.phone.link.status.state === 'online', 20_000);
    anna.wish = STILL;
    await w.goes(3000);
    expect(anna.saddle!.mount).toBeNull();
  }, LONG);

  it('whoever comes in later hears who is on what', async () => {
    const { w, all: [anna], id } = await some(1);
    asks(anna, id);
    await w.goes(500);
    const cat = w.field('p-cat0001');
    await w.goes(900);
    expect(cat.phone.link.beasts.rideOf(anna.phone.link.me)).toEqual({ on: id, how: 'ride' });
    // A room that is opened again has nobody on anything.
    expect(JSON.stringify(w.host.save(w.t))).not.toMatch(/"how":"(ride|steer)"/);
  }, LONG);
});
