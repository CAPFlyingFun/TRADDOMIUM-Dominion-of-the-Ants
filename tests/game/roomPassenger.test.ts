/** Her own ant goes along on her animal in a room, over real wires and through the real host: everybody has her at the same place of it, whoever comes in later too, and whatever goes wrong she hangs in no air. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { newAboard, Passenger, type Sits } from '../../src/game/control/Passenger';
import { RIDE, type Rides } from '../../src/game/control/ride';
import type { HunterKey } from '../../src/game/hunters/contract';
import { KINDS } from '../../src/game/hunters/kinds';
import { seatsOn } from '../../src/game/hunters/climbs';
import { toldOf } from '../../src/game/control/Reins';
import { perchAt, perchIn, type Perch } from '../../src/game/hunters/perches';
import type { Insects } from '../../src/game/insects/Insects';
import type { Recruited } from '../../src/game/life/recruited';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3, type Vec3 } from '../../src/game/vec';
import { START } from '../../src/game/world/start';
import { clearInsects, live } from './insectRig';
import { groundHeight } from './netRig';
import { beside, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';

const FIELD = world(START.wx + 700, START.wz + 700), LONG = 240_000;
beforeAll(makeBodies, 120_000);
afterEach(clearInsects);

type Rein = Rides & { jaws: string | null; sits: Sits | null };
type Inner = {
  tamer: { wins(her: unknown, it: unknown, well: number, ms: number): void; of(p: string): Recruited[]; tell(p: string, all: readonly Recruited[], ms: number): void; find(id: string): Recruited | null; struck(id: string, points: number, ms: number): unknown };
  wild: { who(n: string, s: unknown): unknown }; settings: typeof DEFAULT_SETTINGS; reins: { of(id: string): Rein | null; list(): readonly unknown[] }; stats: { refused: number }; bags: { options: { room(one: Recruited): number } };
};
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const push = (turn: number, pace = 5): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace });
const from = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
const sitsOf = (w: Wilderness, f: Field): Sits | null => inner(w).reins.of(f.phone.link.me)?.sits ?? null;
const poseIn = (w: Wilderness, f: Field): { wx: number; wz: number; height: number } => {
  const { x, z, height } = w.member(f).pose;
  return { wx: x / 512, wz: z / 512, height: height / 512 };
};

/** Some players, and the first one's ant stands on the shin of an animal of hers as she takes it over. */
async function some(n = 2, species: HunterKey = 'wolf-spider', kind: AntKindId = 'worker', spot = shin(species)): Promise<{ readonly w: Wilderness; readonly all: readonly Field[]; readonly id: string; readonly insects: Insects }> {
  const w = new Wilderness(), all = Array.from({ length: n }, (_, i) => w.field(`p-player${i}`, { kind })), settings = { ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 };
  await w.goes(600);
  const insects: Insects = await live({ settings: () => settings });
  all.forEach((f, i) => {
    w.puts(f, beside(FIELD, i * 3));
    f.keeps(insects);
  });
  await w.goes(1500);
  const { name } = seatAt(species, FIELD, 3), i = inner(w);
  i.tamer.wins(w.member(all[0]), i.wild.who(name, i.settings), 1, 0);
  const own = i.tamer.of('p-player0').at(-1)!;
  own.at = v3(FIELD.wx - 4, groundHeight(beside(FIELD, -4)), FIELD.wz);
  i.tamer.tell('p-player0', [own], 0);
  await w.goes(2500);
  climbs(w, all[0], own.id, spot);
  all[0].saddle!.asks(own.id, 'steer');
  await w.goes(300);
  return { w, all, id: own.id, insects };
}
const shin = (key: HunterKey): Perch => perchAt(KINDS[key].eggs.length + 2, 0, 0, KINDS[key].legs[0].long[2] * 0.5);
function climbs(w: Wilderness, f: Field, id: string, spot: Perch): void {
  const at = perchIn(f.beasts.quarry.jointsOf(id)!, spot, v3());
  w.puts(f, world(at.x, at.z));
  f.body.height = at.y;
  w.member(f).pose.height = Math.round(at.y * 512);
  f.standsOn = id;
}
/** Where that phone draws somebody who is on an animal. */
class Draws {
  private rider: Passenger | null = null;
  private readonly is = newAboard();
  constructor(private readonly w: Wilderness, private readonly f: Field, private readonly who: Field) {}
  at(): Vec3 | null {
    const { link } = this.f.phone, now = link.beasts.rideOf(this.who.phone.link.me), moves = now?.sits === undefined ? null : this.f.beasts.quarry.jointsOf(now.on);
    if (now?.sits === undefined || moves === null) return null;
    if (this.rider?.sits.since !== now.sits.since) this.rider = new Passenger(now.sits);
    this.rider.step(moves, bodyLength(this.who.body, inner(this.w).settings), link.worldMs(), 0.05, this.is);
    return { ...this.is.at };
  }
}
/** Where on the animal that is, from its middle and the way it stands there. */
const onIt = (f: Field, id: string, p: Vec3): number[] => {
  const { frame: { at, x, y, z } } = f.beasts.quarry.jointsOf(id)!, d = v3(p.x - at.x, p.y - at.y, p.z - at.z);
  return [x, y, z].map((e) => d.x * e.x + d.y * e.y + d.z * e.z);
};
const off = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((v, i) => v - b[i]));
const bodyAt = ({ body: { at, height } }: Field): Vec3 => v3(at.wx, height, at.wz);

describe('two phones', () => {
  it.each(['wolf-spider', 'stag-beetle'] as const)('%s: she crawls to her seat, goes along on it, and the other has her at the same place of it all the while', async (species) => {
    const { w, all: [anna, ben], id } = await some(2, species), { link: { me } } = anna.phone, draws = new Draws(w, ben, anna), { refused } = inner(w).stats;
    expect([anna.saddle!.isAboard, sitsOf(w, anna)?.to?.part]).toEqual([true, RIDE.seat[species]![0]]);
    expect(ben.phone.link.beasts.rideOf(me)).toEqual({ on: id, how: 'steer', sits: sitsOf(w, anna) });
    const { animal } = anna.saddle!.mount!, { at } = animal;
    anna.wish = push(1, 3);
    let most = 0, trunk = 0, many = 0;
    await w.goes(7000, () => {
      most = Math.max(most, from(poseIn(w, anna), anna.body.at));
      const his = draws.at();
      if (his === null || !anna.saddle!.isSettled) return;
      many += 1;
      trunk = Math.max(trunk, off(onIt(ben, id, his), onIt(anna, id, bodyAt(anna))));
    });
    expect(from(at, animal.at)).toBeGreaterThan(species === 'stag-beetle' ? 15 : 30);
    expect([inner(w).stats.refused, many > 40]).toEqual([refused, true]);
    expect(most).toBeLessThan(6);
    // On her seat the two have her at the same spot of it, as it is drawn on each.
    expect(trunk).toBeLessThan(0.15);
    anna.wish = STILL;
    await w.goes(800);
    // Back in her: she is where she was on it, for everybody.
    const hers = anna.body.at, { height } = anna.body, stood = animal.at;
    anna.saddle!.ends();
    // In the game she stands on it from then on (`Holds`). Here nothing holds her, and she comes down.
    let after: readonly number[] | null = null;
    await w.goes(900, () => {
      if (anna.saddle!.mount === null) after ??= [anna.body.at.wx, anna.body.height, anna.body.at.wz];
    });
    expect([inner(w).reins.list().length, anna.saddle!.mount, ben.phone.link.beasts.rideOf(me)]).toEqual([0, null, null]);
    expect(off(after!, [hers.wx, height, hers.wz])).toBeLessThan(0.2);
    expect([from(poseIn(w, anna), hers) < 0.3, height > groundHeight(hers) + 0.1]).toEqual([true, true]);
    expect([from(ben.of(id)!.at, stood) < 3, inner(w).stats.refused]).toEqual([true, refused]);
  }, LONG);

  it('whoever comes in meanwhile, or has lost the line for a while, sees her where the others do', async () => {
    const { w, all: [anna, ben], id, insects } = await some(), cat = w.field('p-cat0001');
    await w.goes(700);
    w.puts(cat, beside(FIELD, 4, 3));
    cat.keeps(insects);
    await w.goes(4000);
    expect(cat.phone.link.beasts.rideOf(anna.phone.link.me)).toEqual({ on: id, how: 'steer', sits: sitsOf(w, anna) });
    const a = new Draws(w, cat, anna), his = a.at();
    expect(his).not.toBeNull();
    expect(off(onIt(cat, id, his!), onIt(anna, id, bodyAt(anna)))).toBeLessThan(0.15);
    ben.phone.breakWire();
    await w.goes(200);
    await w.until(() => ben.phone.link.status.state === 'online', 20_000);
    await w.goes(2500);
    const again = new Draws(w, ben, anna).at();
    expect(ben.phone.link.beasts.rideOf(anna.phone.link.me)?.sits).toEqual(sitsOf(w, anna));
    expect(again).not.toBeNull();
    expect(off(onIt(ben, id, again!), onIt(anna, id, bodyAt(anna)))).toBeLessThan(0.2);
  }, LONG);

  it('the host lets nobody ride from afar, nor a Flyer stay on it, nor somebody else get her off; weight and length keep nobody from it', async () => {
    const { w, all: [anna, ben], id } = await some(2, 'ant-mimic', 'soldier');
    expect(anna.saddle!.isAboard).toBe(true);
    expect(inner(w).bags.options.room(inner(w).tamer.find(id)!)).toBe(Infinity);
    ben.phone.link.ask({ ask: 'slips', on: id });
    await w.goes(300);
    expect(sitsOf(w, anna)).not.toBeNull();
    anna.phone.link.ask({ ask: 'holds', on: id, who: anna.phone.link.me });
    await w.goes(300);
    expect([inner(w).reins.of(anna.phone.link.me)!.jaws, anna.words.at(-1)]).toEqual([null, `Your ant rides on ${inner(w).tamer.find(id)!.name} already`]);
    anna.saddle!.ends();
    await w.goes(900);
    const sits = { from: perchAt(0, 0, 0.1, 0.2), to: perchAt(0, 0, 0.1, 0.2) };
    w.puts(anna, beside(FIELD, 150));
    await w.goes(300);
    anna.phone.link.ask({ ask: 'rides', on: id, how: 'steer', sits });
    await w.goes(300);
    expect([inner(w).reins.of(anna.phone.link.me)?.how, sitsOf(w, anna)]).toEqual(['steer', null]);
  }, LONG);

  it('a Flyer gets down on it and follows, for both', async () => {
    const { w, all: [anna, ben], id } = await some(2, 'wolf-spider', 'flyer', perchAt(0, 0, 0.64, 0.67));
    expect([sitsOf(w, anna)?.to, anna.saddle!.isAboard]).toEqual([null, true]);
    await w.goes(3000);
    expect([anna.saddle!.isAboard, anna.saddle!.how, sitsOf(w, anna), ben.phone.link.beasts.rideOf(anna.phone.link.me)]).toEqual([false, 'steer', null, { on: id, how: 'steer' }]);
  }, LONG);
});

describe('others on it', () => {
  it('another player’s ant who stands on it goes along as fast as it does, and the host puts neither back', async () => {
    const { w, all: [anna, ben], id } = await some(2, 'cane-spider'), back = perchAt(1, 0, 0.66, -0.5);
    // Her feet hold on by themselves in the game (`Holds`).
    const holds = (): void => {
      const p = perchIn(ben.beasts.quarry.jointsOf(id)!, back, v3());
      ben.body.at = world(p.x, p.z);
      ben.body.height = p.y;
      ben.body.mode = 'surface';
      ben.phone.isOn = true;
    };
    climbs(w, ben, id, back);
    // Just hatched she is far slower than it on her own feet.
    Object.assign(w.member(ben).life, { growth: 0 });
    await w.goes(1000, holds);
    const { at } = anna.saddle!.mount!.animal, { refused } = inner(w).stats;
    anna.wish = push(1);
    await w.goes(4000, holds);
    expect([from(at, anna.saddle!.mount!.animal.at) > 50, inner(w).stats.refused - refused, anna.saddle!.isAboard, from(poseIn(w, ben), ben.body.at) < 6]).toEqual([true, 0, true, true]);
  }, LONG);
});

describe('somebody who stands on it by herself', () => {
  it('the others near hear where on it she is, and that she is off it; from afar nobody is believed', async () => {
    const { w, all: [anna, ben], id } = await some(2, 'cane-spider'), back = perchAt(1, 0, 0.66, -0.5), { link: { me } } = ben.phone, { link } = anna.phone, now = { on: id, at: back, face: [0, 0, 1] as const };
    ben.phone.link.ask({ ask: 'stands', now });
    await w.goes(300);
    expect(link.beasts.standsOf(me, link.worldMs())).toEqual(now);
    ben.phone.link.ask({ ask: 'stands', now: null });
    await w.goes(300);
    expect(link.beasts.standsOf(me, link.worldMs())).toBeNull();
    // A part it hasn't got, and then from two metres off.
    ben.phone.link.ask({ ask: 'stands', now: { ...now, at: perchAt(60, 0, 0, 0) } });
    await w.goes(300);
    expect(link.beasts.standsOf(me, link.worldMs())).toBeNull();
    w.puts(ben, beside(FIELD, 200));
    await w.goes(500);
    ben.phone.link.ask({ ask: 'stands', now });
    await w.goes(300);
    expect(link.beasts.standsOf(me, link.worldMs())).toBeNull();
    // And once it is not heard again for some seconds it is forgotten.
    w.puts(ben, beside(FIELD, 3));
    await w.goes(500);
    ben.phone.link.ask({ ask: 'stands', now });
    await w.goes(300);
    expect(link.beasts.standsOf(me, link.worldMs())).toEqual(now);
    await w.goes(RIDE.stands.forgets * 1000 + 500);
    expect(link.beasts.standsOf(me, link.worldMs())).toBeNull();
  }, LONG);
});

describe('twenty on one', () => {
  it('twenty Workers of twenty players on one stag beetle that goes about: all stay on it, nobody is refused or put back, and it costs the wire next to nothing', async () => {
    const MANY = 20, { w, all: [anna], id, insects } = await some(1, 'stag-beetle'), i = inner(w), seats = seatsOn('stag-beetle', 0.45, i.tamer.find(id)!.size);
    anna.phone.link.requestSettings({ maxPlayers: 64 });
    await w.goes(200);
    const more = Array.from({ length: MANY - 1 }, (_, n) => w.field(`p-more${String(n).padStart(3, '0')}`));
    await w.goes(900);
    more.forEach((f, n) => {
      w.puts(f, beside(FIELD, (n % 5) * 1.5, 3 + Math.floor(n / 5) * 1.5));
      f.keeps(insects);
    });
    await w.goes(1500);
    // By their own feet, as `Holds` has them stand in the game.
    const spots = more.map((_, n) => seats[(n + 1) % seats.length]), stand = (): void => more.forEach((f, n) => {
      const moves = f.beasts.quarry.jointsOf(id);
      if (moves === null) return;
      const p = perchIn(moves, spots[n], v3());
      f.body.at = world(p.x, p.z);
      f.body.height = p.y;
      f.body.mode = 'surface';
      f.phone.isOn = true;
    });
    more.forEach((f, n) => climbs(w, f, id, spots[n]));
    await w.goes(1500, stand);
    const bytes = (): number => [anna, ...more].reduce((sum, { phone }) => sum + phone.bytes('down') + phone.bytes('up'), 0), turns = async (): Promise<readonly [perPhone: number, ms: number]> => {
      const from = bytes();
      w.hostMs = 0;
      await w.goes(4000, stand);
      return [(bytes() - from) / MANY / 4, w.hostMs / 4];
    };
    anna.wish = push(1, 3);
    const { refused } = i.stats, { at } = anna.saddle!.mount!.animal, [on, ms] = await turns();
    expect([i.stats.refused - refused, anna.saddle!.isAboard, i.reins.list().length]).toEqual([0, true, 1]);
    for (const f of more) expect(from(poseIn(w, f), anna.saddle!.mount!.animal.at)).toBeLessThan(6);
    expect(from(at, anna.saddle!.mount!.animal.at)).toBeGreaterThan(10);
    // Standing again it is looked at who is on it: all of them.
    anna.wish = STILL;
    await w.goes(2000, stand);
    expect(anna.saddle!.riders.many).toBe(MANY);
    expect((anna.saddle!.mount!.animal as unknown as { light: number }).light).toBe(1);
    const said = new TextEncoder().encode(JSON.stringify({ kind: 'rides', who: anna.phone.link.me, now: toldOf(i.reins.of(anna.phone.link.me) as never) })).length;
    console.log(`20 players on one beetle: ${(on / 1000).toFixed(1)} kB a second up and down for each phone, host ${ms.toFixed(1)} ms a second, and ${said} bytes once to each phone for a passenger`);
    expect(said).toBeLessThan(260);
  }, LONG);
});

describe('when something goes wrong on the way', () => {
  it('a blow throws her: she is off it for everybody, and the animal goes on', async () => {
    const { w, all: [anna, ben], id } = await some();
    await w.goes(1500);
    anna.saddle!.struck(true);
    await w.goes(400);
    expect([anna.saddle!.how, anna.saddle!.isAboard, sitsOf(w, anna), ben.phone.link.beasts.rideOf(anna.phone.link.me)]).toEqual(['steer', false, null, { on: id, how: 'steer' }]);
  }, LONG);

  it('the animal goes down: nobody goes along on it any more, and she is where she was on it', async () => {
    const { w, all: [anna, ben], id } = await some();
    await w.goes(2500);
    const { at } = anna.body;
    inner(w).tamer.struck(id, Infinity, 0);
    await w.goes(700);
    expect([anna.saddle!.mount, inner(w).reins.list().length, ben.phone.link.beasts.rideOf(anna.phone.link.me), from(anna.body.at, at) < 1]).toEqual([null, 0, null, true]);
  }, LONG);

  it('her line breaks: the others have her on the ground beside it, and back again she is where her phone has her', async () => {
    const { w, all: [anna, ben] } = await some(), { me } = anna.phone.link;
    anna.wish = push(0, 3);
    await w.goes(3000);
    const { at } = anna.saddle!.mount!.animal;
    anna.phone.breakWire();
    await w.goes(200);
    anna.phone.cutOff = true;
    await w.goes(900);
    expect([inner(w).reins.list().length, ben.phone.link.beasts.rideOf(me)]).toEqual([0, null]);
    const lies = poseIn(w, anna);
    expect([from(lies, at) < 15, Math.abs(lies.height - groundHeight(world(lies.wx, lies.wz))) < 0.5]).toEqual([true, true]);
    anna.phone.cutOff = false;
    anna.wish = STILL;
    await w.until(() => anna.phone.link.status.state === 'online', 20_000);
    await w.goes(3000);
    expect([anna.saddle!.mount, anna.saddle!.isAboard, sitsOf(w, anna)]).toEqual([null, false, null]);
    expect(from(anna.body.at, poseIn(w, anna))).toBeLessThan(0.3);
  }, LONG);

  it('a room that is opened again has nobody on any animal', async () => {
    const { w, all: [anna] } = await some(1);
    expect(sitsOf(w, anna)).not.toBeNull();
    expect(JSON.stringify(w.host.save(w.t))).not.toMatch(/"sits"|"how":"(ride|steer)"/);
  }, LONG);
});
